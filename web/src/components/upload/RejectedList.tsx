export function RejectedList({ items }: { items: { name: string; reason: string }[] }) {
  if (items.length === 0) return null;
  return (
    <ul role="alert" className="space-y-1.5">
      {items.map((r, i) => (
        <li key={`${r.name}-${i}`} className="rounded-lg border-l-4 border-bad bg-bad-bg px-3 py-2 text-sm text-ink"><b>{r.name}</b>: <span>{r.reason}</span></li>
      ))}
    </ul>
  );
}
