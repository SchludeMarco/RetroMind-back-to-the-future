// Live news video for "Start broadcast" (Marco, 2026-12-22: "sollte doch ein
// Video kommen damit man einfach live verfolgen kann was gerade abgeht").
//
// GET ?lang=en|de → { stations: [{ id, name, channel, video, title }] }
//
// News channels that stream around the clock on their own YouTube channels.
// For each the server looks which video is live right now and whether the
// channel allows embedding; `video` is "" when that can't be told, then the
// player asks YouTube for the channel's live stream itself. Nothing about the
// guest is sent. Shared through Vercel's cache for 10 minutes.

const STATIONS = {
  de: [
    { id: "tagesschau", name: "tagesschau24", at: "@tagesschau" },
    { id: "welt", name: "WELT", at: "@WELTVideoTV" },
    { id: "ntv", name: "ntv", at: "@ntvNachrichten" },
    { id: "phoenix", name: "phoenix", at: "@phoenix" },
    { id: "euronews", name: "euronews", at: "@euronewsde" },
  ],
  en: [
    { id: "dw", name: "DW News", at: "@dwnews" },
    { id: "aljazeera", name: "Al Jazeera", at: "@aljazeeraenglish" },
    { id: "sky", name: "Sky News", at: "@SkyNews" },
    { id: "france24", name: "France 24", at: "@FRANCE24English" },
    { id: "euronews", name: "euronews", at: "@euronews" },
  ],
};

async function look(s) {
  const out = { id: s.id, name: s.name, live: false, embed: false, video: "", title: "" };
  try {
    const res = await fetch(`https://www.youtube.com/${s.at}/live`, {
      headers: { "Accept-Language": "en", Cookie: "SOCS=CAI; CONSENT=YES+1", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36" },
      signal: AbortSignal.timeout(7000),
    });
    const html = await res.text();
    const video = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html)?.[1] || "";
    out.live = /"isLiveNow":true/.test(html) || /"isLive":true/.test(html);
    out.embed = /"playableInEmbed":true/.test(html);
    out.video = video;
    out.title = /<meta name="title" content="([^"]*)"/.exec(html)?.[1] || "";
    out.dbg = { s: res.status, n: html.length, ch: /"channelId":"(UC[\w-]{22})"/.exec(html)?.[1], ext: /"externalId":"(UC[\w-]{22})"/.exec(html)?.[1], url: res.url, play: /"playabilityStatus":\{"status":"(\w+)"/.exec(html)?.[1], avail: /"availableCountries":\[([^\]]{0,60})/.exec(html)?.[1] };
  } catch (err) {
    out.dbg = String(err);
  }
  return out;
}

export default async function handler(req, res) {
  const lang = req.query?.lang === "de" ? "de" : "en";
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ stations: await Promise.all(STATIONS[lang].map(look)) });
}
