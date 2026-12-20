// Guest gate, as in Marco's other apps (MS Akku's guest-gate.js, RetroMind's
// api/admin.js "?view=pass"): Back to the Future is only for the guests Marco
// invited in RetroMind (one guest list for all his apps; in Omni Admin it is
// the app "back-to-the-future"). Without a valid guest cookie pages go to
// RetroMind's door (Google sign-in), API calls get 401. RetroMind sends the
// guest back with a one-time code to /_gate/pass, redeemed here on the server
// with APPS_GUEST_SECRET. The list is checked again at most once a day, so
// removing a guest takes effect within a day.
// Preview deployments stay open (Vercel protects them itself). In production
// without APPS_GUEST_SECRET the app stays closed with a short note, so it is
// never open to everyone by accident. Web APIs only.
//
// Inside RetroMind (since RetroMind Horizon, 2026-12-14; src/embed.ts) the app runs in an iframe on
// RetroMind's page. Browsers block cookies of a different site there, so a
// pass that asks for ?embed=1 gets a short-lived guest token (12 hours,
// signed like the cookie, but not interchangeable with it) in the address
// instead (?gt=). The page takes it out of the address at once and sends it
// with API calls as the header x-tt-guest. When it runs out, RetroMind simply
// fetches a fresh pass.

import { next } from "@vercel/functions";

export const config = {
  // Built JavaScript, CSS and fonts hold no personal data; the pages that load them are checked.
  matcher: ["/((?!assets/).*)"],
};

const RETROMIND = "https://retromind.vercel.app";
const APP_ID = "back-to-the-future";
const COOKIE = "app_guest";
const MAX_AGE = 30 * 24 * 3600;
const RECHECK_AFTER = 24 * 3600;
const PASS_PATH = "/_gate/pass";
const LOGOUT_PATH = "/_gate/logout";
const OPEN = [
  /^\/(favicon\.ico|robots\.txt|manifest\.webmanifest|apple-touch-icon\.png|icon-[\w-]+\.png)$/,
  // Logos and icons (no personal data); the page inside RetroMind has no cookie for them.
  /^\/[\w-]+\.(webp|png|svg)$/,
  // The preload page RetroMind loads in a hidden frame (vite.config.ts): only
  // a list of this app's file names, no personal data, no cookie in the frame.
  /^\/preload\.html$/,
];
const EMBED_MAX_AGE = 12 * 3600;
const EMBED_HEADER = "x-tt-guest";

const secret = () => process.env.APPS_GUEST_SECRET || "";
const enc = new TextEncoder();

