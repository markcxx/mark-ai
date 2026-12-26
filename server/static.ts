import { resolve } from "node:path";
import { access } from "node:fs/promises";
import serve from "@fastify/static";
import compress from "@fastify/compress";
import type { FastifyInstance } from "fastify";

/** Attach the Vite build after the API. Streaming handlers never enter this plugin. */
export async function registerStatic(app: FastifyInstance, root = resolve("dist")) {
  try {
    await access(resolve(root, "index.html"));
  } catch {
    throw Error("缺少工作台文件，请先运行 npm run build");
  }
  await app.register(async (pages) => {
    await pages.register(compress, {
      globalCompression: true,
      globalDecompression: false,
      encodings: ["gzip", "deflate"],
      threshold: 1024,
    });
    await pages.register(serve, {
      root,
      index: ["index.html"],
      cacheControl: false,
      setHeaders(reply, path) {
        const hashed = /[/\\]assets[/\\][^/\\]+-[\w-]{8,}\.[\w.]+$/.test(path);
        reply
          .header("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache")
          .header("X-Content-Type-Options", "nosniff")
          .header("Referrer-Policy", "no-referrer");
      },
    });
    pages.setNotFoundHandler((req, res) => {
      if (
        req.method === "GET" &&
        !/^\/api(?:\/|\?|$)/.test(req.url) &&
        req.headers.accept?.includes("text/html")
      )
        return res.code(200).sendFile("index.html");
      return res.code(404).send({ message: "没有找到页面或接口" });
    });
  });
}
