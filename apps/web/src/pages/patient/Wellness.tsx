import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Spinner, Textarea, doshaTone } from "../../components/ui";
import { api } from "../../lib/api";
import { date, titleCase } from "../../lib/format";
import type { Content, DietPlan, DoshaProfile, Meals } from "../../lib/types";

interface PlanResponse {
  assessment: { id: number; prakriti: string; dominantDosha: string; createdAt: string } | null;
  plan: DoshaProfile | null;
  content: Content[];
}

const MEALS: (keyof Meals)[] = ["breakfast", "lunch", "dinner", "snacks"];

export default function Wellness() {
  const qc = useQueryClient();
  const plan = useQuery({ queryKey: ["plan"], queryFn: () => api.get<PlanResponse>("/lifestyle/plan") });
  const plans = useQuery({ queryKey: ["diet-plans"], queryFn: () => api.get<DietPlan[]>("/lifestyle/diet-plans") });
  const [editing, setEditing] = useState<DietPlan | null>(null);
  const createFrom = useMutation({
    mutationFn: (dosha: string) => api.post<DietPlan>("/lifestyle/diet-plans", { fromDosha: dosha }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["diet-plans"] });
      setEditing(p);
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.del(`/lifestyle/diet-plans/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["diet-plans"] }),
  });

  if (plan.isLoading) return <Spinner />;
  if (plan.error) return <ErrorNote error={plan.error} />;
  const { assessment, plan: p, content } = plan.data!;

  if (!assessment || !p)
    return (
      <>
        <PageHeader title="Diet, yoga & lifestyle" />
        <Empty title="Take the dosha test first">
          Your plan is built from your Prakriti.{" "}
          <Link to="/assessment" className="text-leaf-700 underline">
            Start the assessment
          </Link>
        </Empty>
      </>
    );

  return (
    <div className="space-y-8">
      <PageHeader
        title="Diet, yoga & lifestyle"
        subtitle={
          <>
            Built for your <Badge tone={doshaTone(p.dosha)}>{assessment.prakriti}</Badge> Prakriti (assessed {date(assessment.createdAt)})
          </>
        }
        action={
          <Button loading={createFrom.isPending} onClick={() => createFrom.mutate(p.dosha)}>
            <Plus className="size-4" /> Customise this plan
          </Button>
        }
      />

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {MEALS.map((m) => (
          <Card key={m}>
            <h3 className="font-semibold capitalize">{m}</h3>
            <ul className="mt-2 space-y-1 text-sm text-stone-700">{p.meals[m].map((x) => <li key={x}>• {x}</li>)}</ul>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <ListCard title="Yoga & pranayama" items={p.yoga} />
        <ListCard title="Daily routine" items={p.lifestyle} />
        <ListCard title="Home remedies" items={p.remedies} />
      </div>

      {content.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-2xl font-semibold">Guides for you</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {content.map((c) => (
              <Card key={c.id}>
                <div className="flex items-center gap-2">
                  <Badge tone="green">{titleCase(c.type)}</Badge>
                  {c.dosha && <Badge tone={doshaTone(c.dosha)}>{titleCase(c.dosha)}</Badge>}
                </div>
                <h3 className="mt-2 font-semibold">{c.title}</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-stone-700">{c.body}</p>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-display text-2xl font-semibold">My plans</h2>
        {plans.data?.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {plans.data.map((d) => (
              <Card key={d.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{d.title}</h3>
                    <p className="text-sm text-stone-500">
                      {d.prescribedBy ? `Prescribed by ${d.prescribedBy}` : "Custom plan"} · updated {date(d.updatedAt)}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(d)} aria-label="Edit">
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => confirm("Delete this plan?") && remove.mutate(d.id)} aria-label="Delete">
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
                <p className="mt-2 text-sm text-stone-700">
                  <span className="font-medium">Breakfast:</span> {d.meals.breakfast.join(", ") || "—"}
                </p>
                {d.notes && <p className="mt-1 text-sm text-stone-600">{d.notes}</p>}
              </Card>
            ))}
          </div>
        ) : (
          <Empty title="No custom plans yet">Use “Customise this plan” to make your own copy.</Empty>
        )}
      </section>
      {editing && <PlanEditor plan={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ListCard({ title, items }: { title: string; items: string[] }) {
  return (
    <Card>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2 space-y-1 text-sm text-stone-700">{items.map((x) => <li key={x}>• {x}</li>)}</ul>
    </Card>
  );
}

const toText = (a: string[]) => a.join("\n");
const toList = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function PlanEditor({ plan, onClose }: { plan: DietPlan; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(plan.title);
  const [meals, setMeals] = useState<Record<keyof Meals, string>>({
    breakfast: toText(plan.meals.breakfast),
    lunch: toText(plan.meals.lunch),
    dinner: toText(plan.meals.dinner),
    snacks: toText(plan.meals.snacks),
  });
  const [yoga, setYoga] = useState(toText(plan.yoga));
  const [notes, setNotes] = useState(plan.notes ?? "");
  const save = useMutation({
    mutationFn: () =>
      api.put(`/lifestyle/diet-plans/${plan.id}`, {
        title,
        meals: { breakfast: toList(meals.breakfast), lunch: toList(meals.lunch), dinner: toList(meals.dinner), snacks: toList(meals.snacks) },
        yoga: toList(yoga),
        notes: notes || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["diet-plans"] });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title="Edit plan">
      <div className="space-y-3">
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {MEALS.map((m) => (
          <Field key={m} label={`${m[0].toUpperCase()}${m.slice(1)} (one item per line)`}>
            <Textarea rows={3} value={meals[m]} onChange={(e) => setMeals((s) => ({ ...s, [m]: e.target.value }))} />
          </Field>
        ))}
        <Field label="Yoga (one per line)">
          <Textarea rows={3} value={yoga} onChange={(e) => setYoga(e.target.value)} />
        </Field>
        <Field label="Notes">
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ErrorNote error={save.error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            Save plan
          </Button>
        </div>
      </div>
    </Modal>
  );
}
