import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { assertDoctorTreatsPatient, doctorIdOf, patientIdOf } from "../lib/context.js";
import { badRequest, notFound } from "../lib/errors.js";
import { idParam } from "../lib/http.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";

export const reportsRouter = Router();
reportsRouter.use(authenticate);

const ALLOWED = new Map([
  ["application/pdf", ".pdf"],
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
]);

const uploadDir = path.resolve(config.UPLOAD_DIR, "reports");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    // Random names: never trust the client's filename on disk.
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${ALLOWED.get(file.mimetype)}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, ALLOWED.has(file.mimetype)),
});

const include = {
  doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
  patient: { include: { user: { select: { firstName: true, lastName: true } } } },
} as const;

type Row = Awaited<ReturnType<typeof prisma.healthReport.findFirstOrThrow<{ include: typeof include }>>>;

const serialize = (r: Row) => ({
  id: r.id,
  reportDate: r.reportDate,
  diagnosis: r.diagnosis,
  prescription: r.prescription,
  appointmentId: r.appointmentId,
  fileName: r.fileName,
  hasFile: !!r.filePath,
  doctorName: `Dr. ${r.doctor.user.firstName} ${r.doctor.user.lastName}`,
  patientName: `${r.patient.user.firstName} ${r.patient.user.lastName}`,
  patientId: r.patientId,
  createdAt: r.createdAt,
});

/** FR13: doctor uploads a prescription or report (optional PDF/image). */
reportsRouter.post("/", requireRole("DOCTOR"), upload.single("file"), async (req, res) => {
  const doctorId = await doctorIdOf(req);
  try {
    const input = z
      .object({
        patientId: z.coerce.number().int().positive(),
        appointmentId: z.coerce.number().int().positive().optional(),
        diagnosis: z.string().trim().min(2).max(2000),
        prescription: z.string().trim().min(2).max(5000),
      })
      .parse(req.body);
    await assertDoctorTreatsPatient(doctorId, input.patientId);
    if (input.appointmentId) {
      const appt = await prisma.appointment.findFirst({ where: { id: input.appointmentId, doctorId, patientId: input.patientId } });
      if (!appt) throw badRequest("Appointment does not match this patient");
    }
    const report = await prisma.healthReport.create({
      data: {
        ...input,
        doctorId,
        fileName: req.file?.originalname.slice(0, 200),
        filePath: req.file?.filename,
      },
      include,
    });
    res.status(201).json(serialize(report));
  } catch (err) {
    if (req.file) fs.rm(req.file.path, { force: true }, () => {});
    throw err;
  }
});

/** FR14: patients see their reports; doctors see the ones they wrote. */
reportsRouter.get("/", async (req, res) => {
  const me = currentUser(req);
  const where =
    me.role === "PATIENT" ? { patientId: await patientIdOf(req) } : me.role === "DOCTOR" ? { doctorId: await doctorIdOf(req) } : {};
  const items = await prisma.healthReport.findMany({ where, include, orderBy: { reportDate: "desc" }, take: 200 });
  res.json(items.map(serialize));
});

async function loadVisible(req: Parameters<typeof currentUser>[0], id: number) {
  const me = currentUser(req);
  const r = await prisma.healthReport.findUnique({ where: { id }, include });
  if (!r) throw notFound("Report");
  if (me.role === "ADMIN" || r.patient.userId === me.sub) return r;
  if (me.role === "DOCTOR") {
    const doctorId = await doctorIdOf(req);
    await assertDoctorTreatsPatient(doctorId, r.patientId).catch(() => {
      throw notFound("Report");
    });
    return r;
  }
  throw notFound("Report");
}

reportsRouter.get("/:id", async (req, res) => {
  res.json(serialize(await loadVisible(req, idParam(req))));
});

reportsRouter.get("/:id/file", async (req, res) => {
  const r = await loadVisible(req, idParam(req));
  if (!r.filePath) throw notFound("File");
  res.download(path.join(uploadDir, path.basename(r.filePath)), r.fileName ?? path.basename(r.filePath));
});
