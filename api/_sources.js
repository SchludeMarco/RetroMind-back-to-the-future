// Free sources for "what's coming" (Back to the Future, taken over from RetroMind Horizon).
// Gemini's Google Search ran out of quota again and again (Marco, 2026-12-15),
// so the server gathers the material itself from places that need no key:
// news feeds (RSS/Atom), Wikipedia's year pages and the Launch Library of
// The Space Devs. Gemini then only sorts and words it (api/future.js); with
// no AI at all, the headlines and launches are shown as they are.

const UA = "RetroMind-BackToTheFuture/1.0 (https://retromind-back-to-the-future.vercel.app)";
const TIMEOUT_MS = 6000;

/** Feeds per language: a short label (shown as the topic) and the address. */
export const FEEDS = {
  de: [
    { topic: "Nachrichten", url: "https://www.tagesschau.de/infoservices/alle-meldungen-100~rss2.xml" },
    { topic: "Technik", url: "https://www.heise.de/rss/heise-top-atom.xml" },
    { topic: "Technik", url: "https://rss.golem.de/rss.php?feed=RSS2.0" },
    { topic: "Wissenschaft", url: "https://www.spektrum.de/alias/rss/spektrum-de-rss-feed/996406" },
  ],
  en: [
    { topic: "Tech", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
    { topic: "Science", url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml" },
    { topic: "Tech", url: "https://www.theverge.com/rss/index.xml" },
    { topic: "Tech", url: "https://feeds.arstechnica.com/arstechnica/index" },
  ],
};

async function get(url, accept) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: accept },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function clean(s) {
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/<[^>]+>/g, " ") // markup that was itself escaped in the feed
    .replace(/\s+/g, " ")
    .trim();
}

const tag = (block, name) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? m[1] : "";
};

/** RSS 2.0 and Atom, without a library: title, link, date and a short text per entry. */
export function parseFeed(xml) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks
    .map((b) => {
      const href = /<link[^>]*href="([^"]+)"/i.exec(b)?.[1];
      const link = clean(href || tag(b, "link") || tag(b, "guid"));
      const when = clean(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date"));
      const d = when ? new Date(when) : null;
      return {
        title: clean(tag(b, "title")),
        link,
        date: d && !isNaN(d) ? d.toISOString().slice(0, 10) : "",
        text: clean(tag(b, "description") || tag(b, "summary") || tag(b, "content")).slice(0, 240),
      };
    })
    .filter((i) => i.title && /^https?:\/\//.test(i.link));
}

/** Recent headlines from the language's feeds (or the given ones), newest first, at most `perFeed` per feed. */
export async function headlines(lang, perFeed = 8, feeds = FEEDS[lang] || FEEDS.en) {
  const lists = await Promise.allSettled(
    feeds.map(async (f) => {
      const xml = await (await get(f.url, "application/rss+xml, application/atom+xml, application/xml, text/xml")).text();
      return parseFeed(xml)
        .slice(0, perFeed)
        .map((i) => ({ ...i, topic: f.topic }));
    })
  );
  lists.forEach((r, i) => r.status === "rejected" && console.warn("feed failed:", feeds[i].url, String(r.reason)));
  const seen = new Set();
  return lists
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((i) => !seen.has(i.link) && seen.add(i.link))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The next rocket launches with their planned date (The Space Devs, free, no key). */
export async function launches(limit = 10) {
  try {
    const res = await get(
      `https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=${limit}&mode=list`,
      "application/json"
    );
    const data = await res.json();
    return (data.results || [])
      .map((l) => ({
        title: clean(l.name),
        date: String(l.net || "").slice(0, 10),
        certain: /go|confirmed/i.test(String(l.status?.abbrev || l.status?.name || "")),
        link: `https://thespacedevs.com/launch/${l.id}`,
        text: clean(l.status?.name || ""),
      }))
      .filter((l) => l.title && /^\d{4}-\d{2}-\d{2}$/.test(l.date));
  } catch (e) {
    console.warn("launches failed:", String(e));
    return [];
  }
}

/** Plain text of a Wikipedia page (year pages list what is planned), clipped. */
export async function wikipedia(title, max = 7000) {
  try {
    const url =
      "https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&formatversion=2&titles=" +
      encodeURIComponent(title);
    const data = await (await get(url, "application/json")).json();
    const text = data?.query?.pages?.[0]?.extract || "";
    return { title, link: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`, text: text.slice(0, max) };
  } catch (e) {
    console.warn("wikipedia failed:", title, String(e));
    return null;
  }
}

/**
 * A freely licensed picture for a Wikipedia article (for "Now"): only images
 * Wikipedia marks as free (pilicense=free), so no press photos or logos.
 * → { src, page, file } or null.
 */
export async function wikiImage(title, lang = "en", width = 960) {
  if (!title) return null;
  try {
    const url =
      `https://${lang}.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=thumbnail|name&pilicense=free&redirects=1` +
      `&pithumbsize=${width}&format=json&formatversion=2&titles=` +
      encodeURIComponent(title);
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const page = (await res.json())?.query?.pages?.[0];
    const src = page?.thumbnail?.source;
    if (!src || !/^https:\/\/upload\.wikimedia\.org\//.test(src) || /\.svg/i.test(page.pageimage || "")) return null;
    return {
      src,
      page: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
      file: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(page.pageimage || "")}`,
    };
  } catch {
    return null;
  }
}
