/* Female English voices ranked best first, from the pinned recommended-voices list (vendor/README.md). Pure, so it is tested. */
(function (G) {
  "use strict";
  const SQ = (G.SQ = G.SQ || {});
  // Apple adds the downloaded quality to the name: "Ava (Premium)", "Zoe (Enhanced)".
  const appleTier = n => /\(Premium\)/i.test(n) ? 3 : /\(Enhanced\)/i.test(n) ? 2 : 0;
  const base = n => n.replace(/\s*\((Premium|Enhanced)\)\s*$/i, "");
  /** voices: [{name, lang}]; list: SQ_VOICE_LIST. Returns the recommended female English voices, best quality first. */
  function rankVoices(voices, list) {
    const en = voices.filter(v => /^en/i.test(v.lang || ""));
    if (!list) return en.filter(v => /female/i.test(v.name));
    const out = [];
    en.forEach(v => {
      if (list.exclude.includes(v.name) || list.exclude.includes(base(v.name))) return;
      const i = list.female.findIndex(e => e.name === v.name || e.alt.includes(v.name) || (e.apple && e.name === base(v.name)));
      if (i < 0) return;
      const e = list.female[i], tier = appleTier(v.name);
      out.push({ v, score: e.apple ? (tier || 1) : e.q, i });
    });
    if (!out.length) return en.filter(v => /female/i.test(v.name) && !list.exclude.includes(v.name));
    return out.sort((a, b) => b.score - a.score || a.i - b.i).map(x => x.v);
  }
  SQ.rankVoices = rankVoices;
})(globalThis);
