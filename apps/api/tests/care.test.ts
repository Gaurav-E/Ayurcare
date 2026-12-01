import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../src/db.js";
import { api, makeSlot, makeUser, resetDb } from "./helpers.js";

vi.mock("../src/lib/ml.js", () => ({
  ml: {
    questionnaire: async () => ({ version: "test", questions: [] }),
    modelInfo: async () => ({ model_version: "test" }),
    predict: async () => ({
      prakriti: "Vata-Pitta",
      dominant_dosha: "Vata",
      confidence: 0.62,
      probabilities: { "Vata-Pitta": 0.62, Vata: 0.3, Pitta: 0.08 },
      percentages: { Vata: 44.1, Pitta: 40.2, Kapha: 15.7 },
      trait_distribution: { Vata: 47.1, Pitta: 41.2, Kapha: 11.8 },
      model_version: "test",
    }),
  },
}));

beforeEach(resetDb);

describe("appointments", () => {
  it("lets a patient book, reschedule and cancel; slots free up (TC11, FR11)", async () => {
    const doc = await makeUser("DOCTOR");
    const pat = await makeUser("PATIENT");
    const s1 = await makeSlot(doc.user.doctor!.id, 24);
    const s2 = await makeSlot(doc.user.doctor!.id, 48);

    const booked = await api().post("/api/appointments").set(pat.auth).send({ slotId: s1.id, reason: "Acidity" });
    expect(booked.status).toBe(201);
    expect(booked.body.status).toBe("SCHEDULED");

    // Someone else can't take the same slot.
    const other = await makeUser("PATIENT");
    expect((await api().post("/api/appointments").set(other.auth).send({ slotId: s1.id })).status).toBe(409);

    const moved = await api().patch(`/api/appointments/${booked.body.id}/reschedule`).set(pat.auth).send({ slotId: s2.id });
    expect(moved.status).toBe(200);
    // s1 is free again
    expect((await api().post("/api/appointments").set(other.auth).send({ slotId: s1.id })).status).toBe(201);

    const cancelled = await api().patch(`/api/appointments/${booked.body.id}/cancel`).set(pat.auth);
    expect(cancelled.body.status).toBe("CANCELLED");
    expect(await prisma.appointment.count({ where: { slotId: s2.id } })).toBe(0);
  });

  it("hides other people's appointments", async () => {
    const doc = await makeUser("DOCTOR");
    const pat = await makeUser("PATIENT");
    const slot = await makeSlot(doc.user.doctor!.id);
    const appt = await api().post("/api/appointments").set(pat.auth).send({ slotId: slot.id });
    const stranger = await makeUser("PATIENT");
    expect((await api().get(`/api/appointments/${appt.body.id}`).set(stranger.auth)).status).toBe(404);
  });

  it("doctor generates slots, writes notes, uploads a report; patient sees it (FR6, FR12-14)", async () => {
    const doc = await makeUser("DOCTOR");
    const pat = await makeUser("PATIENT");
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const gen = await api().post("/api/doctors/me/slots").set(doc.auth).send({ date: tomorrow, startTime: "10:00", endTime: "12:00", durationMinutes: 30 });
    expect(gen.body.created).toBe(4);

    const profile = await api().get(`/api/doctors/${doc.user.doctor!.id}`);
    expect(profile.body.availableSlots).toHaveLength(4);

    const appt = await api().post("/api/appointments").set(pat.auth).send({ slotId: profile.body.availableSlots[0].id });
    const notes = await api()
      .patch(`/api/appointments/${appt.body.id}/consultation`)
      .set(doc.auth)
      .send({ consultationNotes: "Pitta aggravation", status: "COMPLETED" });
    expect(notes.body.status).toBe("COMPLETED");

    const report = await api()
      .post("/api/reports")
      .set(doc.auth)
      .field("patientId", String(pat.user.patient!.id))
      .field("appointmentId", String(appt.body.id))
      .field("diagnosis", "Hair loss due to stress")
      .field("prescription", "Bhringraj oil twice a week")
      .attach("file", Buffer.from("%PDF-1.4 test"), { filename: "rx.pdf", contentType: "application/pdf" });
    expect(report.status).toBe(201);

    const mine = await api().get("/api/reports").set(pat.auth);
    expect(mine.body).toHaveLength(1);
    const file = await api().get(`/api/reports/${report.body.id}/file`).set(pat.auth);
    expect(file.status).toBe(200);

    // A doctor who never saw the patient can't write a report.
    const otherDoc = await makeUser("DOCTOR");
    const denied = await api().post("/api/reports").set(otherDoc.auth).send({ patientId: pat.user.patient!.id, diagnosis: "x x", prescription: "y y" });
    expect(denied.status).toBe(403);
  });

  it("only lists verified doctors", async () => {
    await makeUser("DOCTOR", { verified: false });
    await makeUser("DOCTOR");
    const res = await api().get("/api/doctors");
    expect(res.body).toHaveLength(1);
  });
});

describe("dosha assessment & lifestyle", () => {
  it("stores a prediction and builds a plan (FR8, FR9, FR15)", async () => {
    const pat = await makeUser("PATIENT");
    const res = await api().post("/api/assessments").set(pat.auth).send({ answers: { height: "Short" } });
    expect(res.status).toBe(201);
    expect(res.body.prakriti).toBe("Vata-Pitta");
    expect(res.body.dominantDosha).toBe("VATA");
    expect(res.body.profile.name).toBe("Vata");

    const plan = await api().get("/api/lifestyle/plan").set(pat.auth);
    expect(plan.body.plan.dosha).toBe("VATA");

    const custom = await api().post("/api/lifestyle/diet-plans").set(pat.auth).send({ fromDosha: "VATA" });
    expect(custom.status).toBe(201);
    const edited = await api().put(`/api/lifestyle/diet-plans/${custom.body.id}`).set(pat.auth).send({ title: "Winter plan" });
    expect(edited.body.title).toBe("Winter plan");
  });

  it("lets a treating doctor see the patient's dosha report (FR10)", async () => {
    const doc = await makeUser("DOCTOR");
    const pat = await makeUser("PATIENT");
    await api().post("/api/assessments").set(pat.auth).send({ answers: {} });
    expect((await api().get(`/api/doctors/me/patients/${pat.user.patient!.id}`).set(doc.auth)).status).toBe(403);

    const slot = await makeSlot(doc.user.doctor!.id);
    await api().post("/api/appointments").set(pat.auth).send({ slotId: slot.id });
    const view = await api().get(`/api/doctors/me/patients/${pat.user.patient!.id}`).set(doc.auth);
    expect(view.status).toBe(200);
    expect(view.body.assessments[0].prakriti).toBe("Vata-Pitta");
  });

  it("searches remedies (FR17) and admin manages content (FR18)", async () => {
    const admin = await makeUser("ADMIN");
    const created = await api()
      .post("/api/lifestyle/content")
      .set(admin.auth)
      .send({ type: "REMEDY", dosha: "PITTA", title: "Fennel water", body: "Sip after meals", ailments: ["Acidity"] });
    expect(created.status).toBe(201);
    const found = await api().get("/api/lifestyle/remedies?q=acidity");
    expect(found.body.remedies).toHaveLength(1);
  });
});
