// Live & Work Toyama LINE official account bot.
// Replies are free on LINE; only the weekly digest uses the monthly push allowance.
import { LANGS, WELCOME, TEXT } from "./content.js";
import {
  verifySignature, findTopic, guessLang, pickLangFromText, topicReply, menuReply,
  langQuickReply, parseFeed, recentItems, digestText, planDigest, monthKey,
} from "./logic.js";
import { RICH_MENU } from "./richmenu.js";

const API = "https://api.line.me/v2/bot";
const DATA_API = "https://api-data.line.me/v2/bot";

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (request.method === "POST" && pathname === "/webhook") return webhook(request, env, ctx);
    if (request.method === "POST" && pathname === "/admin/richmenu") return setupRichMenu(request, env);
    if (request.method === "POST" && pathname === "/admin/digest") return adminDigest(request, env);
    return new Response("ok");
  },
  async scheduled(event, env, ctx) {
    if (env.DIGEST_ENABLED !== "true") return;
    ctx.waitUntil(sendDigest(env, new Date()).then((r) => console.log(JSON.stringify(r))));
  },
};

async function webhook(request, env, ctx) {
  const body = await request.text();
  const ok = await verifySignature(env.LINE_CHANNEL_SECRET, body, request.headers.get("x-line-signature"));
  if (!ok) return new Response("bad signature", { status: 401 });
  let events = [];
  try { events = JSON.parse(body).events || []; } catch { return new Response("bad body", { status: 400 }); }
  ctx.waitUntil(Promise.all(events.map((e) => handle(e, env).catch((err) => console.log("event error", err.message)))));
  return new Response("ok");
}

async function handle(e, env) {
  const userId = e.source && e.source.type === "user" ? e.source.userId : null;
  if (e.type === "unfollow") { if (userId) await env.USERS.delete(`u:${userId}`); return; }
  if (!e.replyToken) return;
  const site = env.SITE;

  if (e.type === "follow") {
    return reply(env, e.replyToken, [{ type: "text", text: WELCOME, quickReply: langQuickReply() }]);
  }

  const saved = userId ? await env.USERS.get(`u:${userId}`) : null;

  if (e.type === "postback") {
    const data = new URLSearchParams(e.postback.data || "");
    const chosen = data.get("lang");
    if (chosen && LANGS.includes(chosen)) {
      if (userId) await env.USERS.put(`u:${userId}`, chosen);
      return reply(env, e.replyToken, [{ type: "text", text: TEXT[chosen].langSet }]);
    }
    if (data.get("m") === "lang") {
      return reply(env, e.replyToken, [{ type: "text", text: WELCOME, quickReply: langQuickReply() }]);
    }
    const lang = saved || "en";
    if (data.get("m") === "emergency") {
      return reply(env, e.replyToken, [{ type: "text", text: topicReply(site, lang, findTopic("hospital")) }]);
    }
    const text = menuReply(site, lang, data.get("m"));
    if (text) return reply(env, e.replyToken, [{ type: "text", text }]);
    return;
  }

  if (e.type === "message" && e.message.type === "text") {
    const picked = pickLangFromText(e.message.text);
    if (picked) {
      if (userId) await env.USERS.put(`u:${userId}`, picked);
      return reply(env, e.replyToken, [{ type: "text", text: TEXT[picked].langSet }]);
    }
    const lang = saved || guessLang(e.message.text);
    const topic = findTopic(e.message.text);
    const text = topic ? topicReply(site, lang, topic) : TEXT[lang].fallback;
    const msg = { type: "text", text };
    if (!saved) msg.quickReply = langQuickReply();
    return reply(env, e.replyToken, [msg]);
  }
}

async function reply(env, replyToken, messages) {
  return line(env, `${API}/message/reply`, { replyToken, messages });
}

async function line(env, endpoint, payload, method = "POST") {
  const res = await fetch(endpoint, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}` },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!res.ok) throw new Error(`${endpoint} ${res.status} ${await res.text()}`);
  return res;
}

async function usersByLang(env) {
  const groups = Object.fromEntries(LANGS.map((l) => [l, []]));
  let cursor;
  do {
    const page = await env.USERS.list({ prefix: "u:", cursor });
    for (const k of page.keys) {
      const lang = await env.USERS.get(k.name);
      if (groups[lang]) groups[lang].push(k.name.slice(2));
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return groups;
}

export async function sendDigest(env, now, { dryRun = false } = {}) {
  const site = env.SITE;
  const max = Number(env.DIGEST_MAX_ITEMS || 3);
  const limit = Number(env.MONTHLY_PUSH_LIMIT || 200);
  const key = monthKey(now);
  const used = Number((await env.USERS.get(key)) || 0);
  const groups = await usersByLang(env);

  const messages = {};
  for (const lang of LANGS) {
    if (!groups[lang].length) continue;
    const res = await fetch(`${site}/${lang}/feed.xml`);
    if (!res.ok) continue;
    const items = recentItems(parseFeed(await res.text()), now, 7, max);
    if (items.length) messages[lang] = digestText(lang, items, site);
  }

  const counts = LANGS.filter((l) => messages[l]).map((l) => [l, groups[l].length]);
  const plan = planDigest(counts, used, limit);
  let sent = 0;
  for (const p of plan) {
    if (!p.send || dryRun) continue;
    const ids = groups[p.lang];
    for (let i = 0; i < ids.length; i += 500) {
      await line(env, `${API}/message/multicast`, { to: ids.slice(i, i + 500), messages: [{ type: "text", text: messages[p.lang] }] });
    }
    sent += ids.length;
  }
  if (sent) await env.USERS.put(key, String(used + sent), { expirationTtl: 60 * 86400 });
  return { month: key, used, sent, plan, dryRun };
}

function authorized(request, env) {
  const k = request.headers.get("x-admin-key");
  return env.ADMIN_KEY && k && k === env.ADMIN_KEY;
}

// Shows what the digest would send, without sending, unless ?send=1.
async function adminDigest(request, env) {
  if (!authorized(request, env)) return new Response("forbidden", { status: 403 });
  const send = new URL(request.url).searchParams.get("send") === "1";
  const r = await sendDigest(env, new Date(), { dryRun: !send });
  return Response.json(r);
}

// One-time setup: creates the rich menu, uploads its picture from the site and makes it the default.
async function setupRichMenu(request, env) {
  if (!authorized(request, env)) return new Response("forbidden", { status: 403 });
  const created = await (await line(env, `${API}/richmenu`, RICH_MENU)).json();
  const img = await fetch(`${env.SITE}/img/line-richmenu.png`);
  if (!img.ok) return new Response("rich menu picture not found on the site", { status: 500 });
  const up = await fetch(`${DATA_API}/richmenu/${created.richMenuId}/content`, {
    method: "POST",
    headers: { "content-type": "image/png", authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}` },
    body: await img.arrayBuffer(),
  });
  if (!up.ok) return new Response(`upload failed ${up.status}`, { status: 500 });
  await line(env, `${API}/user/all/richmenu/${created.richMenuId}`, null);
  return Response.json({ richMenuId: created.richMenuId });
}
