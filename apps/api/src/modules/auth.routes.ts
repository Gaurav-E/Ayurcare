import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { isProd, isTest } from "../config.js";
import { prisma } from "../db.js";
import { badRequest, conflict, unauthorized } from "../lib/errors.js";
import { sendMail } from "../lib/mailer.js";
import { issueRefreshToken, revokeRefreshToken, rotateRefreshToken, sha256, signAccessToken } from "../lib/tokens.js";
import { authenticate, currentUser } from "../middleware/auth.js";
import { passwordSchema, phoneSchema, publicUser } from "./users.shared.js";

export const authRouter = Router();

const REFRESH_COOKIE = "ayurcare_rt";
const OTP_TTL_MS = 10 * 60_000;
const OTP_MAX_ATTEMPTS = 5;

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: isTest ? 10_000 : 20, standardHeaders: true, legacyHeaders: false });

const registerSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("PATIENT"),
    firstName: z.string().trim().min(1).max(50),
    lastName: z.string().trim().min(1).max(50),
    email: z.email().toLowerCase(),
    phone: phoneSchema,
    password: passwordSchema,
  }),
  z.object({
    role: z.literal("DOCTOR"),
    firstName: z.string().trim().min(1).max(50),
    lastName: z.string().trim().min(1).max(50),
    email: z.email().toLowerCase(),
    phone: phoneSchema,
    password: passwordSchema,
    specialization: z.string().trim().min(2).max(100),
    experienceYears: z.coerce.number().int().min(0).max(70),
    qualification: z.string().trim().max(120).optional(),
  }),
]);

async function startSession(res: Response, user: { id: number; role: "ADMIN" | "DOCTOR" | "PATIENT"; email: string }) {
  const { token, expiresAt } = await issueRefreshToken(user.id);
  setRefreshCookie(res, token, expiresAt);
  return signAccessToken({ sub: user.id, role: user.role, email: user.email });
}

function setRefreshCookie(res: Response, token: string, expires: Date) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/api/auth",
    expires,
  });
}

const loadUser = (id: number) =>
  prisma.user.findUniqueOrThrow({ where: { id }, include: { patient: true, doctor: true } });

authRouter.post("/register", limiter, async (req, res) => {
  const input = registerSchema.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: input.email } })) throw conflict("Email already exists");

  const base = {
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    phone: input.phone,
    passwordHash: await bcrypt.hash(input.password, 12),
    role: input.role,
  };
  const user = await prisma.user.create({
    data:
      input.role === "DOCTOR"
        ? {
            ...base,
            doctor: {
              create: {
                specialization: input.specialization,
                experienceYears: input.experienceYears,
                qualification: input.qualification,
              },
            },
          }
        : { ...base, patient: { create: {} } },
    include: { patient: true, doctor: true },
  });
  const accessToken = await startSession(res, user);
  res.status(201).json({ user: publicUser(user), accessToken });
});

authRouter.post("/login", limiter, async (req, res) => {
  const { email, password } = z.object({ email: z.email().toLowerCase(), password: z.string().min(1) }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { email }, include: { patient: true, doctor: true } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw unauthorized("Incorrect email or password");
  if (!user.isActive) throw unauthorized("This account has been deactivated");
  const accessToken = await startSession(res, user);
  res.json({ user: publicUser(user), accessToken });
});

authRouter.post("/refresh", async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw unauthorized();
  const rotated = await rotateRefreshToken(token);
  if (!rotated) {
    res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
    throw unauthorized("Session expired");
  }
  setRefreshCookie(res, rotated.token, rotated.expiresAt);
  const user = await loadUser(rotated.user.id);
  res.json({ user: publicUser(user), accessToken: signAccessToken({ sub: user.id, role: user.role, email: user.email }) });
});

authRouter.post("/logout", async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) await revokeRefreshToken(token);
  res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
  res.status(204).end();
});

authRouter.post("/forgot-password", limiter, async (req, res) => {
  const { email } = z.object({ email: z.email().toLowerCase() }).parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  // Same response either way so the endpoint can't be used to discover accounts.
  if (user?.isActive) {
    const otp = crypto.randomInt(100_000, 1_000_000).toString();
    await prisma.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await prisma.passwordReset.create({
      data: { userId: user.id, otpHash: sha256(otp), expiresAt: new Date(Date.now() + OTP_TTL_MS) },
    });
    await sendMail(
      user.email,
      "Your AyurCare password reset code",
      `Hi ${user.firstName},\n\nYour one-time code is ${otp}. It expires in 10 minutes.\n\nIf you didn't ask for this, you can ignore this email.`,
    );
  }
  res.json({ message: "If that email is registered, a reset code has been sent." });
});

authRouter.post("/reset-password", limiter, async (req, res) => {
  const { email, otp, newPassword } = z
    .object({ email: z.email().toLowerCase(), otp: z.string().regex(/^\d{6}$/), newPassword: passwordSchema })
    .parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  const reset = user
    ? await prisma.passwordReset.findFirst({
        where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
      })
    : null;
  if (!user || !reset || reset.attempts >= OTP_MAX_ATTEMPTS) throw badRequest("The code is invalid or has expired");

  const a = Buffer.from(sha256(otp));
  const b = Buffer.from(reset.otpHash);
  if (!crypto.timingSafeEqual(a, b)) {
    await prisma.passwordReset.update({ where: { id: reset.id }, data: { attempts: { increment: 1 } } });
    throw badRequest("The code is invalid or has expired");
  }
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } }),
    prisma.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  res.json({ message: "Password updated. Please sign in." });
});

authRouter.get("/me", authenticate, async (req, res) => {
  res.json({ user: publicUser(await loadUser(currentUser(req).sub)) });
});

const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(50).optional(),
  lastName: z.string().trim().min(1).max(50).optional(),
  phone: phoneSchema.optional(),
  patient: z
    .object({
      dateOfBirth: z.coerce.date().max(new Date()).nullable().optional(),
      gender: z.enum(["MALE", "FEMALE", "OTHER"]).nullable().optional(),
      heightCm: z.number().min(30).max(272).nullable().optional(),
      weightKg: z.number().min(2).max(400).nullable().optional(),
      bloodGroup: z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).nullable().optional(),
    })
    .optional(),
  doctor: z
    .object({
      specialization: z.string().trim().min(2).max(100).optional(),
      experienceYears: z.number().int().min(0).max(70).optional(),
      qualification: z.string().trim().max(120).nullable().optional(),
      bio: z.string().trim().max(2000).nullable().optional(),
      consultationFee: z.number().min(0).max(100_000).optional(),
    })
    .optional(),
});

authRouter.patch("/me", authenticate, async (req, res) => {
  const me = currentUser(req);
  const { patient, doctor, ...base } = profileSchema.parse(req.body);
  await prisma.user.update({
    where: { id: me.sub },
    data: {
      ...base,
      patient: patient && me.role === "PATIENT" ? { update: patient } : undefined,
      doctor: doctor && me.role === "DOCTOR" ? { update: doctor } : undefined,
    },
  });
  res.json({ user: publicUser(await loadUser(me.sub)) });
});

authRouter.post("/change-password", authenticate, async (req, res) => {
  const me = currentUser(req);
  const { currentPassword, newPassword } = z
    .object({ currentPassword: z.string().min(1), newPassword: passwordSchema })
    .parse(req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.sub } });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw badRequest("Current password is incorrect");
  await prisma.user.update({ where: { id: me.sub }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } });
  res.json({ message: "Password changed" });
});

export { REFRESH_COOKIE };
