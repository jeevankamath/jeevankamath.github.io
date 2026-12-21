/* Confidence web v0.5: the brand in motion. Voice Bars logo (reacts to your voice), Spark the mascot,
   and celebrations: confetti + a synthesized pop + haptics where the device allows (spec/rules.md "Celebrations").
   Haptics on the web: Android Chrome supports navigator.vibrate. iPhone Safari does not; on iOS 18 and later a
   hidden switch control gives one light tap, which we use as a best effort. Macs have no haptics for web pages. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const LEVEL = ["#E5484D", "#2F5BEA", "#7C4DEB", "#07A57F"], GOLD = "#FFC531", INK = "#1B1736", FLAME = "#E8590C";
  const REST = [48,96,150,200,150,110,64,36]; // logo bar heights, a share of the tallest
  const reduced = () => G.matchMedia && G.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Spark: the gold star with a face ----------
  const SPARK_PATH = "M50 6 61.8 35.6 93.6 37.6 69 58 76.9 89 50 72 23.1 89 31 58 6.4 37.6 38.2 35.6Z";
  SQ.spark = (cls, label) => `<svg class="spark ${cls || ""}" viewBox="0 0 100 100" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
    <path d="${SPARK_PATH}" fill="${GOLD}" stroke="#E0A800" stroke-width="3" stroke-linejoin="round"/>
    <g class="eyes"><ellipse cx="41" cy="50" rx="4.2" ry="5.6" fill="${INK}"/><ellipse cx="59" cy="50" rx="4.2" ry="5.6" fill="${INK}"/></g>
    <path d="M42 61q8 7 16 0" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/></svg>`;

  // ---------- Voice Bars: the logo. Static as a mark, alive while you speak ----------
  const palette = [LEVEL[0], ...LEVEL, GOLD, FLAME, "#5D5775"];
  SQ.voiceBars = (cls, label) => `<svg class="vbars ${cls || ""}" viewBox="0 0 222 240" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>
    ${REST.map((h,i) => `<rect class="vb" x="${20+i*24}" y="${120-h/2}" width="14" height="${h}" rx="7" fill="${palette[i]}"/>`).join("")}</svg>`;

  if (!reduced()) {
    const cover = document.createElement("div");
    cover.className = "wave-launch";
    cover.setAttribute("aria-hidden", "true");
    cover.innerHTML = SQ.voiceBars("big") + "<strong>Confidence</strong>";
    document.body.append(cover);
    cover.querySelectorAll("rect").forEach((r,i) => {
      const heights = [16, 100, 46, 176, 88, 148, 16, 16, REST[i], REST[i]];
      r.style.transformOrigin = "center";
      r.animate(heights.map((h,j) => ({
        transform: `scaleY(${(j > 0 && j < 6 ? h*(.68+.32*Math.sin(i*1.3+j)) : h)/REST[i]})`,
        offset: [0,.09,.18,.27,.35,.42,.49,.54,.74,1][j]
      })), {duration:1750});
    });
    cover.onclick = () => cover.remove();
    setTimeout(() => cover.remove(), 1750);
  }
  SQ.voiceBars.drive = function (levelFn) {
    if (reduced()) return () => {};
    let raf, heights = REST.slice();
    function frame(now) {
      const level = levelFn();
      document.querySelectorAll(".vbars.live .vb").forEach((bar,j) => {
        const i = j % REST.length;
        const target = level == null ? REST[i] : 15 + level*(145+60*Math.sin(now/105+i*1.35));
        const h = heights[i] += (target-heights[i])*(.24+.14*Math.cos(i));
        bar.setAttribute("y",120-h/2);
        bar.setAttribute("height",h);
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  };
  /** dBFS from SQ.camera.level() mapped to 0..1 (about -55 dB quiet room, -15 dB loud voice). */
  SQ.voiceBars.fromDb = db => db == null ? null : Math.max(0, Math.min(1, (db + 55) / 40));

  // ---------- Sound: a pop, a rising pop, and a 4-note level-up chord (C E G C, one note per bar) ----------
  let actx = null;
  function audio() {
    const A = G.AudioContext || G.webkitAudioContext;
    if (!actx && A) { try { actx = new A(); } catch (e) { actx = null; } }
    if (actx && actx.state === "suspended") actx.resume().catch(() => {});
    return actx;
  }
  function pop(at, f0, f1, vol) {
    const a = actx, t = a.currentTime + at;
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.09);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.2);
    // the "click" of a pop: 12 ms of filtered noise
    const n = a.createBuffer(1, Math.floor(a.sampleRate * 0.012), a.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = a.createBufferSource(), hp = a.createBiquadFilter(), ng = a.createGain();
    s.buffer = n; hp.type = "highpass"; hp.frequency.value = 1800; ng.gain.value = vol * 0.6;
    s.connect(hp).connect(ng).connect(a.destination); s.start(t);
  }
  function note(at, f, dur, vol) {
    const a = actx, t = a.currentTime + at, o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain();
    o.type = "triangle"; o.frequency.value = f; o2.type = "sine"; o2.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g); g.connect(a.destination); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  const SOUNDS = {
    1: () => pop(0, 900, 320, 0.35),
    2: () => { pop(0, 700, 300, 0.3); pop(0.11, 1000, 420, 0.3); pop(0.22, 1400, 600, 0.32); },
    3: () => { [523, 659, 784, 1047].forEach((f, i) => note(i * 0.11, f, 0.5, 0.16)); [0.5, 0.58, 0.66].forEach((t, i) => pop(t, 900 + i * 300, 360, 0.28)); },
  };

  // ---------- Haptics ----------
  const BUZZ = { 1: [18], 2: [20, 60, 20, 60, 40], 3: [30, 50, 30, 50, 30, 90, 120] };
  let sw = null;
  function iosTap() { // iOS 18+ Safari plays a light haptic when a switch control toggles
    try {
      if (!sw) { sw = document.createElement("label"); sw.className = "sr"; sw.setAttribute("aria-hidden", "true"); sw.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.appendChild(sw); }
      sw.click();
    } catch (e) { /* not supported */ }
  }
  SQ.haptic = function (size, pattern) {
    if (navigator.vibrate) { try { if (navigator.vibrate(pattern || BUZZ[size] || BUZZ[1])) return; } catch (e) { /* blocked */ } }
    iosTap(); if (size >= 2) { setTimeout(iosTap, 120); setTimeout(iosTap, 240); }
  }

  // ---------- Confetti ----------
  function confetti(kind, size, colors) {
    if (reduced()) return;
    const cv = document.createElement("canvas"); cv.className = "confetti"; cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    const dpr = Math.min(2, G.devicePixelRatio || 1), W = G.innerWidth, H = G.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext("2d"); c.scale(dpr, dpr);
    const N = [0, 70, 130, 220][size], P = [];
    const shapes = kind === "grammar" ? ["star"] : kind === "streak" ? ["flame", "circle", "star"] : ["rect", "rect", "circle", "star"];
    for (let i = 0; i < N; i++) {
      const burst = kind !== "level" && kind !== "course"; // big moments rain from the top; small ones burst from the middle
      P.push({
        x: burst ? W / 2 + (Math.random() - 0.5) * 40 : Math.random() * W, y: burst ? H * 0.38 : -20 - Math.random() * H * 0.5,
        vx: burst ? (Math.random() - 0.5) * 13 : (Math.random() - 0.5) * 2, vy: burst ? -Math.random() * 13 - 4 : Math.random() * 2 + 2,
        r: Math.random() * 6 + 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, tilt: Math.random() * 6,
        col: colors[i % colors.length], shape: shapes[Math.floor(Math.random() * shapes.length)],
      });
    }
    const start = performance.now(), LIFE = size >= 3 ? 3400 : 2400;
    const star = (x, y, r) => { c.beginPath(); for (let k = 0; k < 10; k++) { const a = Math.PI / 5 * k - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); };
    const step = now => {
      const el = now - start; c.clearRect(0, 0, W, H);
      c.globalAlpha = el > LIFE - 600 ? Math.max(0, (LIFE - el) / 600) : 1;
      P.forEach(p => {
        p.vy += 0.28; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx + Math.sin(p.tilt += 0.05) * 0.6; p.y += p.vy; p.rot += p.vr;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col;
        if (p.shape === "rect") { c.scale(1, Math.cos(p.tilt)); c.fillRect(-p.r, -p.r * 0.4, p.r * 2, p.r * 0.8); }
        else if (p.shape === "circle") { c.beginPath(); c.arc(0, 0, p.r * 0.55, 0, 7); c.fill(); }
        else if (p.shape === "flame") { c.beginPath(); c.moveTo(0, -p.r); c.quadraticCurveTo(p.r * 0.9, 0, 0, p.r * 0.8); c.quadraticCurveTo(-p.r * 0.9, 0, 0, -p.r); c.fill(); }
        else star(0, 0, p.r * 0.9);
        c.restore();
      });
      if (el < LIFE) requestAnimationFrame(step); else cv.remove();
    };
    requestAnimationFrame(step);
  }

  // ---------- The celebration moment: confetti + sound + haptic + Spark + one line of competence feedback ----------
  const COPY = {
    day: (x, n) => [`Day ${n} done`, "Showing up is the skill. See you tomorrow."],
    best: (x) => ["Personal best", x.detail && x.detail.secs ? `You spoke ${x.detail.secs} seconds longer than your best.` : `Your fewest fillers yet: ${x.detail.fpm} a minute.`],
    streak: (x) => [`${x.streak}-day streak`, x.streak >= 20 ? "That's a habit now. It's yours." : x.streak >= 14 ? "Two weeks of mornings. You kept your word to yourself." : x.streak >= 10 ? "Ten mornings in a row. Most people never get here." : x.streak >= 7 ? "A full week. Your effort is adding up." : x.streak >= 5 ? "Five mornings in a row. This is how confidence is built." : "Three in a row. The habit is starting."],
    grammar: () => ["Clean sentences today", "No grammar slips the coach could find. Your words came out clear."],
    level: (x, n, ph) => [`Level ${x.level} cleared`, `${ph ? ph.n : ""} done. ${4 - x.level} level${4 - x.level === 1 ? "" : "s"} to go.`],
    course: () => ["20 mornings. Done.", "You did the whole thing. Go and watch day 1 next to day 20."],
  };
  SQ.celebrate = function (x, opts) {
    if (!x) return;
    const o = opts || {}, ph = o.phase || null;
    const col = x.kind === "streak" ? [FLAME, GOLD, "#FF8A3D"] : x.kind === "grammar" ? [GOLD, "#FFD966", "#07A57F"]
      : x.kind === "level" && ph ? [ph.c, ph.c, GOLD, INK] : x.kind === "course" ? LEVEL.concat(GOLD) : [ph ? ph.c : LEVEL[0], INK, GOLD];
    const [h, p] = COPY[x.kind](x, o.day, ph);
    const el = document.createElement("div");
    el.className = `celebrate k-${x.kind} s${x.size}`; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    // Never the same moment twice in a row: rotate Spark's move and the confetti mix.
    const moves = ["cheer", "spin", "wave"], last = SQ.celebrate._last;
    const move = moves.filter(m => m !== last)[Math.floor(Math.random() * 2)]; SQ.celebrate._last = move;
    el.innerHTML = `<div class="cel-card m-${move}">${x.kind === "streak" ? `<div class="cel-flame" aria-hidden="true">${SQ.ui.icon("flame")}<b>${x.streak}</b></div>` : ""}
      ${x.kind === "level" || x.kind === "course" ? `<div class="cel-badge" style="--bc:${ph ? ph.c : GOLD}" aria-hidden="true">${SQ.voiceBars()}</div>` : ""}
      ${SQ.spark("cel-spark", "Spark cheering")}<h2>${SQ.ui.esc(h)}</h2><p>${SQ.ui.esc(p)}</p><p class="small mute">Tap to continue</p></div>`;
    document.body.appendChild(el);
    const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 260); };
    el.addEventListener("click", close);
    setTimeout(close, x.size >= 3 ? 4200 : 3200);
    if (x.kind !== "day") confetti(x.kind, x.size, col); // small daily wins get Spark, a pop and a tap, no confetti (research brief rule 1)
    if (o.feel !== false) {
      if (audio()) { try { SOUNDS[x.size](); } catch (e) { /* audio blocked */ } }
      if (o.vibrate !== false) SQ.haptic(x.size);
    }
  };
  SQ.celebrate.unlock = audio; // call from a tap so browsers allow sound later
})(globalThis);
