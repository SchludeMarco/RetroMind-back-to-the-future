import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Preloading from RetroMind (Marco, 2026-12-20: "ein preload bei RetroMind und
// den damit verbundenen Apps … da mein Handy sonst wirklich schnell
// überfordert ist"). RetroMind loads /preload.html in a hidden frame while its
// start screen is up. The page fetches this app's files one or two at a time,
// so they are in the browser's cache by the time the time jump opens the app
// (a frame of this domain on RetroMind's page shares its cache with the real
// app frame, a fetch from RetroMind itself would not). It reports its progress
// to RetroMind (numbers only) and pauses while RetroMind asks it to (during
// animations). The page holds no personal data and is open in middleware.js.

// Pictures from public/ that the app shows (src/*.tsx).
const PUBLIC_FILES = ['/bttf-emblem-metal.webp', '/bttf-name-metal.webp', '/bttf-logo-metal.webp', '/retromind-emblem-metal.webp'];

function preloadPage(): Plugin {
  return {
    name: 'bttf-preload-page',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle)
        .map((f) => f.fileName)
        // The browsers in question all take woff2; the .woff copies are only a fallback.
        .filter((name) => name.startsWith('assets/') && !name.endsWith('.map') && !name.endsWith('.woff'))
        // Script first, then the style, then fonts and pictures.
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
        .map((name) => `/${name}`);
      this.emitFile({ type: 'asset', fileName: 'preload.html', source: page([...files, ...PUBLIC_FILES]) });
    },
  };
}

const rank = (name: string) => (name.endsWith('.js') ? 0 : name.endsWith('.css') ? 1 : 2);

const page = (files: string[]) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="robots" content="noindex"><title>Preload</title></head>
<body><script>
(function () {
  var files = ${JSON.stringify(files)};
  var total = files.length, done = 0, next = 0, paused = false, waiting = [];
  function post(state) {
    try { parent.postMessage({ type: 'bttf-preload', done: done, total: total, state: state }, '*'); } catch (e) {}
  }
  addEventListener('message', function (e) {
    if (e.source !== parent || !e.data || e.data.type !== 'bttf-preload-control') return;
    paused = !!e.data.paused;
    if (!paused) { var w = waiting; waiting = []; w.forEach(function (f) { f(); }); }
  });
  function gate() { return paused ? new Promise(function (r) { waiting.push(r); }) : Promise.resolve(); }
  function rest() { return new Promise(function (r) { setTimeout(r, 40); }); }
  function worker() {
    if (next >= total) return Promise.resolve();
    var url = files[next++];
    return gate()
      .then(function () { return fetch(url, { credentials: 'same-origin' }); })
      .then(function (res) { return res.arrayBuffer(); })
      .catch(function () {})
      .then(function () { done++; post('loading'); return rest(); })
      .then(worker);
  }
  post('loading');
  Promise.all([worker(), worker()]).then(function () { post('done'); });
})();
</script></body></html>
`;

export default defineConfig({
  plugins: [react(), preloadPage()],
});
