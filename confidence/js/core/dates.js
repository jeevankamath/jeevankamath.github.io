/* Confidence core: dates. Pure. Dates are local calendar days written YYYY-MM-DD.
   Arithmetic runs on UTC midnights of those dates, so DST and time zones can't skip or double a day. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const DAY = 86400000;
  const pad = n => String(n).padStart(2, "0");
  const toUTC = key => { const [y, m, d] = key.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const fromUTC = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

  SQ.dates = {
    /** Local calendar date of a JS Date. */
    keyOf: d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    add: (key, n) => fromUTC(toUTC(key) + n * DAY),
    diff: (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY), // days from a to b
    /** Monday of the week containing key. */
    weekOf: key => { const ms = toUTC(key); const dow = (new Date(ms).getUTCDay() + 6) % 7; return fromUTC(ms - dow * DAY); },
    valid: key => typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key) && fromUTC(toUTC(key)) === key,
  };

  /** Injected clock. Never call new Date() for "now" anywhere else. Tests replace SQ.clock.now. */
  SQ.clock = SQ.clock || { now: () => new Date() };
  SQ.today = () => SQ.dates.keyOf(SQ.clock.now());
})(globalThis);
