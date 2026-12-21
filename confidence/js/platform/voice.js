/* Confidence web: read aloud (speechSynthesis) and transcript for filler counts + start-on-speak (SpeechRecognition).
   Everything degrades: no synthesis -> silent text; no recognition or mic refused -> tap only, no filler count. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const synth = G.speechSynthesis;
  const Rec = G.SpeechRecognition || G.webkitSpeechRecognition;
  // Narration plays a line as a queue of sentences with short gaps, so it breathes like a person.
  // hushed: paused with the session. If the browser ignores pause(), the current sentence is read again on unhush.
  let failed = false, hushed = false, queue = [], gapTimer = null, line = 0, cur = null, redo = false;
  let rec = null, on = false, transcript = null, lastSpeechEnd = 0, status = Rec ? "off" : "unavailable", onStatus = () => {};
  const VOICE_KEY = "sq.voice";
  // Warm, natural female voices across Apple, Google and Microsoft, best first. Siri's own voice isn't open to web pages.
  // Which voices count as good female voices comes from the pinned recommended-voices list (vendor/README.md).

  function englishVoices() { return synth ? synth.getVoices().filter(x => /^en/i.test(x.lang)) : []; }
  /** Female English voices on this device, best first (used by the Settings picker too). */
  function femaleVoices() {
    return SQ.rankVoices(englishVoices(), G.SQ_VOICE_LIST);
  }
  function pickVoice() {
    const want = G.localStorage && G.localStorage.getItem(VOICE_KEY);
    const all = englishVoices();
    return (want && all.find(x => x.name === want)) || femaleVoices()[0] || all[0];
  }
  function sentences(text) {
    const parts = String(text).match(/[^.!?:]+[.!?:]+["”)]*|[^.!?:]+$/g) || [text];
    return parts.map(x => x.trim()).filter(Boolean);
  }
  const MELODY = [1.04, 0.98, 1.02, 0.97];
  function speakNext(id) {
    if (id !== line || hushed) return;
    if (!queue.length) { cur = null; lastSpeechEnd = Date.now(); return; }
    const text = queue.shift(), n = cur ? cur.n + 1 : 0;
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(); if (v) u.voice = v;
    u.rate = 0.92; u.pitch = /\?$/.test(text) ? 1.08 : MELODY[n % MELODY.length];
    cur = { text, n, u };
    u.onend = u.onerror = event => {
      if (id !== line) return;
      if (redo) return; // cancelled by a pause the browser couldn't honour; unhush reads it again
      if (event?.type === "error") failed = true;
      lastSpeechEnd = Date.now();
      const gap = !queue.length ? 0 : /:$/.test(text) ? 250 : 400;
      gapTimer = setTimeout(() => speakNext(id), gap);
    };
    synth.speak(u);
  }
  // While the narration is paused the app is silent, so nothing is misheard as the user.
  const speaking = () => !!synth && !hushed && (synth.speaking || !!cur || Date.now() - lastSpeechEnd < 500);
  const setStatus = s => { status = s; onStatus(s); };

  SQ.voice = {
    get status() { return status; },          // off | listening | denied | unavailable
    get narrationFailed() { return failed || !synth; },
    get canSpeak() { return !!synth; },
    /** True while narrating (including the gaps between sentences); endedAt = when the last line finished. */
    get busy() { return speaking(); },
    /** True while any part of the current line is still to be read, including while paused (the engine's clock waits for this). */
    get pending() { return !!synth && (!!cur || queue.length > 0 || synth.speaking || synth.pending); },
    get endedAt() { return lastSpeechEnd; },
    get voiceName() { const v = pickVoice(); return v ? v.name : ""; },
    femaleVoices,
    setVoice(name) { if (G.localStorage) G.localStorage.setItem(VOICE_KEY, name); },
    say(text) {
      if (!synth || !text) return;
      failed = false; line += 1; hushed = false; redo = false; cur = null; clearTimeout(gapTimer);
      synth.cancel();
      synth.resume(); // a cancelled queue can stay paused in some browsers
      queue = sentences(text);
      speakNext(line);
    },
    sample() { SQ.voice.say("Hi, I'll guide your practice. Take a breath, and start when you're ready."); },
    /** Pause the narration with the session. Browsers that ignore pause() read the current sentence again on unhush. */
    hush() {
      if (!synth || hushed || (!cur && !queue.length)) return;
      hushed = true; clearTimeout(gapTimer);
      if (!synth.speaking) return; // between sentences: nothing to pause
      synth.pause();
      setTimeout(() => { if (hushed && !synth.paused && synth.speaking && cur) { redo = true; queue.unshift(cur.text); cur = { n: cur.n - 1 }; synth.cancel(); } }, 150);
    },
    unhush() {
      if (!synth || !hushed) return;
      hushed = false;
      if (redo || (!synth.speaking && !synth.paused)) { redo = false; speakNext(line); }
      else if (synth.paused) synth.resume();
    },
    /** Start listening. onText(text) gets every final phrase heard while the app isn't talking. */
    listen(onText, statusCb) {
      onStatus = statusCb || (() => {});
      if (!Rec) { setStatus("unavailable"); return; }
      on = true;
      rec = new Rec();
      rec.lang = "en-US"; rec.continuous = true; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = e => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (!e.results[i].isFinal || speaking()) continue;
          const t = e.results[i][0].transcript.trim();
          if (!t) continue;
          if (transcript) transcript.push(t);
          onText(t);
        }
      };
      rec.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") { on = false; setStatus("denied"); } };
      rec.onend = () => { if (on) { try { rec.start(); } catch (err) { setStatus("unavailable"); } } };
      try { rec.start(); setStatus("listening"); } catch (err) { setStatus("unavailable"); }
    },
    stop() { on = false; transcript = null; if (rec) { try { rec.abort(); } catch (e) { /* already stopped */ } } rec = null; line += 1; queue = []; cur = null; hushed = false; clearTimeout(gapTimer); if (synth) synth.cancel(); if (Rec && status !== "denied") status = "off"; },
    beginTranscript() { transcript = []; },
    /** Returns the round's transcript, or null if nothing could be heard (so fillers aren't reported as zero). */
    endTranscript() { const t = transcript; transcript = null; return status === "listening" && t ? t.join(" ") : null; },
  };
})(globalThis);
