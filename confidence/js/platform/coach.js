/* Confidence web: the coach's score from the browser's own on-device AI model (Chrome's built-in Prompt API).
   Nothing is uploaded: the model runs inside the browser. Where the browser has no model, the coach says so
   instead of guessing (spec/rules.md "Scores"). */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const LM = () => G.LanguageModel;
  const OPTS = { expectedInputs: [{ type: "text", languages: ["en"] }], expectedOutputs: [{ type: "text", languages: ["en"] }] };

  SQ.coach = {
    /** "ready", "download" (the browser can fetch its model once, then it works offline) or "unavailable". */
    async status() {
      if (!LM() || !LM().availability) return "unavailable";
      try {
        const a = await LM().availability(OPTS);
        return a === "available" ? "ready" : a === "downloadable" || a === "downloading" ? "download" : "unavailable";
      } catch (e) { return "unavailable"; }
    },
    /** Scores the day. onProgress(0..1) reports a first-time model download. heard: the transcripts, to check every quote.
        Resolves to a parsed coach result, or null. */
    async score(C, prompt, onProgress, heard) {
      if (!LM() || !prompt) return null;
      let session = null;
      try {
        session = await LM().create(Object.assign({
          monitor(m) { m.addEventListener("downloadprogress", e => onProgress && onProgress(e.loaded)); },
        }, OPTS));
        const out = await session.prompt(prompt, { responseConstraint: SQ.coachSchema(C) });
        return SQ.parseCoach(C, out, heard);
      } catch (e) {
        console.warn("Coach score failed", e);
        return null;
      } finally { if (session && session.destroy) session.destroy(); }
    },
  };
})(globalThis);
