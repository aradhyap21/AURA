const ROLES = [
  { title: "Study material", body: "Lecture slides and notes. AURA builds topics and notes from these." },
  { title: "Past paper", body: "Old exam papers. They show which topics are asked most often." },
  { title: "Syllabus", body: "Your unit list. AURA flags syllabus topics that no file covers." },
];

export function RoleExplainer() {
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {ROLES.map((r) => (
        <li key={r.title} className="rounded-xl border border-line bg-chip p-3">
          <p className="text-sm font-semibold text-ink">{r.title}</p>
          <p className="mt-1 text-xs text-ink">{r.body}</p>
        </li>
      ))}
    </ul>
  );
}
