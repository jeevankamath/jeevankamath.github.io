/* Confidence core: the hands-free session (spec/rules.md section 7). Pure.
   buildScript() turns a day plan into segments. step() is a reducer: (state, event) -> { state, effects }.
   The UI performs effects (speak, chime, record) and feeds back events (tick, voice command, tap). */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const PARTS = ["prepare", "learn", "practice", "review"];

  /**
   * opts: { mode: "day" | "tiny" | "habit", day, readAloud, topics: [[topic, spare], ...], seed }
   * seed: any whole number picked per session; it varies the spoken lines so sessions don't repeat (tests use 0).
   * topics must have one pair per round (use SQ.drawTopics).
   */
  SQ.buildScript = function (C, opts) {
    const p = SQ.plan(C, Math.min(opts.day, C.DAYS.length));
    const S = C.SCRIPT, segs = [], seed = opts.seed || 0;
    const pick = (list, k) => list[((seed + k) % list.length + list.length) % list.length];
    const drawWarmup = (step, k) => pick(C.WARMUPS[step], k);
    const drawTwister = k => pick(C.TWISTER_SETS.flatMap(g => g.items.map(t => ({ t, sound: g.sound }))), k);
    const add = s => segs.push(Object.assign({ id: segs.length }, s));
    const rounds = (n, think, speak) => {
      for (let r = 0; r < n; r++) {
        const [topic, alt] = opts.topics[r] || ["Describe your day so far.", "Describe a place you love."];
        const bench = opts.mode === "day" && p.benchmark && r === n - 1;
        add({ part: "practice", kind: "think", secs: think, round: r, of: n, topic, alt, bench,
          title: `Round ${r + 1} of ${n}${bench ? " · Check-in" : ""}`,
          say: opts.readAloud ? `Round ${r + 1}. ${topic} ${think} seconds to think.` : `Round ${r + 1}. ${think} seconds to think.` });
        // The speaking round repeats the question, so the speaker starts with it fresh in mind.
        add({ part: "practice", kind: "speak", secs: speak, round: r, of: n, topic, alt, bench, record: true,
          title: `Round ${r + 1} of ${n}${bench ? " · Check-in" : ""}`, say: opts.readAloud ? `Your question: ${topic} ${pick(C.PROMPTS.go, r)}` : pick(C.PROMPTS.go, r) });
      }
    };

    if (opts.mode === "tiny") {
      rounds(1, S.tiny.think, S.tiny.speak);
      add({ part: "review", kind: "review", secs: S.tiny.review, title: "Tiny Win", options: [], say: "Nice. That's your Tiny Win. Your streak is safe." });
      return segs;
    }
    if (opts.mode === "habit") {
      const w = drawWarmup("breath", 0);
      add({ part: "prepare", kind: "warmup", secs: S.habit.warmup, title: "Warm up", body: w.t, say: w.t, guide: w.guide });
      rounds(S.habit.rounds, S.habit.think, S.habit.speak);
      add({ part: "review", kind: "review", secs: S.habit.review, title: "Done for today", options: [], say: "Done. See you tomorrow." });
      return segs;
    }

    // Today's lesson: where today sits in the 20 days, why it matters, and what the session covers.
    const ph = C.PHASES[p.phase], dayInfo = C.DAYS[p.day - 1];
    const steps = ["Warm up your voice", `Learn: ${p.card.t}`, `Speak: ${p.rounds} short speaking rounds`, "Review: your rounds and your coach's score, with the reason for each"];
    add({ part: "prepare", kind: "intro", secs: S.intro, title: `Day ${p.day} of ${C.DAYS.length} · Level ${p.phase + 1}, ${ph.n}`, body: dayInfo.why, steps,
      target: p.card.target,
      say: `Welcome to day ${p.day}. ${dayInfo.why} Today you'll warm up your voice, learn ${p.card.t.toLowerCase()}, speak in ${p.rounds} short rounds, then see your coach's score and the reason behind each one.` });

    // Warm-up: one exercise per step from the library (spec/rules.md), different each session.
    const n = C.WARMUP.length;
    ["breath", "hum", "mouth"].forEach((step, i) => {
      const w = drawWarmup(step, p.day * 3 + i * 5);
      add({ part: "prepare", kind: "warmup", secs: S.warmup[i], step: i, title: `Warm up ${i + 1} of ${n}`, body: w.t, say: w.t, guide: w.guide });
    });
    const tw = drawTwister(p.day * 7);
    const twBody = `${C.TWISTER_HOW} Today's twister, for ${tw.sound} sounds: "${tw.t}"`;
    add({ part: "prepare", kind: "warmup", secs: S.warmup[n - 1], step: n - 1, title: `Warm up ${n} of ${n}`, body: twBody, say: twBody,
      guide: { type: "twister", text: tw.t, sound: tw.sound } });
    const prev = p.day > 1 ? C.DAYS[p.day - 2] : null;
    if (prev) {
      add({ part: "learn", kind: "recall", secs: S.recall_think, title: "Remember yesterday?", body: prev.recall.q, say: `Quick recall. ${prev.recall.q} Answer out loud.` });
      add({ part: "learn", kind: "recall_answer", secs: S.recall_answer, title: "The answer", body: prev.recall.a, say: prev.recall.a });
    }
    add({ part: "learn", kind: "card", secs: prev ? S.card : S.card_no_recall, title: p.card.t, body: p.card.idea, target: p.card.target,
      say: `Today: ${p.card.t}. ${p.card.idea} Your target: ${p.card.target}` });
    rounds(p.rounds, p.think, p.speak);
    add({ part: "review", kind: "review", secs: S.review, title: `Day ${p.day} complete`,
      options: [`Keep today's target: ${p.card.target}`].concat(C.CHANGES[p.phase]),
      say: "Time to review. Pick one change for tomorrow. Say one, two, or three." });
    return segs;
  };

  SQ.engineInit = segs => ({ segs, i: -1, left: 0, paused: false, done: false, taps: 0, swapped: {}, waiting: false, rec: false, talking: false });

  function enter(s, i, fx) {
    s.i = i; s.left = s.segs[i].secs * 1000;
    const seg = s.segs[i], prev = s.segs[i - 1];
    const cue = !prev || prev.part !== seg.part ? "part" : seg.kind === "think" ? "round" : seg.kind === "speak" ? "go" : null;
    if (cue) fx.push({ type: "cue", kind: cue });
    fx.push({ type: "say", text: seg.say });
    // Start-on-speak: a speaking round waits, clock and recording off, until voice_start.
    s.waiting = seg.kind === "speak"; s.rec = false;
    s.talking = true; // the clock waits until the narration has finished (said)
  }
  function advance(s, fx) {
    const cur = s.segs[s.i];
    if (cur && cur.record && s.rec) fx.push({ type: "rec_stop", round: cur.round, secs: cur.secs - Math.max(0, s.left) / 1000, bench: !!cur.bench });
    if (s.i + 1 >= s.segs.length) { s.done = true; s.left = 0; fx.push({ type: "complete" }); return; }
    enter(s, s.i + 1, fx);
  }

  SQ.step = function (state, ev) {
    const s = Object.assign({}, state, { swapped: Object.assign({}, state.swapped) });
    const fx = [];
    if (s.done) return { state: s, effects: fx };
    const seg = s.segs[s.i];
    switch (ev.type) {
      case "start": if (s.i < 0) enter(s, 0, fx); break;
      case "said":
        if (!s.talking || s.paused) break;
        s.talking = false;
        if (seg.kind === "card" && !ev.silent) advance(s, fx);
        break;
      case "tick":
        if (s.i < 0 || seg.kind === "card" || s.paused || s.waiting || s.talking) break;
        s.left -= ev.ms;
        if (s.left <= 0) advance(s, fx);
        break;
      case "pause": if (!s.paused) { s.paused = true; fx.push({ type: "hush" }); } break;
      case "resume": if (s.paused) { s.paused = false; fx.push({ type: "unhush" }); } break;
      case "tap": s.taps += 1; s.paused = !s.paused; fx.push({ type: s.paused ? "hush" : "unhush" }); break;
      case "next": if (s.i >= 0) advance(s, fx); break;
      case "voice_start":
        if (!seg || !s.waiting || s.paused || s.talking) break;
        s.waiting = false; s.rec = true;
        fx.push({ type: "rec_start", round: seg.round, bench: !!seg.bench });
        break;
      case "repeat": if (seg) fx.push({ type: "say", text: seg.say }); break;
      case "swap": {
        if (!seg || seg.kind !== "think") break;
        if (s.swapped[seg.round]) { fx.push({ type: "toast", text: "One swap per round" }); break; }
        s.swapped[seg.round] = true;
        const topic = seg.alt;
        s.segs = s.segs.map(x => x.round === seg.round && (x.kind === "think" || x.kind === "speak")
          ? Object.assign({}, x, { topic, alt: null, say: x.say.replace(seg.topic, topic) }) : x);
        s.left = seg.secs * 1000;
        fx.push({ type: "toast", text: "New topic" });
        fx.push({ type: "say", text: s.segs[s.i].say.includes(topic) ? topic : "New topic." });
        break;
      }
      default: throw new Error("Unknown engine event: " + ev.type);
    }
    // A new line read aloud replaces the paused one, so the session carries on, and the clock waits for it to finish.
    if (fx.some(e => e.type === "say")) { s.talking = true; s.paused = false; }
    return { state: s, effects: fx };
  };

  /** Seconds elapsed in each part, for the 4-part progress bar. */
  SQ.partProgress = function (s) {
    return PARTS.map(part => {
      const idx = s.segs.map((x, i) => [x, i]).filter(([x]) => x.part === part);
      if (!idx.length) return null;
      const total = idx.reduce((a, [x]) => a + x.secs, 0);
      const done = idx.reduce((a, [x, i]) => a + (i < s.i || s.done ? x.secs : i === s.i ? x.secs - Math.max(0, s.left) / 1000 : 0), 0);
      return { part, frac: total ? Math.min(1, done / total) : 0 };
    });
  };
  SQ.PARTS = PARTS;
})(globalThis);
