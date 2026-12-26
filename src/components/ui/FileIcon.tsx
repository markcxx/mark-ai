import { useId } from "react";
import type { FileKind } from "@/lib/types";

const kinds: Record<FileKind, [string, string, string]> = {
  docx: ["#2863cf", "#4c99f9", "W"],
  xlsx: ["#0f8058", "#33b482", "X"],
  markdown: ["#3765af", "#709de0", "MD"],
  pdf: ["#d64040", "#ff7562", "PDF"],
  html: ["#dc531e", "#ff8954", "</>"],
  code: ["#6847cb", "#a886fa", "{ }"],
  text: ["#68768a", "#98a3b1", "TXT"],
  image: ["#7853bd", "#b892ff", "IMG"],
  other: ["#848790", "#aab3bd", ""],
};

/** A single folded sheet with a readable format mark, even at 24px. */
export function FileIcon({ kind, size = 36 }: { kind: FileKind; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ink, fill, label] = kinds[kind];
  const office = kind === "docx" || kind === "xlsx";
  return (
    <span className={"file-icon " + kind} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 40 40" width={size} height={size} fill="none">
        <defs>
          <linearGradient id={uid} x1="0" y1="0" x2=".76" y2="1">
            <stop stopColor={fill} />
            <stop offset="1" stopColor={ink} />
          </linearGradient>
        </defs>
        <path
          d="M11 2.5H26L35.5 12v22A3.5 3.5 0 0 1 32 37.5H11A3.5 3.5 0 0 1 7.5 34V6A3.5 3.5 0 0 1 11 2.5Z"
          fill={fill}
          fillOpacity=".22"
          stroke={ink}
          strokeOpacity=".35"
        />
        <path d="M26 2v7.5a3 3 0 0 0 3 3h7Z" fill={fill} fillOpacity=".66" />
        {kind === "xlsx" ? (
          <path
            d="M14 15h17v16H14zM14 20.33h17M14 25.66h17M20 15v16m5-16v16"
            stroke={ink}
            strokeWidth="1.2"
            opacity=".65"
          />
        ) : (
          <path
            d="M13 12h8m-8 5h17m-17 5h17m-17 5h17m-17 5h11"
            stroke={ink}
            strokeOpacity=".56"
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        )}
        {label && (
          <>
            <rect
              x="2"
              y={office ? 15 : 19}
              width={office ? 21 : 28}
              height={office ? 21 : 16}
              rx="3.5"
              fill={ink}
              opacity=".18"
            />
            <rect
              x="2"
              y={office ? 14 : 18}
              width={office ? 21 : 28}
              height={office ? 21 : 16}
              rx="3.5"
              fill={"url(#" + uid + ")"}
            />
            <text
              fill="white"
              x={office ? 12.5 : 16}
              y={office ? 29.2 : 29.1}
              textAnchor="middle"
              fontFamily="Arial, sans-serif"
              fontSize={office ? 13 : 9.3}
              fontWeight="bold"
            >
              {label}
            </text>
          </>
        )}
      </svg>
    </span>
  );
}

/** Small, outlined document glyph for tabs and the inline open action. */
export function FileGlyph({ kind, size = 17 }: { kind: FileKind; size?: number }) {
  const [ink, , mark] = kinds[kind];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden
      style={{ color: ink }}
      fill="none"
    >
      <path
        d="M5 9V4.5C5 3.67 5.67 3 6.5 3h9L20 7.5v12c0 .83-.67 1.5-1.5 1.5h-12C5.67 21 5 20.33 5 19.5V18M15 3v4c0 .55.45 1 1 1h4"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <text
        x="1"
        y="16.5"
        fontFamily="Arial,sans-serif"
        fontSize={mark.length > 2 ? 6.7 : 7}
        fontWeight="700"
        fill="currentColor"
      >
        {kind === "docx" ? "DOC" : kind === "xlsx" ? "XLS" : mark || "FILE"}
      </text>
    </svg>
  );
}
