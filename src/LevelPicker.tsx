export const levels = ["Beginner", "Intermediate", "Advanced"];

export function LevelPicker({
  level,
  select,
  description,
}: {
  level: number;
  select: (level: number) => void;
  description: string;
}) {
  return (
    <section className="card levelPicker">
      <div className="row wrap" role="group" aria-label="Puzzle difficulty">
        {levels.map((label, i) => (
          <button
            key={label}
            aria-pressed={level === i}
            onClick={() => select(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <p>{description}</p>
    </section>
  );
}
