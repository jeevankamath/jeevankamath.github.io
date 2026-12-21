/* Confidence web: small UI helpers shared by every screen. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const P = {
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    journey: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"/>',
    progress: '<path d="M3 20h18M6 16v-5M11 16V8M16 16v-3M21 16V5"/>',
    options: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    flame: '<path d="M12 22c4 0 7-2.7 7-7 0-4-3-6.5-4-10-2 2-2.5 4-2.5 5.5C11 9 10 7.5 10 5.5 7 8 5 11 5 15c0 4.3 3 7 7 7Z"/>',
    snow: '<path d="M12 2v20M4.9 7l14.2 10M4.9 17 19.1 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    play: '<path d="M7 4.5v15l12-7.5-12-7.5Z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    next: '<path d="M5 5l9 7-9 7V5ZM19 5v14"/>',
    repeat: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    swap: '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    stand: '<rect x="3" y="5" width="18" height="11" rx="2"/><path d="M12 16v4M8 20h8"/>',
    // v0.4 redesign
    wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
    book: '<path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2ZM12 6v14"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    sunrise: '<path d="M3 18h18M6 18a6 6 0 0 1 12 0M12 4v4M5 9l1.5 1.5M19 9l-1.5 1.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4H9z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    chart: '<path d="M4 19 9 13l4 3 7-9"/>',
  };

  SQ.ui = {
    $: (sel, root) => (root || document).querySelector(sel),
    $$: (sel, root) => [...(root || document).querySelectorAll(sel)],
    esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c])),
    icon: (n, label) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${P[n] || ""}</svg>`,
    phaseVars: p => `--ph:${p.c};--ph-ink:${p.ink}`,
    mmss: ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; },
    greeting: () => { const h = SQ.clock.now().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; },
    /** "Sun 13 Dec" from a YYYY-MM-DD key, without time-zone drift. */
    day: key => { if (!SQ.dates.valid(key)) return key || ""; const [y, m, d] = key.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }); },
    plural: (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`,
    /** "How your coach scores": the plain-words explainer from COACH.explain, folded so it never crowds the scores. */
    coachExplain: (C, open) => `<details class="explain"${open ? " open" : ""}><summary>How your coach scores</summary>${[
      ["What counts", "Fluency starts on day 5. We divide counted fillers by total minutes in rounds with enough transcribed speech. Under 2 per minute scores 5, under 3 scores 4, under 6 scores 3, under 8 scores 2, and higher rates score 1."],
      ["Lesson by lesson", "With an on-device model, main point starts on day 11, structure on day 12 and clarity on day 16. Each score needs a quote from your speech and a reason. Check pace, pauses and voice in your recording."],
      C.COACH.explain[2], C.COACH.explain.at(-1)
    ].map(([h, p]) => `<p><b>${SQ.ui.esc(h)}.</b> ${SQ.ui.esc(p)}</p>`).join("")}</details>`,

    toast(text, ms) {
      SQ.ui.$$(".toast").forEach(t => t.remove());
      const t = document.createElement("div");
      t.className = "toast"; t.setAttribute("role", "status"); t.textContent = text;
      document.body.appendChild(t);
      setTimeout(() => t.remove(), ms || 2600);
    },

    /** Bottom sheet. html is trusted markup built by the caller with esc(). onMount(root) binds its controls. */
    sheet(html, onMount, label) {
      SQ.ui.closeSheet();
      const s = document.createElement("div");
      s.className = "scrim"; s.id = "scrim";
      s.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${SQ.ui.esc(label || "Details")}"><div class="grab"></div>${html}</div>`;
      s.addEventListener("click", e => { if (e.target === s || e.target.closest("[data-close]")) SQ.ui.closeSheet(); });
      document.body.appendChild(s);
      const first = s.querySelector("input, button:not([data-close]), textarea");
      if (first) first.focus();
      if (onMount) onMount(s.querySelector(".sheet"));
    },
    closeSheet() {
      const s = document.getElementById("scrim");
      if (!s) return;
      for (const v of s.querySelectorAll('video[src^="blob:"]')) URL.revokeObjectURL(v.src);
      s.remove();
    },

    /** Downloads are blocked inside some frames (e.g. claude.ai pages); callers also offer Copy. */
    download(name, text, type) {
      try {
        const url = URL.createObjectURL(new Blob([text], { type: type || "text/plain" }));
        const a = document.createElement("a"); a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      } catch (e) { SQ.ui.toast("This page can't download files here. Use Copy instead."); }
    },
    async copy(text) {
      try { await navigator.clipboard.writeText(text); SQ.ui.toast("Copied"); }
      catch (e) { SQ.ui.toast("Copy was blocked. Select the text and copy it by hand."); }
    },
  };
})(globalThis);
