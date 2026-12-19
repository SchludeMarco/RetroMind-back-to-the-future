// "Then & Now": one freely licensed video for a leap (Marco, 2026-12-19:
// "Dazu hätte ich sehr gerne auch Videos"). Only Wikimedia Commons, where
// every file is free to show, with author and license passed on.
//
// GET ?q=search words → { title, page, license, artist, poster?, sources: [{ src, type }] }
//                     or 404 { error: "none" }
// The app asks only when a guest taps "Video", and Vercel's CDN shares the
// answer for a week.

const UA = "RetroMind-BackToTheFuture/1.0 (https://retromind-back-to-the-future.vercel.app)";
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by)/i;
const strip = (s) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

function pickSources(info) {
  const ders = Array.isArray(info.derivatives) ? info.derivatives : [];
  // Small transcodes load fast on a phone; mp4 first for Safari, then WebM.
  const small = ders
    .filter((d) => d?.src && /^https:\/\/upload\.wikimedia\.org\//.test(d.src) && (!d.height || d.height <= 540))
    .filter((d) => /video\/(mp4|webm)/.test(String(d.type)))
    .sort((a, b) => {
      const mp4 = (d) => (/mp4/.test(d.type) ? 0 : 1);
      return mp4(a) - mp4(b) || (b.height || 0) - (a.height || 0);
    });
  const seen = new Set();
  const out = [];
  for (const d of small) {
    const kind = /mp4/.test(d.type) ? "video/mp4" : "video/webm";
    if (seen.has(kind)) continue;
    seen.add(kind);
    out.push({ src: d.src, type: kind });
  }
  if (!out.length && /^https:\/\/upload\.wikimedia\.org\//.test(info.url || "")) {
    out.push({ src: info.url, type: /\.webm$/i.test(info.url) ? "video/webm" : /\.ogv$/i.test(info.url) ? "video/ogg" : "video/mp4" });
  }
  return out;
}

async function find(q, debug) {
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2" +
    "&generator=search&gsrnamespace=6&gsrlimit=8&gsrsearch=" +
    encodeURIComponent(`filetype:video ${q}`) +
    "&prop=videoinfo&viprop=url|size|mediatype|extmetadata|derivatives" +
    "&viextmetadatafilter=LicenseShortName|Artist|ObjectName&viurlwidth=640";
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`commons ${res.status}`);
  const raw = await res.json();
  const trace = [];
  const pages = raw?.query?.pages ?? [];
  pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  for (const p of pages) {
    const info = p.videoinfo?.[0];
    trace.push([p.title, !!info, info && strip(info.extmetadata?.LicenseShortName?.value), info?.duration, info && pickSources(info).length, info && (info.derivatives||[]).map((d) => d.type + ' ' + d.height)]);
    if (!info) continue;
    const meta = info.extmetadata || {};
    const license = strip(meta.LicenseShortName?.value);
    if (!FREE.test(license)) continue;
    // Skip very long recordings (whole lectures, raw footage).
    if (typeof info.duration === "number" && info.duration > 900) continue;
    const sources = pickSources(info);
    if (!sources.length) continue;
    const name = p.title.replace(/^File:/, "");
    return {
      title: strip(meta.ObjectName?.value) || name.replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " "),
      page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
      license,
      artist: strip(meta.Artist?.value).slice(0, 120),
      poster: /^https:\/\/upload\.wikimedia\.org\//.test(info.thumburl || "") ? info.thumburl : undefined,
      sources,
    };
  }
  return debug ? { trace, keys: Object.keys(raw), qk: raw?.query ? Object.keys(raw.query) : null, isArr: Array.isArray(pages), n: pages.length, head: JSON.stringify(raw).slice(0, 400) } : null;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  const q = String(req.query?.q ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: "q_missing" });
  try {
    const clip = await find(q, req.query?.debug === '1');
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=604800, stale-while-revalidate=604800");
    if (!clip) return res.status(404).json({ error: "none" });
    return res.status(200).json(clip);
  } catch (err) {
    console.warn("clip failed:", q, String(err));
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "upstream" });
  }
}
