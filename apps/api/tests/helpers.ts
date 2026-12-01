import bcrypt from "bcryptjs";
import request from "supertest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";

export const app = createApp();
export const api = () => request(app);

export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

let counter = 0;
const PASSWORD = "Passw0rd!";

export async function makeUser(role: "ADMIN" | "DOCTOR" | "PATIENT", opts: { verified?: boolean } = {}) {
  counter += 1;
  const email = `${role.toLowerCase()}${counter}@test.dev`;
  const user = await prisma.user.create({
    data: {
      firstName: role[0] + role.slice(1).toLowerCase(),
      lastName: `Test${counter}`,
      email,
      phone: "9876543210",
      role,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      patient: role === "PATIENT" ? { create: {} } : undefined,
      doctor: role === "DOCTOR" ? { create: { specialization: "General", experienceYears: 5, isVerified: opts.verified ?? true } } : undefined,
    },
    include: { patient: true, doctor: true },
  });
  const res = await api().post("/api/auth/login").send({ email, password: PASSWORD });
  return { user, token: res.body.accessToken as string, auth: { Authorization: `Bearer ${res.body.accessToken}` } };
}

export async function makeSlot(doctorId: number, hoursFromNow = 24) {
  const startsAt = new Date(Date.now() + hoursFromNow * 3_600_000);
  return prisma.availabilitySlot.create({ data: { doctorId, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000) } });
}
