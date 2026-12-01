import type { Doctor, Patient, User } from "@prisma/client";
import { z } from "zod";
import { money } from "../lib/http.js";

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(100)
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/[0-9]/, "Password must contain a number");

export const phoneSchema = z.string().regex(/^\+?[0-9 -]{10,15}$/, "Enter a valid phone number");

type FullUser = User & { patient?: Patient | null; doctor?: Doctor | null };

export function publicUser(u: FullUser) {
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt,
    patient: u.patient
      ? {
          id: u.patient.id,
          dateOfBirth: u.patient.dateOfBirth,
          gender: u.patient.gender,
          heightCm: u.patient.heightCm === null ? null : money(u.patient.heightCm),
          weightKg: u.patient.weightKg === null ? null : money(u.patient.weightKg),
          bloodGroup: u.patient.bloodGroup,
        }
      : undefined,
    doctor: u.doctor ? publicDoctor(u.doctor) : undefined,
  };
}

export function publicDoctor(d: Doctor) {
  return {
    id: d.id,
    specialization: d.specialization,
    experienceYears: d.experienceYears,
    qualification: d.qualification,
    bio: d.bio,
    consultationFee: money(d.consultationFee),
    isVerified: d.isVerified,
  };
}
