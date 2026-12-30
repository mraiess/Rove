import { readBody } from "@/lib/request-body";
import { readEditor, uploadCatalogueImage, readCatalogueImage } from "@/lib/publication";
import { readVehiclePhoto } from "@/lib/vehicle-photos";
import { readPhoto, upload } from "@/lib/evidence";
import { customer, authorizeTrip, tripTransaction } from "@/lib/trips";
import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
import { z, ZodError } from "zod";
import {
  authenticate,
  identify,
  limitAccount,
  limitLogin,
  limitRegistration,
  localDemo,
  manageAccount,
} from "@/lib/auth";
import { pool, transaction } from "@/lib/db";
import { historyPage } from "@/lib/records";
import { refreshWorkspace } from "@/lib/refresh";
import { execute, Problem } from "@/lib/desk";

type Context = { params: Promise<{ action: string }> };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function photo(bytes: Uint8Array) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
async function route(request: Request, ctx: Context) {
  try {
    const { action } = await ctx.params;
    const origin = new URL(process.env.APP_BASE_URL!);
    const jar = await cookies();
    const session = await getIronSession<{ id?: string }>(jar, {
      cookieName: "rove-desk",
      password: process.env.SESSION_SECRET!,
      ttl: 604800,
      cookieOptions: { httpOnly: true, sameSite: "lax", secure: origin.protocol === "https:" },
    });
    if (request.method === "GET") {
      if (action === "site" || action === "catalogue-image") {
        return await transaction(async (db) => {
          const actor = await identify(db, session.id);
          if (action === "site") return json(await readEditor(db, actor));
          const image = await readCatalogueImage(
            db,
            new URL(request.url).searchParams.get("id") ?? "",
            actor,
          );
          if (!image) throw new Problem(404, "Photo introuvable.");
          return photo(image);
        });
      }
      if (action === "photo" || action === "vehicle-photo") {
        const bytes = await transaction(async (db) => {
          const actor = await identify(db, session.id);
          const params = new URL(request.url).searchParams;
          const id = params.get("id") ?? "";
          return action === "vehicle-photo"
            ? readVehiclePhoto(db, actor.agency, id, params.get("size") === "thumb")
            : readPhoto(db, actor.agency, id);
        });
        return photo(bytes);
      }
      if (action !== "workspace") throw new Problem(404, "Unknown route.");
      const { version, data, asOf } = await refreshWorkspace(
        session.id,
        request.headers.get("X-Workspace-Version"),
        z
          .uuid()
          .optional()
          .parse(request.headers.get("X-Booking-Id") ?? undefined),
      );
      if (!data)
        return new Response(null, {
          status: 204,
          headers: { "Cache-Control": "private, no-store", "X-Workspace-Time": String(asOf) },
        });
      const response = json(data);
      if (version) response.headers.set("X-Workspace-Version", version);
      return response;
    }
    const vehicleUpload =
      ["vehicles", "vehicle-photo"].includes(action) &&
      request.headers.get("content-type")?.startsWith("multipart/form-data;");
    const localAlias =
      localDemo() &&
      request.headers.get("origin") === "http://localhost:" + origin.port &&
      request.headers.get("host") === "localhost:" + origin.port;
    if (
      (!localAlias && request.headers.get("origin") !== origin.origin) ||
      (!vehicleUpload &&
        request.headers.get("content-type") !==
          (["photo", "catalogue-image"].includes(action)
            ? "application/octet-stream"
            : "application/json"))
    ) {
      throw new Problem(403, "Use the configured rental desk address.");
    }
    if (vehicleUpload) {
      const raw = await readBody(request, 8388608 + 32768, true);
      const form = await new Response(raw, {
        headers: { "Content-Type": request.headers.get("content-type")! },
      })
        .formData()
        .catch(() => null);
      const file = form?.get("photo");
      const values = form?.get("data");
      if (
        !(file instanceof File) ||
        !file.size ||
        typeof values !== "string" ||
        values.length > 16384 ||
        form?.getAll("photo").length !== 1 ||
        form.getAll("data").length !== 1
      )
        throw new Problem(422, "Use a valid JPEG, PNG or WebP photo.");
      if (file.size > 8388608) throw new Problem(413, "Choose a photo up to 8 MB.");
      return await command(JSON.parse(values), Buffer.from(await file.arrayBuffer()));
    }
    if (action === "photo" || action === "catalogue-image") {
      const bytes = await readBody(request, 8388608, true);
      return json(
        await transaction(async (db) => {
          const actor = await identify(db, session.id);
          if (actor.id !== request.headers.get("x-staff-id"))
            throw new Problem(409, "Your account changed.");
          if (action === "catalogue-image")
            return uploadCatalogueImage(db, actor, request.headers.get("x-vehicle-id") ?? "", bytes);
          return upload(db, actor, JSON.parse(request.headers.get("x-upload") ?? "null"), bytes);
        }),
      );
    }
    const max = ["import", "import-preview", "site"].includes(action) ? 256000 : 16384;
    const input: unknown = JSON.parse((await readBody(request, max)).toString("utf8"));
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new Problem(422, "Check the required fields and try again.");
    if (action === "trip-photo") {
      const bytes = await tripTransaction(async (db) => {
        const booking = await authorizeTrip(db, input);
        return readPhoto(db, booking.agency_id, (input as { id: string }).id, booking.id);
      });
      return photo(bytes);
    }
    if (action === "trip") return json(await tripTransaction((db) => customer(db, input)));
    if (action === "logout") {
      if (session.id) await pool().query("DELETE FROM sessions WHERE id=$1", [session.id]);
      session.destroy();
      return json({});
    }
    if (action === "account") {
      await limitAccount(session.id);
      const { code, replacement } = await transaction((db) =>
        manageAccount(db, session.id, request.headers.get("x-staff-id"), input),
      );
      if (replacement) {
        session.id = replacement;
        await session.save();
      }
      return json({ code });
    }
    if (["demo", "register", "join", "login", "recover"].includes(action)) {
      if (action === "login" || action === "recover") await limitLogin(input, action === "recover");
      if (action === "join" || action === "register") await limitRegistration(input, action);
      session.id = await transaction(async (db) => {
        const id = await authenticate(
          db,
          action,
          input,
          jar.get("rove-language")?.value === "en" ? "en" : "fr",
        );
        if (session.id) await db.query("DELETE FROM sessions WHERE id=$1", [session.id]);
        return id;
      });
      await session.save();
      return json({});
    }
    return await command(input);

    async function command(input: unknown, file?: Buffer) {
      const key = request.headers.get("idempotency-key") ?? "";
      return json(
        await transaction(async (db) => {
          const actor = await identify(db, session.id);
          if (actor.id !== request.headers.get("x-staff-id"))
            throw new Problem(409, "Your account changed. Reload your workspace.");
          if (action === "history") return historyPage(db, actor, input);
          return execute(db, actor, action, input, key, file);
        }),
      );
    }
  } catch (error) {
    if (error instanceof Problem)
      return json({ message: error.message, demo: localDemo() }, error.status);
    if (error instanceof ZodError || error instanceof SyntaxError)
      return json({ message: "Check the required fields and try again." }, 422);
    const requestId = crypto.randomUUID();
    console.error("Rental desk error", requestId, (error as { code?: string }).code ?? "unexpected");
    return json({ message: "Unable to complete your request. Reference " + requestId }, 500);
  }
}
export { route as GET, route as POST };
