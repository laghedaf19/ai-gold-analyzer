import { getStore } from '@netlify/blobs';

export default async (request) => {
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }
  try {
    const body = await request.json();
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    if (token.length < 100 || token.length > 4096 || !/^[A-Za-z0-9:_-]+$/.test(token)) {
      return Response.json({ ok: false, error: 'Invalid FCM token' }, { status: 400 });
    }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const id = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
    await getStore('gold-fcm-tokens').setJSON(id, { token, updatedAt: new Date().toISOString() });
    return Response.json({ ok: true });
  } catch (error) {
    console.error('FCM token registration failed:', error);
    return Response.json({ ok: false, error: 'Registration failed' }, { status: 500 });
  }
};
