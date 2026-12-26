import { domainTint } from "@/lib/sourceDetails";
import { useRuntime } from "@/stores/runtime";
import { useState } from "react";
import { emojiPath } from "@/lib/assets";
import type { CSSProperties } from "react";
import { Boxes } from "lucide-react";
import type { Source } from "@/lib/types";
import { getModel } from "@/data/catalog";
import { useSettings } from "@/stores/settings";

export function Brand({ size = 25 }: { size?: number }) {
  return (
    <span className="brand" style={{ fontSize: Math.round(size * 0.62) }}>
      <img width={size} height={size} src="/images/markai-fold.svg" alt="" />
      MarkAI
    </span>
  );
}
export function ModelIcon({ id, size = 18 }: { id: string; size?: number }) {
  const model = getModel(id);
  return <ProviderMark logo={model.logo} color={model.color} size={size} />;
}
export function ProviderMark({
  logo,
  color,
  size = 18,
}: {
  logo: string;
  color?: string;
  size?: number;
}) {
  if (logo === "custom") return <Boxes size={size} />;
  const url = "/images/model-icons/" + logo + ".svg";
  if (logo.endsWith("-color"))
    return <img className="model-icon" src={url} alt="" width={size} height={size} />;
  return (
    <span
      aria-hidden
      className="model-icon"
      style={{
        width: size,
        height: size,
        maskImage: "url(" + url + ")",
        background: color ?? "var(--text)",
      }}
    />
  );
}
export function Avatar({ size = 30 }: { size?: number }) {
  const name = useSettings((p) => p.userName);
  const avatar = useSettings((p) => p.avatar);
  const image = useRuntime((s) => s.actor?.avatar);
  const [failed, error] = useState("");
  if (
    avatar === "account" &&
    image &&
    image !== failed &&
    /^(?:https:\/\/|data:image\/(?:webp|png|jpeg);base64,)/i.test(image)
  )
    return (
      <img
        className="avatar"
        referrerPolicy="no-referrer"
        alt=""
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          objectFit: "cover",
        }}
        onError={() => error(image)}
        src={image}
      />
    );
  if (avatar !== "initials" && avatar !== "account")
    return (
      <span
        className="avatar with-art"
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }}
      >
        <img
          src={emojiPath(avatar)}
          alt=""
          width={Math.round(size * 0.86)}
          height={Math.round(size * 0.86)}
        />
      </span>
    );
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w.slice(0, 1))
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function SourceMark({ source }: { source: Source }) {
  const [failed, setFailed] = useState("");
  const image =
    source.favicon &&
    source.favicon !== failed &&
    (source.favicon.startsWith("https://") || source.favicon.startsWith("/api/web-image?"))
      ? source.favicon
      : null;
  return (
    <span
      className="source-mark"
      aria-hidden
      style={{ "--mark": domainTint(source) } as CSSProperties}
    >
      {image ? (
        <img
          src={image}
          referrerPolicy="no-referrer"
          loading="lazy"
          alt=""
          onError={() => setFailed(image)}
        />
      ) : (
        source.mark
      )}
    </span>
  );
}
export function SourceStack({ sources }: { sources: Source[] }) {
  return (
    <span className="source-stack" aria-hidden>
      {sources
        .filter((s, i) => sources.findIndex((x) => x.site === s.site) === i)
        .slice(0, 3)
        .map((source) => (
          <SourceMark source={source} key={source.id} />
        ))}
    </span>
  );
}
export { FileIcon } from "./FileIcon";
