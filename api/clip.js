// "Then & Now": one freely licensed video for a leap (Marco, 2026-12-19:
// "Dazu hätte ich sehr gerne auch Videos"). Only Wikimedia Commons, where
// every file is free to show, with author and license passed on.
//
// The files are hand-picked in src/thenNow.ts (Commons search from Vercel is
// often "too busy", so the app never searches at runtime).
// GET ?f=File name → { title, page, license, artist, poster?, duration?, sources: [{ src, type }] }
//                     or 404 { error: "none" }
// The app asks only when a guest taps "Video", and Vercel's CDN shares the
// answer for a week.

const UA = "RetroMind-BackToTheFuture/1.0 (https://retromind-back-to-the-future.vercel.app)";
const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by)/i;
const strip = (s) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

function pickSources(info) {
  const ders = Array.isArray(info.derivatives) ? info.derivatives : [];
  // Small transcodes load fast on a phone.
  const small = ders
    .filter((d) => d?.src && /^https:\/\/upload\.wikimedia\.org\//.test(d.src) && (!d.height || d.height <= 540))
    .filter((d) => /video\/(mp4|webm|quicktime)/.test(String(d.type)))
    .sort((a, b) => {
      // WebM first (plays almost everywhere), then QuickTime for older iPhones.
      const mp4 = (d) => (/webm/.test(d.type) ? 0 : 1);
      return mp4(a) - mp4(b) || (b.height || 0) - (a.height || 0);
    });
  const seen = new Set();
  const out = [];
  for (const d of small) {
    const kind = /quicktime/.test(d.type) ? "video/quicktime" : /mp4/.test(d.type) ? "video/mp4" : "video/webm";
    if (seen.has(kind)) continue;
    seen.add(kind);
    out.push({ src: d.src, type: kind });
  }
  if (!out.length && /^https:\/\/upload\.wikimedia\.org\//.test(info.url || "")) {
    out.push({ src: info.url, type: /\.webm$/i.test(info.url) ? "video/webm" : /\.ogv$/i.test(info.url) ? "video/ogg" : "video/mp4" });
  }
  return out;
}

const VI = "&prop=videoinfo&viprop=url|size|mediatype|extmetadata|derivatives&viextmetadatafilter=LicenseShortName|Artist|ObjectName&viurlwidth=640";

async function commons(params) {
  const url = "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&maxlag=5" + params + VI;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`commons ${res.status}`);
  const raw = await res.json();
  // "Search is too busy" and the like: never cache that as "no video".
  if (raw?.error) throw new Error(`commons ${raw.error.code}`);
  const pages = raw?.query?.pages ?? [];
  return pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

function toClip(p) {
  const info = p.videoinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  const license = strip(meta.LicenseShortName?.value);
  if (!FREE.test(license)) return null;
  // Skip very long recordings (whole lectures, raw footage).
  if (typeof info.duration === "number" && info.duration > 900) return null;
  const sources = pickSources(info);
  if (!sources.length) return null;
  const name = p.title.replace(/^File:/, "");
  return {
    title: strip(meta.ObjectName?.value) || name.replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " "),
    page: `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`,
    license,
    artist: strip(meta.Artist?.value).slice(0, 120),
    poster: /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(info.thumburl || "") ? info.thumburl : undefined,
    duration: typeof info.duration === "number" ? Math.round(info.duration) : undefined,
    sources,
  };
}

/** A hand-picked file ("File:…"): no search, so it always answers the same. */
async function byFile(f) {
  const pages = await commons("&titles=" + encodeURIComponent(f.startsWith("File:") ? f : `File:${f}`));
  return pages.map(toClip).find(Boolean) ?? null;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  const f = String(req.query?.f ?? "").trim().slice(0, 200);
  if (!f) return res.status(400).json({ error: "f_missing" });
  try {
    const clip = await byFile(f);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=604800, stale-while-revalidate=604800");
    if (!clip) return res.status(404).json({ error: "none" });
    return res.status(200).json(clip);
  } catch (err) {
    console.warn("clip failed:", f, String(err));
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "upstream" });
  }
}
