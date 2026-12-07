import { createSign } from 'node:crypto';

let cachedAccessToken = null;
let cachedExpiry = 0;

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

async function getAccessToken(serviceAccount) {
  if (cachedAccessToken && Date.now() < cachedExpiry - 60000) return cachedAccessToken;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + '.' + claims;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + '.' + signer.sign(serviceAccount.private_key, 'base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  if (!response.ok) throw new Error('Google OAuth token request failed: HTTP ' + response.status);
  const result = await response.json();
  cachedAccessToken = result.access_token;
  cachedExpiry = Date.now() + (result.expires_in || 3600) * 1000;
  return cachedAccessToken;
}

export async function sendFcmToRegisteredDevices(notification) {
  const raw = Netlify.env.get('FCM_SERVICE_ACCOUNT_JSON');
  if (!raw) {
    console.warn('FCM_SERVICE_ACCOUNT_JSON is not configured; native push skipped');
    return 0;
  }
  const serviceAccount = JSON.parse(raw);
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('FCM service account JSON is missing required fields');
  }
  const accessToken = await getAccessToken(serviceAccount);
  const store = (await import('@netlify/blobs')).getStore('gold-fcm-tokens');
  const listed = await store.list();
  let sent = 0;
  for (const item of listed.blobs) {
    const saved = await store.get(item.key, { type: 'json' });
    if (!saved?.token) continue;
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + accessToken,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          message: {
            token: saved.token,
            notification: { title: notification.title, body: notification.body },
            android: { priority: 'HIGH', notification: { channel_id: 'gold_signals' } }
          }
        })
      }
    );
    if (response.ok) {
      sent++;
    } else {
      const errorText = await response.text();
      if (response.status === 404 || errorText.includes('UNREGISTERED')) {
        await store.delete(item.key);
      } else {
        console.error('FCM send failed:', response.status, errorText);
      }
    }
  }
  return sent;
}
