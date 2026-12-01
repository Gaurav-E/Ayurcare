import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card, ErrorNote, Field, Input, cx } from "../../components/ui";
import { useAuth } from "../../lib/auth";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<"PATIENT" | "DOCTOR">("PATIENT");
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", confirm: "", specialization: "", experienceYears: "", qualification: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setError(new Error("Passwords don't match"));
    setBusy(true);
    setError(null);
    try {
      const { confirm: _c, specialization, experienceYears, qualification, ...base } = form;
      await register(
        role === "DOCTOR"
          ? { ...base, role, specialization, experienceYears: Number(experienceYears), qualification: qualification || undefined }
          : { ...base, role },
      );
      navigate(role === "PATIENT" ? "/assessment" : "/dashboard");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <Card className="p-8">
        <h1 className="font-display text-2xl font-semibold">Create your account</h1>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
          {(["PATIENT", "DOCTOR"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={cx("rounded-lg py-2 text-sm font-medium", role === r ? "bg-white shadow-sm" : "text-stone-600")}
            >
              I'm a {r === "PATIENT" ? "patient" : "doctor"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="First name">
            <Input required value={form.firstName} onChange={set("firstName")} />
          </Field>
          <Field label="Last name">
            <Input required value={form.lastName} onChange={set("lastName")} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Email">
              <Input type="email" required autoComplete="email" value={form.email} onChange={set("email")} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Phone">
              <Input type="tel" required placeholder="98765 43210" value={form.phone} onChange={set("phone")} />
            </Field>
          </div>
          {role === "DOCTOR" && (
            <>
              <div className="sm:col-span-2">
                <Field label="Specialization">
                  <Input required placeholder="e.g. Panchakarma" value={form.specialization} onChange={set("specialization")} />
                </Field>
              </div>
              <Field label="Years of experience">
                <Input type="number" min={0} max={70} required value={form.experienceYears} onChange={set("experienceYears")} />
              </Field>
              <Field label="Qualification">
                <Input placeholder="BAMS, MD" value={form.qualification} onChange={set("qualification")} />
              </Field>
            </>
          )}
          <Field label="Password" hint="8+ characters with a letter and a number">
            <Input type="password" required autoComplete="new-password" value={form.password} onChange={set("password")} />
          </Field>
          <Field label="Confirm password">
            <Input type="password" required autoComplete="new-password" value={form.confirm} onChange={set("confirm")} />
          </Field>
          {role === "DOCTOR" && <p className="text-sm text-stone-500 sm:col-span-2">Doctor accounts are listed after an admin verifies them.</p>}
          <div className="sm:col-span-2">
            <ErrorNote error={error} />
          </div>
          <Button type="submit" loading={busy} className="sm:col-span-2">
            Create account
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-stone-600">
          Already registered?{" "}
          <Link to="/login" className="text-leaf-700 hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
