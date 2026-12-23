// "Now": what is happening right now, and where it leads (Marco, 2026-12-17:
// "die aktuellen Ereignisse sollten näher beleuchtet und auch dargestellt
// werden … mit Animationen, Bildern und Ton"). The present is the launch pad:
// every story ends in a look ahead the guest can jump to.
//
// GET ?lang=en|de&day=YYYY-MM-DD
// → { today, stories: [{ id, cat, topic, title, summary, why, date, link, source,
//      image?: { src, page, file }, next?: { title, note, year, when, odds } }], basic? }
//
// Material: the news feeds of api/_sources.js plus world news, only the last
// few days. Gemini (no Google Search) picks the most important and varied
// stories, retells them ONLY from the material, and adds a clearly labelled
// guess of where each one leads. It also names a Wikipedia article per story;
// the server takes that article's picture only if Wikipedia marks it as free
// (no press photos, no logos). Without a picture the app draws its own
// animated neon scene for the category.
// Without the AI ("basic") the newest headlines are shown as they are.
// All guests share one answer per language through Vercel's cache (3 hours).

import { GoogleGenAI } from "@google/genai";
import { FEEDS, headlines, wikiImage } from "./_sources.js";
import { generate, isQuota, parseJson } from "./_ai.js";

const AI_BUDGET_MS = 40000;
const MODEL_MS = 32000;
const CATS = ["tech", "space", "science", "climate", "health", "economy", "world", "culture"];
const lastGood = new Map();
const SHARE = "public, max-age=0, must-revalidate";
const CDN_SHARE = "max-age=10800, stale-while-revalidate=43200";
const CDN_SHORT = "max-age=1200, stale-while-revalidate=3600";

