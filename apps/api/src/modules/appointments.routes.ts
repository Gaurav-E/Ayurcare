import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { doctorIdOf, patientIdOf } from "../lib/context.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { idParam } from "../lib/http.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";

export const appointmentsRouter = Router();
appointmentsRouter.use(authenticate);

const include = {
  patient: { include: { user: { select: { firstName: true, lastName: true, email: true, phone: true } } } },
  doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
  reports: { select: { id: true, diagnosis: true, reportDate: true, fileName: true } },
} satisfies Prisma.AppointmentInclude;

type Full = Prisma.AppointmentGetPayload<{ include: typeof include }>;

const serialize = (a: Full) => ({
  id: a.id,
  scheduledAt: a.scheduledAt,
  status: a.status,
  reason: a.reason,
  consultationNotes: a.consultationNotes,
  createdAt: a.createdAt,
  patient: { id: a.patient.id, name: `${a.patient.user.firstName} ${a.patient.user.lastName}`, email: a.patient.user.email, phone: a.patient.user.phone },
  doctor: { id: a.doctor.id, name: `Dr. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`, specialization: a.doctor.specialization },
  reports: a.reports,
});

/** Lock a free future slot for booking, inside a transaction. */
async function claimSlot(tx: Prisma.TransactionClient, slotId: number) {
  const slot = await tx.availabilitySlot.findUnique({
    where: { id: slotId },
    include: { appointment: true, doctor: { include: { user: true } } },
  });
  if (!slot || !slot.doctor.isVerified || !slot.doctor.user.isActive) throw notFound("Slot");
  if (slot.startsAt <= new Date()) throw badRequest("That slot is in the past");
  if (slot.appointment) throw conflict("That slot was just booked by someone else");
  return slot;
}

/** Load an appointment the current user takes part in (or any, for admins). */
async function loadOwned(req: Parameters<typeof currentUser>[0], id: number) {
  const me = currentUser(req);
  const a = await prisma.appointment.findUnique({ where: { id }, include });
  if (!a) throw notFound("Appointment");
  if (me.role === "ADMIN") return a;
  if (me.role === "PATIENT" && a.patient.userId === me.sub) return a;
  if (me.role === "DOCTOR" && a.doctor.userId === me.sub) return a;
  throw notFound("Appointment");
}

appointmentsRouter.get("/", async (req, res) => {
  const me = currentUser(req);
  const { status, scope } = z
    .object({
      status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(),
      scope: z.enum(["upcoming", "past", "all"]).default("all"),
    })
    .parse(req.query);
  const where: Prisma.AppointmentWhereInput = { status };
  if (me.role === "PATIENT") where.patientId = await patientIdOf(req);
  if (me.role === "DOCTOR") where.doctorId = await doctorIdOf(req);
  if (scope === "upcoming") where.scheduledAt = { gte: new Date() };
  if (scope === "past") where.scheduledAt = { lt: new Date() };
  const items = await prisma.appointment.findMany({
    where,
    include,
    orderBy: { scheduledAt: scope === "past" ? "desc" : "asc" },
    take: 200,
  });
  res.json(items.map(serialize));
});

appointmentsRouter.get("/:id", async (req, res) => {
  res.json(serialize(await loadOwned(req, idParam(req))));
});

appointmentsRouter.post("/", requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const { slotId, reason } = z
    .object({ slotId: z.number().int().positive(), reason: z.string().trim().max(255).optional() })
    .parse(req.body);
  const created = await prisma.$transaction(async (tx) => {
    const slot = await claimSlot(tx, slotId);
    return tx.appointment.create({
      data: { patientId, doctorId: slot.doctorId, slotId: slot.id, scheduledAt: slot.startsAt, reason },
      include,
    });
  });
  res.status(201).json(serialize(created));
});

appointmentsRouter.patch("/:id/reschedule", requireRole("PATIENT"), async (req, res) => {
  const appt = await loadOwned(req, idParam(req));
  if (appt.status !== "SCHEDULED") throw badRequest("Only scheduled appointments can be rescheduled");
  const { slotId } = z.object({ slotId: z.number().int().positive() }).parse(req.body);
  const updated = await prisma.$transaction(async (tx) => {
    const slot = await claimSlot(tx, slotId);
    if (slot.doctorId !== appt.doctorId) throw badRequest("Pick a slot with the same doctor");
    return tx.appointment.update({
      where: { id: appt.id },
      data: { slotId: slot.id, scheduledAt: slot.startsAt },
      include,
    });
  });
  res.json(serialize(updated));
});

appointmentsRouter.patch("/:id/cancel", requireRole("PATIENT", "DOCTOR", "ADMIN"), async (req, res) => {
  const appt = await loadOwned(req, idParam(req));
  if (appt.status !== "SCHEDULED") throw badRequest("This appointment is not active");
  // Releasing slotId frees the slot for others.
  const updated = await prisma.appointment.update({
    where: { id: appt.id },
    data: { status: "CANCELLED", slotId: null },
    include,
  });
  res.json(serialize(updated));
});

/** FR12: doctor writes consultation notes and marks the status. */
appointmentsRouter.patch("/:id/consultation", requireRole("DOCTOR"), async (req, res) => {
  const appt = await loadOwned(req, idParam(req));
  const { consultationNotes, status } = z
    .object({
      consultationNotes: z.string().trim().max(5000).optional(),
      status: z.enum(["SCHEDULED", "COMPLETED"]).optional(),
    })
    .parse(req.body);
  if (appt.status === "CANCELLED") throw forbidden("This appointment was cancelled");
  const updated = await prisma.appointment.update({
    where: { id: appt.id },
    data: { consultationNotes, status },
    include,
  });
  res.json(serialize(updated));
});
