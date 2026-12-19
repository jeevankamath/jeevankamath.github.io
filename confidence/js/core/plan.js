/* Confidence core: the plan for a course day (spec/rules.md section 2). Pure. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};

  SQ.plan = function plan(C, day) {
    if (!(day >= 1 && day <= C.DAYS.length)) throw new Error("No such course day: " + day);
    const d = C.DAYS[day - 1];
    const phase = Math.floor((day - 1) / 5);
    const benchmark = C.BENCHMARK.days.includes(day);
    const L = benchmark ? C.BENCHMARK : C.LADDER[phase];
    const think = L.prep, speak = L.speak;
    const rounds = Math.max(3, Math.min(4, Math.floor(C.SCRIPT.practice_budget / (think + speak))));
    const roundTypes = Array.from({ length: rounds }, (_, r) => benchmark ? (r === rounds - 1 ? "explain" : "everyday") : d.topic);
    return {
      day, phase, benchmark, think, speak, rounds, roundTypes,
      card: d, phaseInfo: C.PHASES[phase],
      twister: C.TWISTERS[(day - 1) % C.TWISTERS.length],
    };
  };
})(globalThis);
