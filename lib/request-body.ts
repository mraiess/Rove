import { Problem } from "./problem";

// Also enforce the limit on the stream. Content-Length may be absent or
// describe a different representation after an upstream transformation.
export async function readBody(request: Request, max: number, upload = false) {
  const limit = new Problem(413, upload ? "Choose a photo up to 8 MB." : "Request too large.");
  const header = request.headers.get("content-length");
  const length = Number(header);
  if (
    (header !== null && (!Number.isSafeInteger(length) || length < 0 || length > max)) ||
    (upload && !length)
  )
    throw limit;
  const reader = request.body?.getReader();
  if (!reader) throw new Problem(422, "Check the required fields and try again.");
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel().catch(() => {});
        throw limit;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (header !== null && length !== size)
    throw new Problem(422, "Check the required fields and try again.");
  return Buffer.concat(parts, size);
}
