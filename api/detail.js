// The details behind one entry (Marco, 2026-12-16: "alle Meldungen, die ich
// anklicke, sollen auch Infos enthalten … ganz egal, wo die Meldung steht").
//
// GET ?lang=en|de&kind=fixed|trend|guess|whatif|own&title=…&note=…&when=…&topic=…&odds=…
// → { intro, sections: [{ head, text }] }
//
// Gemini explains the entry under fixed headings per kind (what it is about,
// what speaks for and against it, how you would notice it coming …). For
// confirmed dates and trends it explains the background only and invents no
// new dates or figures. The answer is the same for every guest, so Vercel's
// cache shares it per address for a week (the guest gate in middleware.js
// still runs first).

import { GoogleGenAI } from "@google/genai";
import { generate, isQuota, parseJson } from "./_ai.js";

const AI_BUDGET_MS = 24000;
const MODEL_MS = 16000;
const KINDS = ["fixed", "trend", "guess", "whatif", "own"];

const clip = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

const HEADS = {
  en: {
    fixed: ["What it is about", "Why it matters", "What could follow"],
    trend: ["What is emerging", "What drives it", "Where it could lead"],
    guess: ["The guess", "What speaks for it", "What speaks against it", "How you’ll notice it coming"],
    whatif: ["The thought experiment", "What would change", "What would have to happen first"],
    own: ["Your prediction", "What speaks for it", "What speaks against it", "How you’ll notice it coming"],
  },
  de: {
    fixed: ["Worum es geht", "Warum es spannend ist", "Was danach kommen könnte"],
    trend: ["Was sich abzeichnet", "Was es antreibt", "Wohin es führen kann"],
    guess: ["Die Vermutung", "Was dafür spricht", "Was dagegen spricht", "Woran du merkst, dass es kommt"],
    whatif: ["Das Gedankenspiel", "Was sich ändern würde", "Was dafür erst passieren müsste"],
    own: ["Deine Prognose", "Was dafür spricht", "Was dagegen spricht", "Woran du merkst, dass es kommt"],
  },
};

function prompt(de, today, e, heads) {
  const facts = [
    `title: ${e.title}`,
    e.note && `note: ${e.note}`,
    e.when && `when: ${e.when}`,
    e.topic && `topic: ${e.topic}`,
    e.odds && `estimated likelihood: ${e.odds}%`,
  ]
    .filter(Boolean)
    .join("\n");
  const list = heads.map((h, i) => `${i + 1}. ${h}`).join("\n");
  const careful =
    e.kind === "fixed" || e.kind === "trend"
      ? de
        ? "Das ist ein bestätigter Termin oder ein Trend aus Nachrichten: erkläre Hintergrund und Zusammenhänge allgemein verständlich, erfinde KEINE neuen Daten, Zahlen, Namen oder Zitate, und widersprich dem Eintrag nicht. "
        : "This is a confirmed date or a trend from the news: explain the background and context in plain words, invent NO new dates, numbers, names or quotes, and don't contradict the entry. "
      : de
        ? "Das ist Spekulation über die Zukunft: denk sie anschaulich und begründet weiter, klar als Vermutung erkennbar. "
        : "This is speculation about the future: think it through vividly and with reasons, clearly recognizable as speculation. ";
  return de
    ? `Heute ist der ${today}. Du bist der Bordcomputer einer Zeitmaschinen-App, die nur in die Zukunft schaut. ` +
        `Jemand hat auf diesen Eintrag getippt und will mehr darüber wissen:\n${facts}\n\n${careful}` +
        `Antworte NUR mit JSON: {"intro":"…","sections":["…","…"]}. ` +
        `"intro": 1–2 Sätze, die den Eintrag lebendig zusammenfassen. "sections": genau ${heads.length} Texte, je 2–4 Sätze, in dieser Reihenfolge zu:\n${list}\n` +
        `Alles auf Deutsch, du-Form, ohne Überschriften im Text, ohne Markdown.`
    : `Today is ${today}. You are the on-board computer of a time machine app that only looks into the future. ` +
        `Someone tapped this entry and wants to know more:\n${facts}\n\n${careful}` +
        `Reply ONLY with JSON: {"intro":"…","sections":["…","…"]}. ` +
        `"intro": 1–2 sentences that sum the entry up vividly. "sections": exactly ${heads.length} texts, 2–4 sentences each, in this order on:\n${list}\n` +
        `All in American English, addressing the reader as "you", no headings inside the text, no Markdown.`;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  const q = req.query || {};
  const de = q.lang === "de";
  const kind = KINDS.includes(q.kind) ? q.kind : "guess";
  const e = {
    kind,
    title: clip(q.title, 400),
    note: clip(q.note, 200),
    when: clip(q.when, 40),
    topic: clip(q.topic, 24),
    odds: Number.isFinite(Number(q.odds)) && q.odds !== "" ? Math.min(Math.max(Math.round(Number(q.odds)), 1), 95) : 0,
  };
  if (!e.title) return res.status(400).json({ error: "title_missing" });
  const heads = HEADS[de ? "de" : "en"][kind];

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ error: "not_configured" });
  }
  try {
    const ai = new GoogleGenAI({ apiKey });
    const today = new Date().toISOString().slice(0, 10);
    const r = await generate(ai, { contents: prompt(de, today, e, heads), config: { responseMimeType: "application/json" } }, { budget: AI_BUDGET_MS, perModel: MODEL_MS });
    const data = parseJson(r.text);
    const texts = Array.isArray(data.sections) ? data.sections.map((t) => clip(typeof t === "string" ? t : t?.text, 700)) : [];
    const sections = heads.map((head, i) => ({ head, text: texts[i] || "" })).filter((s) => s.text);
    const intro = clip(data.intro, 400);
    if (!sections.length) throw new Error("empty");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=604800, stale-while-revalidate=604800");
    return res.status(200).json({ intro, sections });
  } catch (err) {
    console.error("detail AI failed:", err?.message || err);
    res.setHeader("Cache-Control", "no-store");
    return res.status(isQuota(err) ? 429 : 502).json({ error: isQuota(err) ? "quota" : "upstream" });
  }
}
