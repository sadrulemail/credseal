import { formatDate } from '../lib/format';

/** Paired daily bars (issued vs verified) with a hover readout. Plain SVG, no chart library. */
export function ActivityChart({ data }: { data: { day: string; issued: number; verifications: number }[] }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.issued, d.verifications)));
  const width = 720;
  const height = 200;
  const pad = { top: 12, right: 8, bottom: 24, left: 32 };
  const inner = { w: width - pad.left - pad.right, h: height - pad.top - pad.bottom };
  const slot = inner.w / data.length;
  const bar = Math.max(2, slot / 2 - 2);
  const y = (value: number) => pad.top + inner.h - (value / max) * inner.h;
  const ticks = [0, Math.ceil(max / 2), max];
  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Credentials issued and verified per day, last 30 days"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#e2e8f0"
              strokeDasharray={tick ? '3 3' : undefined}
            />
            <text x={pad.left - 6} y={y(tick) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
              {tick}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = pad.left + i * slot + slot / 2;
          return (
            <g key={d.day}>
              <title>{`${formatDate(d.day, 'short')}: ${d.issued} issued, ${d.verifications} verified`}</title>
              <rect x={pad.left + i * slot} y={pad.top} width={slot} height={inner.h} fill="transparent" />
              <rect
                x={x - bar - 1}
                y={y(d.issued)}
                width={bar}
                height={pad.top + inner.h - y(d.issued)}
                rx={1.5}
                className="fill-navy-700"
              />
              <rect
                x={x + 1}
                y={y(d.verifications)}
                width={bar}
                height={pad.top + inner.h - y(d.verifications)}
                rx={1.5}
                className="fill-emerald-500"
              />
              {i % 7 === 0 && (
                <text x={x} y={height - 6} textAnchor="middle" className="fill-slate-400 text-[10px]">
                  {formatDate(d.day, 'short').replace(/ \d{4}$/, '')}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-navy-700" /> Issued
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-emerald-500" /> Verified
        </span>
      </figcaption>
    </figure>
  );
}

/** Horizontal share bars for a small breakdown (verification methods, verdicts). */
export function Breakdown({ items }: { items: { label: string; value: number; color: string }[] }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!total) return <p className="text-sm text-slate-500">No data in the last 30 days.</p>;
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
        {items.map((item) => (
          <div key={item.label} style={{ width: `${(item.value / total) * 100}%`, background: item.color }} />
        ))}
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {items
          .filter((item) => item.value)
          .map((item) => (
            <li key={item.label} className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-slate-600">
                <span className="size-2.5 rounded-sm" style={{ background: item.color }} />
                {item.label}
              </span>
              <span className="font-medium text-slate-900 tabular-nums">
                {item.value}{' '}
                <span className="text-slate-400">({Math.round((item.value / total) * 100)}%)</span>
              </span>
            </li>
          ))}
      </ul>
    </div>
  );
}
