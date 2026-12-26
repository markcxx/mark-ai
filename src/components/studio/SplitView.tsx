import { type ReactNode, useState } from "react";
import { ArrowLeft, ChevronDown, Search, X } from "lucide-react";
import { IconButton } from "@/components/ui/Controls";
import "@/styles/split.css";

export function FilterInput({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label className="studio-filter row">
      <Search size={15} />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            change("");
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      />
      {value && <IconButton label="清空筛选" icon={X} size={14} onClick={() => change("")} />}
    </label>
  );
}
export function SplitView({
  title,
  current,
  children,
  list,
}: {
  title: string;
  current: string;
  children: ReactNode;
  list: (close: () => void) => ReactNode;
}) {
  const [browsing, setBrowsing] = useState(false);
  return (
    <div className="split-layout" data-browsing={browsing}>
      <aside>
        <button className="split-back" onClick={() => setBrowsing(false)}>
          <ArrowLeft size={16} />
          {current}
        </button>
        {list(() => setBrowsing(false))}
      </aside>
      <div className="split-view" key={current}>
        <button className="split-back" onClick={() => setBrowsing(true)}>
          {title}
          <ChevronDown size={15} />
        </button>
        <div className="split-content">{children}</div>
      </div>
    </div>
  );
}
