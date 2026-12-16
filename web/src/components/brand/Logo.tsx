export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display text-2xl font-bold tracking-tight text-ink ${className}`}>
      aura<span className="text-accent">.</span>
    </span>
  );
}
