import { createHash } from "node:crypto";
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
