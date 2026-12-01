import { Router } from "express";
import type { Dosha, PrakritiAssessment } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { patientIdOf } from "../lib/context.js";
import { notFound } from "../lib/errors.js";
import { idParam } from "../lib/http.js";
import { ml } from "../lib/ml.js";
import { authenticate, currentUser, requireRole } from "../middleware/auth.js";
import { doshaProfile } from "../lib/ayurveda.js";

export const assessmentsRouter = Router();

let questionnaireCache: { at: number; data: unknown } | null = null;

export const serializeAssessment = (a: PrakritiAssessment) => ({
  id: a.id,
  prakriti: a.prakriti,
  dominantDosha: a.dominantDosha,
  confidence: a.confidence,
  percentages: { Vata: a.vataPct, Pitta: a.pittaPct, Kapha: a.kaphaPct },
  probabilities: a.probabilities,
  answers: a.answers,
  modelVersion: a.modelVersion,
  createdAt: a.createdAt,
});

assessmentsRouter.get("/questionnaire", async (_req, res) => {
  if (!questionnaireCache || Date.now() - questionnaireCache.at > 10 * 60_000) {
    questionnaireCache = { at: Date.now(), data: await ml.questionnaire() };
  }
  res.json(questionnaireCache.data);
});

assessmentsRouter.get("/model", async (_req, res) => {
  res.json(await ml.modelInfo());
});

assessmentsRouter.use(authenticate);

/** FR8 + FR9: patient submits the questionnaire, the ML service predicts, result is stored. */
assessmentsRouter.post("/", requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const { answers } = z.object({ answers: z.record(z.string(), z.string()) }).parse(req.body);
  const p = await ml.predict(answers);
  const saved = await prisma.prakritiAssessment.create({
    data: {
      patientId,
      answers,
      prakriti: p.prakriti,
      dominantDosha: p.dominant_dosha.toUpperCase() as Dosha,
      confidence: p.confidence,
      vataPct: p.percentages.Vata,
      pittaPct: p.percentages.Pitta,
      kaphaPct: p.percentages.Kapha,
      probabilities: p.probabilities,
      modelVersion: p.model_version,
    },
  });
  res.status(201).json({
    ...serializeAssessment(saved),
    traitDistribution: p.trait_distribution,
    profile: doshaProfile(saved.dominantDosha),
  });
});

assessmentsRouter.get("/", requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const items = await prisma.prakritiAssessment.findMany({ where: { patientId }, orderBy: { createdAt: "desc" } });
  res.json(items.map(serializeAssessment));
});

assessmentsRouter.get("/latest", requireRole("PATIENT"), async (req, res) => {
  const patientId = await patientIdOf(req);
  const a = await prisma.prakritiAssessment.findFirst({ where: { patientId }, orderBy: { createdAt: "desc" } });
  res.json(a ? { ...serializeAssessment(a), profile: doshaProfile(a.dominantDosha) } : null);
});

assessmentsRouter.get("/:id", async (req, res) => {
  const me = currentUser(req);
  const a = await prisma.prakritiAssessment.findUnique({
    where: { id: idParam(req) },
    include: { patient: { select: { userId: true, appointments: { select: { doctor: { select: { userId: true } } } } } } },
  });
  const allowed =
    a &&
    (me.role === "ADMIN" ||
      a.patient.userId === me.sub ||
      (me.role === "DOCTOR" && a.patient.appointments.some((ap) => ap.doctor.userId === me.sub)));
  if (!a || !allowed) throw notFound("Assessment");
  res.json({ ...serializeAssessment(a), profile: doshaProfile(a.dominantDosha) });
});
