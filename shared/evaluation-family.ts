const effort =
  /^(?:no[n-]*reasoning|no thinking|reasoning|thinking|adaptive|minimal|low|medium|high|xhigh|x-high|max|extra high|very high|very low|persistent|default fallback|non-thinking)$/i;
export function family(name: string) {
  return name
    .replace(/\s*\(([^)]*)\)/g, (whole, details: string) => {
      const parts = details
        .split(",")
        .map((p) => p.trim())
        .filter((p) => !effort.test(p));
      return parts.length === details.split(",").length
        ? whole
        : parts.length
          ? " (" + parts.join(", ") + ")"
          : "";
    })
    .trim();
}

export function effortLabel(name: string) {
  return Array.from(name.matchAll(/\(([^)]+)\)/g))
    .flatMap((m) => m[1].split(","))
    .map((s) => s.trim())
    .filter((s) => effort.test(s) && !/^default fallback$/i.test(s))
    .join(", ");
}
