import http from "node:http";
import https from "node:https";

const ipv4HttpsAgent = new https.Agent({
  keepAlive: true,
  maxSockets: 16,
  family: 4,
});

const ipv4HttpAgent = new http.Agent({
  keepAlive: true,
  maxSockets: 16,
  family: 4,
});

const MAX_RETRIES = 2;

function isRetryableNetworkError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  return (
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "EPIPE" ||
    code === "EAI_AGAIN"
  );
}

async function normalizeBody(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  method: string
): Promise<Buffer | null> {
  const reqObj = input instanceof Request ? input : null;
  const rawBody =
    init?.body !== undefined
      ? init.body
      : reqObj && method !== "GET" && method !== "HEAD"
        ? await reqObj.arrayBuffer()
        : null;

  if (rawBody === null || rawBody === undefined) return null;
  if (typeof rawBody === "string") return Buffer.from(rawBody, "utf8");
  if (Buffer.isBuffer(rawBody)) return rawBody;
  if (rawBody instanceof ArrayBuffer) return Buffer.from(rawBody);
  if (ArrayBuffer.isView(rawBody)) {
    return Buffer.from(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength);
  }
  if (rawBody instanceof URLSearchParams) {
    return Buffer.from(rawBody.toString(), "utf8");
  }
  if (typeof (rawBody as Blob).arrayBuffer === "function") {
    return Buffer.from(await (rawBody as Blob).arrayBuffer());
  }
  return Buffer.from(String(rawBody), "utf8");
}

function sendOnce(
  url: URL,
  method: string,
  headers: Record<string, string>,
  bodyBuf: Buffer | null,
  signal: AbortSignal | null | undefined
): Promise<Response> {
  const isHttps = url.protocol === "https:";
  const transport = isHttps ? https : http;

  return new Promise<Response>((resolve, reject) => {
    const req = transport.request(
      url,
      {
        method,
        headers,
        agent: isHttps ? ipv4HttpsAgent : ipv4HttpAgent,
        family: 4,
        timeout: 25_000,
        signal: signal ?? undefined,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        });
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          const resHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (Array.isArray(v)) {
              for (const item of v) resHeaders.append(k, item);
            } else if (v !== undefined) {
              resHeaders.set(k, v);
            }
          }
          const status = res.statusCode ?? 200;
          const noBody = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(noBody ? null : new Uint8Array(buf), {
              status,
              statusText: res.statusMessage ?? "",
              headers: resHeaders,
            })
          );
        });
      }
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Request timed out after 25s (${url.hostname})`));
    });
    req.on("error", reject);

    if (bodyBuf && bodyBuf.byteLength > 0) {
      req.write(bodyBuf);
    }
    req.end();
  });
}

/**
 * IPv4-first server fetch wrapper for Supabase clients running in Node.js.
 * Avoids Node/undici Happy Eyeballs IPv6 connect timeouts (UND_ERR_CONNECT_TIMEOUT)
 * observed on Windows / dual-stack networks talking to *.supabase.co.
 */
export async function supabaseServerFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  if (typeof window !== "undefined") {
    return fetch(input, init);
  }

  const reqObj = input instanceof Request ? input : null;
  const urlStr =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  const url = new URL(urlStr);
  const method = (init?.method ?? reqObj?.method ?? "GET").toUpperCase();

  const headers = new Headers(reqObj?.headers);
  if (init?.headers) {
    new Headers(init.headers).forEach((val, key) => headers.set(key, val));
  }

  const bodyBuf = await normalizeBody(input, init, method);
  if (bodyBuf && !headers.has("content-length")) {
    headers.set("content-length", String(bodyBuf.byteLength));
  }

  const headerObj: Record<string, string> = {};
  headers.forEach((value, key) => {
    headerObj[key] = value;
  });

  const canRetry = method === "GET" || method === "HEAD";
  let lastError: unknown;

  for (let attempt = 0; attempt <= (canRetry ? MAX_RETRIES : 0); attempt++) {
    try {
      return await sendOnce(url, method, headerObj, bodyBuf, init?.signal);
    } catch (err) {
      lastError = err;
      if (!canRetry || !isRetryableNetworkError(err) || attempt === MAX_RETRIES) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }

  throw lastError;
}
