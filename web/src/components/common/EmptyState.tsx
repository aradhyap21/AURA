export function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-card px-6 py-12 text-center">
      <h2 className="font-display text-2xl font-bold text-ink">{title}</h2>
      <p className="text-ink/80">{body}</p>
      {action}
    </div>
  );
}
