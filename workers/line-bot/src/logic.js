// Pure helpers, kept apart from the Worker so they can be tested with `node --test`.
import { LANGS, LANG_LABELS, TOPICS, TEXT, MENU } from "./content.js";

const enc = new TextEncoder();

// LINE signs the raw body with HMAC-SHA256 using the channel secret, base64 encoded.
export async function verifySignature(secret, body, signature) {
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  const expected = btoa(String.fromCharCode(...mac));
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

const ASCII = /^[a-z ]+$/;
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// Latin words match as whole words (so "tax" does not match "taxi"); other scripts match anywhere.
function hit(text, word) {
  if (ASCII.test(word)) return new RegExp(`(^|[^a-z])${escapeRe(word)}(s|es)?([^a-z]|$)`).test(text);
  return text.includes(word);
}

export function normalize(text) {
  return (text || "").normalize("NFC").toLowerCase().trim();
}

export function findTopic(text) {
  const t = normalize(text);
  if (!t) return null;
  return TOPICS.find((topic) => topic.words.some((w) => hit(t, normalize(w)))) || null;
}

// A friend who has not picked a language: guess from the script and words they used.
export function guessLang(text) {
  const t = normalize(text);
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(t)) return "easy";
  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(t)) return "vi";
  if (/\b(saya|apa|bagaimana|dimana|kerja|sampah|pajak|salju|tolong)\b/.test(t)) return "id";
  return "en";
}

export function pickLangFromText(text) {
  const t = normalize(text);
  for (const l of LANGS) if (normalize(LANG_LABELS[l]) === t) return l;
  return null;
}

export function url(site, lang, path) {
  return `${site}/${lang}/${path}`;
}

export function topicReply(site, lang, topic) {
  const lines = [`${topic.title[lang]}\n${url(site, lang, topic.path)}`];
  if (topic.key === "sick") lines.unshift(TEXT[lang].emergency);
  return lines.join("\n");
}

export function menuReply(site, lang, key) {
  const item = MENU[key];
  if (!item) return null;
  if (item.topic) return topicReply(site, lang, TOPICS.find((t) => t.key === item.topic));
  return `${item.title[lang]}\n${url(site, lang, item.path)}`;
}

export function langQuickReply() {
  return {
    items: LANGS.map((l) => ({
      type: "action",
      action: { type: "postback", label: LANG_LABELS[l], data: `lang=${l}`, displayText: LANG_LABELS[l] },
    })),
  };
}

// Minimal RSS reader for the site's own feed.xml.
export function parseFeed(xml) {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const get = (tag) => {
      const r = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(m[1]);
      return r ? decode(r[1].trim()) : "";
    };
    items.push({ title: get("title"), link: get("link"), date: new Date(get("pubDate")) });
  }
  return items;
}

function decode(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

export function recentItems(items, now, days, max) {
  const since = now.getTime() - days * 86400000;
  return items.filter((i) => !isNaN(i.date) && i.date.getTime() >= since).slice(0, max);
}

export function digestText(lang, items, site) {
  const body = items.map((i) => `・${i.title}\n${i.link}`).join("\n\n");
  return `${TEXT[lang].digestTitle}\n\n${body}\n\n${TEXT[lang].site}: ${site}/${lang}/`;
}

// The free plan allows a fixed number of push messages a month; never go over it.
export function planDigest(countsByLang, used, limit) {
  const plan = [];
  let left = limit - used;
  for (const [lang, n] of countsByLang) {
    if (n === 0) continue;
    if (n > left) { plan.push({ lang, send: false, reason: "monthly limit" }); continue; }
    plan.push({ lang, send: true });
    left -= n;
  }
  return plan;
}

export function monthKey(now) {
  // Japan time, since LINE counts by calendar month in Japan.
  const jst = new Date(now.getTime() + 9 * 3600000);
  return `count:${jst.getUTCFullYear()}-${String(jst.getUTCMonth() + 1).padStart(2, "0")}`;
}
