/* Confidence core: which celebration to show (spec/rules.md "Celebrations"). Pure.
   Celebrations stay rare and varied so they keep their power: at most one per session, the biggest that applies. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const STREAK_STEPS = [3, 5, 7, 10, 14, 20, 30, 50, 100]; // research brief 19 Dec 2026: medium moments at these days
  // Biggest first. size: how loud the moment is (confetti amount, sound, haptic strength).
  const KINDS = {
    course: { size: 3 }, level: { size: 3 }, streak: { size: 2 }, grammar: { size: 2 }, best: { size: 1 }, day: { size: 1 },
  };

  /** f: { mode: "day"|"tiny"|"habit", completedDay: number|null, streakBefore, streakAfter, grammarPerfect, best: {secs?, fpm?}|null }
      Returns { kind, size, level?, streak?, detail? } or null. */
  SQ.celebration = function celebration(f) {
    const out = (kind, extra) => Object.assign({ kind, size: KINDS[kind].size }, extra || {});
    const d = f.completedDay;
    if (d === 20) return out("course");
    if (d && d % 5 === 0) return out("level", { level: d / 5 });
    const step = STREAK_STEPS.filter(s => f.streakAfter >= s && f.streakBefore < s).pop();
    if (step) return out("streak", { streak: step });
    if (f.grammarPerfect) return out("grammar");
    if (f.best && (f.best.secs || f.best.fpm != null)) return out("best", { detail: f.best });
    if (d || f.mode === "tiny") return out("day");
    return null;
  };

  /** Personal best this session against every earlier round: longest round spoken, or lowest fillers a minute (30 s or more, with a transcript). */
  SQ.personalBest = function personalBest(earlier, now) {
    const prev = earlier || [], cur = now || [];
    if (!prev.length || !cur.length) return null; // a first round is not a "best" yet
    const out = {};
    const longest = Math.max(0, ...prev.map(r => r.secs || 0)), mine = Math.max(0, ...cur.map(r => r.secs || 0));
    if (mine >= longest + 5) out.secs = mine - longest;
    const rate = rs => rs.filter(r => r.secs >= 30 && typeof r.perMin === "number").map(r => r.perMin);
    const pr = rate(prev), cr = rate(cur);
    if (pr.length && cr.length && Math.min(...cr) < Math.min(...pr)) out.fpm = Math.min(...cr);
    return Object.keys(out).length ? out : null;
  };
  SQ.celebration.STREAK_STEPS = STREAK_STEPS;
})(globalThis);
