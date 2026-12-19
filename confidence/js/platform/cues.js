/* Confidence web: every cue is sound + vibration (where supported) + colour flash (spec/rules.md section 7). */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  let ctx = null;
  const TONES = { part: [[660, 0, .18], [880, .2, .3]], round: [[523, 0, .22]], go: [[880, 0, .14], [1320, .16, .35]] };
  const BUZZ = { part: [120, 80, 120], round: [80], go: [200] };

  function tone(f, at, dur) {
    const t0 = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + .02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + .05);
  }
  SQ.cues = {
    /** Call from the Start tap: browsers only allow audio after a user gesture. */
    unlock() {
      const A = G.AudioContext || G.webkitAudioContext;
      if (!ctx && A) { try { ctx = new A(); } catch (e) { ctx = null; } }
      if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
    },
    play(kind, soundOn) {
      const fl = document.getElementById("cueflash");
      if (fl) { fl.classList.remove("on"); void fl.offsetWidth; fl.classList.add("on"); setTimeout(() => fl.classList.remove("on"), 750); }
      if (!soundOn) return;
      if (ctx) { try { (TONES[kind] || TONES.round).forEach(([f, at, d]) => tone(f, at, d)); } catch (e) { /* audio blocked */ } }
      if (navigator.vibrate) { try { navigator.vibrate(BUZZ[kind] || 80); } catch (e) { /* not allowed */ } }
    },
  };
})(globalThis);
