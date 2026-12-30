import type { Result, Workspace, Trip, HistoryPage } from "./types";
export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
    public demo: boolean,
  ) {
    super(message);
  }
}
async function request<T>(action: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/v1/" + action, init);
  const data = await response.json();
  if (!response.ok) throw new RequestError(data.message, response.status, data.demo);
  return data;
}
export async function read(previous?: Workspace, focus?: string): Promise<Workspace> {
  const response = await fetch("/api/v1/workspace", {
    cache: "no-store",
    headers: {
      ...(previous?.version && { "X-Workspace-Version": previous.version }),
      ...(focus && { "X-Booking-Id": focus }),
    },
  });
  if (response.status === 204 && previous)
    return { ...previous, asOf: Number(response.headers.get("X-Workspace-Time")) };
  const data = await response.json();
  if (!response.ok) throw new RequestError(data.message, response.status, data.demo);
  return { ...data, version: response.headers.get("X-Workspace-Version") ?? undefined };
}
export function post(
  action: string,
  body: object = {},
  key: string = crypto.randomUUID(),
  actor = "",
  photo?: File,
) {
  const headers = { "X-Staff-Id": actor, "Idempotency-Key": key };
  if (photo) {
    const form = new FormData();
    form.append("data", JSON.stringify(body));
    form.append("photo", photo);
    return request<Result>(action, { method: "POST", headers, body: form });
  }
  return request<Result>(action, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
export const feedback = (error: unknown) =>
  error instanceof RequestError
    ? error.message
    : "Connection interrupted. Retry to check the saved result.";
export const visit = (body: object) =>
  request<Trip>("trip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const pastBookings = (actor: string, body: object, signal: AbortSignal) =>
  request<HistoryPage>("history", {
    method: "POST",
    headers: { "X-Staff-Id": actor, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

export const loadSite = () => request<import("./showcase").EditorData>("site", { cache: "no-store" });
export const cataloguePhoto = (actor: string, vehicle: string, file: File) =>
  request<{ id: string }>("catalogue-image", {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Staff-Id": actor,
      "X-Vehicle-Id": vehicle,
    },
    body: file,
  });
