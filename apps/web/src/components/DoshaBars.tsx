import { DOSHA_COLORS } from "../lib/format";

export function DoshaBars({ values, title }: { values: Record<string, number>; title?: string }) {
  return (
    <div>
      {title && <p className="mb-2 text-sm font-medium text-stone-600">{title}</p>}
      <div className="space-y-2.5">
        {(["Vata", "Pitta", "Kapha"] as const).map((d) => (
          <div key={d}>
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium">{d}</span>
              <span className="tabular-nums text-stone-600">{values[d]?.toFixed(1)}%</span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-stone-100">
              <div className="h-full rounded-full transition-all" style={{ width: `${values[d] ?? 0}%`, backgroundColor: DOSHA_COLORS[d] }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
