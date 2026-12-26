import type { Route } from "../catalog";
import { ensure } from "../errors";
import type { Library } from "../storage/files";
import { baseEndpoint as base } from "../../shared/endpoint";
import { attemptRoutes } from "./failover";
import { media, upstream } from "./network";
import { imageData, type Image } from "./wire";

export async function renderImage(
  library: Library,
  route: Route,
  prompt: string,
  source: Image | undefined,
  signal: AbortSignal,
) {
  const { bytes, ext } = await imageBytes(route, prompt, source, signal);
  return library.put("MarkAI-" + Date.now() + "." + ext, "image/" + ext, bytes, "output");
}
export function imageBytes(
  route: Route,
  prompt: string,
  source: Image | undefined,
  signal: AbortSignal,
) {
  return attemptRoutes(route, signal, (target, accepted) =>
    renderOnTarget(target, prompt, source, signal, accepted),
  );
}
async function renderOnTarget(
  route: Route,
  prompt: string,
  source: Image | undefined,
  signal: AbortSignal,
  accepted: () => void,
) {
  const { provider: p, model: m } = route;
  const model = m.remoteId;
  const endpoint = p.imageEndpoint || p.endpoint;
  const dash =
    /^(wan|qwen-image)/i.test(model) &&
    (/\.aliyuncs\.com$/.test(new URL(endpoint).hostname) ||
      endpoint.includes("multimodal-generation"));
  let bytes: Buffer;
  if (dash) {
    const url = new URL(endpoint);
    url.pathname = "/api/v1/services/aigc/multimodal-generation/generation";
    const content = [...(source ? [{ image: imageData(source) }] : []), { text: prompt }];
    const body = {
      model,
      input: { messages: [{ role: "user", content }] },
      parameters: { n: 1, size: "1024*1024", watermark: false },
    };
    const response = await upstream(p, "openai", url.href, body, signal, "explicit-rejection");
    accepted();
    const result = await response.json();
    const link = result?.output?.choices?.[0]?.message?.content?.find(
      (v: { image?: string }) => v.image,
    )?.image;
    ensure(link, "模型没有返回图像，请修改描述或参考图片", 502);
    bytes = (await media(link, "image", signal)).bytes;
  } else {
    const url = base(endpoint) + "/images/" + (source ? "edits" : "generations");
    const form = new FormData();
    if (source) {
      ensure(/^image\/(png|jpeg|webp)$/.test(source.mime), "编辑仅支持 PNG、JPEG 和 WebP");
      form.append("model", model);
      form.append("prompt", prompt);
      form.append(
        "image",
        new Blob([Uint8Array.from(Buffer.from(source.data, "base64"))], { type: source.mime }),
        "image." + source.mime.split("/")[1],
      );
    }
    const response = await upstream(
      p,
      "openai",
      url,
      source ? form : { model, prompt, n: 1, size: "1024x1024" },
      signal,
      "explicit-rejection",
    );
    accepted();
    const item = (await response.json())?.data?.[0];
    ensure(item?.b64_json || item?.url, "模型未返回图像，请重试", 502);
    bytes = item.b64_json
      ? Buffer.from(item.b64_json, "base64")
      : (await media(item.url, "image", signal)).bytes;
  }
  const ext =
    bytes[0] === 255 && bytes[1] === 216
      ? "jpeg"
      : bytes.toString("ascii", 8, 12) === "WEBP"
        ? "webp"
        : bytes[0] === 137 && bytes.toString("ascii", 1, 4) === "PNG"
          ? "png"
          : "";
  ensure(ext, "图像格式不受支持", 502);
  return { bytes, ext };
}
