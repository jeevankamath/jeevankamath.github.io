/* Confidence web: boot, routing and event wiring. Routes are plain #names: today, journey, progress, options. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const U = SQ.ui;
  const TABS = [["today", "Today", "today"], ["journey", "Journey", "journey"], ["progress", "Progress", "progress"], ["options", "Settings", "options"]];

  const loaded = SQ.storage.load();
  let developer = false;
  try { developer = sessionStorage.getItem("confidence.test") === "on"; } catch {}
  SQ.app = {
    get developer() { return developer; },
    set developer(on) {
      developer = on;
      try { sessionStorage.setItem("confidence.test", on ? "on" : "off"); } catch {}
    },
    C: G.SQ_CONTENT,
    state: loaded.state,
    commit(next) { this.state = next; SQ.storage.save(next); },
    route() { const h = location.hash.slice(1); return TABS.some(t => t[0] === h) ? h : "today"; },
    go(r) { if (location.hash.slice(1) !== r) location.hash = r; else this.render(); },
    render() {
      if (SQ.session.active) return;
      const clip = /^#clip-(\d+)$/.exec(location.hash);
      if (clip) history.replaceState(null, "", location.pathname + location.search);
      const main = U.$("#main"), r = this.route();
      const onboarding = !this.state.profile.onboarded;
      try {
        main.innerHTML = onboarding ? SQ.screens.onboarding() : SQ.screens[r]();
      } catch (e) {
        main.innerHTML = `<div class="card stack"><h2>Something went wrong</h2><p>${U.esc(e.message)}</p><p class="small mute">Your data is safe. Try reloading, or download a backup from Settings.</p></div>`;
        console.error(e);
      }
      if (developer && r === "today" && !onboarding) main.insertAdjacentHTML("afterbegin",
        '<button class="btn wide" data-act="go" data-to="journey">Developer mode · Test any day · Progress off</button>');
      if (clip) SQ.actions.intro({ dataset: { day: clip[1], shared: true } });
      U.$("#tabs").hidden = onboarding;
      U.$("#tabs").innerHTML = TABS.map(([id, label, ic]) => `<a href="#${id}" ${id === r ? 'aria-current="page"' : ""}>${U.icon(ic)}<span>${label}</span></a>`).join("");
      document.title = onboarding ? "Confidence" : `${TABS.find(t => t[0] === r)[1]} · Confidence`;
    },
  };

  // One delegated handler for every data-act button, and data-act-change / data-set / data-prof inputs.
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-act]");
    if (!el || !SQ.actions[el.dataset.act]) return;
    if (el.closest("#scrim") && el.hasAttribute("data-close")) U.closeSheet();
    SQ.actions[el.dataset.act](el, e);
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.dataset.actChange) SQ.actions[el.dataset.actChange](el, e);
    else if (el.dataset.set) SQ.actions["set-toggle"](el, e);
    else if (el.dataset.prof) SQ.actions["set-prof"](el, e);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") U.closeSheet();
    if (e.key === " " && SQ.session.active && !e.target.closest("button, input, textarea")) { e.preventDefault(); U.$("#session").click(); }
  });
  G.addEventListener("hashchange", () => SQ.app.render());

  const code = new URLSearchParams(location.search).get("code");
  let pending = false;
  try { pending = !!localStorage.getItem("confidence-cloud-verifier"); } catch {}
  if (code && pending && SQ.cloud.configured) {
    history.replaceState(null, "",location.pathname);
    U.$("#main").textContent = "Checking your sign-in link…";
    SQ.completeLogin(code);
  } else {
    SQ.app.render();
    if (code) {
      history.replaceState(null, "", location.pathname);
      U.toast("Open the link in the same browser where you requested it.",6000);
    }
  }
  if (loaded.migratedFrom) { SQ.app.commit(SQ.app.state); U.toast(`Brought over your ${loaded.migratedFrom} progress`, 3500); }
})(globalThis);
