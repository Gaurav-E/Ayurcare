import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button, Card, ErrorNote, Field, Input } from "../../components/ui";
import { useAuth } from "../../lib/auth";

const DEMO = [
  { label: "Patient", email: "patient@ayurcare.dev" },
  { label: "Doctor", email: "meera@ayurcare.dev" },
  { label: "Admin", email: "admin@ayurcare.dev" },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <Card className="p-8">
        <h1 className="font-display text-2xl font-semibold">Welcome back</h1>
        <p className="mt-1 text-sm text-stone-600">Sign in to your AyurCare account.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Email">
            <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorNote error={error} />
          <Button type="submit" loading={busy} className="w-full">
            Sign in
          </Button>
        </form>
        <div className="mt-4 flex justify-between text-sm">
          <Link to="/forgot-password" className="text-leaf-700 hover:underline">
            Forgot password?
          </Link>
          <Link to="/register" className="text-leaf-700 hover:underline">
            Create account
          </Link>
        </div>
      </Card>
      {import.meta.env.DEV && (
        <div className="mt-4 rounded-xl border border-dashed border-stone-300 p-4 text-sm text-stone-600">
          <p className="font-medium">Demo accounts (password Ayurcare@123)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMO.map((d) => (
              <button
                key={d.email}
                className="rounded-lg bg-white px-3 py-1 ring-1 ring-stone-200 hover:bg-stone-50"
                onClick={() => {
                  setEmail(d.email);
                  setPassword("Ayurcare@123");
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