function sameSecret(want, given) {
  const got = String(given || "");
  if (!want || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

async function hmac(text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
const b64url = (s) => btoa(String.fromCharCode(...enc.encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

async function makeCookie(email) {
  const iat = Math.floor(Date.now() / 1000);
  return `${COOKIE}=${b64url(email)}.${iat}.${await hmac(`${email}.${iat}`)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Lax; Secure`;
}
const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`;

async function makeEmbedToken(email) {
  const iat = Math.floor(Date.now() / 1000);
  return `${b64url(email)}.${iat}.${await hmac(`embed:${email}.${iat}`)}`;
}

async function readEmbedToken(value) {
  const [e64, iatStr, sig] = String(value || "").split(".");
  if (!e64 || !iatStr || !sig) return null;
  let email;
  try {
    email = unb64url(e64);
  } catch {
    return null;
  }
  const iat = Number(iatStr);
  const age = Math.floor(Date.now() / 1000) - iat;
  if (!Number.isFinite(iat) || age < 0 || age > EMBED_MAX_AGE) return null;
  if (!sameSecret(await hmac(`embed:${email}.${iat}`), sig)) return null;
  return { email, age };
}

async function readCookie(header) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(String(header || ""));
  if (!m) return null;
  const [e64, iatStr, sig] = m[1].split(".");
  if (!e64 || !iatStr || !sig) return null;
  let email;
  try {
    email = unb64url(e64);
  } catch {
    return null;
  }
  const iat = Number(iatStr);
  const age = Math.floor(Date.now() / 1000) - iat;
  if (!Number.isFinite(iat) || age < 0 || age > MAX_AGE) return null;
  if (!sameSecret(await hmac(`${email}.${iat}`), sig)) return null;
  return { email, age };
}

async function askRetroMind(body) {
  const res = await fetch(`${RETROMIND}/api/admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-apps-secret": secret() },
    body: JSON.stringify({ ...body, app: APP_ID }),
  });
  if (!res.ok) throw new Error(`retromind ${res.status}`);
  return res.json();
}

const isPage = (request) =>
  request.headers.get("sec-fetch-mode") === "navigate" || (request.headers.get("accept") || "").includes("text/html");

const redirect = (location, cookie) => {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
};

function deny(request, url) {
  if (url.pathname.startsWith("/api/") || !isPage(request)) {
    return new Response(JSON.stringify({ error: "guests_only" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const door = new URL("/api/admin", RETROMIND);
  const to = new URL(url);
  to.searchParams.delete("gt");
  door.searchParams.set("view", "pass");
  door.searchParams.set("to", to.toString());
  return redirect(door.toString(), clearCookie());
}

function serviceUnavailable(request, url) {
  const headers = { "Cache-Control": "no-store", "Retry-After": "30" };
  if (url.pathname.startsWith("/api/") || !isPage(request)) {
    return new Response(JSON.stringify({ error: "guest_access_temporarily_unavailable" }), {
      status: 503,
      headers: { ...headers, "Content-Type": "application/json" },
    });
  }
  return new Response(
    "Back to the Future kann den Gastzugang gerade nicht prüfen. Bitte versuche es in wenigen Minuten erneut.",
    { status: 503, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } },
  );
}

function denyApp(request, url) {
  if (url.pathname.startsWith("/api/") || !isPage(request)) {
    return new Response(JSON.stringify({ error: "app_access_denied" }), {
      status: 403,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return new Response("Du hast keine Freigabe mehr für Back to the Future.", {
    status: 403,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const safeNext = (s) => (/^\/(?!\/)/.test(String(s || "")) ? String(s) : "/");

export default async function middleware(request) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return next();
  const url = new URL(request.url);
  if (!secret()) {
    if (OPEN.some((re) => re.test(url.pathname))) return next();
    return new Response(
      "Back to the Future ist noch nicht fertig eingerichtet (APPS_GUEST_SECRET fehlt). / Back to the Future is not set up yet.",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }
    );
  }

  if (url.pathname === PASS_PATH) {
    const back = new URL(safeNext(url.searchParams.get("next")), url);
    try {
      const out = await askRetroMind({ action: "appRedeem", code: url.searchParams.get("code") || "" });
      if (out.guest && out.email) {
        if (back.searchParams.get("embed") === "1") {
          back.searchParams.set("gt", await makeEmbedToken(out.email));
          return redirect(back.toString());
        }
        return redirect(back.toString(), await makeCookie(out.email));
      }
    } catch (err) {
      console.error("guest pass failed", err);
    }
    return new Response("Kein gültiger Gästepass. Bitte noch einmal öffnen. / No valid guest pass. Please open it again.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (url.pathname === LOGOUT_PATH) return redirect("/", clearCookie());
  if (OPEN.some((re) => re.test(url.pathname))) return next();

  // Both the embedded token and the normal cookie prove identity only.
  // The shared guest service must confirm current membership and app access
  // for every protected request, including API calls.
  const embedded =
    (await readEmbedToken(request.headers.get(EMBED_HEADER))) ||
    (isPage(request) && url.searchParams.get("embed") === "1" ? await readEmbedToken(url.searchParams.get("gt")) : null);
  const guest = embedded || (await readCookie(request.headers.get("cookie")));
  if (!guest) return deny(request, url);

  try {
    const out = await askRetroMind({ action: "appGuest", email: guest.email });
    if (!out.guest) return denyApp(request, url);
  } catch (err) {
    // An unreachable central guest service is not authorization: fail closed.
    console.error("guest authorization unavailable", err);
    return serviceUnavailable(request, url);
  }

  const headers = { "Cache-Control": "no-store" };
  if (!embedded && guest.age > RECHECK_AFTER) headers["Set-Cookie"] = await makeCookie(guest.email);
  return next({ headers });
}
