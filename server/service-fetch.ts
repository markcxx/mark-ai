import { EnvHttpProxyAgent } from "undici";
import { RequestError } from "./errors";

let agent: EnvHttpProxyAgent | undefined;

export function shouldUseDevelopmentProxy(url: string | URL, env: NodeJS.ProcessEnv = process.env) {
  if (
    env.NODE_ENV !== "development" ||
    /^(1|yes|true|on)$/i.test(env.MARKAI_DISABLE_ENV_PROXY || "")
  )
    return false;
  if (!env.HTTP_PROXY && !env.HTTPS_PROXY && !env.https_proxy && !env.http_proxy) return false;
  const host = new URL(url).hostname;
  return !/^(?:127\.[\d.]+|localhost|\[::1\])$/i.test(host);
}

// Only administrator-configured services use the development proxy. User-provided
// webpage and media URLs retain their own validated DNS dispatcher.
export async function serviceFetch(url: string | URL, init: RequestInit) {
  const options: RequestInit & { dispatcher?: EnvHttpProxyAgent } = { ...init, redirect: "error" };
  if (shouldUseDevelopmentProxy(url)) {
    agent ??= new EnvHttpProxyAgent();
    options.dispatcher = agent;
  }
  try {
    return await fetch(url, options);
  } catch (error) {
    const code = (error as { cause?: { code?: string } })?.cause?.code;
    if (code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT")
      throw new RequestError(504, "连接服务商超时，请检查接口地址或服务器网络");
    if (code === "ENOTFOUND" || code === "EAI_AGAIN")
      throw new RequestError(502, "无法解析服务商地址，请核对域名");
    if (code === "ECONNREFUSED")
      throw new RequestError(502, "服务拒绝连接，请检查服务地址、端口和网络代理");
    throw error;
  }
}
