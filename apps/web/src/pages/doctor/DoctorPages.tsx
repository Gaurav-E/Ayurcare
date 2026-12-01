import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { DoshaBars } from "../../components/DoshaBars";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, doshaTone, statusTone } from "../../components/ui";
import { api } from "../../lib/api";
import { date, dateTime, time, titleCase } from "../../lib/format";
import type { Article, Assessment, Slot } from "../../lib/types";
import { ReportForm } from "../Appointments";

export function Slots() {
  const qc = useQueryClient();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const [form, setForm] = useState({ date: tomorrow, startTime: "10:00", endTime: "13:00", durationMinutes: 30 });
  const q = useQuery({ queryKey: ["my-slots"], queryFn: () => api.get<Slot[]>("/doctors/me/slots") });
  const add = useMutation({
    mutationFn: () => api.post<{ created: number }>("/doctors/me/slots", { ...form, tzOffsetMinutes: new Date(`${form.date}T00:00`).getTimezoneOffset() }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-slots"] }),
  });
  const del = useMutation({ mutationFn: (id: number) => api.del(`/doctors/me/slots/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["my-slots"] }) });

  const byDay = new Map<string, Slot[]>();
  for (const s of q.data ?? []) byDay.set(date(s.startsAt), [...(byDay.get(date(s.startsAt)) ?? []), s]);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div>
        <PageHeader title="Availability" subtitle="Open consultation slots for patients to book." />
        <Card>
          <div className="space-y-3">
            <Field label="Date">
              <Input type="date" min={new Date().toISOString().slice(0, 10)} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From">
                <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
              </Field>
              <Field label="To">
                <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
              </Field>
            </div>
            <Field label="Slot length">
              <Select value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}>
                {[15, 20, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </Select>
            </Field>
            <ErrorNote error={add.error} />
            {add.data && <p className="text-sm text-leaf-700">Added {add.data.created} slots.</p>}
            <Button className="w-full" loading={add.isPending} onClick={() => add.mutate()}>
              Add slots
            </Button>
          </div>
        </Card>
      </div>
      <div className="lg:col-span-2 lg:pt-[92px]">
        {q.isLoading && <Spinner />}
        {q.data?.length === 0 && <Empty title="No slots yet">Add your first availability on the left.</Empty>}
        <div className="space-y-4">
          {[...byDay.entries()].map(([day, slots]) => (
            <Card key={day}>
              <p className="mb-3 font-medium">{day}</p>
              <div className="flex flex-wrap gap-2">
                {slots.map((s) => (
                  <span key={s.id} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-sm tabular-nums ${s.booked ? "border-leaf-300 bg-leaf-50 text-leaf-800" : "border-stone-300"}`}>
                    {time(s.startsAt)}
                    {s.booked ? (
                      <span className="text-xs">· booked</span>
                    ) : (
                      <button onClick={() => del.mutate(s.id)} aria-label="Remove slot" className="text-stone-400 hover:text-red-600">
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

interface PatientRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  gender: string | null;
  latestPrakriti: string | null;
  appointments: number;
}

export function Patients() {
  const q = useQuery({ queryKey: ["my-patients"], queryFn: () => api.get<PatientRow[]>("/doctors/me/patients") });
  return (
    <div>
      <PageHeader title="My patients" />
      {q.isLoading && <Spinner />}
      {q.data?.length === 0 && <Empty title="No patients yet">Patients appear here once they book with you.</Empty>}
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-stone-50 text-stone-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Prakriti</th>
              <th className="px-4 py-3">Visits</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.map((p) => (
              <tr key={p.id} className="border-t border-stone-100">
                <td className="px-4 py-3">
                  <Link className="font-medium text-leaf-700 hover:underline" to={`/doctor/patients/${p.id}`}>
                    {p.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-stone-600">
                  {p.email}
                  <br />
                  {p.phone}
                </td>
                <td className="px-4 py-3">{p.latestPrakriti ? <Badge tone={doshaTone(p.latestPrakriti)}>{p.latestPrakriti}</Badge> : "—"}</td>
                <td className="px-4 py-3">{p.appointments}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface PatientDetailT {
  id: number;
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string | null;
  gender: string | null;
  heightCm: number | null;
  weightKg: number | null;
  bloodGroup: string | null;
  assessments: Assessment[];
  reports: { id: number; reportDate: string; diagnosis: string; prescription: string; doctorName: string }[];
  appointments: { id: number; scheduledAt: string; status: string; reason: string | null }[];
}

export function PatientDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [reporting, setReporting] = useState(false);
  const q = useQuery({ queryKey: ["patient", id], queryFn: () => api.get<PatientDetailT>(`/doctors/me/patients/${id}`) });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const p = q.data!;
  const latest = p.assessments[0];
  const age = p.dateOfBirth ? Math.floor((Date.now() - new Date(p.dateOfBirth).getTime()) / 31_557_600_000) : null;
  return (
    <div className="space-y-6">
      <PageHeader title={p.name} subtitle={`${p.email} · ${p.phone}`} action={<Button onClick={() => setReporting(true)}>Add prescription</Button>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h2 className="font-semibold">Profile</h2>
          <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-stone-500">Age</dt>
            <dd>{age ?? "—"}</dd>
            <dt className="text-stone-500">Gender</dt>
            <dd>{p.gender ? titleCase(p.gender) : "—"}</dd>
            <dt className="text-stone-500">Height</dt>
            <dd>{p.heightCm ? `${p.heightCm} cm` : "—"}</dd>
            <dt className="text-stone-500">Weight</dt>
            <dd>{p.weightKg ? `${p.weightKg} kg` : "—"}</dd>
            <dt className="text-stone-500">Blood group</dt>
            <dd>{p.bloodGroup ?? "—"}</dd>
          </dl>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="font-semibold">Dosha report</h2>
          {latest ? (
            <div className="mt-3 grid gap-6 sm:grid-cols-2">
              <div>
                <Badge tone={doshaTone(latest.prakriti)}>{latest.prakriti}</Badge>
                <p className="mt-2 text-sm text-stone-600">
                  {Math.round(latest.confidence * 100)}% confidence · {date(latest.createdAt)}
                </p>
                {p.assessments.length > 1 && (
                  <p className="mt-2 text-sm text-stone-500">
                    History: {p.assessments.slice(1).map((a) => `${a.prakriti} (${date(a.createdAt)})`).join(", ")}
                  </p>
                )}
              </div>
              <DoshaBars values={latest.percentages} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-stone-500">This patient hasn't taken the assessment yet.</p>
          )}
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Appointments with you</h2>
          <ul className="mt-3 divide-y divide-stone-100">
            {p.appointments.map((a) => (
              <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                <Link to={`/appointments/${a.id}`} className="hover:underline">
                  {dateTime(a.scheduledAt)} {a.reason && <span className="text-stone-500">· {a.reason}</span>}
                </Link>
                <Badge tone={statusTone(a.status)}>{titleCase(a.status)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">Reports</h2>
          {p.reports.length === 0 && <p className="mt-2 text-sm text-stone-500">None yet.</p>}
          <ul className="mt-3 space-y-3">
            {p.reports.map((r) => (
              <li key={r.id} className="text-sm">
                <p className="font-medium">{r.diagnosis}</p>
                <p className="text-stone-500">
                  {date(r.reportDate)} · {r.doctorName}
                </p>
                <p className="text-stone-700">{r.prescription}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {reporting && <ReportForm patientId={p.id} onClose={() => setReporting(false)} onDone={() => qc.invalidateQueries({ queryKey: ["patient", id] })} />}
    </div>
  );
}

export function MyArticles() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-articles"], queryFn: () => api.get<(Article & { isPublished: boolean })[]>("/articles/mine") });
  const [editing, setEditing] = useState<Partial<Article> | null>(null);
  const del = useMutation({ mutationFn: (id: number) => api.del(`/articles/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["my-articles"] }) });
  return (
    <div>
      <PageHeader title="My articles" subtitle="Share research, blogs, videos and talks with patients." action={<Button onClick={() => setEditing({ kind: "ARTICLE" })}>New article</Button>} />
      {q.data?.length === 0 && <Empty title="You haven't published anything yet" />}
      <div className="space-y-3">
        {q.data?.map((a) => (
          <Card key={a.id} className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Badge tone="green">{titleCase(a.kind)}</Badge>
                {!a.isPublished && <Badge tone="amber">Draft</Badge>}
              </div>
              <Link to={`/learn/${a.id}`} className="mt-1 block font-semibold hover:underline">
                {a.title}
              </Link>
              <p className="text-sm text-stone-600">{a.summary}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="secondary" onClick={() => setEditing(a)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={() => confirm("Delete this article?") && del.mutate(a.id)} aria-label="Delete">
                <Trash2 className="size-4" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
      {editing && <ArticleEditor article={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function ArticleEditor({ article, onClose }: { article: Partial<Article> & { isPublished?: boolean }; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    kind: article.kind ?? "ARTICLE",
    title: article.title ?? "",
    summary: article.summary ?? "",
    body: article.body ?? "",
    mediaUrl: article.mediaUrl ?? "",
    isPublished: article.isPublished ?? true,
  });
  const full = useQuery({ queryKey: ["article", article.id], queryFn: () => api.get<Article>(`/articles/${article.id}`), enabled: !!article.id && !article.body });
  if (full.data && !f.body) setF((s) => ({ ...s, body: full.data!.body ?? "" }));
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, mediaUrl: f.mediaUrl || null };
      return article.id ? api.put(`/articles/${article.id}`, body) : api.post("/articles", body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-articles"] });
      qc.invalidateQueries({ queryKey: ["articles"] });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={article.id ? "Edit article" : "New article"}>
      <div className="space-y-3">
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Article["kind"] })}>
            <option value="ARTICLE">Research article</option>
            <option value="BLOG">Blog</option>
            <option value="VIDEO">Video</option>
            <option value="TALK">Expert talk</option>
          </Select>
        </Field>
        <Field label="Title">
          <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Summary">
          <Textarea rows={2} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} />
        </Field>
        <Field label="Content">
          <Textarea rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        </Field>
        <Field label="Video / media link (optional)">
          <Input type="url" value={f.mediaUrl} onChange={(e) => setF({ ...f, mediaUrl: e.target.value })} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.isPublished} onChange={(e) => setF({ ...f, isPublished: e.target.checked })} /> Published
        </label>
        <ErrorNote error={save.error} />
        <div className="flex justify-end">
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
}
