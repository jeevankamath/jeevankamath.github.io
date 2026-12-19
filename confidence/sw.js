const version = "confidence-93230041c5f6f15b";
const assets = [
  "css/app.css",
  "icons/180.png",
  "icons/192.png",
  "icons/512.png",
  "icons/wave.svg",
  "index.html",
  "install.js",
  "js/config.js",
  "js/content.js",
  "js/core/celebrate.js",
  "js/core/dates.js",
  "js/core/engine.js",
  "js/core/fillers.js",
  "js/core/grammar.js",
  "js/core/milestones.js",
  "js/core/pitch.js",
  "js/core/plan.js",
  "js/core/scoring.js",
  "js/core/store.js",
  "js/core/streak.js",
  "js/core/topics.js",
  "js/core/voicepick.js",
  "js/platform/camera.js",
  "js/platform/cloud.js",
  "js/platform/coach.js",
  "js/platform/cues.js",
  "js/platform/speech.js",
  "js/platform/storage.js",
  "js/platform/voice.js",
  "js/ui/app.js",
  "js/ui/fx.js",
  "js/ui/kit.js",
  "js/ui/screens.js",
  "js/ui/session.js",
  "js/vendor/voices-en.js",
  "manifest.webmanifest",
  "vendor/ort/LICENSE",
  "vendor/ort/ort-wasm-simd-threaded.mjs",
  "vendor/ort/ort-wasm-simd-threaded.wasm",
  "vendor/ort/ort.wasm.min.js",
  "vendor/vad/LICENSE",
  "vendor/vad/bundle.min.js",
  "vendor/vad/bundle.min.js.LICENSE.txt",
  "vendor/vad/silero_vad_legacy.onnx",
  "vendor/vad/vad.worklet.bundle.min.js"
];
self.addEventListener("install", event => event.waitUntil(
  caches.open(version).then(cache => cache.addAll(assets.map(path => new Request(new URL(path,self.registration.scope),{cache:"reload"}))))
));
self.addEventListener("activate", event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("confidence-") && k !== version).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  const path = request.url.slice(self.registration.scope.length).split(/[?#]/)[0] || "index.html";
  if (!assets.includes(path)) return;
  event.respondWith(caches.open(version).then(cache => cache.match(path)).then(hit => hit || fetch(request)));
});
