/* Confidence core: the grammar layer (spec/rules.md "Grammar layer"). Pure: transcript text in, feedback out.
   It finds up to two things you did well (each with your own words) and at most ONE thing to change next time.
   Rules are deliberately few and unambiguous. They flag phrases that confuse listeners outside India, never accent,
   and never "Indian English" that is simply a choice. Nothing is uploaded. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};

  // Each fix: id, a pattern, the label shown, the before/after built from the match, and a one-line why.
  // Order = priority: the first fix found wins, so the most useful one is listed first.
  const FIXES = [
    { id: "myself_intro", re: /\bmyself\s+([a-z]+)\b/i, test: m => !/^(and|i|am|too|also|as|feel|felt|to|in|at|from)$/i.test(m[1]),
      label: "Introduce yourself with \"I'm\"", fix: m => [m[0], `I'm ${m[1]}`], why: "\"Myself Rahul\" sounds unfinished to many listeners. \"I'm Rahul\" is short and sure." },
    { id: "i_am_agree", re: /\b(i\s+am|i'm)\s+(agree|disagree)\b/i, label: "Agree is already a verb",
      fix: m => [m[0], `I ${m[2].toLowerCase()}`], why: "Say \"I agree\", not \"I am agree\"." },
    { id: "can_able", re: /\bcan\s+able\s+to\b/i, label: "Pick \"can\" or \"am able to\"",
      fix: m => [m[0], "can"], why: "\"Can\" and \"able to\" mean the same thing. One is enough." },
    { id: "did_past", re: /\b(did|didn't|did not)\s+(went|came|saw|told|said|gave|took|made|got|ate|wrote|knew|thought|bought|brought|felt|left|met)\b/i,
      label: "After \"did\", use the base verb", fix: m => [m[0], `${m[1]} ${BASE[m[2].toLowerCase()]}`], why: "\"Did\" already shows the past, so the next verb stays simple: \"did go\", not \"did went\"." },
    { id: "does_dont", re: /\b(he|she|it)\s+don't\b/i, label: "He, she or it takes \"doesn't\"",
      fix: m => [m[0], `${m[1]} doesn't`], why: "\"She doesn't\" is what most listeners expect." },
    { id: "more_better", re: /\bmore\s+(better|worse|bigger|smaller|easier|harder|faster)\b/i, label: "Drop the extra \"more\"",
      fix: m => [m[0], m[1]], why: "\"Better\" already means \"more good\"." },
    { id: "could_of", re: /\b(could|should|would)\s+of\b/i, label: "It's \"could have\", not \"could of\"",
      fix: m => [m[0], `${m[1]} have`], why: "It sounds like \"of\" when spoken fast, but the word is \"have\"." },
    { id: "since_years", re: /\bsince\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|many|few)\s+(years?|months?|weeks?|days?)\b/i,
      label: "Use \"for\" with a length of time", fix: m => [m[0], `for ${m[1]} ${m[2]}`], why: "\"Since\" is for a start point (since 2020). \"For\" is for a length (for 2 years)." },
    { id: "redundant", re: /\b(discuss about|revert back|return back|repeat again|cope up with|each and every)\b/i,
      label: "Cut the extra word", fix: m => [m[0], REDUNDANT[m[0].toLowerCase()]], why: "One of the words already carries the meaning, so the phrase gets shorter and cleaner." },
    { id: "time_of_day", re: /\b(today morning|today evening|today night|yesterday night)\b/i, label: "Say \"this morning\" or \"last night\"",
      fix: m => [m[0], TIMES[m[0].toLowerCase()]], why: "It's the form most listeners outside India expect." },
    { id: "repeat_word", re: /\b([a-z]{2,})\s+\1\b/i, test: m => !/^(very|no|bye|so|ha|really)$/i.test(m[1]),
      label: "A word came out twice", fix: m => [m[0], m[1]], why: "A short pause instead of a repeat sounds calmer." },
  ];
  const BASE = { went: "go", came: "come", saw: "see", told: "tell", said: "say", gave: "give", took: "take", made: "make", got: "get", ate: "eat",
    wrote: "write", knew: "know", thought: "think", bought: "buy", brought: "bring", felt: "feel", left: "leave", met: "meet" };
  const REDUNDANT = { "discuss about": "discuss", "revert back": "reply", "return back": "return", "repeat again": "repeat", "cope up with": "cope with", "each and every": "every" };
  const TIMES = { "today morning": "this morning", "today evening": "this evening", "today night": "tonight", "yesterday night": "last night" };

  const LONG_SENTENCE = 35; // words
  const MIN_WORDS = 40;     // below this there is too little to judge, so nothing counts as "perfect"
  const SIGNPOSTS = /\b(first(ly)?|second(ly)?|third(ly)?|finally|to sum up|in short|my point is|the main point)\b/i;
  const EXAMPLE = /\b(for example|for instance|like when|imagine|let me give you an example)\b/i;
  const POINT_FIRST = /^(i think|i believe|i feel|my point|the answer is|yes|no|in my view|in my opinion|honestly)\b/i;

  const words = t => (String(t || "").toLowerCase().match(/[a-z']+/g) || []);
  /** Splits a transcript into sentences. Browser transcripts often have no full stops, so long runs also break at "and so"/"and then". */
  const sentences = t => String(t || "").split(/(?<=[.!?])\s+|\s+(?=and then |and so )/i).map(s => s.trim()).filter(Boolean);
  const clip = (s, n) => { const w = s.split(/\s+/); return w.length <= n ? s : w.slice(0, n).join(" ") + "…"; };

  /** texts: the transcripts of the day's rounds (null entries are skipped).
      Returns { words, well: [{id, label, quote}], fix: {id, label, before, after, why} | null, perfect, enough }. */
  SQ.grammar = function grammar(texts, opts) {
    const fillers = (opts && opts.fillers) || ["um", "uh"];
    const all = (texts || []).filter(t => typeof t === "string" && t.trim());
    const joined = all.join(" ");
    const w = words(joined), n = w.length;
    const out = { words: n, well: [], fix: null, perfect: false, enough: n >= MIN_WORDS };
    if (!n) return out;

    // One thing to change: the first rule that matches, in priority order.
    for (const r of FIXES) {
      const re = new RegExp(r.re.source, "gi");
      let m, hit = null;
      while ((m = re.exec(joined))) { if (!r.test || r.test(m)) { hit = m; break; } }
      if (hit) { const [before, after] = r.fix(hit); out.fix = { id: r.id, label: r.label, before, after, why: r.why }; break; }
    }
    const sents = all.flatMap(sentences);
    const long = sents.find(s => words(s).length > LONG_SENTENCE);
    if (!out.fix && long) {
      out.fix = { id: "long_sentence", label: "Split one long sentence", before: clip(long, 14), after: "Say the first idea. Stop. Then say the next one.", why: "Short sentences are easier to follow and give you a breath." };
    }

    // What you did well: evidence-based, quoted from your own words.
    const fillerN = w.filter(x => fillers.includes(x)).length;
    const sign = sents.find(s => SIGNPOSTS.test(s));
    if (sign) out.well.push({ id: "signposts", label: "You signposted your points", quote: clip(sign, 12) });
    const pf = all.map(t => sentences(t)[0]).find(s => s && POINT_FIRST.test(s));
    if (pf) out.well.push({ id: "point_first", label: "You opened with your point", quote: clip(pf, 12) });
    const ex = sents.find(s => EXAMPLE.test(s));
    if (ex) out.well.push({ id: "example", label: "You gave an example", quote: clip(ex, 12) });
    if (n >= MIN_WORDS && fillerN / n < 0.01) out.well.push({ id: "few_fillers", label: "Hardly any ums or uhs", quote: null });
    const short = sents.filter(s => { const k = words(s).length; return k >= 4 && k <= 18; });
    if (sents.length >= 3 && short.length / sents.length >= 0.6) out.well.push({ id: "short_sentences", label: "Short, clear sentences", quote: clip(short[0], 12) });
    if (n >= MIN_WORDS && new Set(w).size / n >= 0.55) out.well.push({ id: "varied_words", label: "A good range of words", quote: null });
    out.well = out.well.slice(0, 2);
    if (!out.well.length && n >= 15) out.well.push({ id: "showed_up", label: "You kept talking to the end", quote: null });

    out.perfect = out.enough && !out.fix;
    return out;
  };
  SQ.grammar.MIN_WORDS = MIN_WORDS;
  SQ.grammar.RULES = FIXES.map(f => f.id).concat("long_sentence");
})(globalThis);
