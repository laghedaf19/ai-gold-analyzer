import { getStore } from '@netlify/blobs';

export default async (request) => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  try {
    const body = await request.json();
    if (!body?.endpoint || !body?.keys?.p256dh || !body?.keys?.auth) {
      return Response.json({ ok: false, error: 'Invalid subscription' }, { status: 400 });
    }
    const store = getStore('gold-push-subscriptions');
    const key = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.endpoint));
    const id = [...new Uint8Array(key)].map(x => x.toString(16).padStart(2, '0')).join('');
    await store.setJSON(id, body);
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ ok: false, error: error.message }, { status: 500 });
  }
};
