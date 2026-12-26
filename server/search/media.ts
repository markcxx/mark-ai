import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { serviceKey } from "../db";
import { actor } from "../auth";
import { ensure } from "../errors";
import { fetchWeb, webUrl } from "../ai/network";
import { clientSignal } from "../ai/services";
import { publicResourceUrl } from "./web-assets";

// Bind every address to its search result owner. The endpoint cannot be
// used to relay arbitrary URLs supplied by a browser.
function sign(user: string, url: string) {
  return createHmac("sha256", serviceKey("web-images"))
    .update(JSON.stringify([user, url]))
    .digest();
}
export function imageRoute(user: string, url: string) {
  const address = publicResourceUrl(url);
  if (!address || !address.startsWith("https://") || address.length > 3000) return undefined;
  return (
    "/api/web-image?" +
    new URLSearchParams({ url: address, signature: sign(user, address).toString("base64url") })
  );
}
const limit = 8 * 1024 * 1024;
const allowed = new Map([
  ["png", "image/png"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["heif", "image/avif"],
]);
export async function loadImage(raw: string, signal: AbortSignal, fetchImage = fetchWeb) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
  let url = webUrl(raw);
  for (let hop = 0; hop <= 3; hop++) {
    ensure(url.protocol === "https:", "请使用安全的图片地址");
    const res = await fetchImage(url, {
      headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif" },
      signal: timeout,
    });
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      await res.body?.cancel();
      const next = res.headers.get("location");
      ensure(next, "图片地址不可用", 502);
      url = webUrl(new URL(next, url).href);
      continue;
    }
    if (!res.ok || Number(res.headers.get("content-length")) > limit) {
      await res.body?.cancel();
      ensure(false, "来源图片暂时不可用", 502);
    }
    ensure(res.body, "来源图片为空", 502);
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of res.body) {
      size += chunk.length;
      ensure(size <= limit, "来源图片过大", 413);
      chunks.push(Buffer.from(chunk));
    }
    const bytes = Buffer.concat(chunks);
    const { default: sharp } = await import("sharp");
    const meta = bytes.length
      ? await sharp(bytes, { limitInputPixels: 36_000_000 })
          .metadata()
          .catch(() => null)
      : null;
    const mime = meta && allowed.get(meta.format);
    ensure(
      mime &&
        meta.width > 0 &&
        meta.height > 0 &&
        (meta.format !== "heif" || meta.compression === "av1"),
      "该格式无法预览",
      415,
    );
    return { bytes, mime };
  }
  throw new Error("图片重定向过多");
}

export function registerWebImages(app: FastifyInstance) {
  app.get(
    "/api/web-image",
    { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = actor(req);
      const { url, signature } = z
        .object({ url: z.string().url().max(3000), signature: z.string().max(60) })
        .parse(req.query);
      const token = Buffer.from(signature, "base64url");
      const expected = sign(user.id, url);
      ensure(
        expected.length === token.length && timingSafeEqual(expected, token),
        "图片不在本次搜索结果中",
        403,
      );
      const { bytes, mime } = await loadImage(url, clientSignal(req, reply));
      return reply
        .type(mime)
        .header("Content-Security-Policy", "default-src 'none'; sandbox")
        .header("Cache-Control", "private, max-age=1800")
        .header("Cross-Origin-Resource-Policy", "same-origin")
        .send(bytes);
    },
  );
}
