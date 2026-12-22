export default async function handler(req, res) {
  const out = [];
  const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
  for (const [k, cookie] of [["cai", "SOCS=CAI"], ["both", "SOCS=CAI; CONSENT=YES+1"], ["long", "SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb"], ["none", ""]])
    for (const at of ["@euronewsde", "@WELTVideoTV"]) {
      try {
        const r = await fetch(`https://www.youtube.com/${at}/live`, { headers: { "Accept-Language": "en", "User-Agent": UA, ...(cookie && { Cookie: cookie }) } });
        const h = await r.text();
        out.push({ k, at, s: r.status, url: r.url.slice(0, 90), n: h.length, v: /rel="canonical" href="([^"]*)"/.exec(h)?.[1], live: h.includes('"isLiveNow":true'), emb: h.includes('"playableInEmbed":true'), play: /"playabilityStatus":\{"status":"(\w+)"[^}]{0,120}/.exec(h)?.[0], t: /<title>([^<]*)/.exec(h)?.[1], de: /"availableCountries":\[([^\]]*)\]/.exec(h)?.[1]?.includes('"DE"') });
      } catch (e) { out.push({ k, at, e: String(e) }); }
    }
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ region: process.env.VERCEL_REGION, out });
}
