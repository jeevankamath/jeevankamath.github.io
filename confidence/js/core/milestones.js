/* Confidence core: milestones (spec/rules.md section 6). Pure and idempotent. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const phaseDone = (completed, p) => [1, 2, 3, 4, 5].every(k => completed[p * 5 + k] != null);

  const RULES = {
    first_take: f => f.rounds.length > 0,
    streak_3: f => f.best >= 3,
    streak_7: f => f.best >= 7,
    level_voice: f => phaseDone(f.completed, 0),
    level_presence: f => phaseDone(f.completed, 1),
    level_structure: f => phaseDone(f.completed, 2),
    level_clarity: f => phaseDone(f.completed, 3),
    final_take: f => f.completed[20] != null,
    um_slayer: f => f.rounds.some(r => r.secs >= 30 && typeof r.perMin === "number" && r.perMin < 2), // perMin is null when no transcript
    hands_free: f => f.handsFree > 0,
    comeback: f => {
      const s = [...new Set(f.activity)].sort();
      return s.some((d, i) => i > 0 && !s.includes(SQ.dates.add(d, -1)));
    },
    tiny_win: f => f.tinyWins.length > 0,
  };

  /** All milestone ids earned by these facts, in MILESTONES order. */
  SQ.earnedMilestones = function (C, facts) {
    const f = Object.assign({ activity: [], completed: {}, rounds: [], handsFree: 0, tinyWins: [] }, facts);
    f.best = SQ.streak({ activity: f.activity, today: f.today, ack: null, freezesPerWeek: C.STREAK.freezes_per_week }).best;
    return C.MILESTONES.map(m => m.id).filter(id => {
      if (!RULES[id]) throw new Error("No rule for milestone " + id);
      return RULES[id](f);
    });
  };

  /** At most one milestone to celebrate on screen 04: first new surprise one, else first new one. */
  SQ.pickSurprise = function (C, newIds) {
    const order = C.MILESTONES.filter(m => newIds.includes(m.id));
    const s = order.find(m => m.surprise) || order[0];
    return s ? s.id : null;
  };
})(globalThis);
