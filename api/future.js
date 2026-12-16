// What's coming (Back to the Future, the future-only successor of RetroMind
// Horizon, Marco 2026-12-16: "nicht mehr um die Vergangenheit oder Gegenwart
// … sondern nur noch um die Zukunft; Vermutungen und Was-wäre-wenn an der
// Tagesordnung").
//
// GET ?lang=en|de&day=YYYY-MM-DD → { today, upcoming, sources, basic? }
// upcoming: stage "fixed" (confirmed dates after today), "trend" (clearly
// emerging, with a rough year), "guess" (well-founded guesses: what will
// probably come, with a year) and "whatif" (bold thought experiments).
//
// The material comes from free sources the server reads itself (api/_sources.js:
// news feeds, Wikipedia's year pages, the Launch Library). Gemini, without
// Google Search, only picks and words entries; confirmed dates and trends must
// cite their source, and the server drops anything whose date or source doesn't
// fit, so nothing made up shows up as "confirmed". Guesses and what-ifs are the
// AI's own speculation and are labelled as such in the app.
// With no AI at all ("basic"), the next launches are shown as they are.
//
// One answer per language is shared by all guests through Vercel's cache for
// 6 hours (the guest gate in middleware.js still runs first), the last good
// answer is kept in memory, and when one model's quota is used up the next
// model is tried. Prompts in American English and German.

import { GoogleGenAI } from "@google/genai";
import { headlines, launches, wikipedia } from "./_sources.js";

// The "-latest" alias follows Google's current model; on a 404 or a used-up
// quota (429) the next name is tried. (The 2.5 models are closed to new keys.)
const MODELS = ["gemini-flash-latest", "gemini-3.8-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"];

const isQuota = (err) => err?.status === 429 || /\b429\b|RESOURCE_EXHAUSTED/.test(String(err?.message || err));
// "This model is currently experiencing high demand" (503): another model may have room.
const isBusy = (err) => err?.status === 503 || /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(String(err?.message || err));
// A model that does not answer in time is treated like a busy one (Marco, 2026-12-15:
// "Zeichnet sich ab" kept loading). The whole AI part gets AI_BUDGET_MS, one model at
// most MODEL_MS, so the page always gets an answer, at worst the plain headlines.
const isTimeout = (err) => err?.name === "AbortError" || err?.name === "TimeoutError" || /aborted|timed? ?out/i.test(String(err?.message || err));
// Back to the Future asks for more and longer entries than Horizon did, so the
// first model gets more time (2026-12-16: it took over 20 s and was cut off).
const AI_BUDGET_MS = 48000;
const MODEL_MS = 40000;
const isMissingModel = (err) => err?.status === 404 || /\b404\b|NOT_FOUND|no longer available/i.test(String(err?.message || err));

/** The last good answer per language, for as long as this instance lives. */
const lastGood = new Map();
const SHARE = "public, max-age=0, must-revalidate";
const CDN_SHARE = "max-age=21600, stale-while-revalidate=86400";
const CDN_SHORT = "max-age=1800, stale-while-revalidate=3600";

async function generate(ai, params) {
  let last;
  let quota = null;
  const until = Date.now() + AI_BUDGET_MS;
  for (const model of MODELS) {
    const left = until - Date.now();
    if (left < 3000) break;
    try {
      const abortSignal = AbortSignal.timeout(Math.min(MODEL_MS, left));
      return await ai.models.generateContent({ ...params, model, config: { ...params.config, abortSignal } });
    } catch (err) {
      last = err;
      if (isTimeout(err)) console.warn("gemini model too slow, trying next:", model);
      else if (isMissingModel(err)) console.warn("gemini model unavailable, trying next:", model);
      else if (isBusy(err)) console.warn("gemini model busy, trying next:", model);
      else if (isQuota(err)) {
        quota = err;
        console.warn("gemini quota used up, trying next:", model);
      } else throw err;
    }
  }
  throw quota || last || new Error("ai_timeout");
}

const clip = (v, n) => String(v ?? "").slice(0, n);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return {};
  }
}

/** Everything the AI may draw on, numbered so each entry can name its source. */
async function gather(lang, today) {
  const year = Number(today.slice(0, 4));
  const [news, rockets, pages] = await Promise.all([
    headlines(lang),
    launches(10),
    Promise.all([String(year + 1), `${year + 1} in video games`, `${year + 1} in science`].map((t) => wikipedia(t))),
  ]);
  const monthAgo = new Date(Date.now() - 31 * 86400000).toISOString().slice(0, 10);
  const recentNews = news.filter((n) => n.date && n.date >= monthAgo && n.date <= today).slice(0, 20);
  const sources = [
    ...recentNews.map((n) => ({ kind: "news", ...n })),
    ...rockets.filter((r) => r.date > today).map((r) => ({ kind: "launch", topic: lang === "de" ? "Raumfahrt" : "Space", ...r })),
    ...pages.filter((p) => p?.text).map((p) => ({ kind: "page", date: "", topic: "", ...p })),
  ];
  return sources.map((s, i) => ({ ...s, n: i + 1 }));
}

