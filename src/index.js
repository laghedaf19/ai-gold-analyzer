const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8" }
});

function averageTrueRange(c, n = 14) {
  let sum = 0, count = 0;
  for (let i = Math.max(1, c.length - n); i < c.length; i++) {
    const tr = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    if (Number.isFinite(tr)) { sum += tr; count++; }
  }
  return count ? sum / count : 0;
}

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


function findStrongOrderBlock(c, start, end, bullish) {
  const avgBody = c.slice(Math.max(0, end - 20), end)
    .reduce((s, x) => s + Math.abs(x.close - x.open), 0) / Math.max(1, Math.min(20, end));
  for (let i = end - 1; i >= Math.max(start, end - 12); i--) {
    const opposing = bullish ? c[i].close < c[i].open : c[i].close > c[i].open;
    if (!opposing) continue;
    const ob = { low: c[i].low, high: c[i].high, index: i };
    for (let j = i + 1; j <= Math.min(end, i + 3); j++) {
      const body = Math.abs(c[j].close - c[j].open);
      const displacement = bullish
        ? c[j].close > ob.high && c[j].close > c[j].open
        : c[j].close < ob.low && c[j].close < c[j].open;
      if (!displacement || body < avgBody * 1.2) continue;
      const mitigated = c.slice(j + 1, end + 1).some(x =>
        bullish ? x.close < ob.low : x.close > ob.high);
      if (!mitigated) return ob;
    }
  }
  return null;
}

function detectSmt(gold, silver) {
  if (!Array.isArray(silver) || gold.length < 30 || silver.length < 30) return "unavailable";
  const gh = pivots(gold, 2), sh = pivots(silver, 2);
  if (gh.highs.length >= 2 && sh.highs.length >= 2) {
    const a = gh.highs.slice(-2), b = sh.highs.slice(-2);
    if (a[1].p > a[0].p && b[1].p <= b[0].p) return "bearish";
  }
  if (gh.lows.length >= 2 && sh.lows.length >= 2) {
    const a = gh.lows.slice(-2), b = sh.lows.slice(-2);
    if (a[1].p < a[0].p && b[1].p >= b[0].p) return "bullish";
  }
  return "none";
}

