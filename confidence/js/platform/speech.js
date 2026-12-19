/* Speech detector for start-on-speak (web). Uses the pinned ricky0123/vad model (vendor/README.md) so a cough,
   a door or music does not start the clock. Loaded only once a session has the microphone; nothing leaves the device.
   If it cannot load, start-on-speak falls back to loudness alone (spec/rules.md). */
(function (G) {
  "use strict";
  const SQ = (G.SQ = G.SQ || {});
  const SPEECH_PROB = 0.5, RECENT_MS = 400;
  let state = "off", mic = null, tracks = [], lastSpeech = -1e9, gen = 0;
  const abs = p => new URL(p, G.location.href).href;
  const load = src => new Promise((ok, fail) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return ok();
    const s = document.createElement("script"); s.src = src; s.dataset.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
  });
  SQ.speech = {
    get state() { return state; },
    /** Starts listening on a copy of the session's microphone. */
    async start(stream) {
      if (state !== "off" || !stream || !stream.getAudioTracks().length) return;
      const my = ++gen; state = "loading";
      try {
        await load("vendor/ort/ort.wasm.min.js"); await load("vendor/vad/bundle.min.js");
        G.ort.env.wasm.numThreads = 1; G.ort.env.wasm.wasmPaths = abs("vendor/ort/");
        tracks = stream.getAudioTracks().map(t => t.clone());
        const m = await G.vad.MicVAD.new({
          model: "legacy", baseAssetPath: abs("vendor/vad/"), onnxWASMBasePath: abs("vendor/ort/"),
          getStream: async () => new MediaStream(tracks), pauseStream: async () => {}, resumeStream: async s => s,
          onFrameProcessed: p => { if (p.isSpeech >= SPEECH_PROB) lastSpeech = performance.now(); },
          startOnLoad: true,
        });
        if (my !== gen) { m.destroy(); return; } // the session ended while loading
        mic = m; state = "on";
      } catch (e) { if (my === gen) { state = "failed"; tracks.forEach(t => t.stop()); tracks = []; } }
    },
    /** null when the detector is not running (then loudness alone decides); otherwise whether speech was heard just now. */
    speaking() { return state === "on" ? performance.now() - lastSpeech < RECENT_MS : null; },
    stop() { gen++; if (mic) { try { mic.destroy(); } catch (e) { /* gone */ } } mic = null; tracks.forEach(t => t.stop()); tracks = []; state = "off"; lastSpeech = -1e9; },
  };
})(globalThis);
