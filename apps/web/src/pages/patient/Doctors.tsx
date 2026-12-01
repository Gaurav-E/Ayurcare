import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button, Card, Empty, ErrorNote, Field, Input, PageHeader, Spinner, Textarea, cx } from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { date, inr, time } from "../../lib/format";
import type { Appointment, Doctor, Slot } from "../../lib/types";

export function DoctorList() {
  const [search, setSearch] = useState("");
  const q = useQuery({ queryKey: ["doctors", search], queryFn: () => api.get<Doctor[]>(`/doctors?search=${encodeURIComponent(search)}`) });
  return (
    <div>
      <PageHeader title="Find an Ayurvedic doctor" subtitle="Verified practitioners. Your dosha report is shared with the doctor you book." />
      <div className="relative mb-6 max-w-md">
        <Search className="absolute left-3 top-2.5 size-5 text-stone-400" />
        <Input className="pl-10" placeholder="Search by name or specialization" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {q.isLoading && <Spinner />}
      <ErrorNote error={q.error} />
      {q.data?.length === 0 && <Empty title="No doctors match your search" />}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {q.data?.map((d) => (
          <Link key={d.id} to={`/doctors/${d.id}`} className="block">
            <Card className="h-full transition hover:border-leaf-300 hover:shadow">
              <div className="flex items-center gap-3">
                <div className="grid size-12 place-items-center rounded-full bg-leaf-100 font-semibold text-leaf-800">{d.name?.split(" ")[1]?.[0]}</div>
                <div>
                  <p className="font-semibold">{d.name}</p>
                  <p className="text-sm text-stone-600">{d.specialization}</p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 text-sm text-stone-600">{d.bio}</p>
              <div className="mt-4 flex items-center justify-between text-sm">
                <span>
                  {d.experienceYears} yrs · {inr(d.consultationFee)}
                </span>
                <span className="flex items-center gap-1 text-amber-600">
                  <Star className="size-4 fill-current" /> {d.rating ?? "New"} {d.reviews ? `(${d.reviews})` : ""}
                </span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

interface DoctorDetailT extends Doctor {
  availableSlots: Slot[];
  recentReviews: { rating: number; comment: string; by: string; createdAt: string }[];
}

export function SlotPicker({ slots, selected, onSelect }: { slots: Slot[]; selected: number | null; onSelect: (id: number) => void }) {
  const byDay = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of slots) {
      const k = new Date(s.startsAt).toDateString();
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
  }, [slots]);
  if (!slots.length) return <Empty title="No open slots right now">Check back soon.</Empty>;
  return (
    <div className="space-y-4">
      {byDay.map(([day, list]) => (
        <div key={day}>
          <p className="mb-2 text-sm font-medium text-stone-600">{date(list[0].startsAt)}</p>
          <div className="flex flex-wrap gap-2">
            {list.map((s) => (
              <button
                key={s.id}
                onClick={() => onSelect(s.id)}
                className={cx(
                  "rounded-lg border px-3 py-1.5 text-sm tabular-nums",
                  selected === s.id ? "border-leaf-600 bg-leaf-600 text-white" : "border-stone-300 bg-white hover:border-leaf-400",
                )}
              >
                {time(s.startsAt)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DoctorDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [slotId, setSlotId] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const q = useQuery({ queryKey: ["doctor", id], queryFn: () => api.get<DoctorDetailT>(`/doctors/${id}`) });
  const book = useMutation({
    mutationFn: () => api.post<Appointment>("/appointments", { slotId, reason: reason || undefined }),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
      navigate(`/appointments/${a.id}`);
    },
    onError: () => qc.invalidateQueries({ queryKey: ["doctor", id] }),
  });
  if (q.isLoading) return <Spinner />;
  if (q.error) return <ErrorNote error={q.error} />;
  const d = q.data!;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-1">
        <Card>
          <div className="grid size-16 place-items-center rounded-full bg-leaf-100 text-xl font-semibold text-leaf-800">{d.name?.split(" ")[1]?.[0]}</div>
          <h1 className="mt-3 font-display text-2xl font-semibold">{d.name}</h1>
          <p className="text-stone-600">{d.specialization}</p>
          <p className="mt-1 text-sm text-stone-500">
            {d.qualification} · {d.experienceYears} years
          </p>
          <p className="mt-3 text-stone-700">{d.bio}</p>
          <p className="mt-4 font-semibold">{inr(d.consultationFee)} per consultation</p>
        </Card>
        <Card>
          <h2 className="font-semibold">
            Reviews {d.rating && <span className="text-amber-600">★ {d.rating}</span>}
          </h2>
          {d.recentReviews.length === 0 && <p className="mt-2 text-sm text-stone-500">No reviews yet.</p>}
          <ul className="mt-2 space-y-3">
            {d.recentReviews.map((r, i) => (
              <li key={i} className="text-sm">
                <span className="text-amber-600">{"★".repeat(r.rating)}</span> <span className="text-stone-500">{r.by}</span>
                <p className="text-stone-700">{r.comment}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Card className="lg:col-span-2">
        <h2 className="mb-4 text-lg font-semibold">Book a consultation</h2>
        <SlotPicker slots={d.availableSlots} selected={slotId} onSelect={setSlotId} />
        {user?.role === "PATIENT" ? (
          <div className="mt-6 space-y-3">
            <Field label="Reason for visit (optional)">
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. acidity after meals, poor sleep" />
            </Field>
            <ErrorNote error={book.error} />
            <Button disabled={!slotId} loading={book.isPending} onClick={() => book.mutate()}>
              Confirm booking
            </Button>
          </div>
        ) : (
          <p className="mt-6 text-sm text-stone-600">
            <Link to="/login" state={{ from: `/doctors/${id}` }} className="text-leaf-700 underline">
              Sign in as a patient
            </Link>{" "}
            to book.
          </p>
        )}
      </Card>
    </div>
  );
}
