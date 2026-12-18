import { getDb } from "@/lib/db";
import { pageViews } from "@/lib/db/schema";

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin" || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 403 });
  }
  const data = await request.json().catch(() => null) as { tour?: string; source?: string; eventId?: string } | null;
  const { tour, source, eventId } = data ?? {};
  if (typeof tour !== "string" || !/^(edificio|[1-5]0[12])$/.test(tour) ||
      (source !== "catalog" && source !== "unit") || typeof eventId !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(eventId)) {
    return new Response(null, { status: 400 });
  }
  const db = await getDb();
  await db.insert(pageViews).values({
    id: "iv-" + eventId.toLowerCase(), path: "/recorridos-apertura/" + source + "/" + tour,
    deviceType: "unknown", duration: 0,
  }).onConflictDoNothing({ target: pageViews.id });
  return new Response(null, { status: 204 });
}
