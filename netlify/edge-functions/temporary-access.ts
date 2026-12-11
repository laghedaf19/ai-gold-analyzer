import { getStore } from "@netlify/blobs";

const STORE = "gold-temporary-access";
const TEN_MINUTES = 10 * 60 * 1000;

function cookieValue(request: Request, name: string) {
  const raw = request.headers.get("cookie") || "";
  const item = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}

function page(title: string, message: string, status: number) {
  return new Response(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="margin:0;background:#080e19;color:#f4f7fc;font-family:system-ui;display:grid;min-height:100vh;place-items:center"><main style="max-width:420px;margin:20px;padding:26px;border:1px solid #394c67;border-radius:18px;background:#101b2c;text-align:center"><h2>${title}</h2><p style="line-height:1.9;color:#b8c7da">${message}</p></main></body></html>`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }
  });
}

export const config = {
  path: "/*",
  excludedPath: ["/owner.html", "/.netlify/functions/*"]
};

export default async (request: Request) => {
  const ownerKey = Netlify.env.get("OWNER_ACCESS_KEY");
  if (!ownerKey) return page("الحماية غير مفعّلة", "خاص إعداد مفتاح الدخول السري في إعدادات الاستضافة ثم إعادة النشر.", 503);

  if (cookieValue(request, "gold_owner") === ownerKey) return;

  const url = new URL(request.url);
  const guestCookie = cookieValue(request, "gold_guest");
  const tokenInPath = url.pathname.startsWith("/guest/") ? url.pathname.slice(7).split("/")[0] : "";
  const token = tokenInPath || guestCookie;

  if (!token || !/^[a-f0-9-]{30,50}$/i.test(token)) {
    return page("الدخول محمي", "هاد النسخة مخصصة لصاحب التطبيق أو برابط مؤقت صالح.", 401);
  }

  const store = getStore(STORE, { consistency: "strong" });
  const record = await store.get(token, { type: "json", consistency: "strong" }) as { startedAt?: number } | null;
  if (!record) return page("الرابط غير صالح", "الرابط غير موجود أو تم إلغاؤه.", 403);

  const now = Date.now();
  if (!record.startedAt) {
    record.startedAt = now;
    await store.setJSON(token, record);
  }
  if (now - record.startedAt >= TEN_MINUTES) {
    return page("انتهت مدة الدخول", "انتهت مدة الرابط المؤقت (10 دقائق). خاص صاحب التطبيق يصيفط رابط جديد.", 403);
  }

  if (tokenInPath) {
    return new Response(null, {
      status: 302,
      headers: {
        "location": "/",
        "set-cookie": `gold_guest=${encodeURIComponent(token)}; Max-Age=600; Path=/; HttpOnly; Secure; SameSite=Lax`,
        "cache-control": "no-store"
      }
    });
  }
  return;
};
