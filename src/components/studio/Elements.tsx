import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Hint } from "@/components/ui/Controls";

export type Tone =
  "blue" | "violet" | "orange" | "emerald" | "amber" | "rose" | "cyan" | "indigo" | "neutral";

export function PageActions({
  actions,
  stats,
  badge,
}: {
  actions?: ReactNode;
  stats?: { label: string; value: ReactNode; tone?: Tone }[];
  badge?: ReactNode;
}) {
  if (!actions && !stats?.length) return null;
  return (
    <div className="page-tools row">
      {stats?.length ? (
        <dl>
          {stats.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        badge
      )}
      {actions && <div className="row tool-trailing">{actions}</div>}
    </div>
  );
}
export function KpiGrid({
  items,
}: {
  items: {
    label: string;
    value: ReactNode;
    sub?: ReactNode;
    icon?: LucideIcon;
    tone?: Tone;
    active?: boolean;
    onClick?: () => void;
  }[];
}) {
  return (
    <div className="kpi-grid">
      {items.map((item) => {
        const Icon = item.icon;
        const Tag = item.onClick ? "button" : "div";
        return (
          <Tag
            key={item.label}
            type={item.onClick ? "button" : undefined}
            aria-pressed={item.onClick ? item.active : undefined}
            onClick={item.onClick}
            className={"kpi-card tone-" + (item.tone ?? "blue")}
          >
            <div className="row spread">
              <span className="kpi-label">{item.label}</span>
              {Icon && (
                <span className="kpi-icon" aria-hidden>
                  <Icon size={15} />
                </span>
              )}
            </div>
            <strong className="kpi-value latin">{item.value}</strong>
            {item.sub && <span className="kpi-sub">{item.sub}</span>}
          </Tag>
        );
      })}
    </div>
  );
}

export function Section({
  title,
  icon: Icon,
  aside,
  badge,
  tone,
  description,
  children,
  className = "",
}: {
  title: string;
  icon?: LucideIcon;
  aside?: ReactNode;
  badge?: ReactNode;
  tone?: Tone;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={
        "preference-section" + (tone ? " tone-" + tone : "") + (className ? " " + className : "")
      }
    >
      <div data-setting={title} className="section-title row spread">
        <div className="section-heading">
          <h2 className="row">
            {Icon && (
              <span aria-hidden className="group-symbol">
                <Icon size={16} strokeWidth={1.8} />
              </span>
            )}
            <span>{title}</span>
            {badge}
          </h2>
          {description && <p className="section-description">{description}</p>}
        </div>
        {aside && <div className="section-aside row">{aside}</div>}
      </div>
      <div className="section-body">{children}</div>
    </section>
  );
}
export function Jump({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="inline-jump" onClick={onClick}>
      {children}
      <ChevronRight size={14} />
    </button>
  );
}

export function BadgeText({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "success" | "neutral" | "danger" | "warning" | "blue" | "violet" | "orange";
}) {
  return <span className={"ui-badge is-" + tone}>{children}</span>;
}
export function OptionDot({
  name,
  color,
  current,
  onClick,
}: {
  name: string;
  color: string;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <Hint label={name}>
      <button
        type="button"
        className="option-dot"
        aria-label={name}
        aria-pressed={current}
        onClick={onClick}
      >
        <span style={{ background: color }}>
          {current && (
            <svg viewBox="0 0 16 16" width={15} height={15}>
              <path
                d="M3.5 8l3 3L13 4.5"
                fill="none"
                stroke={color === "var(--text)" ? "var(--panel)" : "white"}
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </span>
      </button>
    </Hint>
  );
}

export function Slider({
  label,
  value,
  change,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
}: {
  label: string;
  value: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const position = ((value - min) / (max - min)) * 100 + "%";
  return (
    <div className="studio-slider row">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        step={step}
        onChange={(e) => change(Number(e.target.value))}
        style={{
          background:
            "linear-gradient(to right,var(--studio-accent) " +
            position +
            ",var(--active) " +
            position +
            ")",
        }}
      />
      <output>
        {value}
        {unit}
      </output>
    </div>
  );
}
export function TextTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string, number?])[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="line-tabs" role="group" aria-label={label}>
      {options.map(([id, title, count]) => (
        <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>
          {title}
          {count !== undefined && <span>{count}</span>}
        </button>
      ))}
    </div>
  );
}