function sourceText(sources) {
  return sources
    .map((s) =>
      s.kind === "page"
        ? `[${s.n}] PAGE "${s.title}":\n${s.text}`
        : `[${s.n}] ${s.kind.toUpperCase()} ${s.date} | ${s.title}${s.text ? ` | ${s.text}` : ""}`
    )
    .join("\n");
}

const STAGES = ["fixed", "trend", "guess", "whatif"];

function prompt(de, today, sources) {
  const material = sourceText(sources);
  const year = Number(today.slice(0, 4));
  return de
    ? `Heute ist der ${today}. Du bist der Bordcomputer einer Zeitmaschinen-App, die NUR in die Zukunft reist (nichts über ` +
        `Vergangenheit oder Gegenwart). Bunt gemischt aus Technik, Raumfahrt, Wissenschaft, Verkehr, Kultur, Videospielen und Alltag. ` +
        `Für "fixed" und "trend" nutzt du AUSSCHLIESSLICH das Material unten und gibst in "src" die Nummer der Quelle an. ` +
        `"guess" und "whatif" sind deine eigenen, klar als Vermutung erkennbaren Blicke nach vorn (src 0), gern mutig, aber plausibel begründet.\n` +
        `Antworte NUR mit JSON in genau dieser Form:\n` +
        `{"upcoming":[{"src":2,"stage":"fixed|trend|guess|whatif","year":${year + 1},"when":"…","date":"JJJJ-MM-TT oder leer","topic":"…","title":"…","note":"…","odds":60}]}\n` +
        `Bis zu 5 mit stage "fixed" (Termine NACH heute, die im Material mit genauem Datum stehen, z. B. LAUNCH oder geplante Ereignisse auf den PAGEs; "when" lesbar wie "02.08.2027"). ` +
        `Bis zu 4 mit stage "trend" (Entwicklungen, die das Material klar erkennen lässt; "when" grob wie "ab 2027", date leer). ` +
        `5 mit stage "guess" (Vermutungen: was wahrscheinlich kommt, verteilt über die nächsten 1 bis 30 Jahre; "when" wie "um 2032", date leer, ` +
        `"odds" = deine geschätzte Wahrscheinlichkeit 5–95). ` +
        `4 mit stage "whatif" (Was wäre wenn: mutige Gedankenspiele, verteilt bis ${year + 75}; "when" wie "${year + 40}?", "title" beginnt mit "Was wäre, wenn", date leer, "odds" 1–30). ` +
        `"year" ist immer das (geschätzte) Jahr als Zahl, nie vor ${year}. ` +
        `Alles auf Deutsch, title höchstens 70 Zeichen, note ein Satz bis 140 Zeichen (bei guess/whatif: warum), topic ein Wort.\n\n` +
        `MATERIAL:\n${material}`
    : `Today is ${today}. You are the on-board computer of a time machine app that ONLY travels into the future (nothing about ` +
        `the past or the present). Mixed across technology, space, science, transport, culture, video games and everyday life. ` +
        `For "fixed" and "trend" use ONLY the material below and give the number of the source in "src". ` +
        `"guess" and "whatif" are your own looks ahead, clearly recognizable as speculation (src 0), bold but plausibly reasoned.\n` +
        `Reply ONLY with JSON in exactly this shape:\n` +
        `{"upcoming":[{"src":2,"stage":"fixed|trend|guess|whatif","year":${year + 1},"when":"…","date":"YYYY-MM-DD or empty","topic":"…","title":"…","note":"…","odds":60}]}\n` +
        `Up to 5 with stage "fixed" (dates AFTER today that the material gives exactly, e.g. a LAUNCH or planned events on the PAGEs; "when" readable like "Aug 2, 2027"). ` +
        `Up to 4 with stage "trend" (developments the material clearly shows; "when" rough like "from 2027", date empty). ` +
        `5 with stage "guess" (educated guesses: what will probably come, spread over the next 1 to 30 years; "when" like "around 2032", date empty, ` +
        `"odds" = your estimated likelihood 5–95). ` +
        `4 with stage "whatif" (bold thought experiments, spread up to ${year + 75}; "when" like "${year + 40}?", "title" starts with "What if", date empty, "odds" 1–30). ` +
        `"year" is always the (estimated) year as a number, never before ${year}. ` +
        `All in American English, title at most 70 characters, note one sentence up to 140 characters (for guess/whatif: why), topic one word.\n\n` +
        `MATERIAL:\n${material}`;
}

