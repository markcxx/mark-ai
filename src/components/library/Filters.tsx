import type { ReactNode } from "react";
export function Filters({
  items,
  value,
  change,
  children,
}: {
  items: string[];
  value: string;
  change: (s: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="filter-row">
      <div className="filter-line" role="group" aria-label="筛选">
        {items.map((item) => (
          <button
            key={item}
            aria-pressed={value === item}
            onClick={(e) => {
              change(item);
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
          >
            {item}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
