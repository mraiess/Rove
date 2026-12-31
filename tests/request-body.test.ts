import { expect, it } from "vitest";
import { readBody } from "../lib/request-body";
const body = (text: string, length?: number) =>
  new Request("http://localhost/", {
    method: "POST",
    body: text,
    headers: length === undefined ? {} : { "content-length": String(length) },
  });
it("counts actual UTF-8 bytes before JSON parsing, even without a length", async () => {
  expect((await readBody(body("été"), 5)).toString()).toBe("été");
  await expect(readBody(body("été"), 4)).rejects.toMatchObject({ status: 413 });
  await expect(readBody(body("a", 12), 10)).rejects.toMatchObject({ status: 413 });
});
it("rejects missing, oversized and incomplete file bodies", async () => {
  await expect(readBody(body("a"), 3, true)).rejects.toMatchObject({ status: 413 });
  await expect(readBody(body("abc", 2), 2, true)).rejects.toMatchObject({ status: 413 });
  await expect(readBody(body("ab", 3), 3, true)).rejects.toMatchObject({ status: 422 });
  expect(await readBody(body("abc", 3), 3, true)).toEqual(Buffer.from("abc"));
});
