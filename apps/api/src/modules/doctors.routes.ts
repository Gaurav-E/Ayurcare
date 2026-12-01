import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { doctorIdOf, assertDoctorTreatsPatient } from "../lib/context.js";
import { badRequest, conflict, notFound } from "../lib/errors.js";
import { idParam } from "../lib/http.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { publicDoctor } from "./users.shared.js";
import { serializeAssessment } from "./assessments.routes.js";

export const doctorsRouter = Router();

const doctorCard = async (ids: number[]) => {
  const ratings = await prisma.feedback.groupBy({
    by: ["doctorId"],
    where: { doctorId: { in: ids } },
    _avg: { rating: true },
    _count: { _all: true },
  });
  return new Map(ratings.map((r) => [r.doctorId, { rating: r._avg.rating ? Math.round(r._avg.rating * 10) / 10 : null, reviews: r._count._all }]));
};

doctorsRouter.get("/", async (req, res) => {
  const { search, specialization } = z
    .object({ search: z.string().trim().optional(), specialization: z.string().trim().optional() })
    .parse(req.query);
  const doctors = await prisma.doctor.findMany({
    where: {
      isVerified: true,
      user: { isActive: true },
      specialization: specialization ? { contains: specialization, mode: "insensitive" } : undefined,
      OR: search
        ? [
            { user: { firstName: { contains: search, mode: "insensitive" } } },
            { user: { lastName: { contains: search, mode: "insensitive" } } },
            { specialization: { contains: search, mode: "insensitive" } },
          ]
        : undefined,
    },
    include: { user: { select: { firstName: true, lastName: true } } },
    orderBy: { experienceYears: "desc" },
  });
  const ratings = await doctorCard(doctors.map((d) => d.id));
  res.json(
    doctors.map((d) => ({
      ...publicDoctor(d),
      name: `Dr. ${d.user.firstName} ${d.user.lastName}`,
      ...(ratings.get(d.id) ?? { rating: null, reviews: 0 }),
    })),
  );
});

/* ---------- doctor's own workspace (must be before /:id) ---------- */

const slotBatchSchema = z
  .object({
    date: z.iso.date(),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    durationMinutes: z.number().int().min(10).max(240).default(30),
    /** Minutes offset from UTC of the doctor's browser (e.g. IST = -330, as returned by getTimezoneOffset). */
    tzOffsetMinutes: z.number().int().min(-840).max(840).default(0),
  })
  .refine((v) => v.startTime < v.endTime, { message: "End time must be after start time", path: ["endTime"] });

doctorsRouter.get("/me/slots", authenticate, requireRole("DOCTOR"), async (req, res) => {
  const doctorId = await doctorIdOf(req);
  const slots = await prisma.availabilitySlot.findMany({
    where: { doctorId, startsAt: { gte: new Date(Date.now() - 86_400_000) } },
    include: { appointment: { select: { id: true, status: true } } },
    orderBy: { startsAt: "asc" },
  });
  res.json(slots.map((s) => ({ id: s.id, startsAt: s.startsAt, endsAt: s.endsAt, booked: !!s.appointment })));
});

doctorsRouter.post("/me/slots", authenticate, requireRole("DOCTOR"), async (req, res) => {
  const doctorId = await doctorIdOf(req);
  const input = slotBatchSchema.parse(req.body);
  const toUtc = (time: string) => {
    const local = new Date(`${input.date}T${time}:00.000Z`);
    return new Date(local.getTime() + input.tzOffsetMinutes * 60_000);
  };
  const start = toUtc(input.startTime);
  const end = toUtc(input.endTime);
  if (start < new Date()) throw badRequest("Slots must be in the future");

  const data: { doctorId: number; startsAt: Date; endsAt: Date }[] = [];
  for (let t = start.getTime(); t + input.durationMinutes * 60_000 <= end.getTime(); t += input.durationMinutes * 60_000) {
    data.push({ doctorId, startsAt: new Date(t), endsAt: new Date(t + input.durationMinutes * 60_000) });
  }
  if (!data.length) throw badRequest("The time range is shorter than one slot");
  const result = await prisma.availabilitySlot.createMany({ data, skipDuplicates: true });
  res.status(201).json({ created: result.count });
});

