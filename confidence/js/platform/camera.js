/* Confidence web: camera preview, per-round recording and on-device storage of benchmark takes.
   Recordings never leave this browser: they live in memory, and days 1 and 20 in IndexedDB for the course-complete screen. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  let generation = 0;
  let stream = null, recorder = null;
  let actx = null, analyser = null, buf = null; // microphone loudness, for start-on-speak
  const DB = "speakquest-takes", STORE = "takes";

  function db() {
    return new Promise((res, rej) => {
      if (!G.indexedDB) return rej(new Error("no IndexedDB"));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  const tx = (mode, fn) => db().then(d => new Promise((res, rej) => { const t = d.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }));

  SQ.camera = {
    get on() { return !!stream; },
    async start(video) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
      const request = ++generation;
      try {
        const incoming = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: true });
        if (request !== generation) { incoming.getTracks().forEach(t => t.stop()); return false; }
        stream = incoming;
        if (video) { video.srcObject = stream; video.muted = true; video.play().catch(() => {}); }
        return true;
      } catch (e) { if (request === generation) stream = null; return false; }
    },
    /** Microphone loudness right now in dBFS, or null without a microphone. */
    level() {
      if (!stream || !stream.getAudioTracks().length) return null;
      if (!analyser) {
        try {
          actx = new (G.AudioContext || G.webkitAudioContext)();
          analyser = actx.createAnalyser(); analyser.fftSize = 2048;
          actx.createMediaStreamSource(stream).connect(analyser);
          buf = new Float32Array(analyser.fftSize);
        } catch (e) { analyser = null; return null; }
      }
      if (actx.state === "suspended") actx.resume().catch(() => {});
      analyser.getFloatTimeDomainData(buf);
      let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      return 20 * Math.log10(Math.max(Math.sqrt(s / buf.length), 1e-7));
    },
    /** Pitch of the hum right now in Hz (spec/rules.md "Hum pitch"): undefined without a microphone, null when there is no clear note. */
    pitch() {
      if (this.level() == null) return undefined; // also sets up the analyser
      return SQ.pitch.detect(buf, actx.sampleRate);
    },
    /** The live camera and microphone stream, or null. */
    stream: () => stream,
    attach(video) { if (stream && video) { video.srcObject = stream; video.muted = true; video.play().catch(() => {}); } },
    startRec() {
      if (!stream || !G.MediaRecorder) return;
      const chunks = [];
      try { recorder = new MediaRecorder(stream); recorder.parts = chunks; recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); }; recorder.start(1000); } catch (e) { recorder = null; }
    },
    stopRec() {
      return new Promise(res => {
        if (!recorder || recorder.state === "inactive") return res(null);
        const current = recorder;
        current.onstop = () => res(new Blob(current.parts, { type: current.mimeType || "video/webm" }));
        try { recorder.stop(); } catch (e) { res(null); }
      });
    },
    stop() {
      generation++; if (recorder && recorder.state !== "inactive") { try { recorder.stop(); } catch (e) { /* stopped */ } } if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; recorder = null;
      if (actx) actx.close().catch(() => {}); actx = null; analyser = null; },
    saveTake: (day, blob) => tx("readwrite", s => s.put({ blob, saved: SQ.today() }, "day" + day)).catch(() => null),
    getTake: day => tx("readonly", s => s.get("day" + day)).catch(() => null),
    clearTakes: () => tx("readwrite", s => s.clear()).catch(() => null),
  };
})(globalThis);