const NOW_FEEDS = {
  de: [{ topic: "Welt", url: "https://www.tagesschau.de/ausland/index~rss2.xml" }, ...FEEDS.de],
  en: [
    { topic: "World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { topic: "News", url: "https://feeds.bbci.co.uk/news/rss.xml" },
    ...FEEDS.en,
  ],
};

/** Feed label → category, for the plain headlines without the AI. */
const TOPIC_CAT = {
  Technik: "tech", Tech: "tech", Wissenschaft: "science", Science: "science",
  Welt: "world", World: "world", Nachrichten: "world", News: "world",
};

const clip = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

async function gather(lang, today) {
  const news = await headlines(lang, 10, NOW_FEEDS[lang]);
  const daysAgo = (n) => new Date(Date.parse(today) - n * 86400000).toISOString().slice(0, 10);
  let recent = news.filter((n) => n.date && n.date >= daysAgo(3) && n.date <= today);
  if (recent.length < 10) recent = news.filter((n) => n.date && n.date >= daysAgo(10) && n.date <= today);
  return recent.slice(0, 40).map((n, i) => ({ ...n, n: i + 1 }));
}

function prompt(de, today, sources) {
  const year = Number(today.slice(0, 4));
  const material = sources.map((s) => `[${s.n}] ${s.date} | ${s.topic} | ${s.title}${s.text ? ` | ${s.text}` : ""}`).join("\n");
  return de
    ? `Heute ist der ${today}. Du bist der Bordcomputer einer Zeitmaschinen-App. Im Bereich "Jetzt" zeigst du, was gerade ` +
        `passiert, als Startrampe in die Zukunft. Wähle aus dem MATERIAL die 7 wichtigsten und spannendsten Meldungen, bunt gemischt ` +
        `(nicht zweimal dasselbe Thema; Technik, Raumfahrt, Wissenschaft, Klima, Gesundheit, Wirtschaft, Welt, Kultur). ` +
        `Erzähle sie NUR nach, was im Material steht (keine erfundenen Zahlen, Namen oder Zitate), sachlich und neutral, ohne Meinung zu Parteien oder Personen. ` +
        `Dann dein Blick nach vorn: wohin das plausibel führt, klar als Vermutung.\n` +
        `Antworte NUR mit JSON in genau dieser Form:\n` +
        `{"stories":[{"src":3,"cat":"${CATS.join("|")}","topic":"ein Wort","title":"…","summary":"…","why":"…",` +
        `"wiki":"englischer Wikipedia-Artikel","next":{"title":"…","note":"…","year":${year + 2},"when":"um ${year + 2}","odds":55}}]}\n` +
        `title: packende Schlagzeile, höchstens 70 Zeichen. summary: 2 Sätze, was passiert ist (bis 260 Zeichen). why: 1 Satz, warum das wichtig ist (bis 140 Zeichen). ` +
        `wiki: Titel eines bestehenden ENGLISCHEN Wikipedia-Artikels zum Thema, für ein Bild: lieber eine Sache, Technik, einen Ort oder ein Ereignis als eine Person. ` +
        `next.title: was daraus werden könnte (bis 80 Zeichen), next.note: 1 Satz warum (bis 140 Zeichen), next.year zwischen ${year} und ${year + 30}, ` +
        `next.odds deine geschätzte Wahrscheinlichkeit 5–90. Alles auf Deutsch.\n\nMATERIAL:\n${material}`
    : `Today is ${today}. You are the on-board computer of a time machine app. In the "Now" area you show what is happening ` +
        `right now, as the launch pad into the future. Pick the 7 most important and exciting stories from the MATERIAL, well mixed ` +
        `(never the same topic twice; technology, space, science, climate, health, economy, world, culture). ` +
        `Retell them ONLY from what the material says (no made-up figures, names or quotes), factual and neutral, no opinion on parties or people. ` +
        `Then your look ahead: where it plausibly leads, clearly a guess.\n` +
        `Reply ONLY with JSON in exactly this shape:\n` +
        `{"stories":[{"src":3,"cat":"${CATS.join("|")}","topic":"one word","title":"…","summary":"…","why":"…",` +
        `"wiki":"English Wikipedia article","next":{"title":"…","note":"…","year":${year + 2},"when":"around ${year + 2}","odds":55}}]}\n` +
        `title: gripping headline, at most 70 characters. summary: 2 sentences on what happened (up to 260 characters). why: 1 sentence on why it matters (up to 140 characters). ` +
        `wiki: title of an existing ENGLISH Wikipedia article on the subject, for a picture: rather a thing, technology, place or event than a person. ` +
        `next.title: what it could turn into (up to 80 characters), next.note: 1 sentence why (up to 140 characters), next.year between ${year} and ${year + 30}, ` +
        `next.odds your estimated likelihood 5–90. All in American English.\n\nMATERIAL:\n${material}`;
}

async function shape(data, sources, today) {
  const year = Number(today.slice(0, 4));
  const byN = new Map(sources.map((s) => [s.n, s]));
  const used = new Set();
  const picked = (Array.isArray(data.stories) ? data.stories : [])
    .filter((s) => s?.title && byN.has(Number(s.src)) && !used.has(Number(s.src)) && used.add(Number(s.src)))
    .slice(0, 8);
  const images = await Promise.all(picked.map((s) => wikiImage(clip(s.wiki, 120))));
  const seenImg = new Set();
  return picked.map((s, i) => {
    const src = byN.get(Number(s.src));
    const n = s.next || {};
    const y = Math.round(Number(n.year));
    const odds = Math.round(Number(n.odds));
    const img = images[i] && !seenImg.has(images[i].src) && seenImg.add(images[i].src) ? images[i] : null;
    return {
      id: `${src.date}-${src.n}-${clip(src.title, 40)}`,
      cat: CATS.includes(s.cat) ? s.cat : "world",
      topic: clip(s.topic || src.topic, 24),
      title: clip(s.title, 90),
      summary: clip(s.summary, 320),
      why: clip(s.why, 180),
      date: src.date,
      link: src.link,
      source: host(src.link),
      ...(img ? { image: img } : {}),
      ...(n.title
        ? {
            next: {
              title: clip(n.title, 100),
              note: clip(n.note, 180),
              year: Number.isFinite(y) ? Math.min(Math.max(y, year), year + 50) : year + 2,
              when: clip(n.when, 30),
              odds: Number.isFinite(odds) ? Math.min(Math.max(odds, 1), 95) : 50,
            },
          }
        : {}),
    };
  });
}

function basic(sources) {
  return sources.slice(0, 8).map((s) => ({
    id: `${s.date}-${s.n}-${clip(s.title, 40)}`,
    cat: TOPIC_CAT[s.topic] || "world",
    topic: s.topic,
    title: clip(s.title, 90),
    summary: clip(s.text, 260),
    why: "",
    date: s.date,
    link: s.link,
    source: host(s.link),
  }));
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  const de = req.query?.lang === "de";
  const lang = de ? "de" : "en";
  const today = new Date().toISOString().slice(0, 10);

  let sources = [];
  try {
    sources = await gather(lang, today);
  } catch (e) {
    console.error("now: gathering failed:", e?.message || e);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  let why = apiKey ? "" : "not_configured";
  if (apiKey && sources.length) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const r = await generate(ai, { contents: prompt(de, today, sources), config: { responseMimeType: "application/json" } }, { budget: AI_BUDGET_MS, perModel: MODEL_MS });
      const stories = await shape(parseJson(r.text), sources, today);
      if (stories.length >= 3) {
        const out = { today, stories };
        lastGood.set(lang, out);
        res.setHeader("Cache-Control", SHARE);
        res.setHeader("Vercel-CDN-Cache-Control", CDN_SHARE);
        return res.status(200).json(out);
      }
      why = "empty";
    } catch (e) {
      console.error("now AI failed:", e?.message || e);
      why = isQuota(e) ? "quota" : "upstream";
    }
  }

  const keep = lastGood.get(lang);
  if (keep) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ...keep, stale: true });
  }
  if (sources.length) {
    console.warn("now without AI:", why);
    res.setHeader("Cache-Control", SHARE);
    res.setHeader("Vercel-CDN-Cache-Control", CDN_SHORT);
    return res.status(200).json({ today, stories: basic(sources), basic: true });
  }
  res.setHeader("Cache-Control", "no-store");
  return res.status(502).json({ error: why || "upstream" });
}
