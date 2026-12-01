import { Router } from "express";
import type { Dosha, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { DOSHA_PROFILES, doshaProfile } from "../lib/ayurveda.js";
import { assertDoctorTreatsPatient, doctorIdOf, patientIdOf } from "../lib/context.js";
import { notFound } from "../lib/errors.js";
import { idParam, money } from "../lib/http.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";

export const lifestyleRouter = Router();

const doshaEnum = z.enum(["VATA", "PITTA", "KAPHA"]);
const typeEnum = z.enum(["DIET", "YOGA", "LIFESTYLE", "REMEDY"]);

/** General per-dosha guidance, public. */
lifestyleRouter.get("/doshas", (_req, res) => {
  res.json(Object.values(DOSHA_PROFILES));
});

lifestyleRouter.get("/content", async (req, res) => {
  const { type, dosha, q } = z
    .object({ type: typeEnum.optional(), dosha: doshaEnum.optional(), q: z.string().trim().optional() })
    .parse(req.query);
  const items = await prisma.lifestyleContent.findMany({
    where: {
      isPublished: true,
      type,
      ...(dosha ? { OR: [{ dosha }, { dosha: null }] } : {}),
      ...(q ? { AND: [{ OR: [{ title: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }] }] } : {}),
    },
    orderBy: [{ type: "asc" }, { title: "asc" }],
  });
  res.json(items);
});

/** FR17: search remedies (content + matching products) for an ailment. */
lifestyleRouter.get("/remedies", async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(2).max(60) }).parse(req.query);
  const term = q.toLowerCase();
  const [remedies, products] = await Promise.all([
    prisma.lifestyleContent.findMany({
      where: {
        type: "REMEDY",
        isPublished: true,
        OR: [
          { ailments: { has: term } },
          { title: { contains: q, mode: "insensitive" } },
          { body: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 30,
    }),
    prisma.product.findMany({
      where: {
        isActive: true,
        OR: [{ ailments: { has: term } }, { name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }],
      },
      take: 12,
      include: { category: true },
    }),
  ]);
  res.json({
    remedies,
    products: products.map((p) => ({ id: p.id, name: p.name, price: money(p.price), imageUrl: p.imageUrl, category: p.category.name, stock: p.stock })),
  });
});

/* ---------- admin content management (FR18) ---------- */

const contentSchema = z.object({
  type: typeEnum,
  dosha: doshaEnum.nullable().optional(),
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(3).max(10_000),
  ailments: z.array(z.string().trim().toLowerCase().min(2).max(40)).max(20).default([]),
  isPublished: z.boolean().default(true),
});

lifestyleRouter.get("/admin/content", authenticate, requireRole("ADMIN"), async (_req, res) => {
  res.json(await prisma.lifestyleContent.findMany({ orderBy: { updatedAt: "desc" } }));
});

lifestyleRouter.post("/content", authenticate, requireRole("ADMIN"), async (req, res) => {
  const data = contentSchema.parse(req.body);
  res.status(201).json(await prisma.lifestyleContent.create({ data: { ...data, createdById: currentUser(req).sub } }));
});

lifestyleRouter.put("/content/:id", authenticate, requireRole("ADMIN"), async (req, res) => {
  const data = contentSchema.partial().parse(req.body);
  res.json(await prisma.lifestyleContent.update({ where: { id: idParam(req) }, data }));
});

lifestyleRouter.delete("/content/:id", authenticate, requireRole("ADMIN"), async (req, res) => {
  await prisma.lifestyleContent.delete({ where: { id: idParam(req) } });
  res.status(204).end();
});

/* ---------- personal plans (FR15, FR16) ---------- */

/** FR15: automatic plan from the patient's latest assessment. */
lifestyleRouter.get("/plan", authenticate, requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const latest = await prisma.prakritiAssessment.findFirst({ where: { patientId }, orderBy: { createdAt: "desc" } });
  if (!latest) return res.json({ assessment: null, plan: null, content: [] });
  const content = await prisma.lifestyleContent.findMany({
    where: { isPublished: true, OR: [{ dosha: latest.dominantDosha }, { dosha: null }], type: { not: "REMEDY" } },
    orderBy: { type: "asc" },
  });
  res.json({
    assessment: { id: latest.id, prakriti: latest.prakriti, dominantDosha: latest.dominantDosha, createdAt: latest.createdAt },
    plan: doshaProfile(latest.dominantDosha),
    content,
  });
});

