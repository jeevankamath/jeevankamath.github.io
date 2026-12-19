/* Confidence web: browser storage. Only reads and writes JSON; all rules live in core/store.js. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const KEY = "speakquest.v1", LEGACY = "speaker-coach-v2";
  let ok = true;
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { ok = false; return null; } };

  SQ.storage = {
    get ok() { return ok; },
    /** Returns { state, migratedFrom } — brings over Speaker Coach v2 data in the same browser the first time. */
    load() {
      const saved = get(KEY);
      if (saved) return { state: SQ.store.migrate(saved), migratedFrom: null };
      const legacy = get(LEGACY);
      if (legacy && legacy.v === 2) return { state: SQ.store.migrate(legacy), migratedFrom: "Speaker Coach" };
      return { state: SQ.store.blank(), migratedFrom: null };
    },
    save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); ok = true; } catch (e) { ok = false; } },
    erase() { try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } },
  };
})(globalThis);
