export default async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = process.env.OWNER_ACCESS_KEY;
  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  if (!secret || body?.key !== secret) return Response.json({ ok: false, error: "مفتاح الدخول غير صحيح" }, { status: 401 });
  return Response.json({ ok: true }, {
    headers: {
      "set-cookie": `gold_owner=${encodeURIComponent(secret)}; Max-Age=315360000; Path=/; HttpOnly; Secure; SameSite=Lax`,
      "cache-control": "no-store"
    }
  });
};
