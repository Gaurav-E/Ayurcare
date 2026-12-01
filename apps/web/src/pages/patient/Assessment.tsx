import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button, Card, ErrorNote, Spinner, cx } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { Assessment as AssessmentT, Question } from "../../lib/types";

const PER_PAGE = 4;

export default function Assessment() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ["questionnaire"], queryFn: () => api.get<{ questions: Question[] }>("/assessments/questionnaire") });
  const submit = useMutation({
    mutationFn: () => api.post<AssessmentT>("/assessments", { answers }),
    onSuccess: (a) => navigate(`/assessment/${a.id}`, { state: a }),
  });

  if (q.isLoading) return <Spinner label="Loading questions" />;
  if (q.error) return <ErrorNote error={q.error} />;
  const questions = q.data!.questions;
  const pages = Math.ceil(questions.length / PER_PAGE);
  const visible = questions.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  const answered = Object.keys(answers).length;
  const pageDone = visible.every((x) => answers[x.id]);
  const last = page === pages - 1;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-semibold">Prakriti assessment</h1>
      <p className="mt-1 text-stone-600">Answer for how you have been most of your life, not just recently.</p>

      <div className="mt-6 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200">
          <div className="h-full bg-leaf-500 transition-all" style={{ width: `${(answered / questions.length) * 100}%` }} />
        </div>
        <span className="text-sm tabular-nums text-stone-600">
          {answered}/{questions.length}
        </span>
      </div>

      <div className="mt-6 space-y-5">
        {visible.map((question, i) => (
          <Card key={question.id}>
            <p className="text-xs font-medium uppercase tracking-wide text-leaf-700">{question.category}</p>
            <p className="mt-1 font-medium">
              {page * PER_PAGE + i + 1}. {question.text}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={question.text}>
              {question.options.map((o) => {
                const selected = answers[question.id] === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAnswers((a) => ({ ...a, [question.id]: o.value }))}
                    className={cx(
                      "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition",
                      selected ? "border-leaf-500 bg-leaf-50 ring-2 ring-leaf-200" : "border-stone-200 hover:border-stone-300 hover:bg-stone-50",
                    )}
                  >
                    <span className={cx("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", selected ? "border-leaf-600 bg-leaf-600 text-white" : "border-stone-300")}>
                      {selected && <Check className="size-3" />}
                    </span>
                    {o.label}
                  </button>
                );
              })}
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <Button variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
          <ArrowLeft className="size-4" /> Back
        </Button>
        {!last ? (
          <Button disabled={!pageDone} onClick={() => setPage((p) => p + 1)}>
            Next <ArrowRight className="size-4" />
          </Button>
        ) : user?.role === "PATIENT" ? (
          <Button disabled={answered < questions.length} loading={submit.isPending} onClick={() => submit.mutate()}>
            See my Prakriti
          </Button>
        ) : (
          <Link to="/register" state={{ answers }} className="rounded-lg bg-leaf-600 px-4 py-2 font-medium text-white">
            {user ? "Sign in as a patient to save results" : "Create a free account to see your result"}
          </Link>
        )}
      </div>
      <div className="mt-3">
        <ErrorNote error={submit.error} />
      </div>
    </div>
  );
}
