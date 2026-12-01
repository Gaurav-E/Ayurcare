import { useState } from "react";
import { Button, Card, ErrorNote, Field, Input, PageHeader, Select, Textarea } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { User } from "../lib/types";

export default function Profile() {
  const { user, setUser } = useAuth();
  const u = user!;
  const [form, setForm] = useState({
    firstName: u.firstName,
    lastName: u.lastName,
    phone: u.phone,
    dateOfBirth: u.patient?.dateOfBirth?.slice(0, 10) ?? "",
    gender: u.patient?.gender ?? "",
    heightCm: u.patient?.heightCm?.toString() ?? "",
    weightKg: u.patient?.weightKg?.toString() ?? "",
    bloodGroup: u.patient?.bloodGroup ?? "",
    specialization: u.doctor?.specialization ?? "",
    experienceYears: u.doctor?.experienceYears?.toString() ?? "",
    qualification: u.doctor?.qualification ?? "",
    bio: u.doctor?.bio ?? "",
    consultationFee: u.doctor?.consultationFee?.toString() ?? "",
  });
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const num = (v: string) => (v === "" ? null : Number(v));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const body: Record<string, unknown> = { firstName: form.firstName, lastName: form.lastName, phone: form.phone };
      if (u.role === "PATIENT")
        body.patient = {
          dateOfBirth: form.dateOfBirth || null,
          gender: form.gender || null,
          heightCm: num(form.heightCm),
          weightKg: num(form.weightKg),
          bloodGroup: form.bloodGroup || null,
        };
      if (u.role === "DOCTOR")
        body.doctor = {
          specialization: form.specialization,
          experienceYears: Number(form.experienceYears),
          qualification: form.qualification || null,
          bio: form.bio || null,
          consultationFee: Number(form.consultationFee),
        };
      const res = await api.patch<{ user: User }>("/auth/me", body);
      setUser(res.user);
      setMsg("Profile updated");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <PageHeader title="Your profile" subtitle={`${u.email} · ${u.role.toLowerCase()}`} />
        <Card>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <Field label="First name">
              <Input required value={form.firstName} onChange={set("firstName")} />
            </Field>
            <Field label="Last name">
              <Input required value={form.lastName} onChange={set("lastName")} />
            </Field>
            <Field label="Phone">
              <Input required value={form.phone} onChange={set("phone")} />
            </Field>
            {u.role === "PATIENT" && (
              <>
                <Field label="Date of birth">
                  <Input type="date" value={form.dateOfBirth} onChange={set("dateOfBirth")} />
                </Field>
                <Field label="Gender">
                  <Select value={form.gender} onChange={set("gender")}>
                    <option value="">Prefer not to say</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </Select>
                </Field>
                <Field label="Blood group">
                  <Select value={form.bloodGroup} onChange={set("bloodGroup")}>
                    <option value="">Unknown</option>
                    {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Height (cm)">
                  <Input type="number" step="0.1" value={form.heightCm} onChange={set("heightCm")} />
                </Field>
                <Field label="Weight (kg)">
                  <Input type="number" step="0.1" value={form.weightKg} onChange={set("weightKg")} />
                </Field>
              </>
            )}
            {u.role === "DOCTOR" && (
              <>
                <Field label="Specialization">
                  <Input required value={form.specialization} onChange={set("specialization")} />
                </Field>
                <Field label="Experience (years)">
                  <Input type="number" required value={form.experienceYears} onChange={set("experienceYears")} />
                </Field>
                <Field label="Qualification">
                  <Input value={form.qualification} onChange={set("qualification")} />
                </Field>
                <Field label="Consultation fee (₹)">
                  <Input type="number" required value={form.consultationFee} onChange={set("consultationFee")} />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="About you">
                    <Textarea value={form.bio} onChange={set("bio")} />
                  </Field>
                </div>
              </>
            )}
            <div className="space-y-2 sm:col-span-2">
              <ErrorNote error={error} />
              {msg && <p className="text-sm text-leaf-700">{msg}</p>}
              <Button type="submit" loading={busy}>
                Save changes
              </Button>
            </div>
          </form>
        </Card>
      </div>
      <ChangePassword />
    </div>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="lg:pt-[76px]">
      <Card>
        <h2 className="mb-4 font-semibold">Change password</h2>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setMsg(null);
            if (next !== confirm) return setError(new Error("Passwords don't match"));
            setBusy(true);
            try {
              await api.post("/auth/change-password", { currentPassword: current, newPassword: next });
              setMsg("Password changed");
              setCurrent("");
              setNext("");
              setConfirm("");
            } catch (err) {
              setError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Current password">
            <Input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field label="New password">
            <Input type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <Field label="Confirm new password">
            <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <ErrorNote error={error} />
          {msg && <p className="text-sm text-leaf-700">{msg}</p>}
          <Button type="submit" variant="secondary" loading={busy} className="w-full">
            Update password
          </Button>
        </form>
      </Card>
    </div>
  );
}
