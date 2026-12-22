// Live news video for "Start broadcast" (Marco, 2026-12-22: "sollte doch ein
// Video kommen damit man einfach live verfolgen kann was gerade abgeht").
//
// GET ?lang=en|de → { stations: [{ id, name, video, title }] }, only channels
// that are live right now.
//
// News channels put their live programme on YouTube themselves. For each one
// the server opens the channel's public "live" page and reads which video is
// live and whether it may be embedded and seen in Germany. Nothing about the
// guest is sent. Shared through Vercel's cache for 10 minutes.

const STATIONS = {
  de: [
    // tagesschau and phoenix are live on YouTube only at times; then they show up.
    { id: "tagesschau", name: "tagesschau", at: "@tagesschau" },
    { id: "euronews", name: "euronews", at: "@euronewsde" },
    { id: "welt", name: "WELT", at: "@WELTVideoTV" },
    { id: "phoenix", name: "phoenix", at: "@phoenix" },
    { id: "dw", name: "DW (English)", at: "@dwnews" },
  ],
  en: [
    { id: "dw", name: "DW News", at: "@dwnews" },
    { id: "aljazeera", name: "Al Jazeera", at: "@aljazeeraenglish" },
    { id: "sky", name: "Sky News", at: "@SkyNews" },
    { id: "euronews", name: "euronews", at: "@euronews" },
  ],
};

const unescape = (t) =>
  t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

async function look({ id, name, at }) {
  try {
    const res = await fetch(`https://www.youtube.com/${at}/live`, {
      // The cookie skips YouTube's consent page, which holds no video.
      headers: { "Accept-Language": "en", Cookie: "SOCS=CAI", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36" },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const video = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html)?.[1];
    if (!video || !/"isLiveNow":true/.test(html) || !/"playableInEmbed":true/.test(html)) return null;
    const countries = /"availableCountries":\[([^\]]*)\]/.exec(html)?.[1];
    if (countries && !countries.includes('"DE"')) return null;
    const title = unescape(/<meta name="title" content="([^"]*)"/.exec(html)?.[1] || "").slice(0, 140);
    return { id, name, video, title };
  } catch (err) {
    console.error("live:", id, err?.message || err);
    return null;
  }
}

export default async function handler(req, res) {
  const lang = req.query?.lang === "de" ? "de" : "en";
  const stations = (await Promise.all(STATIONS[lang].map(look))).filter(Boolean);
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  res.setHeader("Vercel-CDN-Cache-Control", stations.length ? "max-age=600, stale-while-revalidate=1800" : "max-age=30");
  res.status(200).json({ stations });
}
