// CommonMark allows both backticks and tildes. Ignore examples inside longer fences.
export function openFence(line: string) {
  const start = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
  if (!start || (start[1][0] === "\x60" && start[2].includes("\x60"))) return;
  return { marker: start[1], language: start[2].trim().split(/\s+/, 1)[0].toLowerCase() };
}
export function closesFence(line: string, marker: string) {
  const token = line.trim();
  return (
    !line.startsWith("    ") &&
    token.startsWith(marker) &&
    (marker[0] === "~" ? /^~+$/ : /^\x60+$/).test(token)
  );
}
export function* completeFences(source: string) {
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const open = openFence(lines[i]);
    if (!open) continue;
    const first = i + 1;
    while (++i < lines.length && !closesFence(lines[i], open.marker)) {
      /* skip literal source */
    }
    if (i < lines.length) yield { language: open.language, text: lines.slice(first, i).join("\n") };
  }
}
export function isOpenCode(source: string, start?: number, end?: number) {
  if (start == null || end == null || end > source.length) return true;
  const lines = source.slice(start, end).split(/\r?\n/);
  const open = openFence(lines[0]);
  return !!open && (lines.length < 2 || !closesFence(lines[lines.length - 1], open.marker));
}
