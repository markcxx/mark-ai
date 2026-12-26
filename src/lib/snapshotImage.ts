/** Export the complete document even when only the first screen is visible. */
export async function snapshotImage(element: HTMLElement) {
  const { toBlob } = await import("html-to-image");
  await Promise.all(Array.from(element.querySelectorAll("img"), (img) => img.decode()));
  const height = element.scrollHeight;
  const width = element.clientWidth;
  const pixelRatio = Math.min(2, 16000 / height);
  if (pixelRatio < 1) throw new Error("long-image");
  const blob = await toBlob(element, {
    width,
    height,
    pixelRatio,
    skipFonts: true,
    backgroundColor: "#fff",
    style: { borderRadius: "0", boxShadow: "none", margin: "0" },
  });
  if (!blob) throw new Error("empty-image");
  return blob;
}
