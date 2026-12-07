import { getStore } from '@netlify/blobs';
import webpush from 'web-push';
import { sendFcmToRegisteredDevices } from './fcm-send.mjs';

const VAPID_PUBLIC_KEY = Netlify.env.get('VAPID_PUBLIC_KEY');
const VAPID_PRIVATE_KEY = Netlify.env.get('VAPID_PRIVATE_KEY');
const VAPID_SUBJECT = Netlify.env.get('VAPID_SUBJECT') || 'mailto:admin@example.com';

function pivots(c, n = 2) {
  const highs = [], lows = [];
  for (let i = n; i < c.length - n; i++) {
    let ph = true, pl = true;
    for (let j = i - n; j <= i + n; j++) if (j !== i) {
      if (c[j].high >= c[i].high) ph = false;
      if (c[j].low <= c[i].low) pl = false;
    }
    if (ph) highs.push({ i, p: c[i].high });
    if (pl) lows.push({ i, p: c[i].low });
  }
  return { highs, lows };
}
function analyze(H, M, C) {
  if (H.length < 30 || M.length < 30 || C.length < 40) return { side: 'WAIT', score: 0 };
  const p4 = pivots(H), p15 = pivots(M), last = C.at(-1);
  let bull4 = false, bear4 = false;
  if (p4.highs.length >= 2 && p4.lows.length >= 2) {
    const hh = p4.highs.slice(-2), ll = p4.lows.slice(-2);
    bull4 = hh[1].p > hh[0].p && ll[1].p > ll[0].p;
    bear4 = hh[1].p < hh[0].p && ll[1].p < ll[0].p;
  }
  const refHigh = p15.highs.at(-1), refLow = p15.lows.at(-1);
  let sweep = null;
  for (let i = Math.max(2, C.length - 49); i < C.length; i++) {
    if (refLow && C[i].low < refLow.p && C[i].close > refLow.p) sweep = { side: 'bull', i, level: refLow.p, extreme: C[i].low };
    if (refHigh && C[i].high > refHigh.p && C[i].close < refHigh.p) sweep = { side: 'bear', i, level: refHigh.p, extreme: C[i].high };
  }
  let retest = false, retestIndex = -1;
  if (sweep) for (let i = sweep.i + 1; i < C.length; i++) {
    const touched = C[i].low <= sweep.level && C[i].high >= sweep.level;
    const rejected = sweep.side === 'bull' ? C[i].close > sweep.level : C[i].close < sweep.level;
    if (touched && rejected) { retest = true; retestIndex = i; break; }
  }
  let cisd = false, cisdIndex = -1;
  if (retest) for (let i = retestIndex + 1; i < C.length; i++) {
    let level = null;
    for (let j = i - 1; j > retestIndex; j--) {
      const opposing = sweep.side === 'bull' ? C[j].close < C[j].open : C[j].close > C[j].open;
      if (opposing) { level = C[j].open; break; }
    }
    if (level !== null && (sweep.side === 'bull' ? C[i].close > level : C[i].close < level)) { cisd = true; cisdIndex = i; break; }
  }
  let fvg = null;
  if (cisd) for (let i = Math.max(2, cisdIndex + 2); i < C.length; i++) {
    if (sweep.side === 'bull' && C[i].low > C[i - 2].high) fvg = { low: C[i - 2].high, high: C[i].low, index: i };
    if (sweep.side === 'bear' && C[i].high < C[i - 2].low) fvg = { low: C[i].high, high: C[i - 2].low, index: i };
  }
  const aligned = !!((sweep?.side === 'bull' && bull4) || (sweep?.side === 'bear' && bear4));
  const score = [!!(bull4 || bear4), !!(refHigh && refLow), !!sweep, retest, cisd, !!fvg].filter(Boolean).length;
  let side = 'WAIT', entry = null, sl = null, tp = null;
  if (score === 6 && aligned && sweep && fvg) {
    side = sweep.side === 'bull' ? 'BUY' : 'SELL'; entry = last.close;
    sl = sweep.side === 'bull' ? Math.min(sweep.extreme, ...C.slice(sweep.i).map(x => x.low)) - 0.10 : Math.max(sweep.extreme, ...C.slice(sweep.i).map(x => x.high)) + 0.10;
    const valid = sweep.side === 'bull' ? sl < entry : sl > entry;
    const risk = Math.abs(entry - sl);
    if (valid && Number.isFinite(risk) && risk > 0) tp = side === 'BUY' ? entry + 2 * risk : entry - 2 * risk;
    else { side = 'WAIT'; entry = sl = tp = null; }
  }
  return { side, entry, sl, tp, score, candleTime: last.time || last.openTime || '' };
}
async function getBars(interval, limit) {
  const response = await fetch(`https://biquote.io/api/XAUUSD/ohlc?interval=${interval}&limit=${limit}`, { headers: { 'cache-control': 'no-cache' } });
  if (!response.ok) throw new Error(`BiQuote ${interval}: HTTP ${response.status}`);
  const json = await response.json();
  if (!Array.isArray(json.bars)) throw new Error(`BiQuote ${interval}: invalid response`);
  return json.bars.filter(b => b.isOpen === false).map(b => ({ time: b.openTime, open: +b.open, high: +b.high, low: +b.low, close: +b.close }))
    .filter(b => [b.open, b.high, b.low, b.close].every(Number.isFinite) && b.high >= b.low)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}
export default async () => {
  const webPushReady = !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
  if (webPushReady) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  const [H, M, C] = await Promise.all([getBars('4h', 180), getBars('15m', 192), getBars('5m', 288)]);
  const signal = analyze(H, M, C);
  const state = getStore('gold-push-state');
  const previous = await state.get('last-signal-key');
  if (signal.side === 'WAIT') { if (previous) await state.delete('last-signal-key'); return; }
  const signalKey = `${signal.side}:${signal.candleTime}:${signal.entry}`;
  if (signalKey === previous) return;
  let sent = 0;
  if (webPushReady) {
    const subs = getStore('gold-push-subscriptions');
    const listed = await subs.list();
    const payload = JSON.stringify({
      title: `AI GOLD ANALYZER · ${signal.side}`,
      body: `إشارة ${signal.side === 'BUY' ? 'شراء' : 'بيع'} مؤكدة حسب شروط المحلل · الدخول ${Number(signal.entry).toFixed(2)} · وقف ${Number(signal.sl).toFixed(2)} · هدف ${Number(signal.tp).toFixed(2)} · ${signal.score}/6`,
      tag: `gold-${signalKey.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
      url: '/'
    });
    for (const item of listed.blobs) {
      const sub = await subs.get(item.key, { type: 'json' });
      if (!sub) continue;
      try { await webpush.sendNotification(sub, payload, { TTL: 3600, urgency: 'high' }); sent++; }
      catch (error) { if ([404, 410].includes(error.statusCode)) await subs.delete(item.key); }
    }
  }
  const nativeSent = await sendFcmToRegisteredDevices({
    title: `AI GOLD ANALYZER · ${signal.side}`,
    body: `إشارة ${signal.side === 'BUY' ? 'شراء' : 'بيع'} مؤكدة · الدخول ${Number(signal.entry).toFixed(2)} · وقف ${Number(signal.sl).toFixed(2)} · هدف ${Number(signal.tp).toFixed(2)}`
  });
  await state.set('last-signal-key', signalKey);
  console.log(`Signal ${signal.side}; web notifications sent: ${sent}; native notifications sent: ${nativeSent}`);
};
export const config = { schedule: '*/5 * * * *' };
