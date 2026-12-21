/* Confidence web: the hands-free session (screens 03, 03b stand mode, 04 day complete).
   All timing and rules come from core/engine.js. This file only performs effects and paints. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const U = SQ.ui, { esc, icon } = U, St = SQ.store;
  const TYPES = ["everyday", "opinion", "explain", "story", "work", "whatif", "tough"];
  const MIN_ROUND_SECS = 10; // spec/rules.md section 3
  let eng = null, ctx = null, loop = null, last = 0, wake = null, root = null;
  // Start-on-speak (spec/rules.md): same loudness detector as the iOS app, plus the speech model where it loads. Listens only from 0.8 s after narration ends.
  const AFTER_NARRATION = 800, MIN_RISE = 12, MIN_DB = -50, HOLD = 250;
  let floorDb = -60, above = 0;

  const app = () => SQ.app, S = () => SQ.app.state;
  const seg = () => eng && eng.segs[eng.i];

  function start(mode, pick) {
    if (eng) return;
    const st = S(), C = app().C, today = SQ.today();
    const test = app().developer;
    const selected = test && mode === "day" && Number.isInteger(pick) && pick >= 1 && pick <= C.DAYS.length;
    const cur = selected ? pick : St.currentDay(st);
    if (!selected && mode === "day" && (cur > 20 || St.doneToday(st, today))) mode = cur > 20 ? "habit" : "tiny";
    const day = Math.min(cur, 20), p = SQ.plan(C, day);
    const types = mode === "day" ? p.roundTypes : mode === "tiny" ? [p.card.topic]
      : Array.from({ length: C.SCRIPT.habit.rounds }, () => TYPES[Math.floor(Math.random() * TYPES.length)]);
    const topics = SQ.drawTopics(C, types, Date.now() % 2147483647, st.progress.recent, st.profile.topics);
    if (!test) app().commit(St.addRecent(st, topics.map(t => t[0])));
    ctx = { test, mode, day, plan: p, rounds: [], takes: [], change: null, surprise: null, newIds: [], completed: false, stand: false, voice: "off", reviewKey: "", recording: false, touched: false,
      coach: null, coachState: "idle", held: false, rvPage: 0, priorRounds: st.progress.rounds.slice() };
    eng = SQ.engineInit(SQ.buildScript(C, { mode, day, readAloud: st.settings.readAloud, topics, seed: Math.floor(Math.random() * 100000) }));

    SQ.cues.unlock(); SQ.celebrate.unlock();
    mount();
    // v0.5 Voice Bars: the logo spikes with your voice while a speaking round runs (mic level from the camera stream).
    ctx.stopBars = SQ.voiceBars.drive(() => { const sg = seg(); return sg && sg.kind === "speak" && !eng.waiting && !eng.paused ? SQ.voiceBars.fromDb(SQ.camera.level()) : null; });
    const activeSession = ctx;
    if (st.settings.camera) SQ.camera.start(U.$("#s-video")).then(ok => { if (ctx !== activeSession) return; ctx.cam = ok; paint(); if (ok && eng) SQ.speech.start(SQ.camera.stream()); });
    U.$("#s-video").addEventListener("loadedmetadata", () => paint());
    if (st.settings.voice) SQ.voice.listen(onHeard, s => { if (ctx !== activeSession) return; ctx.voice = s; paint(); });
    else ctx.voice = "off";
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(l => { if (ctx !== activeSession) return l.release(); wake = l; }).catch(() => {});
    document.addEventListener("visibilitychange", onVisibility);

    dispatch({ type: "start" });
    last = performance.now();
    loop = setInterval(() => { const now = performance.now(), ms = now - last; checkSaid(); dispatch({ type: "tick", ms }); last = now; listenForStart(ms); listenForHum(); }, 100);
  }

  function dispatch(ev) {
    if (!eng) return;
    const before = eng.i;
    const r = SQ.step(eng, ev);
    eng = r.state;
    r.effects.forEach(run);
    if (!eng) return; // finished during effects
    if (eng.i !== before && seg() && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const target = seg().kind === "review" ? "#s-review" : ".what";
      U.$(target, root).animate?.([
        { opacity: 0, transform: "translateY(12px)" },
        { opacity: 1, transform: "translateY(0)" }
      ], { duration: 360, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    if (eng.i !== before && seg() && seg().kind === "review") onReview();
    paint();
  }

  function run(e) {
    const st = S();
    switch (e.type) {
      case "cue": SQ.cues.play(e.kind, st.settings.cues, st.settings.vibration ?? st.settings.cues); break;
      case "say": SQ.voice.say(e.text); ctx.sayAt = Date.now(); ctx.sayWords = String(e.text).split(/\s+/).length; break;
      case "hush": SQ.voice.hush(); break;
      case "unhush": SQ.voice.unhush(); break;
      case "toast": U.toast(e.text, 1600); break;
      case "rec_start": SQ.voice.beginTranscript(); SQ.camera.startRec(); ctx.recording = true; break;
      case "rec_stop": {
        ctx.recording = false;
        const raw = SQ.voice.endTranscript(), text = raw && raw.trim() ? raw : null;
        const secs = Math.round(e.secs);
        const sp = eng.segs.find(x => x.kind === "speak" && x.round === e.round);
        // Every finished round is kept for Review: question, recording, what was said (spec/rules.md "Scores").
        const take = secs >= MIN_ROUND_SECS ? { round: e.round, q: sp ? sp.topic : "", secs, text, url: null, blob: null } : null;
        if (take) ctx.takes.push(take);
        const owner = ctx;
        SQ.camera.stopRec().then(blob => {
          if (!blob || ctx !== owner) return;
          if (take) { take.blob = blob; take.url = URL.createObjectURL(blob); }
          if (!ctx.test && take && S().settings.cloudVideos && SQ.cloud.signedIn) {
            const ext = /mp4/.test(blob.type) ? "mp4" : "webm";
            take.cloud = "saving";
            SQ.cloud.uploadVideo(`${SQ.today()}-${ctx.mode}-day${ctx.day}-round${e.round + 1}-${Date.now()}.${ext}`, blob)
              .then(() => { take.cloud = "saved"; }).catch(() => { take.cloud = "failed"; }).then(() => { if (ctx) { ctx.reviewKey = ""; paint(); } });
          }
          if (!ctx.test && e.bench && ctx.mode === "day" && (ctx.day === 1 || ctx.day === 20)) SQ.camera.saveTake(ctx.day, blob);
          ctx.reviewKey = ""; paint();
        });
        if (secs < MIN_ROUND_SECS) break;
        const f = SQ.scorable(take) ? SQ.countFillers(text, secs) : null;
        take.perMin = f ? f.perMin : null;
        const round = { date: SQ.today(), day: ctx.day, mode: ctx.mode, round: e.round, secs, count: f ? f.count : null, perMin: f ? f.perMin : null };
        ctx.rounds.push(round);
        if (!ctx.test) app().commit(St.recordRound(S(), round));
        break;
      }
      case "complete": finish(); break;
    }
  }

  /** Entering Review: save completion immediately (spec 3), award milestones, pick at most one to celebrate (spec 6). */
  function onReview() {
    const today = SQ.today(), C = app().C;
    let s = S();
    if (!ctx.rounds.length) return;
    const before = St.streakOf(C, s, today).current;
    const earlier = ctx.priorRounds || [];
    if (!ctx.test && ctx.mode === "day" && !s.progress.completed[ctx.day] && !St.doneToday(s, today)) {
      s = St.completeDay(s, { day: ctx.day, date: today, handsFree: eng.taps === 0 && !ctx.touched });
      ctx.completed = true;
    }
    if (ctx.mode === "tiny") s = St.recordTinyWin(s, today);
    const a = St.award(C, s, today);
    if (!ctx.test) app().commit(a.state);
    if (ctx.completed) saveCoach();
    ctx.newIds = a.newIds;
    ctx.surprise = SQ.pickSurprise(C, a.newIds);
    // v0.5: the grammar layer and one celebration, the biggest that applies (spec/rules.md "Celebrations").
    ctx.grammar = SQ.grammar(ctx.takes.map(t => t.text), { fillers: C.FILLERS });
    const after = St.streakOf(C, a.state, today).current;
    const cel = SQ.celebration({ mode: ctx.mode, completedDay: ctx.completed ? ctx.day : null, streakBefore: before, streakAfter: after,
      grammarPerfect: ctx.grammar.perfect, best: SQ.personalBest(earlier, ctx.rounds) });
    const se = a.state.settings;
    const finishing = ctx;
    if (cel) setTimeout(() => ctx === finishing && SQ.celebrate(cel, { phase: ctx.plan.phaseInfo, day: ctx.day, feel: se.celebrate !== false, vibrate: se.vibration !== false }), 450);

  }

  function choose(i) {
    const sg = seg(); if (!sg || sg.kind !== "review" || !sg.options[i]) return;
    ctx.change = i;
    if (ctx.test) return paintChoices(sg);
    if (ctx.completed) app().commit(St.setChange(S(), ctx.day, sg.options[i]));
    else app().commit(St.setChange(S(), 0, sg.options[i]));
    SQ.voice.say("Saved for tomorrow.");
    paintChoices(sg);
  }

  // Live hum graph (spec/rules.md "Hum pitch"): the user's hum drawn next to the guide's dot. Ignored while the guide talks.
  function listenForHum() {
    const sg = seg(), g = sg && sg.guide;
    if (!g || g.type !== "hum") { if (ctx.hum) ctx.hum = null; return; }
    if (!ctx.hum || ctx.hum.id !== sg.id) ctx.hum = { id: sg.id, trail: [], now: null };
    if (eng.paused || SQ.voice.busy) { ctx.hum.now = null; return; }
    const hz = SQ.camera.pitch();
    if (hz === undefined) return;
    const t = Math.max(0, sg.secs - eng.left / 1000), u = (t % g.cycle) / g.cycle, tr = ctx.hum.trail;
    if (tr.length && u < tr[tr.length - 1][0]) tr.length = 0;
    if (hz === null) { ctx.hum.now = null; return; }
    ctx.hum.now = SQ.pitch.toUnit(hz);
    tr.push([u, ctx.hum.now]);
  }

  // Narration first (spec/rules.md): tell the engine when the guide has finished, so the clock can start.
  // If the browser never reports the end of a line, give up after about twice its reading time.
  function checkSaid() {
    if (!eng || !eng.talking || eng.paused) return;
    const since = Date.now() - (ctx.sayAt || 0), limit = 4000 + (ctx.sayWords || 0) * 700;
    if ((since > 300 && !SQ.voice.pending) || since > limit) dispatch({ type: "said", silent: SQ.voice.narrationFailed || SQ.voice.pending });
  }

  function listenForStart(ms) {
    if (!eng) return;
    const armed = eng.waiting && !eng.talking && !eng.paused && !SQ.voice.busy && Date.now() - SQ.voice.endedAt > AFTER_NARRATION;
    const db = armed ? SQ.camera.level() : null;
    const can = armed && db != null;
    if (ctx.listening !== can) { ctx.listening = can; paint(); }
    if (!can) { above = 0; return; }
    // With the speech model running, only loud frames it also hears as speech count (a cough or a door does not).
    const speech = SQ.speech.speaking();
    if (db > Math.max(floorDb + MIN_RISE, MIN_DB) && speech !== false) { above += ms; if (above >= HOLD) { above = 0; dispatch({ type: "voice_start" }); } return; }
    above = Math.max(0, above - ms);
    floorDb = db < floorDb ? floorDb * 0.7 + db * 0.3 : floorDb * 0.98 + db * 0.02;
  }

  // ---------- Listening. Voice commands were removed (they fired on ordinary words like "one" and "next").
  // The recognizer now only feeds the filler transcript and start-on-speak: any words heard while a round waits start its clock.
  function onHeard(text) {
    if (!seg() || !String(text).trim()) return;
    if (eng.waiting && !eng.talking && !SQ.voice.busy) dispatch({ type: "voice_start" });
  }

  function onVisibility() { if (document.hidden && eng && !eng.paused) dispatch({ type: "pause" }); }

  // ---------- View (v0.4 redesign): the question is the hero, one obvious action, quiet extras
  const ringSvg = (id) => `<svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="45"/><circle class="arc" id="${id}" cx="50" cy="50" r="45" pathLength="100"/></svg>`;
  function mount() {
    root = document.createElement("div");
    root.className = "session"; root.id = "session";
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Practice session");
    root.style.cssText = U.phaseVars(ctx.plan.phaseInfo);
    root.innerHTML = `
      <div class="bar"><button class="iconbtn" id="s-exit" aria-label="End session">${icon("x")}</button>
        <div class="parts" id="s-parts" aria-hidden="true" title="Prepare, Learn, Practise, Review"></div>
        <button class="iconbtn" id="s-stand" aria-label="Stand mode: big text for a phone on a stand" aria-pressed="false">${icon("stand")}</button></div>
      <div class="stage" id="s-stage">
        <div class="what">
          <p class="seg-title" id="s-title"></p>
          <div class="qcard" id="s-qcard" hidden><p class="q-label"><span>Your question</span><span class="rec">Recording</span></p><p class="topic" id="s-qtopic"></p></div>
          <p class="topic" id="s-topic"></p><p class="body" id="s-body"></p>
          <div class="lesson" id="s-lesson" hidden></div>
          <div class="tip" id="s-tip" hidden>${icon("bulb")}<div><p class="label">Coach tip</p><p id="s-tiptext"></p></div></div>
        </div>
        <div class="guide" id="s-guide" hidden></div>
        <div class="slim" id="s-slim" hidden><div class="track2"><i id="s-slimbar"></i></div><div class="meta"><span id="s-slimL"></span><span id="s-slimR"></span></div></div>
        <div class="view" id="s-view">
          <div class="cam" id="s-cam" hidden><video id="s-video" playsinline muted></video><span class="lens" id="s-lens" hidden>Look at the lens</span></div>
          <div class="vb-wrap" id="s-vbars" hidden>${SQ.voiceBars("live", "Your voice, live")}</div>
          <div class="clock"><div class="ring" id="s-ring" aria-hidden="true">${ringSvg("s-arc")}
            <div class="ring-in"><div class="timer" id="s-timer">0:00</div><p class="phase-word" id="s-word"></p><small class="mute" id="s-ringsub" style="font-weight:600"></small></div></div></div>
          <p class="clock-cap" id="s-cap"><b id="s-capb"></b><span id="s-caps"></span></p>
          <button class="btn primary start" id="s-start" hidden>${icon("play")} Start the timer</button>
          <p class="or-talk" id="s-ortalk" hidden>${icon("mic")} or just start talking</p>
          <p class="sub" id="s-livenote" hidden style="text-align:center">You're on. Pauses are good; you don't need to fill them.</p>
        </div>
        <div class="speakbar" id="s-speakbar"><div class="ring" id="s-ring2" aria-hidden="true">${ringSvg("s-arc2")}<div class="ring-in"><div class="timer" id="s-timer2">0:00</div><small>left</small></div></div>
          <div class="acts"><button class="round" id="s-pause2" aria-label="Pause">${icon("pause")}</button><button class="fin" id="s-fin">Finish early</button></div></div>
        <button class="btn primary begin" id="s-begin" hidden>Begin</button>
        <div id="s-review"></div>
        <span class="heard" id="s-heard" hidden></span>
        <div class="controls" id="s-controls">
          <button class="btn round" id="s-pause" aria-label="Pause">${icon("pause")}<span class="lbl">Pause</span></button>
          <div class="quiet">
            <button class="btn" id="s-repeat">${icon("repeat")}<span>Repeat</span></button>
            <button class="btn" id="s-swap">${icon("swap")}<span>Swap</span></button>
            <button class="btn" id="s-next">${icon("next")}<span id="s-nextl">Next</span></button>
          </div>
        </div>
        <p class="hint" id="s-hint"></p>
      </div>
      <div class="paused" id="s-paused" hidden><div><b>Paused</b><p>Tap anywhere to carry on.</p></div></div>
      <div class="sr" aria-live="polite" id="s-live"></div>
      <div class="cueflash" id="cueflash"></div>`;
    document.body.appendChild(root);
    document.body.style.overflow = "hidden";
    const togglePause = () => dispatch({ type: eng.paused ? "resume" : "pause" });
    U.$("#s-repeat").onclick = () => dispatch({ type: "repeat" });
    U.$("#s-swap").onclick = () => dispatch({ type: "swap" });
    U.$("#s-pause").onclick = togglePause;
    U.$("#s-pause2").onclick = togglePause;
    U.$("#s-next").onclick = () => dispatch({ type: "next" });
    U.$("#s-fin").onclick = () => dispatch({ type: "next" });
    U.$("#s-begin").onclick = () => dispatch({ type: "next" });
    U.$("#s-start").onclick = () => dispatch({ type: "voice_start" });
    U.$("#s-exit").onclick = confirmExit;
    U.$("#s-stand").onclick = () => { ctx.stand = !ctx.stand; root.classList.toggle("stand", ctx.stand); U.$("#s-stand").setAttribute("aria-pressed", ctx.stand); };
    // Tap anywhere pauses or resumes.
    // Hands-free means no touch at all: any press on the session, button or not, counts.
    root.addEventListener("pointerdown", () => { if (ctx) ctx.touched = true; }, true);
    root.addEventListener("keydown", () => { if (ctx) ctx.touched = true; }, true);
    root.addEventListener("click", e => { if (e.composedPath().some(node => node.matches?.("button, a, input, video, label, .opts, #s-review"))) return; dispatch({ type: "tap" }); });
  }

  /** "Long exhale: breathe in..." → ["Long exhale", "Breathe in..."], so the exercise has a name and an instruction. */
  function splitName(sg) {
    if (sg.guide && sg.guide.type === "twister") return ["Tongue twister", sg.body.replace(/ Today's twister.*$/, "")];
    const m = /^([^:.]{3,32}):\s*(.+)$/.exec(sg.body || "");
    return m ? [m[1], m[2].charAt(0).toUpperCase() + m[2].slice(1)] : [sg.title, sg.body || ""];
  }
  const KIND = { intro: "k-intro", warmup: "k-warm", recall: "k-warm", recall_answer: "k-warm", card: "k-warm", think: "k-think", speak: "k-speak", review: "k-review" };

  let lastLive = "";
  function paint() {
    if (!root || !eng) return;
    const sg = seg(); if (!sg) return;
    const C = app().C;
    const parts = SQ.partProgress(eng);
    U.$("#s-parts").innerHTML = parts.map(p => p ? `<div><i style="width:${Math.round(p.frac * 100)}%"></i></div>` : "<div></div>").join("");
    const partName = C.SESSION[SQ.PARTS.indexOf(sg.part)].n;
    const isRound = sg.kind === "think" || sg.kind === "speak", isReview = sg.kind === "review", isIntro = sg.kind === "intro";
    const kind = KIND[sg.kind] || "k-warm", live = sg.kind === "speak" && !eng.waiting;
    U.$("#s-vbars").hidden = sg.kind !== "speak";
    const cls = ["session", kind, eng.waiting ? "waiting" : "", live ? "live" : "", ctx.recording ? "recording" : "", ctx.stand ? "stand" : ""];
    const keep = ["has-cam", "has-guide"].filter(c => root.classList.contains(c));
    root.className = cls.concat(keep).filter(Boolean).join(" ");
    // Titles: a small coloured step label, then the one big thing on this screen.
    const [name, instr] = sg.kind === "warmup" ? splitName(sg) : [sg.title, sg.body || ""];
    U.$("#s-title").textContent = isReview ? "" : isIntro ? "" : isRound ? `${sg.title} · ${sg.kind === "think" ? "Think" : "Speak"}`
      : sg.kind === "warmup" ? sg.title.replace("Warm up", "Warm up ·") : sg.kind === "card" ? `Learn · Today's idea` : `Learn · ${sg.title}`;
    const qc = U.$("#s-qcard"); qc.hidden = sg.kind !== "speak"; if (!qc.hidden) U.$("#s-qtopic").textContent = sg.topic;
    U.$("#s-topic").textContent = sg.kind === "think" ? sg.topic : isReview || isIntro || sg.kind === "speak" ? "" : sg.kind === "warmup" ? name : sg.kind === "card" ? sg.title : sg.body;
    U.$("#s-body").textContent = isRound || isReview || isIntro ? "" : sg.kind === "warmup" ? instr : sg.kind === "card" ? `${sg.body} Target: ${sg.target}` : "";
    U.$("#s-topic").hidden = !U.$("#s-topic").textContent; U.$("#s-body").hidden = !U.$("#s-body").textContent;
    paintLesson(sg);
    const tip = U.$("#s-tip"); tip.hidden = !(sg.kind === "think" && ctx.mode === "day");
    if (!tip.hidden) U.$("#s-tiptext").textContent = `Pick one example and stay with it. Today's target: ${ctx.plan.card.target}`;
    // The clock: a calm ring for thinking and speaking; a slim bar for everything else.
    const frac = eng.waiting ? 1 : sg.kind === "speak" ? eng.left / (sg.secs * 1000) : 1 - eng.left / (sg.secs * 1000);
    U.$("#s-timer").textContent = U.mmss(eng.left); U.$("#s-timer2").textContent = U.mmss(eng.left);
    const state = eng.paused ? "paused" : eng.waiting ? "waiting" : eng.talking ? "talking" : live && eng.left <= 10000 ? "last" : live ? "speaking" : "running";
    U.$("#s-ring").className = "ring " + state; U.$("#s-ring2").className = "ring " + state;
    U.$("#s-arc").style.strokeDasharray = `${Math.max(0.1, Math.min(100, frac * 100))} 100`;
    U.$("#s-arc2").style.strokeDasharray = `${Math.max(0.1, Math.min(100, frac * 100))} 100`;
    U.$("#s-word").textContent = "";
    U.$("#s-ringsub").textContent = eng.paused ? "Paused" : eng.talking ? "Listen" : sg.kind === "speak" && eng.waiting ? "to speak" : "";
    const cap = U.$("#s-cap");
    cap.hidden = !(sg.kind === "think" || (sg.kind === "speak" && eng.talking));
    U.$("#s-capb").textContent = eng.talking ? "Listen to your question" : `${sg.secs} seconds to think`;
    U.$("#s-caps").textContent = eng.talking ? "The clock starts when the guide has finished." : "The talking starts after. No rush.";
    const slim = U.$("#s-slim"); slim.hidden = kind !== "k-warm" || sg.kind === "card";
    if (!slim.hidden) {
      U.$("#s-slimbar").style.width = `${Math.round(Math.min(1, 1 - eng.left / (sg.secs * 1000)) * 100)}%`;
      U.$("#s-slimL").textContent = eng.paused ? "Paused" : eng.talking ? "Listen first" : partName;
      U.$("#s-slimR").textContent = `${U.mmss(eng.left)} left`;
    }
    // Start the timer appears only once the guide has finished reading the question.
    U.$("#s-start").hidden = !eng.waiting || eng.talking;
    U.$("#s-ortalk").hidden = U.$("#s-start").hidden || !ctx.listening;
    const cam = U.$("#s-cam"); cam.hidden = !ctx.cam || isReview || !isRound; U.$("#s-lens").hidden = !isRound;
    root.classList.toggle("has-cam", !cam.hidden);
    U.$("#s-livenote").hidden = !(live && cam.hidden);
    // Portrait: timer and Start sit on the video. Full-screen camera: they float on the page instead.
    const full = ctx.stand || G.matchMedia("(orientation: landscape) and (max-height: 520px)").matches;
    const host = !cam.hidden && !full ? cam : U.$("#s-view"), clock = U.$(".clock", root), startBtn = U.$("#s-start");
    if (clock.parentNode !== host) { if (host === cam) { cam.appendChild(clock); cam.appendChild(startBtn); } else { host.insertBefore(clock, U.$("#s-cap")); host.insertBefore(startBtn, U.$("#s-ortalk")); } }
    const vid = U.$("#s-video");
    if (vid.videoWidth && !cam.dataset.ar) { cam.dataset.ar = "1"; cam.style.setProperty("--ar", `${vid.videoWidth} / ${vid.videoHeight}`); }
    // Controls: Pause is the one round button; Repeat, Swap and Skip are quiet.
    U.$("#s-swap").hidden = !(sg.kind === "think" && !eng.swapped[sg.round]);
    U.$("#s-repeat").hidden = isReview;
    U.$("#s-nextl").textContent = sg.kind === "think" ? "Speak now" : "Next";
    U.$("#s-next").hidden = sg.kind === "speak";
    const pz = eng.paused ? `${icon("play")}<span class="lbl">Resume</span>` : `${icon("pause")}<span class="lbl">Pause</span>`;
    U.$("#s-pause").innerHTML = pz; U.$("#s-pause").setAttribute("aria-label", eng.paused ? "Resume" : "Pause");
    U.$("#s-pause2").innerHTML = icon(eng.paused ? "play" : "pause"); U.$("#s-pause2").setAttribute("aria-label", eng.paused ? "Resume" : "Pause");
    U.$("#s-controls").hidden = isIntro || isReview;
    U.$("#s-begin").hidden = !isIntro;
    U.$("#s-paused").hidden = !eng.paused || isReview;
    const vs = ctx.voice;
    U.$("#s-hint").hidden = isIntro;
    U.$("#s-hint").textContent = sg.kind === "card" ? (eng.talking ? "Practice starts after the guide finishes." : "Tap Next when you’re ready.") : vs === "denied" ? "Microphone blocked here, so filler counts are off. Tap anywhere to pause."
      : "Tap anywhere to pause. The session runs itself.";
    const liveText = `${sg.title}. ${isRound ? sg.topic : ""}`;
    if (liveText !== lastLive) { U.$("#s-live").textContent = liveText; lastLive = liveText; }
    paintGuide(sg);
    paintReview(sg);
  }

  // Today's lesson (v0.4 frame 3): what you'll do, why it matters, and where today sits in the 20 days.
  function paintLesson(sg) {
    const box = U.$("#s-lesson");
    box.hidden = sg.kind !== "intro";
    if (box.hidden || box.dataset.id === String(sg.id)) return;
    box.dataset.id = sg.id;
    const C = app().C, p = ctx.plan, ph = p.phaseInfo, d = p.day;
    const ic = ["wind", "book", "mic", "star"];
    const strip = Array.from({ length: 20 }, (_, i) => {
      const lv = C.PHASES[Math.floor(i / 5)];
      return i + 1 === d ? `<i class="now" style="background:${lv.c}"></i>` : `<i style="background:color-mix(in srgb, ${lv.c} ${i + 1 < d ? 100 : 30}%, #fff)"></i>`;
    }).join("");
    box.innerHTML = `<span class="chip-ph">Day ${d} of 20 · Level ${p.phase + 1} ${esc(ph.n)}</span>
      <h1 class="big" style="margin-top:14px">${esc(p.card.t)}</h1>
      <p class="label">Today you'll</p>
      <div class="does">${sg.steps.map((t, i) => `<div>${icon(ic[i])}<span>${esc(t)}</span></div>`).join("")}</div>
      <div class="why-card"><p class="label" style="margin:0">Why it matters</p><p>${esc(sg.body)}</p></div>
      <p class="label">Where today sits</p>
      <div class="daystrip" aria-label="Day ${d} of 20">${strip}</div>
      <div class="daystrip-l">${C.PHASES.map((x, i) => `<span class="${i === p.phase ? "on" : ""}">${esc(x.n)}</span>`).join("")}</div>`;
  }

  // ---------- Warm-up guides (v0.3 plan 3): driven by the engine clock, so they freeze when paused.
  const ease = t => (1 - Math.cos(Math.min(Math.max(t, 0), 1) * Math.PI)) / 2;
  function humAt(c, u, stepped) {
    if (c.length < 2) return c[0] == null ? 0.5 : c[0];
    if (stepped) return c[Math.min(c.length - 1, Math.floor(u * c.length))];
    const f = Math.min(Math.max(u, 0), 1) * (c.length - 1), i = Math.min(Math.floor(f), c.length - 2);
    return c[i] + (c[i + 1] - c[i]) * ease(f - i);
  }
  let guideKey = "";
  function paintGuide(sg) {
    const box = U.$("#s-guide"), g = sg.guide;
    box.hidden = !g; root.classList.toggle("has-guide", !!g);
    if (!g) { guideKey = ""; return; }
    const t = Math.max(0, sg.secs - eng.left / 1000), key = sg.id + g.type;
    if (key !== guideKey) {
      guideKey = key;
      if (g.type === "breath") box.innerHTML = `<div class="g-breath"><div class="g-ball"><i id="g-dot"></i><b id="g-num"></b></div><p class="g-label" id="g-label"></p></div>`;
      if (g.type === "hum") {
        const pts = Array.from({ length: 121 }, (_, k) => `${(k / 120 * 300).toFixed(1)},${(8 + (1 - humAt(g.curve, k / 120, g.stepped)) * 104).toFixed(1)}`).join(" ");
        box.innerHTML = `<div class="g-hum"><div class="g-axis"><span>High</span><span id="g-hint">Follow the dot</span></div>
          <svg viewBox="-12 0 324 120" preserveAspectRatio="none" aria-hidden="true"><polyline class="g-track" points="${pts}"/><polyline class="g-done" id="g-done" points=""/><circle class="g-dot" id="g-dot" r="9"/><polyline class="g-me" id="g-me" points=""/><circle class="g-me-dot" id="g-me-dot" r="8" hidden/></svg>
          <div class="g-axis"><span>Low</span></div></div>`;
        box.dataset.pts = pts;
      }
      if (g.type === "mouth") box.innerHTML = `<div class="g-mouth"><p class="g-cue" id="g-cue"></p><div class="g-steps">${g.cues.map(() => "<i></i>").join("")}</div></div>`;
      if (g.type === "twister") box.innerHTML = `<div class="g-twister"><p class="label">For ${esc(g.sound)} sounds</p><p class="g-tw">“${esc(g.text)}”</p>
        <div class="g-speeds"><span>1 · Slow</span><span>2 · Normal</span><span>3 · Fast</span></div></div>`;
    }
    function beat(phase) {
      if (eng.paused || eng.talking || box.dataset.beat === key + phase) return;
      box.dataset.beat = key + phase;
      if (S().settings.vibration ?? S().settings.cues) SQ.haptic(1, phase === "Breathe out" ? [26, 50, 20] : [18]);
    }
    if (g.type === "breath") {
      const cyc = g.inhale + g.hold + g.exhale + g.rest, x = t % cyc;
      const [label, scale, left] = x < g.inhale ? ["Breathe in", 0.5 + 0.5 * ease(x / g.inhale), g.inhale - x]
        : x < g.inhale + g.hold ? ["Hold", 1, g.inhale + g.hold - x]
        : x < g.inhale + g.hold + g.exhale ? ["Breathe out", 1 - 0.5 * ease((x - g.inhale - g.hold) / g.exhale), g.inhale + g.hold + g.exhale - x]
        : ["Rest", 0.5, cyc - x];
      beat(label);
      U.$("#g-dot").style.transform = `scale(${scale})`; U.$("#g-num").textContent = Math.ceil(left); U.$("#g-label").textContent = label;
    }
    if (g.type === "hum") {
      const u = (t % g.cycle) / g.cycle, n = Math.max(1, Math.round(u * 120)), pts = box.dataset.pts.split(" ");
      U.$("#g-done").setAttribute("points", pts.slice(0, n + 1).join(" "));
      const y = 8 + (1 - humAt(g.curve, u, g.stepped)) * 104;
      U.$("#g-dot").setAttribute("cx", (u * 300).toFixed(1)); U.$("#g-dot").setAttribute("cy", y.toFixed(1));
      const hum = ctx.hum, me = U.$("#g-me-dot"), target = humAt(g.curve, u, g.stepped), hint = U.$("#g-hint");
      const tr = hum ? hum.trail : [], yOf = v => (8 + (1 - v) * 104).toFixed(1);
      U.$("#g-me").setAttribute("points", tr.map(([a, b]) => `${(a * 300).toFixed(1)},${yOf(b)}`).join(" "));
      me.hidden = !(hum && hum.now != null && tr.length);
      if (!me.hidden) { me.setAttribute("cx", (tr[tr.length - 1][0] * 300).toFixed(1)); me.setAttribute("cy", yOf(hum.now)); }
      const on = hum && hum.now != null && Math.abs(hum.now - target) <= 0.15;
      hint.textContent = !hum || hum.now == null ? (tr.length ? "Keep humming" : "Follow the dot") : on ? "On track" : hum.now < target ? "A little higher" : "A little lower";
      hint.classList.toggle("on", !!on);
    }
    if (g.type === "mouth") {
      const k = Math.floor(t / g.every) % g.cues.length;
      beat(k);
      U.$("#g-cue").textContent = g.cues[k];
      box.querySelectorAll(".g-steps i").forEach((el, j) => el.classList.toggle("on", j === k));
    }
    if (g.type === "twister") {
      const k = Math.min(2, Math.floor(t / Math.max(1, sg.secs / 3)));
      beat(k);
      box.querySelectorAll(".g-speeds span").forEach((el, j) => el.classList.toggle("on", j === k));
    }
  }

  // ---------- Review (spec/rules.md "Scores"; v0.4 frames 8 and 9). Page 1: a celebration and every round.
  // Page 2: the coach's score (every score with its quote, rubric line and lesson), then one change for tomorrow.
  // Each page is built once; the scoring parts repaint on their own, so a playing video never restarts.
  function paintReview(sg) {
    const box = U.$("#s-review");
    if (sg.kind !== "review") { if (box.innerHTML) box.innerHTML = ""; ctx.reviewKey = ""; return; }
    const closes = U.$("#s-closes", box);
    if (closes) closes.textContent = ctx.held ? "" : `Closes by itself in ${U.mmss(eng.left)} unless you tap something.`;
    const page = ctx.rvPage || 0;
    const key = `${page}|${ctx.takes.length}|${ctx.takes.filter(t => t.url).length}|${ctx.rounds.length}`;
    if (key === ctx.reviewKey) return;
    ctx.reviewKey = key;
    const C = app().C, st = S(), k = St.streakOf(C, st, SQ.today());
    const sur = ctx.surprise && C.MILESTONES.find(m => m.id === ctx.surprise);
    const scoring = ctx.mode === "day" && ctx.rounds.length > 0;
    const none = !ctx.rounds.length;
    const spoken = ctx.rounds.reduce((a, r) => a + r.secs, 0);
    const title = ctx.test ? `Day ${ctx.day} test` : none ? "Not counted yet" : ctx.mode === "tiny" ? "Tiny Win done" : ctx.mode === "habit" ? "Practice done" : ctx.completed ? `Day ${ctx.day} done` : "Practice done";
    const line = ctx.test ? "Developer mode. This test is not saved." : none ? `No round was long enough to count (10 seconds or more), so this ${ctx.mode === "day" ? "day isn't marked done yet" : "session wasn't saved"}. Try again when you're ready.`
      : ctx.mode !== "day" ? "Your streak is safe. Every round counts."
      : !ctx.completed ? "Extra practice. Today's day was already saved."
      : ctx.day === 1 ? "Your starting point is saved. That's the hardest day." : ctx.day === 20 ? "Twenty mornings. Your final check-in is saved." : `Day ${ctx.day} is saved. ${20 - ctx.day} to go.`;
    const choices = sg.options.length ? `<h2>One change for tomorrow</h2><p class="small mute">Tap one.</p><div class="opts" id="rv-opts"></div>` : "";
    const foot = (label, act) => `<div class="rv-foot"><button class="btn primary" data-rv="${act}">${label}</button><p class="small mute" id="s-closes" style="text-align:center;margin-top:8px"></p></div>`;
    if (page === 0) {
      box.innerHTML = `<header class="rv-hero">
          <div class="top"><div><p class="label">${ctx.mode === "day" ? `Day ${ctx.day} of 20` : ctx.mode === "tiny" ? "Quick round" : "Daily habit"}</p><h1>${esc(title)}</h1><p>${esc(line)}</p></div>
            ${none ? "" : `<div class="burst" aria-hidden="true"><span class="c">${icon("star")}</span><span class="s" style="left:0;top:6px">${icon("star")}</span><span class="s" style="right:0;top:0">${icon("star")}</span></div>`}</div>
          ${none ? "" : `<div class="tiles"><div><b>${ctx.rounds.length}</b><span>${ctx.rounds.length === 1 ? "round" : "rounds"}</span></div><div><b>${U.mmss(spoken * 1000)}</b><span>spoken</span></div><div><b>${icon("flame")}${k.current}</b><span>day streak</span></div></div>`}
        </header>
        <div class="rv-body">
          ${sur ? `<div class="surprise">${icon("star")}<div><b>${esc(sur.n)}</b><br><span class="small">${esc(sur.d)}</span></div></div>` : ""}
          ${ctx.takes.length ? `<h2>Your rounds</h2>${ctx.takes.map((t, i) => takeCard(t, i)).join("")}
            <p class="note">${icon("lock")}${!ctx.test && S().settings.cloudVideos && SQ.cloud.signedIn ? "Videos are backed up to your private cloud folder. Delete them any time in Settings." : "Videos stay on this device unless you save them."}</p>` : ""}
          ${ctx.grammar && ctx.takes.length ? grammarCard(ctx.grammar) : ""}
          ${scoring ? "" : choices}
        </div>
        ${scoring ? foot(`Next: your coach's score ${icon("arrow")}`, "score") : foot("Done", "done")}`;
    } else {
      box.innerHTML = `<div class="rv-body" style="padding-top:12px">
          <button class="link backlink" data-rv="back">← Back to your rounds</button>
          <section class="stack" id="rv-coach"></section>
          ${choices}
        </div>
        ${foot(ctx.mode === "day" ? `Finish day ${ctx.day}` : "Done", "done")}`;
    }
    box.onclick = e => {
      if (!ctx.held && e.target.closest("button, .seg, video")) { ctx.held = true; if (!eng.paused) dispatch({ type: "pause" }); } // reading and scoring: stop the auto-close
      const sv = e.target.closest("[data-save]"); if (sv) saveTake(ctx.takes[+sv.dataset.save]);
      const pl = e.target.closest("[data-play]"); if (pl) playTake(pl);
      const rv = e.target.closest("[data-rv]");
      if (rv) {
        const a = rv.dataset.rv;
        if (a === "score") { ctx.rvPage = 1; paintReview(sg); U.$("#session").scrollTop = 0; }
        else if (a === "back") { ctx.rvPage = 0; paintReview(sg); U.$("#session").scrollTop = 0; }
        else if (a === "done") dispatch({ type: "next" });
      }
    };
    paintChoices(sg);
    if (page === 1 && scoring) paintCoach();
  }

  /** v0.5 grammar layer: up to two things you did well (your own words), and one thing for next time. */
  function grammarCard(g) {
    if (!g.words) return `<section class="gcard"><div class="row spread"><h2>Your words</h2><span class="beta">Beta</span></div>
      <p class="small mute">Your coach needs to hear you to give grammar tips. Turn on "Listen while I speak" in Settings, or try Chrome on a laptop.</p></section>`;
    return `<section class="gcard"><div class="row spread"><h2>Your words</h2><span class="beta">Beta</span></div>
      ${g.well.length ? `<div class="g-well"><p class="label">What you did well</p>${g.well.map(w => `<p class="g-item">${icon("check")}<span><b>${esc(w.label)}</b>${w.quote ? `<span class="quote">“${esc(w.quote)}”</span>` : ""}</span></p>`).join("")}</div>` : ""}
      ${g.fix ? `<div class="g-fix"><p class="label">One thing for next time</p><p><b>${esc(g.fix.label)}</b></p>
        <p class="g-ba"><s>${esc(g.fix.before)}</s> ${icon("arrow")} <b>${esc(g.fix.after)}</b></p><p class="small mute">${esc(g.fix.why)}</p></div>`
        : g.enough ? `<div class="g-fix ok"><p class="label">One thing for next time</p><p><b>Nothing to fix today.</b> Keep your sentences this clean tomorrow.</p></div>`
        : `<p class="small mute">Talk a little longer next time (40 words or more) and your coach can check your grammar too.</p>`}
      <p class="small mute">Checks a short list of phrases that confuse listeners. Accent is never marked.</p></section>`;
  }

  function takeCard(t, i) {
    const wpm = SQ.wordsPerMinute(t.text, t.secs);
    return `<article class="take">
      <div><p class="rl">Round ${t.round + 1}</p><p class="tq">${esc(t.q)}</p></div>
      <div class="tb">
        ${t.url ? `<button class="thumb" data-play="${i}" aria-label="Play round ${t.round + 1}"><video playsinline preload="metadata" src="${t.url}#t=0.5"></video><span class="play">${icon("play")}</span><span class="dur">${U.mmss(t.secs * 1000)}</span></button>`
          : `<div class="thumb" aria-hidden="true"><span class="dur">${U.mmss(t.secs * 1000)}</span></div>`}
        <div style="flex:1"><p class="label">What you said</p>${t.text ? `<p class="said">“${esc(t.text)}”</p>` : `<p class="small mute" style="margin-top:4px">Not heard: this browser couldn't make a transcript. ${t.url ? "Watch the video instead." : ""}</p>`}
          ${typeof t.perMin === "number" ? `<span class="fchip">${t.perMin} fillers a minute</span>` : ""}${wpm ? `<p class="small mute" style="margin-top:6px">${wpm} words a minute</p>` : ""}</div>
      </div>
      ${t.cloud ? `<p class="small ${t.cloud === "failed" ? "" : "mute"}">${t.cloud === "saving" ? "Backing up to your cloud…" : t.cloud === "saved" ? "Backed up to your private cloud folder." : "Cloud backup failed. The video is still on this device."}</p>` : ""}
      ${t.url ? `<button class="btn wide" data-save="${i}">${icon("download")} Save video</button>` : `<p class="small mute">${ctx.cam ? "Preparing the recording…" : S().settings.camera ? "The camera wasn't available, so there's no video for this round." : "Camera off, so there's no video for this round."}</p>`}
    </article>`;
  }
  /** Tap the thumbnail: it grows and plays with sound; tap again to pause. */
  function playTake(btn) {
    const v = U.$("video", btn), tb = btn.parentNode;
    if (v.paused) { tb.classList.add("big"); btn.classList.add("playing"); v.controls = true; v.muted = false; v.play().catch(() => {}); v.onended = () => btn.classList.remove("playing"); }
  }
  function saveTake(t) {
    if (!t || !t.blob) return;
    const ext = /mp4/.test(t.blob.type) ? "mp4" : "webm";
    const a = document.createElement("a");
    a.href = t.url; a.download = `confidence-day-${ctx.day}-round-${t.round + 1}.${ext}`;
    document.body.appendChild(a); a.click(); a.remove();
    U.toast("Saved to your downloads", 1800);
  }

  function paintChoices(sg) {
    const box = U.$("#rv-opts"); if (!box) return;
    box.innerHTML = sg.options.map((o, i) => `<button class="opt" data-i="${i}" aria-pressed="${ctx.change === i}"><b>${i + 1}</b><span>${esc(o)}</span></button>`).join("");
    U.$$(".opt", box).forEach(b => { b.onclick = () => choose(+b.dataset.i); });
  }

  const dayFpm = () => SQ.fillerRate(ctx.rounds);
  const lessonCoach = () => SQ.lessonCoach(app().C, ctx.day);
  function saveCoach() {
    const rec = SQ.coachRecord(lessonCoach(), ctx.coach, dayFpm());
    if (!ctx.test && ctx.completed && Object.keys(rec.scores).length) app().commit(St.setCoach(S(), ctx.day, rec));
  }
  async function paintCoach() {
    const box = U.$("#rv-coach"); if (!box) return;
    const C = lessonCoach(), heard = ctx.takes.filter(SQ.scorable);
    const prompt = SQ.coachPrompt(C, ctx.day, heard);
    const owner = ctx;
    if (ctx.coachState === "idle") {
      const availability = prompt ? await SQ.coach.status() : !heard.length ? "silent" : "practice";
      if (owner !== ctx) return;
      ctx.coachState = availability;
    }
    if (!U.$("#rv-coach")) return;
    const rows = SQ.coachTable(C, ctx.day, ctx.coach, dayFpm());
    const note = ctx.coachState === "ready" || ctx.coachState === "download" || ctx.coachState === "done" ? "" : ctx.coachState === "busy" ? "Your coach is reading your rounds…"
      : ctx.coachState === "silent" ? "Too little speech was transcribed for a reliable score."
      : ctx.coachState === "practice" ? (ctx.day < 5 ? "Your first fluency score comes on day 5. Use today’s target to review your practice." : "Fluency comes from counted fillers. Main point scoring starts on day 11.")
      : ctx.coachState === "failed" ? "The coach couldn't give a score with a reason this time, so it shows none. Fluency is still counted."
      : "This browser has no built-in AI model, so the coach can only count fillers. On a computer, Chrome has one.";
    box.innerHTML = `<h2 class="big2">Your coach's score</h2>
      <p class="sub">Day ${ctx.day} · ${esc(ctx.plan.card.t)}</p><p>${esc(ctx.plan.card.target)}</p>
      <p class="privacy">${icon("lock")}${ctx.test ? "Test scores stay in this session." : "Scored on your device. Feedback and quoted words may be backed up if signed in."}</p>
      ${ctx.coachState === "ready" || ctx.coachState === "download" ? `<button class="btn primary" id="rv-coach-go">${ctx.coachState === "download" ? "Get my coach's score (downloads once)" : "Get my coach's score"}</button>` : ""}
      ${note ? `<p class="small" id="rv-note">${esc(note)}</p>` : ""}
      <div class="cmp one">${rows.map(r => coachRow(r)).join("")}</div>
      ${ctx.coach && (ctx.coach.well || ctx.coach.change) ? `<div class="why-card" style="margin:0">${ctx.coach.well ? `<p class="label" style="margin:0">What went well</p><p>${esc(ctx.coach.well)}</p>` : ""}${ctx.coach.change ? `<p class="label" style="margin:12px 0 0">One thing to change</p><p>${esc(ctx.coach.change)}</p>` : ""}</div>` : ""}
      ${SQ.ui.coachExplain(C)}`;
    const go = U.$("#rv-coach-go", box);
    if (go) go.onclick = async () => {
      ctx.coachState = "busy"; paintCoach();
      const r = await SQ.coach.score(C, prompt, f => { const n = U.$("#rv-note"); if (n) n.textContent = `Downloading the coach model… ${Math.round(f * 100)}%`; }, heard.map(t => t.text));
      if (ctx !== owner) return;
      ctx.coach = r; ctx.coachState = r ? "done" : "failed";
      if (r) saveCoach();
      paintCoach();
    };
  }
  /** One skill: score, where it came from, the quote, the reason, the rubric line and the lesson link. */
  function coachRow(r) {
    const l = r.lesson, lesson = l ? `${l.stage === "today" ? "Today's lesson" : l.stage === "taught" ? "Taught" : "Taught later"}: day ${l.day}, ${esc(l.t)}${l.stage === "later" && r.score ? ". This score is your starting point, not a grade." : ""}` : "";
    const src = r.source === "ai" ? "Coach, from your words" : r.source === "measured" ? "Counted from fillers" : r.source === "video" ? "Not scored: check your video" : "No score this time";
    return `<div class="r ${l && l.stage === "today" ? "focus" : ""}"><div><b>${esc(r.n)}</b><small>${src}</small>
      ${r.evidence ? `<p class="quote">“${esc(r.evidence)}”</p>` : ""}
      ${r.reason ? `<p class="why">${esc(r.reason)}</p>` : ""}
      ${r.rubric ? `<p class="why mute">${r.source === "video" ? "Look for" : "Matches"}: ${esc(r.rubric)}</p>` : ""}
      ${lesson ? `<p class="lesson">${lesson}</p>` : ""}</div>
      <span class="n" style="color:var(--ph-ink)">${r.score || "–"}</span></div>`;
  }

  function confirmExit() {
    const wasPaused = eng.paused;
    dispatch({ type: "pause" });
    U.sheet(`<div class="stack"><h2>End this session?</h2><p>${ctx.test ? "This test will be discarded." : seg().kind === "review" ? "Everything is already saved." : "Finished rounds are kept. The day is marked done only when you reach Review."}</p>
      <button class="btn danger wide" id="ex-end">End session</button><button class="btn wide" id="ex-keep">Keep going</button></div>`, r => {
      U.$("#ex-end", r).onclick = () => { U.closeSheet(); finish(); };
      U.$("#ex-keep", r).onclick = () => { U.closeSheet(); if (!wasPaused) dispatch({ type: "resume" }); };
    }, "End session");
  }

  function finish() {
    clearInterval(loop); loop = null;
    SQ.voice.stop(); SQ.speech.stop(); SQ.camera.stop();
    if (wake) { wake.release().catch(() => {}); wake = null; }
    document.removeEventListener("visibilitychange", onVisibility);
    const c = ctx;
    if (!c?.test && c?.rounds.length && SQ.cloud.signedIn) SQ.cloud.backupProgress(S()).catch(() => U.toast("Saved locally. Retry cloud backup in Settings.",5000));
    if (c && c.stopBars) c.stopBars();
    if (root) root.remove(); root = null;
    document.body.style.overflow = "";
    if (c) setTimeout(() => c.takes.forEach(t => t.url && URL.revokeObjectURL(t.url)), 1000);
    eng = null; ctx = null;
    app().go(c?.test ? "journey" : "today");
  }

  SQ.session = { start, get active() { return !!eng; }, _debug: () => ({ eng, ctx }) };
})(globalThis);