const item = (i, thisYear) => {
  const y = Math.round(Number(i.year));
  const date = isDate(i.date) ? i.date : "";
  const odds = Math.round(Number(i.odds));
  return {
    date,
    year: date ? Number(date.slice(0, 4)) : Number.isFinite(y) ? Math.min(Math.max(y, thisYear), thisYear + 100) : thisYear + 1,
    when: clip(i.when, 40),
    topic: clip(i.topic, 24),
    title: clip(i.title, 90),
    note: clip(i.note, 180),
    ...(Number.isFinite(odds) && (i.stage === "guess" || i.stage === "whatif") ? { odds: Math.min(Math.max(odds, 1), 95) } : {}),
  };
};

/** The AI's answer, kept only where date and source fit. */
function shape(data, sources, today) {
  const thisYear = Number(today.slice(0, 4));
  const byN = new Map(sources.map((s) => [s.n, s]));
  const used = new Set();
  const cite = (i) => {
    const s = byN.get(Number(i.src));
    if (s) used.add(s.n);
    return s;
  };
  const upcoming = (Array.isArray(data.upcoming) ? data.upcoming : [])
    .filter((i) => i?.title && STAGES.includes(i.stage))
    .filter((i) => i.stage === "whatif" || i.stage === "guess" || cite(i))
    .filter((i) => i.stage !== "fixed" || (isDate(i.date) && i.date > today))
    .map((i) => ({ ...item(i, thisYear), stage: i.stage }))
    .sort((a, b) => a.year - b.year || (a.date || "").localeCompare(b.date || ""))
    .slice(0, 24);
  const linked = sources.filter((s) => used.has(s.n));
  const sourcesOut = [...new Map(linked.map((s) => [s.link, { uri: s.link, title: s.kind === "page" ? `Wikipedia: ${s.title}` : s.title }])).values()].slice(0, 10);
  return { upcoming, sources: sourcesOut };
}

/** Without the AI: the next launches as they are. */
function basic(sources, de, today) {
  const fmt = (d) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString(de ? "de-DE" : "en-US", de ? { day: "2-digit", month: "2-digit", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
  const launches = sources.filter((s) => s.kind === "launch" && s.date > today).slice(0, 8);
  const upcoming = launches.map((s) => ({
    stage: "fixed",
    date: s.date,
    year: Number(s.date.slice(0, 4)),
    when: fmt(s.date),
    topic: s.topic,
    title: clip(s.title, 90),
    note: de ? "Geplanter Raketenstart (Termine können sich verschieben)." : "Planned rocket launch (dates can slip).",
  }));
  return { upcoming, sources: launches.map((s) => ({ uri: s.link, title: s.title })), basic: true };
}

export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  const payload = req.method === "GET" ? req.query || {} : await readJsonBody(req);
  const de = payload.lang === "de";
  const lang = de ? "de" : "en";
  const today = new Date().toISOString().slice(0, 10);

  let sources = [];
  try {
    sources = await gather(lang, today);
  } catch (e) {
    console.error("gathering sources failed:", e?.message || e);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  let why = apiKey ? "" : "not_configured";
  if (apiKey && sources.length) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const r = await generate(ai, { contents: prompt(de, today, sources), config: { responseMimeType: "application/json" } });
      const text = r.text || "";
      let data = {};
      try {
        data = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      } catch {
        data = {};
      }
      const out = { today, ...shape(data, sources, today) };
      if (out.upcoming.length >= 3) {
        lastGood.set(lang, out);
        res.setHeader("Cache-Control", SHARE);
        res.setHeader("Vercel-CDN-Cache-Control", CDN_SHARE);
        return res.status(200).json(out);
      }
      why = "empty";
    } catch (e) {
      console.error("future AI failed:", e?.message || e);
      why = isQuota(e) ? "quota" : "upstream";
    }
  }

  // No AI answer: an earlier AI answer is best, the plain headlines next.
  const keep = lastGood.get(lang);
  if (keep) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ...keep, stale: true });
  }
  const plain = basic(sources, de, today);
  if (plain.upcoming.length) {
    console.warn("future without AI:", why);
    // Shared for half an hour only, so the AI gets another go soon.
    res.setHeader("Cache-Control", SHARE);
    res.setHeader("Vercel-CDN-Cache-Control", CDN_SHORT);
    return res.status(200).json({ today, ...plain });
  }
  res.setHeader("Cache-Control", "no-store");
  if (why === "quota") {
    return res.status(429).json({
      error: "quota",
      message: de ? "Die KI ist gerade ausgelastet. Versuch es später noch einmal." : "The AI is busy right now. Please try again later.",
    });
  }
  return res.status(502).json({ error: why || "upstream" });
}
