/* Confidence core: drawing topics. Pure given a seed. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};

  /** Small seeded random generator (mulberry32), so a draw can be repeated in tests. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /**
   * Draw a main topic and one spare (for "swap") per round.
   * types: topic type per round. recent: topics to avoid if possible. extra: user's own topics, mixed into "everyday".
   * Returns [[topic, spare], ...]. Never repeats a topic within one session.
   */
  SQ.drawTopics = function (C, types, seed, recent, extra) {
    const rand = rng(seed);
    const used = new Set();
    const avoid = new Set(recent || []);
    const pick = type => {
      let pool = (C.TOPICS[type] || C.TOPICS.everyday).slice();
      if (type === "everyday" && extra && extra.length) pool = pool.concat(extra);
      let fresh = pool.filter(t => !used.has(t) && !avoid.has(t));
      if (!fresh.length) fresh = pool.filter(t => !used.has(t));
      if (!fresh.length) fresh = pool;
      const t = fresh[Math.floor(rand() * fresh.length)];
      used.add(t);
      return t;
    };
    return types.map(type => [pick(type), pick(type)]);
  };
  SQ.rng = rng;
})(globalThis);
