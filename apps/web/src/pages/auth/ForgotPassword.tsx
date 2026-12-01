import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card, ErrorNote, Field, Input } from "../../components/ui";
import { api } from "../../lib/api";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"email" | "otp" | "done">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <Card className="p-8">
        <h1 className="font-display text-2xl font-semibold">Reset your password</h1>
        {step === "email" && (
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api.post("/auth/forgot-password", { email });
                setStep("otp");
              });
            }}
          >
            <p className="text-sm text-stone-600">We'll email you a 6-digit code.</p>
            <Field label="Email">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <ErrorNote error={error} />
            <Button type="submit" loading={busy} className="w-full">
              Send code
            </Button>
          </form>
        )}
        {step === "otp" && (
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (password !== confirm) return setError(new Error("Passwords don't match"));
              run(async () => {
                await api.post("/auth/reset-password", { email, otp, newPassword: password });
                setStep("done");
              });
            }}
          >
            <p className="text-sm text-stone-600">If {email} is registered, a code is on its way. It expires in 10 minutes.</p>
            <Field label="6-digit code">
              <Input inputMode="numeric" pattern="\d{6}" maxLength={6} required value={otp} onChange={(e) => setOtp(e.target.value)} />
            </Field>
            <Field label="New password" hint="8+ characters with a letter and a number">
              <Input type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Confirm new password">
              <Input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <ErrorNote error={error} />
            <Button type="submit" loading={busy} className="w-full">
              Reset password
            </Button>
          </form>
        )}
        {step === "done" && (
          <div className="mt-6 space-y-4">
            <p className="text-stone-700">Your password has been updated.</p>
            <Button onClick={() => navigate("/login")} className="w-full">
              Sign in
            </Button>
          </div>
        )}
        <p className="mt-4 text-center text-sm">
          <Link to="/login" className="text-leaf-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
