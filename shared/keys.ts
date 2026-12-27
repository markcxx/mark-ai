/** Accept existing comma-separated settings and multi-line pastes. */
export function splitKeys(...values: (string | undefined)[]) {
  return [
    ...new Set(
      values
        .flatMap((value) => (value ?? "").split(/[,，\r\n]+/))
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
}
export const maxKeys = 128;
