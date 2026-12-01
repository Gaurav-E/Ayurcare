import type { Request } from "express";
import { prisma } from "../db.js";
import { forbidden } from "./errors.js";
import { currentUser } from "../middleware/auth.js";

export async function patientIdOf(req: Request): Promise<number> {
  const me = currentUser(req);
  const p = await prisma.patient.findUnique({ where: { userId: me.sub }, select: { id: true } });
  if (!p) throw forbidden("Only patients can do this");
  return p.id;
}

export async function doctorIdOf(req: Request): Promise<number> {
  const me = currentUser(req);
  const d = await prisma.doctor.findUnique({ where: { userId: me.sub }, select: { id: true } });
  if (!d) throw forbidden("Only doctors can do this");
  return d.id;
}

/** Doctors may only see patients they have (had) an appointment with. */
export async function assertDoctorTreatsPatient(doctorId: number, patientId: number) {
  const link = await prisma.appointment.findFirst({ where: { doctorId, patientId }, select: { id: true } });
  if (!link) throw forbidden("This patient has no appointment with you");
}