function analyze(H, M15, M5) {
  const wait = (extra = {}) => ({ side:"WAIT", entry:null, sl:null, tp:null, score:0, grade:"NO TRADE", bias:"neutral", ...extra });
  if (H.length < 30 || M15.length < 20 || M5.length < 30) return wait();

  // H4: use the latest fully closed H4 candle as the CRT dealing range.
  const rangeCandle = H.at(-1);
  const rangeHigh = rangeCandle.high, rangeLow = rangeCandle.low;
  if (!(rangeHigh > rangeLow)) return wait();

  const rangeCloseTime = Date.parse(rangeCandle.time || "") + 4 * 60 * 60 * 1000;
  if (!Number.isFinite(rangeCloseTime)) return wait();

  // H4 structural context is informational; the CRT sweep/reversal is the trigger.
  const p4 = pivots(H, 2);
  let bias = "neutral";
  if (p4.highs.length >= 2 && p4.lows.length >= 2) {
    const hs = p4.highs.slice(-2), ls = p4.lows.slice(-2);
    if (hs[1].p > hs[0].p && ls[1].p > ls[0].p) bias = "bullish";
    else if (hs[1].p < hs[0].p && ls[1].p < ls[0].p) bias = "bearish";
  }

  // M15: require a real wick sweep of the H4 range and a close back inside it.
  let sweep = null;
  for (let i = 0; i < M15.length; i++) {
    const b = M15[i], t = Date.parse(b.time || "");
    if (!Number.isFinite(t) || t < rangeCloseTime) continue;
    if (b.high > rangeHigh && b.close < rangeHigh && b.close > rangeLow)
      sweep = { side:"bear", i, level:rangeHigh, extreme:b.high, time:b.time };
    if (b.low < rangeLow && b.close > rangeLow && b.close < rangeHigh &&
        (!sweep || i >= sweep.i))
      sweep = { side:"bull", i, level:rangeLow, extreme:b.low, time:b.time };
  }
  if (!sweep) return wait({ bias, rangeHigh, rangeLow, rangeTime:rangeCandle.time || "" });

  const bullish = sweep.side === "bull";
  const sweepTime = Date.parse(sweep.time || "");
  if (!Number.isFinite(sweepTime)) return wait({ bias, rangeHigh, rangeLow });

  // CRT execution order: H4 range -> M15 sweep -> M5 MSS -> M5 CISD -> M5 FVG retest.
  // M5: after the H1 sweep, require a displacement close through the last confirmed opposing swing.
  const atrMss = averageTrueRange(M5, 14);
  if (!(atrMss > 0)) return wait({ bias, rangeHigh, rangeLow, sweepTime:sweep.time });
  const p5 = pivots(M5, 2);
  let mssIndex = -1, mssLevel = null;
  for (let i = 2; i < M5.length; i++) {
    const b = M5[i], t = Date.parse(b.time || "");
    if (!Number.isFinite(t) || t <= sweepTime) continue;
    const body = Math.abs(b.close - b.open);
    if (body < atrMss * 0.5) continue;
    if (bullish) {
      const prior = p5.highs.filter(p => p.i <= i - 2).at(-1);
      if (prior && b.close > prior.p && b.close > b.open) {
        mssIndex = i; mssLevel = prior.p; break;
      }
    } else {
      const prior = p5.lows.filter(p => p.i <= i - 2).at(-1);
      if (prior && b.close < prior.p && b.close < b.open) {
        mssIndex = i; mssLevel = prior.p; break;
      }
    }
  }
  if (mssIndex < 0) return wait({
    bias, rangeHigh, rangeLow, rangeTime:rangeCandle.time || "",
    sweepTime:sweep.time, sweepLevel:sweep.level, sweepSide:sweep.side,
    sweepExtreme:sweep.extreme, mss:false
  });

  // M5: CISD may confirm on the same closed candle as MSS, or on a later closed candle.
  const mssTime = Date.parse(M5[mssIndex].time || "");
  const atr5 = averageTrueRange(M5, 14);
  if (!(atr5 > 0) || !Number.isFinite(mssTime)) return wait({ bias, mss:true });
  let cisdIndex = -1, structureLevel = null;
  for (let i = mssIndex; i < M5.length; i++) {
    const b = M5[i], t = Date.parse(b.time || "");
    if (!Number.isFinite(t) || t < mssTime) continue;
    const body = Math.abs(b.close - b.open);
    if (body < atr5 * 0.55 || (bullish ? b.close <= b.open : b.close >= b.open)) continue;
    let opposing = -1;
    for (let k = i - 1; k >= Math.max(0, i - 8); k--) {
      if (bullish ? M5[k].close < M5[k].open : M5[k].close > M5[k].open) {
        opposing = k; break;
      }
    }
    if (opposing < 0) continue;
    const level = M5[opposing].open;
    if (bullish ? b.close > level : b.close < level) {
      cisdIndex = i; structureLevel = level; break;
    }
  }
  if (cisdIndex < 0) return wait({
    bias, rangeHigh, rangeLow, rangeTime:rangeCandle.time || "",
    sweepTime:sweep.time, sweepLevel:sweep.level, sweepSide:sweep.side,
    sweepExtreme:sweep.extreme, mss:true, mssTime:M5[mssIndex].time || "",
    mssLevel, cisd:false
  });

  // FVG: classic three-candle imbalance created by displacement after CISD.
  let fvg = null, fvgIndex = -1;
  const firstCandidate = Math.max(0, cisdIndex - 1);
  for (let k = firstCandidate; k + 2 < M5.length; k++) {
    const middle = M5[k + 1];
    const middleBody = Math.abs(middle.close - middle.open);
    if (middleBody < atr5 * 0.45) continue;
    const a = M5[k], z = M5[k + 2];
    if (bullish && z.low > a.high && middle.close > middle.open) {
      fvg = { low:a.high, high:z.low }; fvgIndex = k + 2; break;
    }
    if (!bullish && z.high < a.low && middle.close < middle.open) {
      fvg = { low:z.high, high:a.low }; fvgIndex = k + 2; break;
    }
  }
  if (!fvg || fvgIndex >= M5.length - 1) return wait({
    bias, rangeHigh, rangeLow, rangeTime:rangeCandle.time || "",
    sweepTime:sweep.time, sweepLevel:sweep.level, sweepSide:sweep.side,
    sweepExtreme:sweep.extreme, mss:true, mssTime:M5[mssIndex].time || "",
    mssLevel, cisd:true, cisdTime:M5[cisdIndex].time || "", fvg:false
  });

  // Entry is allowed only when the latest closed M5 candle retests and rejects the FVG.
  const last = M5.at(-1), midpoint = (fvg.low + fvg.high) / 2;
  const touched = last.low <= fvg.high && last.high >= fvg.low;
  const retest = touched && (bullish
    ? last.close > midpoint && last.close > last.open
    : last.close < midpoint && last.close < last.open);

  let side = "WAIT", entry = null, sl = null, tp = null;
  if (retest) {
    entry = midpoint;
    const buffer = Math.max(0.05, atr5 * 0.08);
    sl = bullish ? sweep.extreme - buffer : sweep.extreme + buffer;
    const risk = Math.abs(entry - sl);
    const valid = bullish ? sl < entry : sl > entry;
    if (valid && risk > 0 && risk <= atr5 * 3.5 && Number.isFinite(risk)) {
      side = bullish ? "BUY" : "SELL";
      tp = bullish ? entry + risk * 2 : entry - risk * 2;
    } else { entry = sl = tp = null; }
  }

  const score = [!!sweep, true, cisdIndex >= 0, !!fvg, retest].filter(Boolean).length;
  const grade = side === "WAIT" ? "NO TRADE" : "A+";
  return {
    side, entry, sl, tp, score, grade, bias,
    candleTime:last.time || "", sweepTime:sweep.time || "",
    sweepLevel:sweep.level, sweepSide:sweep.side, sweepExtreme:sweep.extreme,
    rangeHigh, rangeLow, rangeTime:rangeCandle.time || "",
    mss:true, mssTime:M5[mssIndex].time || "", mssLevel,
    cisd:true, cisdTime:M5[cisdIndex].time || "", structureLevel,
    fvgLow:fvg.low, fvgHigh:fvg.high, fvgTime:M5[fvgIndex].time || "",
    retest, stopDistance:entry !== null && sl !== null ? Math.abs(entry - sl) : null
  };
}

