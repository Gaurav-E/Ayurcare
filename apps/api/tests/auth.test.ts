import { beforeEach, describe, expect, it } from "vitest";
import { outbox } from "../src/lib/mailer.js";
import { api, makeUser, resetDb } from "./helpers.js";

beforeEach(resetDb);

const newPatient = { role: "PATIENT", firstName: "Ayush", lastName: "Patel", email: "ayush@gmail.com", phone: "9876767727", password: "Ayush@123" };

describe("auth", () => {
  it("registers a patient and returns a token + refresh cookie (TC1)", async () => {
    const res = await api().post("/api/auth/register").send(newPatient);
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("PATIENT");
    expect(res.body.user.patient).toBeTruthy();
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toBeTypeOf("string");
    expect(res.headers["set-cookie"]?.[0]).toMatch(/ayurcare_rt=.*HttpOnly/);
  });

  it("rejects a duplicate email (TC2)", async () => {
    await api().post("/api/auth/register").send(newPatient);
    const res = await api().post("/api/auth/register").send(newPatient);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Email already exists");
  });

  it("does not allow self-registration as admin", async () => {
    const res = await api().post("/api/auth/register").send({ ...newPatient, role: "ADMIN" });
    expect(res.status).toBe(400);
  });

  it("registers a doctor as unverified", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ ...newPatient, role: "DOCTOR", email: "doc@test.dev", specialization: "Panchakarma", experienceYears: 4 });
    expect(res.status).toBe(201);
    expect(res.body.user.doctor.isVerified).toBe(false);
  });

  it("logs in, refreshes with rotation, and detects refresh-token reuse", async () => {
    await api().post("/api/auth/register").send(newPatient);
    const login = await api().post("/api/auth/login").send({ email: newPatient.email, password: newPatient.password });
    expect(login.status).toBe(200);
    const cookie = login.headers["set-cookie"][0].split(";")[0];

    const r1 = await api().post("/api/auth/refresh").set("Cookie", cookie);
    expect(r1.status).toBe(200);
    const cookie2 = r1.headers["set-cookie"][0].split(";")[0];

    // Re-using the old token revokes everything, including the new one.
    expect((await api().post("/api/auth/refresh").set("Cookie", cookie)).status).toBe(401);
    expect((await api().post("/api/auth/refresh").set("Cookie", cookie2)).status).toBe(401);
  });

  it("rejects a wrong password", async () => {
    await api().post("/api/auth/register").send(newPatient);
    const res = await api().post("/api/auth/login").send({ email: newPatient.email, password: "nope12345" });
    expect(res.status).toBe(401);
  });

  it("resets a forgotten password with an emailed OTP (TC6)", async () => {
    await api().post("/api/auth/register").send(newPatient);
    const res = await api().post("/api/auth/forgot-password").send({ email: newPatient.email });
    expect(res.status).toBe(200);
    const otp = outbox.get(newPatient.email)!.text.match(/\b(\d{6})\b/)![1];

    const wrong = await api().post("/api/auth/reset-password").send({ email: newPatient.email, otp: otp === "000000" ? "111111" : "000000", newPassword: "NewPass123" });
    expect(wrong.status).toBe(400);

    const ok = await api().post("/api/auth/reset-password").send({ email: newPatient.email, otp, newPassword: "NewPass123" });
    expect(ok.status).toBe(200);
    expect((await api().post("/api/auth/login").send({ email: newPatient.email, password: "NewPass123" })).status).toBe(200);
    // OTP is single-use.
    expect((await api().post("/api/auth/reset-password").send({ email: newPatient.email, otp, newPassword: "Another123" })).status).toBe(400);
  });

  it("answers forgot-password the same way for unknown emails", async () => {
    const res = await api().post("/api/auth/forgot-password").send({ email: "ghost@test.dev" });
    expect(res.status).toBe(200);
  });

  it("updates profile (TC4) and changes password (TC5)", async () => {
    const { auth } = await makeUser("PATIENT");
    const upd = await api().patch("/api/auth/me").set(auth).send({ phone: "9999988888", patient: { bloodGroup: "O+", heightCm: 170 } });
    expect(upd.status).toBe(200);
    expect(upd.body.user.phone).toBe("9999988888");
    expect(upd.body.user.patient.bloodGroup).toBe("O+");

    const bad = await api().post("/api/auth/change-password").set(auth).send({ currentPassword: "wrong", newPassword: "Changed123" });
    expect(bad.status).toBe(400);
    const ok = await api().post("/api/auth/change-password").set(auth).send({ currentPassword: "Passw0rd!", newPassword: "Changed123" });
    expect(ok.status).toBe(200);
  });

  it("enforces roles", async () => {
    const { auth } = await makeUser("PATIENT");
    expect((await api().get("/api/admin/stats").set(auth)).status).toBe(403);
    expect((await api().get("/api/admin/stats")).status).toBe(401);
  });
});
