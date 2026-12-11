import { getStore } from "@netlify/blobs";
import { randomUUID } from "node:crypto";

export default async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = process.env.OWNER_ACCESS_KEY;
  const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secret || supplied !== secret) return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const token = randomUUID();
  const store = getStore("gold-temporary-access", { consistency: "strong" });
  await store.setJSON(token, { createdAt: Date.now(), startedAt: null });
  const origin = new URL(request.url).origin;
  return Response.json({ ok: true, url: origin + "/guest/" + token });
};
