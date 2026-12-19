/* Confidence core: streak and freezes (spec/rules.md section 4). Pure. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};

  SQ.streak = function streak({ activity, today, ack, freezesPerWeek = 2 }) {
    const D = SQ.dates;
    const active = new Set(activity || []);
    const dates = [...active].filter(D.valid).sort();
    const out = { current: 0, best: 0, freezesLeft: freezesPerWeek, frozen: [], broken: [], missed: [], activeToday: active.has(today) };
    if (!dates.length || dates[0] > today) return out;
    const usedByWeek = {};
    for (let d = dates[0]; d <= today; d = D.add(d, 1)) {
      if (active.has(d)) { out.current += 1; out.best = Math.max(out.best, out.current); continue; }
      if (d === today) continue;
      const w = D.weekOf(d);
      if ((usedByWeek[w] || 0) < freezesPerWeek) { usedByWeek[w] = (usedByWeek[w] || 0) + 1; out.frozen.push(d); }
      else { out.current = 0; out.broken.push(d); }
    }
    out.freezesLeft = freezesPerWeek - (usedByWeek[D.weekOf(today)] || 0);
    const after = d => !ack || d > ack;
    out.missed = out.frozen.map(date => ({ date, kind: "frozen" })).concat(out.broken.map(date => ({ date, kind: "broken" })))
      .filter(m => after(m.date)).sort((a, b) => a.date < b.date ? -1 : 1);
    return out;
  };
})(globalThis);
