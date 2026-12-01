import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, ErrorNote, PageHeader, Spinner, StatCard } from "../components/ui";
import { api } from "../lib/api";
import { date } from "../lib/format";

interface ModelInfo {
  model_version: string;
  trained_at: string;
  selected_model: string;
  dataset: { rows: number; train: number; test: number; class_counts: Record<string, number> };
  cv_comparison: Record<string, { cv_accuracy: number; cv_f1_macro: number; cv_f1_macro_std: number }>;
  test: { accuracy: number; f1_macro: number; dominant_dosha_overlap: number; percentages_mae: number; labels: string[]; confusion_matrix: number[][] };
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const pretty = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default function AboutModel() {
  const q = useQuery({ queryKey: ["model-info"], queryFn: () => api.get<ModelInfo>("/assessments/model") });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const m = q.data!;
  const comparison = Object.entries(m.cv_comparison).map(([name, v]) => ({ name: pretty(name), Accuracy: +(v.cv_accuracy * 100).toFixed(1), "Macro F1": +(v.cv_f1_macro * 100).toFixed(1) }));
  const max = Math.max(...m.test.confusion_matrix.flat());

  return (
    <div className="space-y-6">
      <PageHeader title="How the dosha model works" subtitle={`Version ${m.model_version}, trained ${date(m.trained_at)}`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Test accuracy (7 types)" value={pct(m.test.accuracy)} />
        <StatCard label="Dominant dosha correct" value={pct(m.test.dominant_dosha_overlap)} />
        <StatCard label="Percentage error" value={`±${m.test.percentages_mae} pts`} hint="Mean absolute error of V/P/K %" />
        <StatCard label="Training data" value={m.dataset.rows.toLocaleString()} hint={`${m.dataset.train} train / ${m.dataset.test} test`} />
      </div>
      <Card>
        <h2 className="font-semibold">Method</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-700">
          <li>17 Prakriti traits from the original AyurCare questionnaire (body build, skin, hair, appetite, sleep, temperament…), each with a Vata, Pitta and Kapha answer.</li>
          <li>Synthetic respondents are generated from a hidden Vata/Pitta/Kapha mix around seven Prakriti types, with realistic answer noise. Labels come from the hidden mix, not from counting answers.</li>
          <li>Several classifiers are compared with stratified 5-fold cross-validation; the best ({pretty(m.selected_model)}) is scored once on a held-out test set.</li>
          <li>A second regression model estimates the Vata/Pitta/Kapha percentages shown on your result.</li>
        </ol>
        <p className="mt-3 text-sm text-stone-500">Mixed types (e.g. Vata-Pitta) are harder to separate than single-dosha types, which is why dominant-dosha accuracy is higher than 7-type accuracy.</p>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Model comparison (cross-validation)</h2>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={comparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                <YAxis unit="%" domain={[0, 100]} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Accuracy" fill="#426537" />
                <Bar dataKey="Macro F1" fill="#e08a1e" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Confusion matrix (test set)</h2>
          <div className="overflow-x-auto">
            <table className="text-xs">
              <thead>
                <tr>
                  <th className="p-1 text-left text-stone-500">true ↓ / predicted →</th>
                  {m.test.labels.map((l) => (
                    <th key={l} className="p-1 font-medium">
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.test.confusion_matrix.map((row, i) => (
                  <tr key={i}>
                    <th className="p-1 text-left font-medium">{m.test.labels[i]}</th>
                    {row.map((v, j) => (
                      <td key={j} className="p-1 text-center tabular-nums" style={{ background: `rgba(66,101,55,${v / max})`, color: v / max > 0.5 ? "white" : undefined }}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
