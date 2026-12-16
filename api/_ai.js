// Gemini with fallbacks, shared by api/future.js (the look ahead) and
// api/detail.js (the details behind one entry). On a missing model (404), a
// used-up quota (429), a busy model (503) or a model that is too slow, the next
// model is tried, within an overall time budget.

// The "-latest" alias follows Google's current model; on a 404 or a used-up
// quota (429) the next name is tried. (The 2.5 models are closed to new keys.)
export const MODELS = ["gemini-flash-latest", "gemini-3.8-flash", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"];

export const isQuota = (err) => err?.status === 429 || /\b429\b|RESOURCE_EXHAUSTED/.test(String(err?.message || err));
// "This model is currently experiencing high demand" (503): another model may have room.
export const isBusy = (err) => err?.status === 503 || /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(String(err?.message || err));
// A model that does not answer in time is treated like a busy one (Marco, 2026-12-15:
// "Zeichnet sich ab" kept loading).
export const isTimeout = (err) => err?.name === "AbortError" || err?.name === "TimeoutError" || /aborted|timed? ?out/i.test(String(err?.message || err));
export const isMissingModel = (err) => err?.status === 404 || /\b404\b|NOT_FOUND|no longer available/i.test(String(err?.message || err));

/** Tries the models in turn; the whole call gets `budget` ms, one model at most `perModel` ms. */
export async function generate(ai, params, { budget, perModel }) {
  let last;
  let quota = null;
  const until = Date.now() + budget;
  for (const model of MODELS) {
    const left = until - Date.now();
    if (left < 3000) break;
    try {
      const abortSignal = AbortSignal.timeout(Math.min(perModel, left));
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

/** The JSON object in a model's answer (it sometimes wraps it in text). */
export function parseJson(text) {
  const t = String(text || "");
  try {
    return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
  } catch {
    return {};
  }
}
