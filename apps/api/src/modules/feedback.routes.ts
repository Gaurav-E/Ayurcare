import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { patientIdOf } from "../lib/context.js";
import { badRequest } from "../lib/errors.js";
import { idParam } from "../lib/http.js";
import { authenticate, requireRole } from "../middleware/auth.js";

export const feedbackRouter = Router();
feedbackRouter.use(authenticate);

const include = {
  patient: { include: { user: { select: { firstName: true, lastName: true, email: true } } } },
  doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
} as const;

/** FR29: rate a doctor (only after a completed appointment) or the service in general. */
feedbackRouter.post("/", requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const data = z
    .object({
      doctorId: z.number().int().positive().optional(),
      rating: z.number().int().min(1).max(5),
      category: z.enum(["DOCTOR", "APP", "PRODUCTS", "DELIVERY", "OTHER"]),
      comment: z.string().trim().min(3).max(2000),
    })
    .parse(req.body);
  if (data.doctorId) {
    const seen = await prisma.appointment.findFirst({ where: { patientId, doctorId: data.doctorId, status: "COMPLETED" } });
    if (!seen) throw badRequest("You can rate a doctor after a completed consultation");
  }
  res.status(201).json(await prisma.feedback.create({ data: { ...data, patientId } }));
});

feedbackRouter.get("/mine", requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  res.json(await prisma.feedback.findMany({ where: { patientId }, include, orderBy: { createdAt: "desc" } }));
});

/* FR30: admin review */
feedbackRouter.get("/", requireRole("ADMIN"), async (req, res) => {
  const { status } = z.object({ status: z.enum(["NEW", "REVIEWED"]).optional() }).parse(req.query);
  const items = await prisma.feedback.findMany({ where: { status }, include, orderBy: { createdAt: "desc" }, take: 300 });
  res.json(
    items.map((f) => ({
      id: f.id,
      rating: f.rating,
      category: f.category,
      comment: f.comment,
      status: f.status,
      adminNote: f.adminNote,
      createdAt: f.createdAt,
      patient: `${f.patient.user.firstName} ${f.patient.user.lastName}`,
      doctor: f.doctor ? `Dr. ${f.doctor.user.firstName} ${f.doctor.user.lastName}` : null,
    })),
  );
});

feedbackRouter.patch("/:id", requireRole("ADMIN"), async (req, res) => {
  const data = z.object({ status: z.enum(["NEW", "REVIEWED"]), adminNote: z.string().trim().max(1000).optional() }).parse(req.body);
  res.json(await prisma.feedback.update({ where: { id: idParam(req) }, data }));
});