const mealsSchema = z.object({
  breakfast: z.array(z.string().trim().min(1).max(200)).max(10),
  lunch: z.array(z.string().trim().min(1).max(200)).max(10),
  dinner: z.array(z.string().trim().min(1).max(200)).max(10),
  snacks: z.array(z.string().trim().min(1).max(200)).max(10),
});
const planSchema = z.object({
  title: z.string().trim().min(2).max(120),
  dosha: doshaEnum,
  meals: mealsSchema,
  yoga: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  lifestyle: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  remedies: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  notes: z.string().trim().max(2000).nullable().optional(),
});

const planInclude = { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } } satisfies Prisma.DietPlanInclude;
type PlanRow = Prisma.DietPlanGetPayload<{ include: typeof planInclude }>;
const serializePlan = (p: PlanRow) => ({
  ...p,
  doctor: undefined,
  prescribedBy: p.doctor ? `Dr. ${p.doctor.user.firstName} ${p.doctor.user.lastName}` : null,
});

lifestyleRouter.get("/diet-plans", authenticate, requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const plans = await prisma.dietPlan.findMany({ where: { patientId }, include: planInclude, orderBy: { updatedAt: "desc" } });
  res.json(plans.map(serializePlan));
});

/** Patient: create a custom plan (optionally pre-filled from a dosha). Doctor: prescribe a plan to a patient. */
lifestyleRouter.post("/diet-plans", authenticate, requireRole("PATIENT", "DOCTOR"), async (req, res) => {
  const me = currentUser(req);
  const { fromDosha, patientId: targetPatient, ...rest } = z
    .object({ fromDosha: doshaEnum.optional(), patientId: z.number().int().positive().optional() })
    .passthrough()
    .parse(req.body);

  let data: z.infer<typeof planSchema>;
  if (fromDosha) {
    const p = DOSHA_PROFILES[fromDosha as Dosha];
    data = { title: `My ${p.name} plan`, dosha: fromDosha, meals: p.meals, yoga: p.yoga, lifestyle: p.lifestyle, remedies: p.remedies, notes: null };
  } else {
    data = planSchema.parse(rest);
  }

  if (me.role === "DOCTOR") {
    const doctorId = await doctorIdOf(req);
    const patientId = z.number().int().positive().parse(targetPatient);
    await assertDoctorTreatsPatient(doctorId, patientId);
    const plan = await prisma.dietPlan.create({ data: { ...data, patientId, doctorId }, include: planInclude });
    return res.status(201).json(serializePlan(plan));
  }
  const patientId = await patientIdOf(req);
  const plan = await prisma.dietPlan.create({ data: { ...data, patientId, isCustom: true }, include: planInclude });
  res.status(201).json(serializePlan(plan));
});

lifestyleRouter.put("/diet-plans/:id", authenticate, requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const existing = await prisma.dietPlan.findFirst({ where: { id: idParam(req), patientId } });
  if (!existing) throw notFound("Diet plan");
  const data = planSchema.partial().parse(req.body);
  const plan = await prisma.dietPlan.update({ where: { id: existing.id }, data: { ...data, isCustom: true }, include: planInclude });
  res.json(serializePlan(plan));
});

lifestyleRouter.delete("/diet-plans/:id", authenticate, requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const { count } = await prisma.dietPlan.deleteMany({ where: { id: idParam(req), patientId } });
  if (!count) throw notFound("Diet plan");
  res.status(204).end();
});