async function getBars(interval, limit, symbol = "XAUUSD") {
  const response = await fetch(`https://biquote.io/api/${symbol}/ohlc?interval=${interval}&limit=${limit}`, {
    headers: { "cache-control": "no-cache" }
  });
  if (!response.ok) throw new Error(`BiQuote ${interval}: HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.bars)) throw new Error(`BiQuote ${interval}: invalid response`);
  return data.bars.filter(b => b.isOpen === false)
    .map(b => ({ time: b.openTime, open: +b.open, high: +b.high, low: +b.low, close: +b.close }))
    .filter(b => [b.open, b.high, b.low, b.close].every(Number.isFinite) && b.high >= b.low)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

function pemToBytes(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(body);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
function base64url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function getGoogleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const header = base64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64url(enc.encode(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now, exp: now + 3600
  })));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey("pkcs8", pemToBytes(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(unsigned));
  const assertion = unsigned + "." + base64url(new Uint8Array(signature));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion
    })
  });
  if (!response.ok) throw new Error("Google OAuth token request failed: HTTP " + response.status);
  return (await response.json()).access_token;
}

async function sendFcm(env, notification) {
  if (!env.FCM_SERVICE_ACCOUNT_JSON || !env.TOKENS) {
    console.warn("FCM secret or TOKENS KV binding is missing");
    return 0;
  }
  const account = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON);
  if (!account.project_id || !account.client_email || !account.private_key)
    throw new Error("FCM service account JSON is missing required fields");
  const accessToken = await getGoogleAccessToken(account);
  let cursor, sent = 0;
  do {
    const page = await env.TOKENS.list({ cursor, limit: 1000 });
    for (const key of page.keys) {
      const saved = await env.TOKENS.get(key.name, "json");
      if (!saved?.token) continue;
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
        method: "POST",
        headers: { authorization: "Bearer " + accessToken, "content-type": "application/json" },
        body: JSON.stringify({ message: {
          token: saved.token,
          notification: { title: notification.title, body: notification.body },
          android: { priority: "HIGH", ttl: "30s", notification: { channel_id: "gold_signals" } }
        } })
      });
      if (response.ok) sent++;
      else {
        const errorText = await response.text();
        if (response.status === 404 || errorText.includes("UNREGISTERED"))
          await env.TOKENS.delete(key.name);
        else console.error("FCM send failed:", response.status, errorText);
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return sent;
}

async function registerFcm(request, env) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!env.TOKENS) return json({ ok: false, error: "TOKENS KV binding is not configured" }, 503);
  try {
    const body = await request.json();
    const token = typeof body?.token === "string" ? body.token.trim() : "";
    if (token.length < 100 || token.length > 4096 || !/^[A-Za-z0-9:_-]+$/.test(token))
      return json({ ok: false, error: "Invalid FCM token" }, 400);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const id = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
    await env.TOKENS.put(id, JSON.stringify({ token, updatedAt: new Date().toISOString() }));
    return json({ ok: true });
  } catch (error) {
    console.error("FCM registration failed:", error);
    return json({ ok: false, error: "Registration failed" }, 500);
  }
}

async function handlePriceAlerts(request, env) {
  if (!env.STATE) return json({ ok: false, error: "STATE KV binding is not configured" }, 503);
  if (request.method === "GET") {
    const alerts = await env.STATE.get("price-alerts", "json") || [];
    return json({ ok: true, alerts });
  }
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  try {
    const body = await request.json();
    if (!Array.isArray(body.alerts) || body.alerts.length > 30)
      return json({ ok: false, error: "Invalid alerts list (maximum 30)" }, 400);
    const alerts = body.alerts.map(a => ({
      id: String(a.id || "").slice(0, 80),
      price: Number(a.price),
      condition: a.condition === "below" ? "below" : "above",
      fired: a.fired === true
    })).filter(a => a.id && Number.isFinite(a.price) && a.price > 0);
    if (alerts.length !== body.alerts.length) return json({ ok: false, error: "Invalid alert entry" }, 400);
    await env.STATE.put("price-alerts", JSON.stringify(alerts));
    return json({ ok: true, count: alerts.length });
  } catch (error) {
    console.error("Price alert save failed:", error);
    return json({ ok: false, error: "Could not save price alerts" }, 500);
  }
}

async function monitorPriceAlerts(env) {
  const alerts = await env.STATE.get("price-alerts", "json") || [];
  if (!alerts.length) return;
  // Use the same OHLC endpoint as the analyzer; evaluate the latest closed 1-minute candle.
  const bars = await getBars("1m", 3);
  const latest = bars.at(-1);
  if (!latest || !Number.isFinite(latest.close)) throw new Error("BiQuote returned no valid closed 1-minute candle");
  const price = latest.close;
  let changed = false;
  for (const alert of alerts) {
    if (alert.fired) continue;
    const hit = alert.condition === "above" ? price >= alert.price : price <= alert.price;
    if (!hit) continue;
    const sent = await sendFcm(env, {
      title: "تنبيه سعر الذهب XAUUSD",
      body: "وصل السعر إلى " + price.toFixed(2) + " · المستوى المحدد " + alert.price.toFixed(2)
    });
    if (sent > 0) {
      alert.fired = true;
      changed = true;
    }
  }
  if (changed) await env.STATE.put("price-alerts", JSON.stringify(alerts));
}

async function monitor(env) {
  if (!env.STATE || !env.TOKENS) throw new Error("STATE and TOKENS KV bindings must be configured");
  try { await monitorPriceAlerts(env); } catch (error) { console.error("Price alert monitor failed:", error); }
  const [H, M15, M5] = await Promise.all([
    getBars("4h", 180), getBars("15m", 192),
    getBars("5m", 288)
  ]);
  const signal = analyze(H, M15, M5);
  const previous = await env.STATE.get("last-signal-key");
  // Keep the last confirmed setup key even when the current scan temporarily returns WAIT.
  // A new liquidity sweep has a different sweepTime and can trigger a fresh notification.
  // Notify only for a fully confirmed setup based on closed M5 candles.
  if (!["BUY", "SELL"].includes(signal.side) ||
      !["A+", "A", "B"].includes(signal.grade) ||
      signal.score !== 5 ||
      !signal.sweepTime ||
      !Number.isFinite(Number(signal.sweepLevel))) return;
  const entry = Number(signal.entry);
  const stop = Number(signal.sl);
  const target = Number(signal.tp);
  if (![entry, stop, target].every(Number.isFinite) ||
      (signal.side === "BUY" ? !(stop < entry && target > entry) : !(stop > entry && target < entry))) return;
  // One notification per confirmed liquidity-sweep setup; entry-price/CISD recalculations do not create a new trade.
  const key = `${signal.side}:${signal.sweepTime}:${Number(signal.sweepLevel).toFixed(2)}`;
  if (key === previous) return;
  // Reject signals whose M5 setup is no longer fresh. candleTime is the open time
  // of the last fully closed M5 candle returned by the market-data provider.
  const now = Date.now();
  const signalBarClose = Date.parse(signal.candleTime || "") + 5 * 60 * 1000;
  if (!Number.isFinite(signalBarClose) || now - signalBarClose > 120000 || signalBarClose > now + 30000) {
    console.warn("Skipping stale signal: M5 confirmation candle is too old");
    return;
  }

  // Recheck the latest closed M1 price immediately before FCM delivery.
  const freshBars = await getBars("1m", 3);
  const latestPriceBar = freshBars.at(-1);
  const latestPriceBarClose = latestPriceBar ? Date.parse(latestPriceBar.time || "") + 60 * 1000 : NaN;
  if (!latestPriceBar || !Number.isFinite(latestPriceBarClose) ||
      now - latestPriceBarClose > 90000 || latestPriceBarClose > now + 30000) {
    console.warn("Skipping signal: no fresh M1 market price available");
    return;
  }

  const risk = Math.abs(entry - stop);
  const livePrice = latestPriceBar.close;
  const maxChase = risk * 0.20;
  const maxRetrace = risk * 0.15;
  const priceStillNearEntry = signal.side === "BUY"
    ? livePrice >= entry - maxRetrace && livePrice <= entry + maxChase && livePrice > stop
    : livePrice <= entry + maxRetrace && livePrice >= entry - maxChase && livePrice < stop;
  if (!priceStillNearEntry) {
    console.warn(`Skipping stale ${signal.side}: entry ${entry.toFixed(2)}, latest M1 close ${livePrice.toFixed(2)}`);
    return;
  }

  const direction = signal.side === "BUY" ? 1 : -1;
  // Match the three targets already used by the app's signal-history tracker.
  const targets = [entry + direction * risk, entry + direction * risk * 1.5, entry + direction * risk * 2];
  // The app's existing XAUUSD pip convention is 0.01 price = 1 pip.
  const pips = distance => Math.round(Math.abs(distance) * 100);
  const price = value => value.toFixed(2);
  const sent = await sendFcm(env, {
    title: `AI GOLD ANALYZER · ${signal.side} · ${signal.grade}`,
    body: `الدخول: ${price(entry)} | SL: ${pips(entry - stop)} Pips · ${price(stop)} | TP1: ${pips(targets[0] - entry)} Pips · ${price(targets[0])} | TP2: ${pips(targets[1] - entry)} Pips · ${price(targets[1])} | TP3: ${pips(targets[2] - entry)} Pips · ${price(targets[2])} | الاتجاه H4: ${signal.bias}`
  });
  // Save the dedupe key only after at least one device accepted the notification.
  // If no device is registered or delivery failed, the next scan can retry.
  if (sent > 0) await env.STATE.put("last-signal-key", key);
  console.log(`Signal ${signal.side}; native notifications sent: ${sent}`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/register-fcm") return registerFcm(request, env);
    if (url.pathname === "/api/price-alerts") return handlePriceAlerts(request, env);
    if (url.pathname === "/api/health") return json({
      ok: true, tokensConfigured: !!env.TOKENS, stateConfigured: !!env.STATE,
      fcmConfigured: !!env.FCM_SERVICE_ACCOUNT_JSON
    });
    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(monitor(env));
  }
};
