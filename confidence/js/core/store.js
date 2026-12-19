/* Confidence core: saved data, versioned, with migrations. Pure: every function returns a new state.
   Platform code (web/js/platform/storage.js) only reads and writes the JSON. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const SCHEMA = 1;
  const clone = o => JSON.parse(JSON.stringify(o));

  const blankProgress = () => ({
    completed: {},   // course day -> { date, change, handsFree }
    activity: [],    // dates with at least one finished round
    rounds: [],      // { date, day, mode, round, secs, count, perMin }
    tinyWins: [],    // dates
    handsFree: 0,    // course sessions finished with no taps
    milestones: {},  // id -> date earned
    scores: {},      // course day -> { skill key: 1..5 }: old self-scores, kept only so old backups load. No longer written or shown.
    coach: {},       // course day -> { scores, reasons, evidence, well, change }: the coach's scores, each with its rationale
    ack: null,       // missed days up to this date have been shown (screen 06)
    change: "",      // the latest "one change for tomorrow"
    recent: [],      // recent topics, to avoid repeats
  });

  SQ.store = {
    SCHEMA,
    blank: () => ({
      schema: SCHEMA,
      profile: { name: "", reminder: "08:00", ifThen: "", onboarded: false, topics: [], signIn: "", goal: 5 },
      settings: { voice: true, readAloud: true, cues: true, camera: true, celebrate: true, cloudVideos: false },
      progress: blankProgress(),
    }),

    /** Accept anything that was ever saved (Confidence schema 1, or a Speaker Coach v2 backup) and return a valid state. */
    migrate(raw) {
      const b = SQ.store.blank();
      if (!raw || typeof raw !== "object") return b;
      if (raw.v === 2) return SQ.store.fromSpeakerCoachV2(raw);
      if (raw.schema === SCHEMA) {
        return { schema: SCHEMA,
          profile: Object.assign(b.profile, raw.profile),
          settings: Object.assign(b.settings, raw.settings),
          progress: Object.assign(b.progress, raw.progress) };
      }
      if (raw.schema > SCHEMA) throw new Error("This data comes from a newer version of Confidence. Update the app first.");
      return b;
    },

    fromSpeakerCoachV2(v2) {
      const s = SQ.store.blank(), p = s.progress, log = v2.log || [];
      const okDate = d => SQ.dates.valid(d) ? d : null;
      Object.keys(v2.done || {}).forEach(k => {
        if (!v2.done[k]) return;
        const day = +k + 1, entry = log.filter(l => +l.day === day).pop();
        p.completed[day] = { date: entry ? okDate(entry.date) : null, change: entry ? entry.adjust || "" : "", handsFree: false };
      });
      p.activity = [...new Set(log.map(l => okDate(l.date)).filter(Boolean))].sort();
      p.rounds = (v2.fillers || []).map(f => ({ date: okDate(f.date), day: +f.day || null, mode: "v2", round: 0, secs: +f.secs || 0, count: +f.count || 0, perMin: +(+f.rate || 0).toFixed(1) }));
      Object.keys(v2.scores || {}).forEach(d => { const sc = Object.assign({}, v2.scores[d]); delete sc.fpm; p.scores[d] = sc; });
      const last = log.filter(l => l.adjust).pop();
      p.change = last ? last.adjust : "";
      const pr = v2.profile || {};
      s.profile.name = pr.name || "";
      s.profile.ifThen = pr.cue || "";
      s.profile.topics = String(pr.topics || "").split("\n").map(t => t.trim()).filter(Boolean);
      s.profile.onboarded = !!pr.setup;
      return s;
    },

    currentDay(s) { for (let d = 1; d <= 20; d++) if (!s.progress.completed[d]) return d; return 21; },
    doneToday(s, today) { return Object.values(s.progress.completed).some(c => c && c.date === today); },

    recordRound(s, r) {
      s = clone(s);
      s.progress.rounds.push(r);
      if (!s.progress.activity.includes(r.date)) { s.progress.activity.push(r.date); s.progress.activity.sort(); }
      return s;
    },
    completeDay(s, { day, date, handsFree }) {
      s = clone(s);
      if (!s.progress.completed[day]) {
        s.progress.completed[day] = { date, change: "", handsFree: !!handsFree };
        if (handsFree) s.progress.handsFree += 1;
      }
      return s;
    },
    setChange(s, day, text) {
      s = clone(s);
      if (s.progress.completed[day]) s.progress.completed[day].change = text;
      s.progress.change = text;
      return s;
    },
    recordTinyWin(s, date) { s = clone(s); if (!s.progress.tinyWins.includes(date)) s.progress.tinyWins.push(date); return s; },
    setCoach(s, day, r) { s = clone(s); s.progress.coach[day] = { scores: Object.assign({}, r.scores), reasons: Object.assign({}, r.reasons), evidence: Object.assign({}, r.evidence), well: r.well || "", change: r.change || "" }; return s; },
    setAck(s, date) { s = clone(s); s.progress.ack = date; return s; },
    addRecent(s, topics) { s = clone(s); s.progress.recent = s.progress.recent.concat(topics).slice(-40); return s; },

    /** Records any newly earned milestones. Returns { state, newIds }. */
    award(C, s, today) {
      const p = s.progress;
      const ids = SQ.earnedMilestones(C, { activity: p.activity, completed: p.completed, rounds: p.rounds, handsFree: p.handsFree, tinyWins: p.tinyWins, today });
      const newIds = ids.filter(id => !p.milestones[id]);
      if (!newIds.length) return { state: s, newIds };
      s = clone(s);
      newIds.forEach(id => { s.progress.milestones[id] = today; });
      return { state: s, newIds };
    },

    /** Screen 10: clears progress, keeps profile and settings. */
    resetProgress(s) { s = clone(s); s.progress = blankProgress(); return s; },

    streakOf(C, s, today) {
      return SQ.streak({ activity: s.progress.activity, today, ack: s.progress.ack, freezesPerWeek: C.STREAK.freezes_per_week });
    },

    toCSV(s) {
      const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
      const rows = [["type", "date", "day", "mode", "round", "seconds", "fillers", "fillers_per_min", "change"].join(",")];
      Object.keys(s.progress.completed).sort((a, b) => a - b).forEach(d => { const c = s.progress.completed[d]; rows.push(["day_completed", c.date, d, "", "", "", "", "", c.change].map(q).join(",")); });
      s.progress.rounds.forEach(r => rows.push(["round", r.date, r.day, r.mode, r.round + 1, Math.round(r.secs), r.count, r.perMin, ""].map(q).join(",")));
      return rows.join("\n") + "\n";
    },
  };
})(globalThis);
