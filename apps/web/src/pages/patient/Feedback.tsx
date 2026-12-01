import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, ErrorNote, Field, PageHeader, Select, Textarea, statusTone } from "../../components/ui";
import { api } from "../../lib/api";
import { date, titleCase } from "../../lib/format";
import type { Appointment } from "../../lib/types";

interface FeedbackRow {
  id: number;
  rating: number;
  category: string;
  comment: string;
  status: string;
  adminNote: string | null;
  createdAt: string;
  doctor: { user: { firstName: string; lastName: string } } | null;
}

export default function Feedback() {
  const qc = useQueryClient();
  const mine = useQuery({ queryKey: ["feedback", "mine"], queryFn: () => api.get<FeedbackRow[]>("/feedback/mine") });
  const past = useQuery({ queryKey: ["appointments", "past-completed"], queryFn: () => api.get<Appointment[]>("/appointments?status=COMPLETED") });
  const doctors = [...new Map((past.data ?? []).map((a) => [a.doctor.id, a.doctor])).values()];
  const [category, setCategory] = useState("APP");
  const [doctorId, setDoctorId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const send = useMutation({
    mutationFn: () => api.post("/feedback", { category, rating, comment, doctorId: category === "DOCTOR" && doctorId ? Number(doctorId) : undefined }),
    onSuccess: () => {
      setComment("");
      qc.invalidateQueries({ queryKey: ["feedback"] });
    },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <PageHeader title="Share feedback" subtitle="Rate a doctor you consulted, or tell us about the app, products or delivery." />
        <Card>
          <div className="space-y-4">
            <Field label="About">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="APP">The AyurCare app</option>
                <option value="DOCTOR">A doctor</option>
                <option value="PRODUCTS">Products</option>
                <option value="DELIVERY">Delivery</option>
                <option value="OTHER">Something else</option>
              </Select>
            </Field>
            {category === "DOCTOR" && (
              <Field label="Doctor" hint={doctors.length ? undefined : "You can rate a doctor after a completed consultation."}>
                <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  <option value="">Choose…</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <div>
              <span className="mb-1 block text-sm font-medium text-stone-700">Rating</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}>
                    <Star className={`size-7 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-stone-300"}`} />
                  </button>
                ))}
              </div>
            </div>
            <Field label="Comments">
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} />
            </Field>
            <ErrorNote error={send.error} />
            {send.isSuccess && <p className="text-sm text-leaf-700">Thank you for your feedback!</p>}
            <Button loading={send.isPending} disabled={comment.trim().length < 3 || (category === "DOCTOR" && !doctorId)} onClick={() => send.mutate()}>
              Submit
            </Button>
          </div>
        </Card>
      </div>
      <div className="lg:pt-[92px]">
        <h2 className="mb-3 font-semibold">Your past feedback</h2>
        <div className="space-y-3">
          {mine.data?.map((f) => (
            <Card key={f.id}>
              <div className="flex items-center justify-between">
                <span className="text-amber-500">{"★".repeat(f.rating)}</span>
                <Badge tone={statusTone(f.status)}>{titleCase(f.status)}</Badge>
              </div>
              <p className="mt-1 text-sm text-stone-500">
                {f.doctor ? `Dr. ${f.doctor.user.firstName} ${f.doctor.user.lastName}` : titleCase(f.category)} · {date(f.createdAt)}
              </p>
              <p className="mt-1">{f.comment}</p>
              {f.adminNote && <p className="mt-2 rounded-lg bg-stone-50 p-2 text-sm text-stone-600">Response: {f.adminNote}</p>}
            </Card>
          ))}
          {mine.data?.length === 0 && <p className="text-sm text-stone-500">Nothing yet.</p>}
        </div>
      </div>
    </div>
  );
}
