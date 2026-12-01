import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, cx, statusTone } from "../components/ui";
import { api, downloadFile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { date, dateTime, titleCase } from "../lib/format";
import type { Appointment, Report, Slot } from "../lib/types";
import { SlotPicker } from "./patient/Doctors";

export function Appointments() {
  const { user } = useAuth();
  const [scope, setScope] = useState<"upcoming" | "past" | "all">("upcoming");
  const q = useQuery({ queryKey: ["appointments", scope], queryFn: () => api.get<Appointment[]>(`/appointments?scope=${scope}`) });
  const isDoctor = user?.role === "DOCTOR";
  return (
    <div>
      <PageHeader
        title="Appointments"
        action={
          !isDoctor && (
            <Link to="/doctors" className="rounded-lg bg-leaf-600 px-4 py-2 font-medium text-white hover:bg-leaf-700">
              Book new
            </Link>
          )
        }
      />
      <div className="mb-5 flex gap-1 rounded-xl bg-stone-100 p-1 sm:w-fit">
        {(["upcoming", "past", "all"] as const).map((s) => (
          <button key={s} onClick={() => setScope(s)} className={cx("rounded-lg px-4 py-1.5 text-sm font-medium capitalize", scope === s ? "bg-white shadow-sm" : "text-stone-600")}>
            {s}
          </button>
        ))}
      </div>
      {q.isLoading && <Spinner />}
      <ErrorNote error={q.error} />
      {q.data?.length === 0 && <Empty title={`No ${scope === "all" ? "" : scope} appointments`} />}
      <div className="space-y-3">
        {q.data?.map((a) => (
          <Link key={a.id} to={`/appointments/${a.id}`} className="block">
            <Card className="flex flex-wrap items-center justify-between gap-3 transition hover:border-leaf-300">
              <div>
                <p className="font-semibold">{isDoctor ? a.patient.name : a.doctor.name}</p>
                <p className="text-sm text-stone-600">{isDoctor ? a.reason ?? "No reason given" : a.doctor.specialization}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm tabular-nums text-stone-700">{dateTime(a.scheduledAt)}</span>
                <Badge tone={statusTone(a.status)}>{titleCase(a.status)}</Badge>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function AppointmentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["appointment", id], queryFn: () => api.get<Appointment>(`/appointments/${id}`) });
  const [rescheduling, setRescheduling] = useState(false);
  const [reporting, setReporting] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["appointment", id] });
    qc.invalidateQueries({ queryKey: ["appointments"] });
  };
  const cancel = useMutation({ mutationFn: () => api.patch(`/appointments/${id}/cancel`), onSuccess: refresh });

  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const a = q.data!;
  const isDoctor = user?.role === "DOCTOR";
  const active = a.status === "SCHEDULED";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm text-stone-500">Appointment #{a.id}</p>
              <h1 className="font-display text-2xl font-semibold">{dateTime(a.scheduledAt)}</h1>
              <p className="mt-1 text-stone-700">
                {a.doctor.name} with {a.patient.name}
              </p>
            </div>
            <Badge tone={statusTone(a.status)}>{titleCase(a.status)}</Badge>
          </div>
          {a.reason && (
            <p className="mt-4 text-stone-700">
              <span className="font-medium">Reason:</span> {a.reason}
            </p>
          )}
          {active && (
            <div className="mt-5 flex flex-wrap gap-2">
              {!isDoctor && (
                <Button variant="secondary" onClick={() => setRescheduling(true)}>
                  Reschedule
                </Button>
              )}
              <Button variant="danger" loading={cancel.isPending} onClick={() => confirm("Cancel this appointment?") && cancel.mutate()}>
                Cancel appointment
              </Button>
            </div>
          )}
          <ErrorNote error={cancel.error} />
        </Card>

        {isDoctor ? (
          <ConsultationNotes appt={a} onSaved={refresh} />
        ) : (
          a.consultationNotes && (
            <Card>
              <h2 className="font-semibold">Doctor's notes</h2>
              <p className="mt-2 whitespace-pre-line text-stone-700">{a.consultationNotes}</p>
            </Card>
          )
        )}
      </div>

      <div className="space-y-6">
        {isDoctor && (
          <Card>
            <h2 className="font-semibold">Patient</h2>
            <p className="mt-1">{a.patient.name}</p>
            <p className="text-sm text-stone-600">{a.patient.email}</p>
            <p className="text-sm text-stone-600">{a.patient.phone}</p>
            <Link to={`/doctor/patients/${a.patient.id}`} className="mt-3 inline-block text-sm text-leaf-700 underline">
              View dosha report & history
            </Link>
          </Card>
        )}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Prescriptions & reports</h2>
            {isDoctor && a.status !== "CANCELLED" && (
              <Button size="sm" onClick={() => setReporting(true)}>
                Add
              </Button>
            )}
          </div>
          {a.reports.length === 0 && <p className="mt-2 text-sm text-stone-500">None yet.</p>}
          <ul className="mt-2 space-y-2">
            {a.reports.map((r) => (
              <li key={r.id}>
                <Link to="/reports" className="flex items-start gap-2 text-sm hover:underline">
                  <FileText className="mt-0.5 size-4 text-leaf-600" /> {r.diagnosis}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {rescheduling && <Reschedule appt={a} onClose={() => setRescheduling(false)} onDone={refresh} />}
      {reporting && <ReportForm patientId={a.patient.id} appointmentId={a.id} onClose={() => setReporting(false)} onDone={refresh} />}
    </div>
  );
}

function ConsultationNotes({ appt, onSaved }: { appt: Appointment; onSaved: () => void }) {
  const [notes, setNotes] = useState(appt.consultationNotes ?? "");
  const [status, setStatus] = useState(appt.status === "CANCELLED" ? "SCHEDULED" : appt.status);
  const save = useMutation({ mutationFn: () => api.patch(`/appointments/${appt.id}/consultation`, { consultationNotes: notes, status }), onSuccess: onSaved });
  if (appt.status === "CANCELLED") return null;
  return (
    <Card>
      <h2 className="font-semibold">Consultation notes</h2>
      <Textarea className="mt-3" rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observations, Nadi findings, advice…" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Select className="w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="SCHEDULED">Scheduled</option>
          <option value="COMPLETED">Completed</option>
        </Select>
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          Save
        </Button>
        {save.isSuccess && <span className="text-sm text-leaf-700">Saved</span>}
      </div>
      <ErrorNote error={save.error} />
    </Card>
  );
}

function Reschedule({ appt, onClose, onDone }: { appt: Appointment; onClose: () => void; onDone: () => void }) {
  const [slotId, setSlotId] = useState<number | null>(null);
  const q = useQuery({ queryKey: ["doctor", String(appt.doctor.id)], queryFn: () => api.get<{ availableSlots: Slot[] }>(`/doctors/${appt.doctor.id}`) });
  const m = useMutation({
    mutationFn: () => api.patch(`/appointments/${appt.id}/reschedule`, { slotId }),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title={`Reschedule with ${appt.doctor.name}`}>
      {q.isLoading ? <Spinner /> : <SlotPicker slots={q.data?.availableSlots ?? []} selected={slotId} onSelect={setSlotId} />}
      <ErrorNote error={m.error} />
      <div className="mt-4 flex justify-end">
        <Button disabled={!slotId} loading={m.isPending} onClick={() => m.mutate()}>
          Move appointment
        </Button>
      </div>
    </Modal>
  );
}

export function ReportForm({ patientId, appointmentId, onClose, onDone }: { patientId: number; appointmentId?: number; onClose: () => void; onDone: () => void }) {
  const [diagnosis, setDiagnosis] = useState("");
  const [prescription, setPrescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const m = useMutation({
    mutationFn: () => {
      const f = new FormData();
      f.set("patientId", String(patientId));
      if (appointmentId) f.set("appointmentId", String(appointmentId));
      f.set("diagnosis", diagnosis);
      f.set("prescription", prescription);
      if (file) f.set("file", file);
      return api.upload("/reports", f);
    },
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title="Upload prescription / report">
      <div className="space-y-3">
        <Field label="Diagnosis">
          <Textarea rows={2} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
        </Field>
        <Field label="Prescription & advice">
          <Textarea rows={4} value={prescription} onChange={(e) => setPrescription(e.target.value)} />
        </Field>
        <Field label="Attachment (PDF, PNG or JPG, max 5 MB)">
          <Input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <ErrorNote error={m.error} />
        <div className="flex justify-end">
          <Button loading={m.isPending} disabled={diagnosis.length < 2 || prescription.length < 2} onClick={() => m.mutate()}>
            Save report
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function Reports() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["reports"], queryFn: () => api.get<Report[]>("/reports") });
  return (
    <div>
      <PageHeader title={user?.role === "DOCTOR" ? "Reports I've written" : "My prescriptions & reports"} />
      {q.isLoading && <Spinner />}
      <ErrorNote error={q.error} />
      {q.data?.length === 0 && <Empty title="No reports yet">Reports appear here after a consultation.</Empty>}
      <div className="space-y-4">
        {q.data?.map((r) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-stone-500">
                  {date(r.reportDate)} · {user?.role === "DOCTOR" ? r.patientName : r.doctorName}
                </p>
                <h2 className="font-semibold">{r.diagnosis}</h2>
              </div>
              {r.hasFile && (
                <Button size="sm" variant="secondary" onClick={() => downloadFile(`/reports/${r.id}/file`, r.fileName ?? `report-${r.id}`)}>
                  <Download className="size-4" /> {r.fileName}
                </Button>
              )}
            </div>
            <p className="mt-2 whitespace-pre-line text-stone-700">{r.prescription}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
