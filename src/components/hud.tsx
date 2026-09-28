type Metric = {
  label: string;
  value: string;
  level?: number;
};

type HudProps = {
  left: Metric[];
  right: Metric[];
  status: { label: string; value: string };
};

function MetricList({ items }: { items: Metric[] }) {
  return (
    <dl className="grid gap-2.5">
      {items.map((item) => (
        <div key={item.label} className="space-y-1">
          <div className="flex items-baseline justify-between gap-6">
            <dt className="hud hud-label">{item.label}</dt>
            <dd className="hud glow-text tabular-nums">{item.value}</dd>
          </div>
          {item.level === undefined ? null : (
            <div className="h-px w-full bg-vector-line">
              <div
                className="h-px bg-neon shadow-[0_0_6px_rgba(34,229,255,0.8)]"
                style={{ width: `${Math.round(item.level * 100)}%` }}
              />
            </div>
          )}
        </div>
      ))}
    </dl>
  );
}

export function Hud({ left, right, status }: HudProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-[1fr_auto_1fr] sm:items-start sm:gap-10">
      <MetricList items={left} />

      <div className="order-first sm:order-none sm:w-56 sm:text-center">
        <p className="hud hud-label">SYSTEM</p>
        <p className="hud glow-text mt-1">{status.value}</p>
        <p className="hud text-vector-mid mt-3 text-[0.7rem]">
          {status.label}
        </p>
      </div>

      <MetricList items={right} />
    </div>
  );
}

export const flightHud = {
  left: [
    { label: "SCORE", value: "0000" },
    { label: "TIME", value: "0:00" },
    { label: "FUEL", value: "0000", level: 1 },
  ],
  right: [
    { label: "ALTITUDE", value: "0313", level: 0.62 },
    { label: "HORIZONTAL SPEED", value: "346", level: 0.35 },
    { label: "VERTICAL SPEED", value: "48", level: 0.12 },
  ],
};
