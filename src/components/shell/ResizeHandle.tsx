import { useRef } from "react";

export function ResizeHandle({
  value,
  min,
  max,
  reset,
  label,
  onChange,
  reverse = false,
}: {
  value: number;
  min: number;
  max: number;
  reset: number;
  label: string;
  onChange: (n: number) => void;
  reverse?: boolean;
}) {
  const initial = useRef({ x: 0, value });
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const scale = reverse ? -1 : 1;
  return (
    <div
      className={"resize-handle" + (reverse ? " reverse" : "")}
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      tabIndex={0}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      onDoubleClick={() => onChange(reset)}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          onChange(clamp(value + (e.key === "ArrowLeft" ? -8 : 8) * scale));
        }
      }}
      onPointerDown={(e) => {
        initial.current = { x: e.clientX, value };
        e.currentTarget.setPointerCapture(e.pointerId);
        document.body.classList.add("resizing");
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          onChange(clamp(initial.current.value + (e.clientX - initial.current.x) * scale));
      }}
      onLostPointerCapture={() => document.body.classList.remove("resizing")}
    />
  );
}
