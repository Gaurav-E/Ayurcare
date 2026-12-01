import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DoshaBars } from "../../components/DoshaBars";
import { Badge, Card, ErrorNote, PageHeader, Spinner, doshaTone } from "../../components/ui";
import { api } from "../../lib/api";
import { DOSHA_COLORS, dateTime } from "../../lib/format";
import type { Assessment } from "../../lib/types";

export default function AssessmentResult() {
  const { id } = useParams();
  const fresh = useLocation().state as Assessment | null;
  const q = useQuery({ queryKey: ["assessment", id], queryFn: () => api.get<Assessment>(`/assessments/${id}`), initialData: fresh?.id === Number(id) ? fresh : undefined });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const a = q.data!;
  const p = a.profile!;
  const probs = Object.entries(a.probabilities)
    .map(([k, v]) => ({ name: k, value: Math.round(v * 1000) / 10 }))
    .sort((x, y) => y.value - x.value);

  return (
    <div className="space-y-6">
      <PageHeader title="Your Prakriti" subtitle={`Assessed ${dateTime(a.createdAt)} · model ${a.modelVersion}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <p className="text-sm text-stone-500">You are mostly</p>
          <p className="font-display text-4xl font-semibold" style={{ color: DOSHA_COLORS[p.name] }}>
            {a.prakriti}
          </p>
          <p className="mt-1 text-sm text-stone-600">
            {Math.round(a.confidence * 100)}% model confidence · {p.elements}
          </p>
          <div className="mt-5">
            <DoshaBars values={a.percentages} title="Estimated constitution" />
          </div>
          {a.traitDistribution && (
            <div className="mt-5">
              <DoshaBars values={a.traitDistribution} title="Share of your answers" />
            </div>
          )}
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-semibold">How sure is the model?</h2>
          <p className="text-sm text-stone-600">Probability of each Prakriti type. Close scores mean you sit between types.</p>
          <div className="mt-4 h-64">
            <ResponsiveContainer>
              <BarChart data={probs} layout="vertical" margin={{ left: 30 }}>
                <XAxis type="number" unit="%" domain={[0, 100]} />
                <YAxis type="category" dataKey="name" width={90} />
                <Tooltip formatter={(v) => `${v}%`} />
                <Bar dataKey="value" radius={[0, 6, 6, 0]} animationDuration={500}>
                  {probs.map((d) => (
                    <Cell key={d.name} fill={DOSHA_COLORS[d.name.split("-")[0]] ?? "#a8a29e"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="font-semibold">{p.name} in balance</h2>
          <ul className="mt-2 list-disc pl-5 text-stone-700">{p.whenBalanced.map((x) => <li key={x}>{x}</li>)}</ul>
          <h2 className="mt-4 font-semibold">Signs of imbalance</h2>
          <ul className="mt-2 list-disc pl-5 text-stone-700">{p.whenImbalanced.map((x) => <li key={x}>{x}</li>)}</ul>
          <div className="mt-4 flex flex-wrap gap-2">
            {p.qualities.map((q) => (
              <Badge key={q} tone={doshaTone(p.dosha)}>
                {q}
              </Badge>
            ))}
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">Favour</h2>
          <ul className="mt-2 list-disc pl-5 text-stone-700">{p.favour.map((x) => <li key={x}>{x}</li>)}</ul>
          <h2 className="mt-4 font-semibold">Reduce</h2>
          <ul className="mt-2 list-disc pl-5 text-stone-700">{p.reduce.map((x) => <li key={x}>{x}</li>)}</ul>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/wellness" className="rounded-lg bg-leaf-600 px-4 py-2 font-medium text-white hover:bg-leaf-700">
          Open my diet & yoga plan
        </Link>
        <Link to={`/shop?dosha=${p.dosha}`} className="rounded-lg border border-stone-300 bg-white px-4 py-2 font-medium hover:bg-stone-50">
          Products for {p.name}
        </Link>
        <Link to="/doctors" className="rounded-lg border border-stone-300 bg-white px-4 py-2 font-medium hover:bg-stone-50">
          Discuss with a doctor
        </Link>
      </div>
      <p className="text-xs text-stone-500">This assessment is a wellness guide based on a statistical model, not a medical diagnosis.</p>
    </div>
  );
}
