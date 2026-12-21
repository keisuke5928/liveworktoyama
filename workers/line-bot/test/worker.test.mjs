import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import worker, { sendDigest } from "../src/index.js";

function kv() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async list({ prefix }) { return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
  };
}

function setup(feed = "") {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    if (String(url).endsWith("feed.xml")) return new Response(feed);
    return new Response("{}");
  };
  const env = { LINE_CHANNEL_SECRET: "s", LINE_CHANNEL_ACCESS_TOKEN: "t", SITE: "https://liveworktoyama.com", USERS: kv(), MONTHLY_PUSH_LIMIT: "200", DIGEST_MAX_ITEMS: "3" };
  return { env, calls };
}

async function post(env, events, sig) {
  const body = JSON.stringify({ events });
  const s = sig ?? createHmac("sha256", env.LINE_CHANNEL_SECRET).update(body).digest("base64");
  const waits = [];
  const res = await worker.fetch(new Request("https://bot/webhook", { method: "POST", body, headers: { "x-line-signature": s } }), env, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return res;
}

const user = { type: "user", userId: "U1" };

test("webhook: rejects a bad signature", async () => {
  const { env } = setup();
  assert.equal((await post(env, [], "nope")).status, 401);
});

test("webhook: follow, pick Vietnamese, ask about garbage, unfollow", async () => {
  const { env, calls } = setup();
  await post(env, [{ type: "follow", replyToken: "r1", source: user }]);
  assert.equal(calls.at(-1).body.messages[0].quickReply.items.length, 4);

  await post(env, [{ type: "postback", replyToken: "r2", source: user, postback: { data: "lang=vi" } }]);
  assert.equal(env.USERS.m.get("u:U1"), "vi");

  await post(env, [{ type: "message", replyToken: "r3", source: user, message: { type: "text", text: "garbage?" } }]);
  assert.match(calls.at(-1).body.messages[0].text, /Phân loại rác\nhttps:\/\/liveworktoyama.com\/vi\/guides\/garbage-sorting\//);

  await post(env, [{ type: "postback", replyToken: "r4", source: user, postback: { data: "m=emergency" } }]);
  assert.match(calls.at(-1).body.messages[0].text, /119/);

  await post(env, [{ type: "unfollow", source: user }]);
  assert.equal(env.USERS.m.has("u:U1"), false);
});

test("digest: sends to each language group once and counts it, skips when over the limit", async () => {
  const feed = `<item><title>T</title><link>https://liveworktoyama.com/en/news/t/</link><pubDate>Fri, 18 Dec 2026 09:00:00 +0900</pubDate></item>`;
  const { env, calls } = setup(feed);
  env.USERS.m.set("u:A", "en"); env.USERS.m.set("u:B", "en"); env.USERS.m.set("u:C", "id");
  const now = new Date("2026-12-18T03:00:00Z");
  const r = await sendDigest(env, now);
  assert.equal(r.sent, 3);
  assert.equal(calls.filter((c) => c.url.endsWith("/multicast")).length, 2);
  assert.equal(env.USERS.m.get("count:2026-12"), "3");

  env.USERS.m.set("count:2026-12", "199");
  const r2 = await sendDigest(env, now);
  assert.equal(r2.sent, 1); // only the one Indonesian friend still fits in 200
  assert.deepEqual(r2.plan.find((p) => p.lang === "en"), { lang: "en", send: false, reason: "monthly limit" });
  const dry = await sendDigest(env, now, { dryRun: true });
  assert.equal(dry.sent, 0);
});
