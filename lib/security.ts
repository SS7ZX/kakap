export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413; error: string };

function exceedsJsonNestingLimit(text: string, maxDepth: number): boolean {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (const character of text) {
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === "\"") {
        inString = false;
      }
      continue;
    }

    if (character === "\"") {
      inString = true;
    } else if (character === "{" || character === "[") {
      depth += 1;
      if (depth > maxDepth) return true;
    } else if (character === "}" || character === "]") {
      depth -= 1;
    }
  }
  return false;
}

export async function readJsonBody(
  request: Request,
  maxBytes = 64 * 1024
): Promise<JsonBodyResult> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      return { ok: false, status: 400, error: "Ukuran permintaan tidak valid." };
    }
    const declaredBytes = Number(contentLength);
    if (!Number.isSafeInteger(declaredBytes)) {
      return { ok: false, status: 400, error: "Ukuran permintaan tidak valid." };
    }
    if (declaredBytes > maxBytes) {
      return { ok: false, status: 413, error: "Permintaan terlalu besar." };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: "Isi permintaan tidak valid." };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      return { ok: false, status: 413, error: "Permintaan terlalu besar." };
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    if (error instanceof TypeError) {
      return { ok: false, status: 400, error: "Isi permintaan tidak valid." };
    }
    throw error;
  }

  if (exceedsJsonNestingLimit(text, 64)) {
    return { ok: false, status: 400, error: "Struktur JSON terlalu dalam." };
  }

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return { ok: false, status: 400, error: "JSON permintaan tidak valid." };
    }
    throw error;
  }
}

export function sanitizeNoSQL<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNoSQL(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const cleanObj = Object.create(null) as Record<string, unknown>;
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      cleanObj[key] = sanitizeNoSQL(val);
    }
    return cleanObj as T;
  }
  if (typeof value === "string") {
    return value.replace(/\$/g, "") as unknown as T;
  }
  return value;
}

export type RequestOriginValidation =
  | { ok: true }
  | { ok: false; status: 400 | 403; error: string };

export function validateRequestOrigin(
  origin: string | null,
  requestUrl: string
): RequestOriginValidation {
  if (!origin) return { ok: true };

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return { ok: false, status: 400, error: "Header Origin tidak valid." };
  }

  if (originUrl.origin !== new URL(requestUrl).origin) {
    return { ok: false, status: 403, error: "Permintaan lintas situs ditolak." };
  }
  return { ok: true };
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}