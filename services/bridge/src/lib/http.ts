/** Error HTTP con el estado y un extracto del cuerpo para diagnosticar. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
    public body: string,
  ) {
    super(`HTTP ${status} en ${new URL(url).pathname}: ${body.slice(0, 300)}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch con reintentos para 429/503 y errores de red (backoff exponencial corto).
 * No reintenta otros 4xx: son errores de nuestra petición.
 */
export async function fetchWithRetry(url: string, init: RequestInit = {}, retries = 3): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...init, cache: "no-store" });
      if ((res.status === 429 || res.status === 503 || res.status >= 500) && attempt < retries) {
        const retryAfter = Number(res.headers.get("retry-after"));
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(500 * 2 ** attempt);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Fallo de red");
}

export async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetchWithRetry(url, init);
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, url, text);
  return (text ? JSON.parse(text) : {}) as T;
}
