// Shared building blocks of the channel stats pages.
export function Card({ title, actions, children }) {
  return (
    <div className="space-y-4 rounded-xl border border-line bg-card p-4 sm:p-5">
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-ink">{title}</h3>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function Tile({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <p className="text-xl font-bold tabular-nums text-ink sm:text-2xl">{value}</p>
      <p className="text-sm text-muted">{label}</p>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  );
}
