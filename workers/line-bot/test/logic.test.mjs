import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  verifySignature, findTopic, guessLang, pickLangFromText, topicReply, menuReply,
  parseFeed, recentItems, digestText, planDigest, monthKey,
} from "../src/logic.js";
import { TOPICS, LANGS } from "../src/content.js";
import { RICH_MENU } from "../src/richmenu.js";

const SITE = "https://liveworktoyama.com";

test("signature: accepts LINE's HMAC and rejects anything else", async () => {
  const body = '{"events":[]}';
  const sig = createHmac("sha256", "secret").update(body).digest("base64");
  assert.equal(await verifySignature("secret", body, sig), true);
  assert.equal(await verifySignature("other", body, sig), false);
  assert.equal(await verifySignature("secret", body + " ", sig), false);
  assert.equal(await verifySignature("secret", body, null), false);
});

test("topics: words in each language find the right guide", () => {
  const cases = [
    ["How do I sort garbage?", "garbage"], ["ゴミの日", "garbage"], ["phân loại rác", "garbage"], ["buang sampah", "garbage"],
    ["I want to change jobs", "changing-jobs"], ["đổi việc", "changing-jobs"], ["any job?", "jobs"], ["lowongan kerja", "jobs"],
    ["tuyết rơi", "snow"], ["びょういん", "sick"], ["rumah sakit dimana", "sick"], ["visa renewal", "visa"], ["thuế", "tax"],
  ];
  for (const [text, key] of cases) assert.equal(findTopic(text)?.key, key, text);
  assert.equal(findTopic("taxi to the station"), null);
  assert.equal(findTopic("hello"), null);
});

test("language: guessed from the message, picked from the quick reply label", () => {
  assert.equal(guessLang("ごみ"), "easy");
  assert.equal(guessLang("phân loại rác"), "vi");
  assert.equal(guessLang("dimana buang sampah"), "id");
  assert.equal(guessLang("garbage"), "en");
  assert.equal(pickLangFromText("Tiếng Việt"), "vi");
  assert.equal(pickLangFromText("やさしい にほんご"), "easy");
  assert.equal(pickLangFromText("hello"), null);
});

test("every topic and menu link points to a page the site builds", () => {
  const built = (lang, path) => {
    try { readFileSync(new URL(`../../../_site/${lang}/${path}index.html`, import.meta.url)); return true; } catch { return false; }
  };
  for (const lang of LANGS) {
    for (const t of TOPICS) {
      assert.ok(t.title[lang], `${t.key} title ${lang}`);
      assert.ok(built(lang, t.path), `${lang}/${t.path}`);
    }
    for (const m of ["guides", "jobs", "news", "help"]) assert.match(menuReply(SITE, lang, m), new RegExp(`${SITE}/${lang}/`));
  }
  assert.match(topicReply(SITE, "vi", findTopic("bệnh viện")), /119/);
});

test("digest: reads the site feed, keeps last week's items, stays inside the monthly limit", () => {
  const xml = `<rss><channel><item><title>A &amp; B</title><link>${SITE}/en/news/a/</link><pubDate>Fri, 18 Dec 2026 09:00:00 +0900</pubDate></item>
    <item><title>Old</title><link>${SITE}/en/news/old/</link><pubDate>Fri, 20 Nov 2026 09:00:00 +0900</pubDate></item></channel></rss>`;
  const items = recentItems(parseFeed(xml), new Date("2026-12-18T03:00:00Z"), 7, 3);
  assert.deepEqual(items.map((i) => i.title), ["A & B"]);
  assert.match(digestText("en", items, SITE), /A & B\n.*\/en\/news\/a\//);
  assert.deepEqual(planDigest([["en", 30], ["vi", 50]], 150, 200), [{ lang: "en", send: true }, { lang: "vi", send: false, reason: "monthly limit" }]);
  assert.equal(monthKey(new Date("2026-12-31T16:00:00Z")), "count:2027-01");
});

test("rich menu: six buttons cover the whole 2500x843 picture", () => {
  const area = RICH_MENU.areas.reduce((s, a) => s + a.bounds.width * a.bounds.height, 0);
  assert.equal(area, 2500 * 843);
  for (const a of RICH_MENU.areas) assert.ok(a.bounds.x + a.bounds.width <= 2500 && a.bounds.y + a.bounds.height <= 843);
});
