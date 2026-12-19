/* Confidence core: filler count from a transcript, after a round (spec/rules.md section 5). Pure. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};

  SQ.countFillers = function (text, secs) {
    let t = " " + String(text || "").toLowerCase().replace(/[^a-z'\s]/g, " ").replace(/\s+/g, " ") + " ";
    let count = 0;
    t = t.replace(/ you know(?= )/g, () => { count++; return " "; });
    for (const w of t.split(" ")) {
      if (/^(u+m+|u+h+m*|like|so)$/.test(w)) count++;
    }
    const perMin = secs > 0 ? Math.round((count / (secs / 60)) * 10) / 10 : 0;
    return { count, perMin };
  };
})(globalThis);
