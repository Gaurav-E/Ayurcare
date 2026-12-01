import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Badge, Card, Empty, ErrorNote, Input, PageHeader, Spinner, doshaTone } from "../../components/ui";
import { api } from "../../lib/api";
import { inr, titleCase } from "../../lib/format";
import type { Content } from "../../lib/types";

const COMMON = ["acidity", "insomnia", "stress", "constipation", "cough", "joint pain", "hair fall", "acne"];

export default function Remedies() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  const res = useQuery({
    queryKey: ["remedies", q],
    queryFn: () => api.get<{ remedies: Content[]; products: { id: number; name: string; price: number; category: string }[] }>(`/lifestyle/remedies?q=${encodeURIComponent(q)}`),
    enabled: q.length >= 2,
  });

  return (
    <div>
      <PageHeader title="Ayurvedic remedies" subtitle="Search simple home remedies and products for common ailments." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setParams(text.trim() ? { q: text.trim() } : {});
        }}
        className="relative max-w-xl"
      >
        <Search className="absolute left-3 top-2.5 size-5 text-stone-400" />
        <Input className="pl-10" placeholder="e.g. acidity, insomnia, cough" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search ailment" />
      </form>
      <div className="mt-3 flex flex-wrap gap-2">
        {COMMON.map((c) => (
          <button
            key={c}
            onClick={() => {
              setText(c);
              setParams({ q: c });
            }}
            className="rounded-full border border-stone-300 bg-white px-3 py-1 text-sm hover:bg-stone-50"
          >
            {c}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {!q && <Empty title="Search an ailment to get started" />}
        {res.isLoading && <Spinner />}
        <ErrorNote error={res.error} />
        {res.data && (
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <h2 className="font-semibold">Remedies ({res.data.remedies.length})</h2>
              {res.data.remedies.length === 0 && <Empty title={`No remedies found for “${q}”`} />}
              {res.data.remedies.map((r) => (
                <Card key={r.id}>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{r.title}</h3>
                    {r.dosha && <Badge tone={doshaTone(r.dosha)}>{titleCase(r.dosha)}</Badge>}
                  </div>
                  <p className="mt-1 text-stone-700">{r.body}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {r.ailments.map((a) => (
                      <Badge key={a}>{a}</Badge>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
            <div className="space-y-3">
              <h2 className="font-semibold">Related products</h2>
              {res.data.products.length === 0 && <p className="text-sm text-stone-500">None found.</p>}
              {res.data.products.map((p) => (
                <Link key={p.id} to={`/shop/${p.id}`} className="block rounded-xl border border-stone-200 bg-white p-4 hover:border-leaf-300">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-stone-500">
                    {p.category} · {inr(p.price)}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
      <p className="mt-8 text-xs text-stone-500">Home remedies are general guidance. Consult a doctor for persistent or serious symptoms.</p>
    </div>
  );
}