doctorsRouter.delete("/me/slots/:id", authenticate, requireRole("DOCTOR"), async (req, res) => {
  const doctorId = await doctorIdOf(req);
  const slot = await prisma.availabilitySlot.findFirst({
    where: { id: idParam(req), doctorId },
    include: { appointment: true },
  });
  if (!slot) throw notFound("Slot");
  if (slot.appointment) throw conflict("This slot is booked. Cancel the appointment first.");
  await prisma.availabilitySlot.delete({ where: { id: slot.id } });
  res.status(204).end();
});

doctorsRouter.get("/me/patients", authenticate, requireRole("DOCTOR"), async (req, res) => {
  const doctorId = await doctorIdOf(req);
  const patients = await prisma.patient.findMany({
    where: { appointments: { some: { doctorId } } },
    include: {
      user: { select: { firstName: true, lastName: true, email: true, phone: true } },
      assessments: { orderBy: { createdAt: "desc" }, take: 1 },
      _count: { select: { appointments: { where: { doctorId } } } },
    },
  });
  res.json(
    patients.map((p) => ({
      id: p.id,
      name: `${p.user.firstName} ${p.user.lastName}`,
      email: p.user.email,
      phone: p.user.phone,
      gender: p.gender,
      latestPrakriti: p.assessments[0]?.prakriti ?? null,
      appointments: p._count.appointments,
    })),
  );
});

/** FR10: doctor views a patient's profile, dosha reports and history. */
doctorsRouter.get("/me/patients/:id", authenticate, requireRole("DOCTOR"), async (req, res) => {
  const doctorId = await doctorIdOf(req);
  const patientId = idParam(req);
  await assertDoctorTreatsPatient(doctorId, patientId);
  const p = await prisma.patient.findUniqueOrThrow({
    where: { id: patientId },
    include: {
      user: { select: { firstName: true, lastName: true, email: true, phone: true } },
      assessments: { orderBy: { createdAt: "desc" } },
      reports: { orderBy: { reportDate: "desc" }, include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } } },
      appointments: { where: { doctorId }, orderBy: { scheduledAt: "desc" } },
    },
  });
  res.json({
    id: p.id,
    name: `${p.user.firstName} ${p.user.lastName}`,
    email: p.user.email,
    phone: p.user.phone,
    dateOfBirth: p.dateOfBirth,
    gender: p.gender,
    heightCm: p.heightCm && Number(p.heightCm),
    weightKg: p.weightKg && Number(p.weightKg),
    bloodGroup: p.bloodGroup,
    assessments: p.assessments.map(serializeAssessment),
    reports: p.reports.map((r) => ({
      id: r.id,
      reportDate: r.reportDate,
      diagnosis: r.diagnosis,
      prescription: r.prescription,
      fileName: r.fileName,
      doctorName: `Dr. ${r.doctor.user.firstName} ${r.doctor.user.lastName}`,
    })),
    appointments: p.appointments,
  });
});

/* ---------- public doctor profile ---------- */

doctorsRouter.get("/:id", async (req, res) => {
  const d = await prisma.doctor.findFirst({
    where: { id: idParam(req), isVerified: true, user: { isActive: true } },
    include: { user: { select: { firstName: true, lastName: true } } },
  });
  if (!d) throw notFound("Doctor");
  const [ratings, reviews, slots] = await Promise.all([
    doctorCard([d.id]),
    prisma.feedback.findMany({
      where: { doctorId: d.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { patient: { include: { user: { select: { firstName: true } } } } },
    }),
    prisma.availabilitySlot.findMany({
      where: { doctorId: d.id, startsAt: { gt: new Date() }, appointment: null },
      orderBy: { startsAt: "asc" },
      take: 60,
    }),
  ]);
  res.json({
    ...publicDoctor(d),
    name: `Dr. ${d.user.firstName} ${d.user.lastName}`,
    ...(ratings.get(d.id) ?? { rating: null, reviews: 0 }),
    recentReviews: reviews.map((r) => ({ rating: r.rating, comment: r.comment, by: r.patient.user.firstName, createdAt: r.createdAt })),
    availableSlots: slots.map((s) => ({ id: s.id, startsAt: s.startsAt, endsAt: s.endsAt })),
  });
});
