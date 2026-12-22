/* Confidence web: screens 01 Today, 02 Journey, 05 Progress, 06 Missed, 07 Settings, 12 Course complete, onboarding, and sheets.
   Screens read SQ.app.state and return markup; actions are registered in SQ.actions and dispatched by app.js. */
(function (G) {
  const SQ = G.SQ = G.SQ || {};
  const U = SQ.ui, { esc, icon } = U, St = SQ.store;
  const A = SQ.actions = SQ.actions || {};
  const app = () => SQ.app, C = () => SQ.app.C, S = () => SQ.app.state;

  /** Average fillers per minute for a course day, from counted rounds only. */
  function dayFpm(st, d) {
    const r = st.progress.rounds.filter(x => x.mode === "day" && +x.day === +d && typeof x.perMin === "number");
    return SQ.fillerRate(r);
  }

  function streakPills(k) {
    return `<div class="row"><span class="pill" aria-label="${k.current}-day streak">${icon("flame")}<span class="streak">${k.current}</span> day${k.current === 1 ? "" : "s"}</span>
      <span class="pill freeze" aria-label="${k.freezesLeft} freezes left this week">${icon("snow")}${k.freezesLeft} left</span></div>`;
  }

  // ---------- v0.5: the streak is the hero ----------
  const STEPS = () => SQ.celebration.STREAK_STEPS;
  function streakHero(k, st) {
    const today = SQ.today(), D = SQ.dates, mon = D.weekOf(today), act = new Set(st.progress.activity), frozen = new Set(k.frozen);
    const days = Array.from({ length: 7 }, (_, i) => D.add(mon, i));
    const next = STEPS().find(n => n > k.current) || k.current + 10, left = next - k.current;
    return `<section class="streak-hero" aria-label="${k.current}-day streak, ${k.freezesLeft} freezes left this week">
      <div class="sh-top"><div class="sh-flame ${k.activeToday ? "lit" : ""}">${icon("flame")}<b>${k.current}</b></div>
        <div class="sh-txt"><p class="sh-big">${k.current === 0 ? "Start your streak" : `${U.plural(k.current, "day")} in a row`}</p>
          <p class="small">${k.activeToday ? "Today is done. Your streak is safe." : k.current ? "Practise today to keep it going." : "One session today makes it 1."}</p></div>
        ${SQ.spark("sh-spark" + (k.activeToday ? " happy" : ""), "Spark")}</div>
      <ol class="week" aria-hidden="true">${days.map(d => `<li class="${act.has(d) ? "done" : frozen.has(d) ? "ice" : ""} ${d === today ? "now" : ""}"><span>${"MTWTFSS"[days.indexOf(d)]}</span><i>${act.has(d) ? icon("flame") : frozen.has(d) ? icon("snow") : ""}</i></li>`).join("")}</ol>
      <div class="sh-foot"><span class="chip">${icon("check")}${U.plural(Object.keys(st.progress.completed).length, "day")} practised</span><span class="chip ice">${icon("snow")}${U.plural(k.freezesLeft, "freeze")} left</span><span class="chip">${icon("trophy")}${left} to your ${next}-day badge</span></div>
    </section>`;
  }
  /** Today's intro clip (C.VIDEOS, curated per day). Nothing loads from YouTube until it is tapped (privacy). */
  function introCard(c, day) {
    const v = (c.VIDEOS || []).find(x => x.day === day);
    if (!v) return "";
    return `<button class="intro" data-act="intro" data-day="${day}" aria-label="Watch today's intro: ${esc(v.title)}">
      <span class="thumb-yt" style="background:#1B1736"><span class="play">${icon("play")}</span></span>
      <span class="intro-txt"><span class="label">Today's intro · ${v.end ? U.mmss((v.end - (v.start || 0)) * 1000) : "short clip"}</span><b>${esc(v.speaker || v.author)}</b><span class="small mute">${esc(v.watch || "")}</span></span></button>`;
  }
  A.intro = el => {
    const c = C(), v = (c.VIDEOS || []).find(x => x.day === +el.dataset.day); if (!v) return;
    const test = app().developer && !el.dataset.shared;
    const canStart = S().profile.onboarded && (test || (v.day === St.currentDay(S()) && !St.doneToday(S(), SQ.today())));
    const q = `rel=0&modestbranding=1&playsinline=1&autoplay=${el.dataset.shared ? 0 : 1}${v.start ? `&start=${v.start}` : ""}${v.end ? `&end=${v.end}` : ""}`;
    U.sheet(`<div class="stack"><p class="label">Day ${+el.dataset.day} · Today's intro</p><h2>${esc(v.speaker || v.author)}</h2>
      <div class="yt"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}?${q}" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      ${v.watch ? `<div class="targetbox">${icon("target")}<span>${esc(v.watch)}</span></div>` : ""}
      <div class="small"><b>${esc(v.title)}</b><br>YouTube · ${esc(v.author)}
        ${v.end ? `<br>Selected excerpt · ${U.mmss((v.start || 0) * 1000)}–${U.mmss(v.end * 1000)}` : ""}
        <br><a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}${v.start ? `&amp;t=${v.start}s` : ""}" target="_blank" rel="noopener noreferrer">Watch original on YouTube ↗</a>
      </div>
      <button class="btn wide" data-act="share-link" data-clip="${v.day}">Share this clip</button>
      ${canStart ? `<button class="btn primary" data-close data-act="start" data-mode="day" data-test="${test ? v.day : ""}">${test ? "Test" : "Start"} day ${v.day}</button>` : ""}
      <button class="btn wide" data-close>Close</button></div>`, null, "Today's intro");
  };

  function signInCard(compact) {
    const cfg = G.SQ_CONFIG || {};
    return `<div class="${compact ? "card" : ""} stack signin" id="signin">
      ${compact ? "" : `<div class="si-art">${SQ.voiceBars("live")}</div>`}
      <h${compact ? 3 : 1} class="${compact ? "" : "big"}">Save your progress</h${compact ? 3 : 1}>
      <p class="sub">Sign in with your email so a new phone doesn't mean starting again. We store your progress. Your practice videos are stored only if you switch that on.</p>
      <label class="f">Email<input id="si-email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" value="${esc(SQ.cloud.email || "")}"></label>
      <label><input type="checkbox" id="si-consent"> I am 18 or older and agree to store my practice history, profile, scores and feedback with Supabase. Videos are optional.</label>
      <button class="btn primary" data-act="si-send">Email me a sign-in link</button>
      <p class="small" id="si-message" role="status">Email access is currently limited to the project team. Everyone can practise without an account.</p>
      <button class="btn wide" data-act="si-skip">Skip for now, keep it on this phone</button>
      <p class="small mute">${icon("lock")} Private by default. You can delete everything in Settings at any time.${cfg.cloud && cfg.cloud.url ? "" : " (Cloud sign-in switches on once the server is set up.)"}</p>
    </div>`;
  }
  let siEmail = "";
  A["si-send"] = async el => {
    const e = U.$("#si-email"); siEmail = e ? e.value.trim() : "";
    if (!/^\S+@\S+\.\S+$/.test(siEmail)) return U.toast("That email doesn't look right.");
    if (!SQ.cloud.configured) return U.toast("Sign-in isn't switched on yet. Your progress stays on this phone.", 3500);
    if (!U.$("#si-consent").checked) return U.toast("Check the consent box or continue without signing in.");
    const message = U.$("#si-message");
    el.disabled = true;
    try {
      await SQ.cloud.sendCode(siEmail);
      message.textContent = "Open the latest email link in this browser. You can keep practising here.";
    } catch (err) { message.textContent = err.message + " You can still practise on this device."; }
    finally { el.disabled = false; }
  };
  SQ.completeLogin = async code => {
    try {
      await SQ.cloud.exchange(code);
      const remote = await SQ.cloud.restoreProgress();
      let s = structuredClone(S());
      if (remote) {
        if (!remote.progress || !remote.schema) throw new Error("Invalid backup. No changes saved.");
        if (s.progress.activity.length && !confirm("Restore the cloud backup in place of this browser’s progress? Cancel to sign out and keep both copies unchanged.")) {
          await SQ.cloud.signOut(); return;
        }
        s = St.migrate(remote);
      } else if (s.progress.activity.length && !confirm("Back up this browser’s existing practice history to " + SQ.cloud.email + "?")) {
        await SQ.cloud.signOut(); return;
      }
      s.settings.cloudVideos = false;
      s.profile.signIn = "done"; s.profile.onboarded = true;
      if (!remote) await SQ.cloud.backupProgress(s);
      app().commit(s); app().go("today");
      U.toast(remote ? "Progress restored" : "Signed in and backed up");
    } catch (err) {
      await SQ.cloud.signOut(); U.toast(err.message,6000);
    } finally { app().render(); }
  };
  A["ob-login"] = () => { obStep = 4; app().render(); G.scrollTo(0,0); };
  A["si-skip"] = () => {
    if (obStep === 4) { obStep = 0; app().render(); return; }
    const s = JSON.parse(JSON.stringify(S())); s.profile.signIn = "skipped"; app().commit(s); afterSignIn(); };
  function afterSignIn() { if (obStep === 3) { obStep = 0; finishOnboarding(); } else app().render(); }

  // ---------- Onboarding (v0.4): three short screens: the promise, a morning, your plan ----------
  SQ.screens = {};
  let obStep = 0, obTime = "07:00";
  const OB_TIMES = [["sunrise", "Morning, before the day starts", "07:00"], ["sun", "Lunch break", "12:30"], ["moon", "Evening, to wind down", "19:00"]];
  const dots = n => `<div class="dots" aria-hidden="true">${[0, 1, 2].map(i => `<i class="${i === n ? "on" : ""}"></i>`).join("")}</div>`;
  SQ.screens.onboarding = function () {
    const c = C(), p = S().profile, ph = c.PHASES;
    const vars = U.phaseVars(ph[0]);
    if (obStep === 4) return `<div class="ob" style="${vars}">${signInCard(false).replace("Skip for now, keep it on this phone","Back to welcome")}</div>`;
    if (obStep === 3) return `<div class="ob" style="${vars}">${signInCard(false).replace("Skip for now, keep it on this phone", "Skip and start day 1")}${dots(3)}</div>`;
    if (obStep === 0) {
      return `<div class="ob" style="${vars}">
        <div class="ob-hero" aria-hidden="true">${SQ.voiceBars("live big")}</div>
        <div class="grow"></div>
        <h1 class="big">Speak clearly in 20 mornings.</h1>
        <p class="sub" style="margin-top:14px">Fifteen calm minutes a day. Practise speaking with less fear and fewer fillers. Compare your first and last recordings.</p>
        ${dots(0)}
        <button class="btn primary" data-act="ob-next">Show me how it works</button>
        ${SQ.cloud.configured && !SQ.cloud.signedIn ? '<button class="link" data-act="ob-login">Sign in to restore progress</button>' : ""}
        <div class="row" style="justify-content:center;margin-top:6px"><label class="link" for="imp-file" style="cursor:pointer">I have a backup to import</label><input id="imp-file" class="sr" type="file" accept=".json,application/json" data-act-change="import"></div>
      </div>`;
    }
    if (obStep === 1) {
      const rows = [["wind", "Warm up your voice", "Breathe, hum, loosen up", 0], ["book", "Learn one idea", "A short tip with an example", 1], ["video", "Speak: 3 short rounds", "Think first, then speak on a familiar topic", 2], ["chart", "See how you did", "Watch back, read your coach's scores", 3]];
      return `<div class="ob" style="${vars}">
        <h1 class="big">Here's a morning</h1>
        <p class="sub" style="margin:8px 0 28px">Your phone talks you through it. You just follow along.</p>
        ${rows.map(([ic, t, d, i]) => `<div class="rowcard"><span class="ic" style="background:color-mix(in srgb, ${ph[i].c} 14%, #fff);color:${ph[i].ink}">${icon(ic)}</span>
          <span><b>${t}</b><span class="small mute">${d}</span></span><span class="mins">${c.SESSION[i].min} min</span></div>`).join("")}
        <div class="grow"></div>
        <p class="note" style="margin-top:24px">${icon("lock")}Video backup is off by default. Your browser may process speech online. You can turn listening off in Settings.</p>
        ${dots(1)}
        <button class="btn primary" data-act="ob-next">Next</button>
      </div>`;
    }
    return `<div class="ob" style="${vars}">
      <h1 class="big">Your plan</h1>
      <p class="sub" style="margin:8px 0 32px">Two quick things, and you're ready for day 1.</p>
      <label for="ob-name"><b>What should your coach call you?</b></label>
      <input id="ob-name" class="namebox" autocomplete="given-name" placeholder="Your first name" value="${esc(p.name)}">
      <p style="margin-top:32px"><b>When will you practise?</b></p>
      <p class="small mute" style="margin:4px 0 12px">Same time each day makes it stick.</p>
      <div role="group" aria-label="Practice time">${OB_TIMES.map(([ic, t, v]) => `<button class="timeopt" data-act="ob-time" data-v="${v}" aria-pressed="${obTime === v}">${icon(ic)}<span>${t}</span><em>${v}</em></button>`).join("")}</div>
      <p class="small mute" style="margin-top:14px">You can change this any time in Settings.</p>
      <div class="grow"></div>
      ${dots(2)}
      <button class="btn primary" data-act="ob-done">${SQ.cloud.configured && (G.SQ_CONFIG || {}).askSignIn !== "after_day_1" && !SQ.cloud.signedIn && !p.signIn ? "Next" : "Start day 1"}</button>
    </div>`;
  };
  A["ob-next"] = () => { obStep = Math.min(2, obStep + 1); app().render(); G.scrollTo(0, 0); };
  A["ob-time"] = el => { const n = U.$("#ob-name"); const name = n ? n.value : ""; obTime = el.dataset.v; app().render(); const m = U.$("#ob-name"); if (m) m.value = name; };
  A["ob-done"] = () => {
    const s = JSON.parse(JSON.stringify(S()));
    s.profile.name = U.$("#ob-name").value.trim();
    s.profile.reminder = obTime || "08:00";
    app().commit(s);
    // v0.5: offer sign-in at install (always skippable), unless config says to wait for the first win.
    if (SQ.cloud.configured && (G.SQ_CONFIG || {}).askSignIn !== "after_day_1" && !SQ.cloud.signedIn && !s.profile.signIn) { obStep = 3; app().render(); G.scrollTo(0, 0); return; }
    obStep = 0; finishOnboarding();
  };
  function finishOnboarding() {
    const s = JSON.parse(JSON.stringify(S()));
    s.profile.onboarded = true;
    app().commit(s); app().go("today");
    SQ.session.start("day"); // the button says "Start day 1", so start it
  }

  // ---------- 06 Missed a day ----------
  SQ.screens.missed = function (k, day) {
    const broken = k.missed.some(m => m.kind === "broken");
    const n = k.missed.length;
    return `<div class="stack" style="${U.phaseVars(C().PHASES[Math.min(day, 20) <= 20 ? Math.floor((Math.min(day, 20) - 1) / 5) : 3])}">
      <h1>${broken ? "Welcome back" : "A freeze covered you"}</h1>
      <div class="card tint stack">
        <p class="body">You missed ${U.plural(n, "day")}. ${broken
          ? `Your streak has restarted, and that's fine: missing a day or two doesn't undo a habit. Your best streak is <b>${k.best}</b>, and every finished day still counts.`
          : `${n === 1 ? "A streak freeze was" : "Streak freezes were"} used automatically, so your <b>${k.current}-day streak is safe</b>. You have ${U.plural(k.freezesLeft, "freeze")} left this week; they refill every Monday.`}</p>
        <p class="small mute">${k.missed.map(m => `${esc(U.day(m.date))}: ${m.kind === "frozen" ? "freeze used" : "not covered"}`).join(" · ")}</p>
      </div>
      ${day <= 20 ? `<button class="btn primary" data-act="missed" data-then="day">Start day ${day}</button>` : `<button class="btn primary" data-act="missed" data-then="habit">Start a 5-minute round</button>`}
      <button class="btn wide" data-act="missed" data-then="tiny">Tiny Win: one 2-minute round</button>
      <div class="row spread"><button class="link" data-act="missed" data-then="reminder">Change my reminder time</button><button class="link" data-act="missed" data-then="none">Not now</button></div>
    </div>`;
  };
  A.missed = el => {
    app().commit(St.setAck(S(), SQ.dates.add(SQ.today(), -1)));
    const t = el.dataset.then;
    if (t === "day" || t === "tiny" || t === "habit") { app().render(); SQ.session.start(t); }
    else app().go(t === "reminder" ? "options" : "today");
  };

  // ---------- 01 Today (v0.4): today's lesson as the hero, the session as a timeline, one primary ----------
  const STEP_ICONS = ["wind", "book", "mic", "star"];
  SQ.screens.today = function () {
    const st = S(), c = C(), today = SQ.today(), day = St.currentDay(st);
    const k = St.streakOf(c, st, today);
    if (k.missed.length) return SQ.screens.missed(k, day);
    if (day > 20) return SQ.screens.complete(k);
    const doneToday = St.doneToday(st, today);
    const p = SQ.plan(c, day), ph = p.phaseInfo;
    const name = st.profile.name ? `, ${esc(st.profile.name)}` : "";
    const head = `<div class="row spread"><p class="mute" style="font-weight:600">${U.greeting()}${name}</p><span class="brand">${SQ.voiceBars("mark", "Confidence")}</span></div>
      ${streakHero(k, st)}`;
    const askLater = SQ.cloud.configured && (G.SQ_CONFIG || {}).askSignIn === "after_day_1" && !st.profile.signIn && !SQ.cloud.signedIn && Object.keys(st.progress.completed).length >= 1;
    if (doneToday) {
      return `<div class="stack" style="${U.phaseVars(ph)}">${head}
        <h1>Done for today</h1>
        <div class="hero"><p class="dotlabel">Day ${day - 1 || 1} saved</p>
          <p class="sub">Day ${day} unlocks tomorrow, so the habit gets 20 separate mornings.</p>
          ${st.progress.change ? `<div class="targetbox">${icon("target")}<span>Tomorrow: ${esc(st.progress.change)}</span></div>` : ""}</div>
        <div class="hero"><p class="dotlabel">Tomorrow · Level ${p.phase + 1} ${esc(ph.n)}</p><h2>${esc(p.card.t)}</h2><p class="sub">${esc(c.DAYS[day - 1].why)}</p>
          <button class="btn wide" data-act="preview" data-day="${day}">Read tomorrow's card</button></div>
        ${askLater ? signInCard(true) : ""}
        <button class="btn wide" data-act="start" data-mode="tiny">${icon("timer")} Extra practice: a 2-minute round</button></div>`;
    }
    const steps = [c.SESSION[0].n === "Prepare" ? "Warm up your voice" : c.SESSION[0].n, `Learn: ${p.card.t}`, `Speak: ${p.rounds} short rounds`, "See how you did"];
    return `<div class="stack" style="${U.phaseVars(ph)}">${head}
      <h1 style="margin-top:6px">Day ${day} of 20</h1>
      ${introCard(c, day)}
      <div class="hero">
        <p class="dotlabel">Today's lesson · Level ${p.phase + 1} ${esc(ph.n)}${p.benchmark ? " · Check-in" : ""}</p>
        <h2>${esc(p.card.t)}</h2>
        <p class="sub">${esc(c.DAYS[day - 1].why)}</p>
        <div class="targetbox">${icon("target")}<span>${esc(p.card.target)}</span></div>
        ${st.progress.change ? `<p class="small"><span class="label">Your change from last time:</span> ${esc(st.progress.change)}</p>` : ""}
        <button class="link" style="justify-self:start;padding:0;min-height:32px" data-act="preview" data-day="${day}">Read the full card</button>
      </div>
      <div><div class="row spread"><b>Today's session</b><span class="label">15 min</span></div>
        <ol class="tl" style="margin-top:12px">${steps.map((t, i) => `<li><span class="dotcol"><span class="dot">${icon(STEP_ICONS[i])}</span></span><span class="txt"><span>${esc(t)}</span><small>${c.SESSION[i].min} min</small></span></li>`).join("")}</ol></div>
      <button class="btn primary" data-act="start" data-mode="day">${icon("play")} Start today's session</button>
      <button class="btn wide" data-act="start" data-mode="tiny">${icon("timer")} Short on time? Quick 2-minute round</button>
    </div>`;
  };

  A.start = el => SQ.session.start(el.dataset.mode, Number(el.dataset.test));

  // ---------- 12 Course complete ----------
  SQ.screens.complete = function (k) {
    const st = S(), c = C();
    const gains = SQ.skillHistory(c, st.progress.coach).filter(x => x.points.length > 1).map(({skill, points}) => ({
      n: skill.n, from: points[0].day, to: points.at(-1).day, d: points.at(-1).score - points[0].score
    })).sort((a, b) => b.d - a.d);
    const f1 = dayFpm(st, 1), f20 = dayFpm(st, 20);
    setTimeout(loadTakes, 0);
    return `<div class="stack" style="${U.phaseVars(c.PHASES[3])}">
      <div class="top"><div><p class="label">Course complete</p><h1>20 mornings. Done.</h1></div>${streakPills(k)}</div>
      <div class="card stack"><h3>Day 1 and day 20</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div><p class="label">Day 1</p><div id="take1" class="small mute">Loading…</div></div><div><p class="label">Day 20</p><div id="take20" class="small mute">Loading…</div></div></div>
        <p class="small mute">Recordings are stored only in this browser.</p></div>
      <div class="card stack"><h3>Skill changes</h3>
        ${gains.length ? `<ul>${gains.map(g => `<li><b>${esc(g.n)}</b> (days ${g.from} to ${g.to}): ${g.d >= 0 ? "+" : ""}${g.d}</li>`).join("")}</ul><p class="small mute">First and latest scores for each skill.</p>`
          : `<p class="mute">Compare a skill once you have two scores for it.</p><button class="btn wide" data-act="go" data-to="progress">Go to Progress</button>`}
        ${f1 != null && f20 != null ? `<p>Fillers a minute: <b>${f1}</b> on day 1, <b>${f20}</b> on day 20.</p>` : ""}</div>
      <button class="btn primary" data-act="start" data-mode="habit">Keep a 5-minute daily habit</button>
      <p class="small mute">New daily habits take weeks to months to feel automatic, so a short daily round helps the skill stick.</p>
      <button class="link" data-act="sheet-reset">Start the course again from day 1</button>
    </div>`;
  };
  async function loadTakes() {
    for (const d of [1, 20]) {
      const box = U.$("#take" + d); if (!box) continue;
      const t = await SQ.camera.getTake(d);
      box.innerHTML = t && t.blob ? `<video class="replay" controls playsinline src="${URL.createObjectURL(t.blob)}"></video>` : "No recording saved in this browser.";
    }
  }

  // ---------- 02 Journey (v0.4): four tinted chapters, a winding path of days ----------
  SQ.screens.journey = function () {
    const st = S(), c = C(), cur = St.currentDay(st), doneN = Object.keys(st.progress.completed).length, doneToday = St.doneToday(st, SQ.today());
    return `<div class="top"><div><p class="label">${doneN} of 20 days done</p><h1>Your journey</h1></div></div>
      ${app().developer ? '<p class="banner">Developer mode · Choose any day to test. Test progress stays separate and disappears when you exit.</p>' : ""}
      ${c.PHASES.map((ph, pi) => {
        const done = [1, 2, 3, 4, 5].filter(k => st.progress.completed[pi * 5 + k]).length;
        return `<section class="chapter" style="${U.phaseVars(ph)}"><header><h2>Level ${pi + 1} · ${esc(ph.n)}</h2><span class="label">${done === 5 ? "Cleared" : `${done} of 5`}</span></header>
          <p class="small" style="margin-top:4px">${esc(ph.d)}</p>
          <div class="path">${[1, 2, 3, 4, 5].map(k => {
            const d = pi * 5 + k, isDone = !!st.progress.completed[d], isToday = d === cur && !isDone && !doneToday, check = c.BENCHMARK.days.includes(d);
            const state = isDone ? "done" : isToday ? "today" : "upcoming";
            return `<div class="stop"><button class="day-node ${state}" data-act="preview" data-day="${d}" aria-label="Day ${d}, ${esc(c.DAYS[d - 1].t)}, ${state}${check ? ", check-in" : ""}">
              ${isDone ? icon("star") : d}${check ? `<span class="tro">${icon("trophy")}</span>` : ""}</button>
              <span class="cap"><b>${isToday ? "Today" : isDone ? `Day ${d} · Done` : `Day ${d}`}</b>${esc(c.DAYS[d - 1].t)}</span></div>`;
          }).join("")}</div></section>`;
      }).join("")}
      <p class="small mute" style="margin-top:12px">Tap any day to read its card. ${icon("trophy")} marks a check-in: the same 2-minute test on days ${c.BENCHMARK.days.join(", ")}, so you can compare.</p>`;
  };

  A.preview = el => {
    const c = C(), d = +el.dataset.day, p = SQ.plan(c, d), card = p.card, st = S(), cur = St.currentDay(st);
    const lv = card.ev.map(([r]) => c.REFS[r] && c.REFS[r].lv).filter(Boolean);
    U.sheet(`<div class="stack" style="${U.phaseVars(p.phaseInfo)}">
      <div class="row"><span class="tag">Day ${d} · ${esc(p.phaseInfo.n)}</span>${p.benchmark ? '<span class="tag" style="background:var(--ink)">Check-in</span>' : ""}</div>
      <h2>${esc(card.t)}</h2><p>${esc(card.idea)}</p>
      <div><p class="label">How</p><ol>${card.how.map(h => `<li>${esc(h)}</li>`).join("")}</ol></div>
      <p><span class="label">Target</span><br><b>${esc(card.target)}</b></p>
      <p><span class="label">Rounds</span><br>${esc(card.rounds)} <span class="mute">(${p.rounds} × ${p.think} s think, ${p.speak} s speak)</span></p>
      <p><span class="label">Example</span><br>${esc(card.example)}</p>
      <div><p class="label">Common mistakes</p><ul>${card.mistakes.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>
      <p><span class="label">Harder option</span><br>${esc(card.stretch)}</p>
      ${lv.length ? `<p class="small mute">Evidence: ${esc([...new Set(lv)].join(", "))}</p>` : ""}
      ${app().developer ? `${introCard(c, d)}<button class="btn primary" data-close data-act="start" data-mode="day" data-test="${d}">Test day ${d}</button>` : d === cur && !St.doneToday(st, SQ.today()) ? `<button class="btn primary" data-close data-act="start" data-mode="day">${icon("play")} Start day ${d}</button>` : ""}
      <button class="btn wide" data-close>Close</button></div>`, null, `Day ${d}`);
  };
  A.go = el => app().go(el.dataset.to);

  // ---------- 05 Progress (v0.4): a plain lead sentence, then fillers, your coach's latest scores, what's next ----------
  SQ.screens.progress = function () {
    const st = S(), c = C(), today = SQ.today(), k = St.streakOf(c, st, today);
    const doneN = Object.keys(st.progress.completed).length, cur = St.currentDay(st);
    const fpm = Array.from({ length: 20 }, (_, i) => dayFpm(st, i + 1));
    const counted = fpm.map((v, i) => [i + 1, v]).filter(([, v]) => v != null);
    let lead = doneN ? `You've practised ${U.plural(doneN, "morning")}.` : "Your first morning is waiting.";
    if (counted.length > 1) {
      const a = counted[0][1], b = counted[counted.length - 1][1];
      lead += b < a ? ` Fillers dropped from ${a} to ${b} a minute.` : b > a ? ` Fillers went from ${a} to ${b} a minute. Pauses beat fillers, keep at it.` : ` Fillers are steady at ${b} a minute.`;
    } else if (counted.length === 1) lead += ` You started at ${counted[0][1]} fillers a minute.`;
    const max = Math.max(4, ...counted.map(([, v]) => v));
    const next = c.MILESTONES.find(m => !st.progress.milestones[m.id] && !m.surprise);
    return `<div class="top"><div><p class="label">Your growth</p><h1>Progress</h1></div><span class="flame-pill">${icon("flame")}${k.current}</span></div>
      <div class="stack">
      <p class="lead">${esc(lead)}</p>
      <div class="tiles"><div><b>${doneN}</b><span>of 20 days</span></div><div><b>${icon("flame")}${k.best}</b><span>best streak</span></div><div><b>${k.freezesLeft}</b><span>freezes left</span></div></div>
      <div class="card stack"><div class="row spread"><h3>Fillers a minute</h3><span class="label">Lower is better</span></div>
        <div class="bars" role="img" aria-label="Fillers a minute for each day">${fpm.map((v, i) => i + 1 > Math.max(cur, doneN) ? `<i class="future"></i>` : v == null ? `<i class="none"></i>` : `<i style="height:${Math.max(4, v / max * 100)}%" title="Day ${i + 1}: ${v}"></i>`).join("")}</div>
        <div class="bars-x">${fpm.map((_, i) => `<span>${[0, 4, 9, 14, 19].includes(i) ? i + 1 : ""}</span>`).join("")}</div>
        ${counted.length ? '<p class="small mute">Under 2 a minute is excellent. Dashed bars are days still to come.</p>' : '<p class="small mute">Counted after each round, when the microphone can hear you.</p>'}</div>
      <div class="card stack"><h3>Your coach's scores</h3>
        <p class="small mute">Scores start when you learn a skill. Tap any score to see why.</p>
        ${SQ.skillHistory(c, st.progress.coach).map(({skill, points}) => {
          const hint = skill.k === "pace" || c.COACH.video.includes(skill.k) ? "Review your recording" : "Needs enough speech";
          return `<div><b>${esc(skill.n)}</b>${points.length ? `<div class="score-history">${points.map(p =>
            `<button class="link" data-act="why" data-day="${p.day}">Day ${p.day} · ${p.score}/5</button>`).join("")}</div>`
            : `<p class="small mute">Day ${skill.days[0]} · ${hint}</p>`}</div>`;
        }).join("")}
        ${U.coachExplain(c)}</div>
      ${next ? `<div class="card unlock"><span class="ic">${icon("lock")}</span><div><p class="label">Next to unlock</p><b>${esc(next.n)}</b><p class="small mute">${esc(next.d)}</p></div></div>` : ""}
      <div class="card stack"><h3>Day 1 and day 20</h3>
        ${st.progress.completed[20] ? '<button class="btn wide" data-act="go" data-to="today">Compare your recordings</button>' : '<p class="small mute">Compare your first and last recordings after day 20.</p>'}</div>
      <div class="card stack"><h3>Milestones</h3><div class="badges">${c.MILESTONES.map(m => {
        const on = st.progress.milestones[m.id];
        return `<div class="badge ${on ? "on" : ""}"><b>${icon(on ? "star" : "lock")}${esc(m.n)}</b><p class="small ${on ? "" : "mute"}">${on ? `Earned ${esc(U.day(on))}` : m.surprise ? "A surprise. Keep practising." : esc(m.d)}</p></div>`;
      }).join("")}</div></div>
      </div>`;
  };

  function drawChart(fpm) {
    const s = U.$("#fpm"); if (!s) return;
    let ro = null;
    const draw = () => {
      if (!s.isConnected) { if (ro) ro.disconnect(); return; } // screen was left
      const W = s.clientWidth, H = s.clientHeight, pad = { l: 30, r: 10, t: 12, b: 24 };
      if (W < 80 || H < 80) return;
      const max = Math.max(4, ...fpm.filter(v => v != null)) * 1.1;
      const x = i => pad.l + (W - pad.l - pad.r) * (i / 19), y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
      const pts = fpm.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
      const ph = SQ.app.C.PHASES;
      let g = [0, 1, 2].map(p => `<rect x="${x(p * 5) - 4}" y="${pad.t}" width="${x(p * 5 + 4) - x(p * 5) + 8}" height="${H - pad.t - pad.b}" fill="${ph[p].c}" opacity=".08" rx="6"/>`).join("");
      g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(2)}" y2="${y(2)}" stroke="#07664F" stroke-dasharray="4 4"/><text x="${pad.l + 6}" y="${y(2) + 14}" font-size="11" fill="#07664F">2 a minute</text>`;
      g += [0, Math.round(max / 2), Math.floor(max)].map(v => `<text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#5D5775">${v}</text>`).join("");
      g += [1, 5, 10, 15, 20].filter(d => W > 360 || d % 5 === 0 || d === 1).map(d => `<text x="${x(d - 1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#5D5775">${d}</text>`).join("");
      if (pts.length > 1) g += `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="#1B1736" stroke-width="2.5"/>`;
      g += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="#1B1736"/>`).join("");
      s.innerHTML = g;
    };
    draw();
    if (G.ResizeObserver) { ro = new ResizeObserver(draw); ro.observe(s); }
  }
  /** A saved day's scores with their rationale: quote, reason, rubric line and lesson link for each skill. */
  A.why = el => {
    const day = +el.dataset.day, c = C(), rec = S().progress.coach[day];
    if (!rec) return;
    const rows = SQ.coachTable(SQ.lessonCoach(c, day), day, rec, null);
    U.sheet(`<div class="stack"><h2>Day ${day}: why these scores</h2>
      <div class="cmp one">${rows.map(r => {
        const l = r.lesson;
        return `<div class="r"><div><b>${esc(r.n)}</b>${r.evidence ? `<p class="quote">“${esc(r.evidence)}”</p>` : ""}${r.reason ? `<p class="why">${esc(r.reason)}</p>` : ""}
          ${r.rubric ? `<p class="why mute">${r.source === "video" ? "Not scored. Look for" : "Matches"}: ${esc(r.rubric)}</p>` : ""}
          ${l ? `<p class="lesson">${l.stage === "later" ? "Taught later" : "Taught"}: day ${l.day}, ${esc(l.t)}</p>` : ""}</div><span class="n">${r.score || "–"}</span></div>`;
      }).join("")}</div>
      ${rec.change ? `<div class="why-card" style="margin:0"><p class="label" style="margin:0">One thing to change</p><p>${esc(rec.change)}</p></div>` : ""}
      <button class="btn wide" data-close>Close</button></div>`, null, `Day ${day} scores`);
  };

  // ---------- 07 Settings ----------
  SQ.screens.options = function () {
    const st = S(), p = st.profile, se = { vibration: st.settings.cues, ...st.settings }, v = SQ.voice;
    const tg = (k, label, sub, dis) => `<label class="toggle"><span><b>${label}</b>${sub ? `<br><span class="small mute">${sub}</span>` : ""}</span><input type="checkbox" data-set="${k}" ${se[k] ? "checked" : ""} ${dis ? "disabled" : ""}></label>`;
    return `<div class="top"><div><p class="label">Your app</p><h1>Settings</h1></div></div>
      <div class="stack">
      ${!SQ.storage.ok ? '<div class="banner">This browser isn\'t saving your progress. Download a backup after each session.</div>' : ""}
      <div class="card stack"><h3>You</h3>
        <label class="f">Name<input id="o-name" value="${esc(p.name)}" data-prof="name"></label>
        <label class="f">Practice time<input id="o-time" type="time" value="${esc(p.reminder)}" data-prof="reminder"></label>
        <label class="f">If–then plan<input id="o-if" value="${esc(p.ifThen)}" data-prof="ifThen"></label>
        <button class="btn wide" data-act="ics">Add a daily reminder to my calendar</button>
        <p class="small mute">The web version can't send notifications, so it adds a repeating event to your calendar instead.</p></div>
      <div class="card"><h3 style="margin-bottom:6px">Practice</h3>
        <label class="toggle"><span><b>Developer mode</b><br><span class="small mute">Test any day in Journey without saving progress or uploading recordings. Applies to this tab.</span></span><input type="checkbox" data-act-change="developer" ${app().developer ? "checked" : ""}></label>
        ${tg("voice", "Listen while I speak", v.status === "unavailable" ? "This browser has no speech recognition, so fillers aren't counted." : "Counts filler words and starts the clock when you talk. There are no voice commands, so nothing you say controls the app.", v.status === "unavailable")}
        ${tg("readAloud", "Read topics aloud", "Instructions are always spoken; this reads each topic too.")}
        ${tg("cues", "Session chimes", "Play a tone when a section or round starts.")}
        ${tg("vibration", "Vibration", "Feel changes in warm-ups and rounds on supported devices.")}
        ${tg("celebrate", "Celebrations: sound and haptics", "Confetti, Spark and a pop when you hit a streak or clear a level. Haptics work on Android and some iPhones; Macs can't vibrate from a web page.")}
        ${tg("camera", "Camera preview and replay", "Videos stay here unless you enable video backup.")}</div>
      ${v.canSpeak ? `<div class="card stack"><h3>Guide's voice</h3>
        <label class="f">Voice<select id="o-voice" data-act-change="voice-pick">${(v.femaleVoices().length ? v.femaleVoices() : []).map(x => `<option value="${esc(x.name)}" ${x.name === v.voiceName ? "selected" : ""}>${esc(x.name)}</option>`).join("") || `<option>${esc(v.voiceName || "Default")}</option>`}</select></label>
        <button class="btn wide" data-act="voice-sample">Play a sample</button>
        <p class="small mute">Natural or Premium voices sound the most human. On a Mac or iPhone, download Zoe or Ava (Premium) under Accessibility › Spoken Content › Voices.</p></div>` : ""}
      <div class="card stack"><h3>Your own topics</h3><label class="f">One per line; mixed into everyday rounds<textarea id="o-topics" data-prof="topics">${esc(p.topics.join("\n"))}</textarea></label></div>
      <div class="card stack"><h3>Install Confidence</h3><p>On iPhone, open in Safari and choose Share → Add to Home Screen. On Android, open Chrome’s menu and choose Add to Home screen or Install app.</p>
        <button class="btn wide" data-act="share-link">Share Confidence</button></div>
      ${!SQ.cloud.configured ? "" : `<div class="card stack"><h3>Account and cloud</h3>
        ${SQ.cloud.signedIn ? `<p class="small">Signed in as <b>${esc(SQ.cloud.email || "")}</b>. Progress backs up after each session. Deleting backups keeps your account, so later practice creates a new backup.</p>
          ${tg("cloudVideos", "Back up my practice videos", "Off by default. Videos go to a private folder only you can open. Turn off any time.")}
          <button class="btn wide" data-act="cloud-backup">Back up progress now</button>
          <button class="btn wide" data-act="cloud-files">Watch or download backed-up videos</button>
          <button class="btn wide" data-act="cloud-out">Sign out</button>
          <button class="btn wide" style="border-color:var(--danger);color:var(--danger)" data-act="cloud-erase">Delete cloud backups</button>
          <button class="btn danger wide" data-act="delete-account">Delete account</button>`
          : signInCard(true).replace('class="card stack signin"', 'class="stack signin"')}</div>`}
      <div class="card stack"><h3>Privacy and data</h3>
        <p class="small">Your browser may send speech to its recognition service when listening is on. YouTube loads only when you open a clip. Signing out keeps local practice on this device. On shared devices, erase local data after signing out.</p>
        <p class="small">${SQ.cloud.signedIn ? "Your progress lives in this browser and in your private cloud backup. Videos leave this device only if you switch on video backup." : "Without an account, progress and videos stay in this browser."}</p>
        <button class="btn wide" data-act="sheet-export">Download my data</button>
        <label class="btn wide" for="imp-file2" style="cursor:pointer">Import a backup</label><input id="imp-file2" class="sr" type="file" accept=".json,application/json" data-act-change="import"></div>
      <div class="card stack"><h3>Start over</h3>
        <button class="btn wide" data-act="sheet-reset">Reset progress</button>
        <button class="btn wide" style="border-color:var(--danger);color:var(--danger)" data-act="sheet-erase">Erase everything on this device</button></div>
      <p class="small mute">Confidence web · data schema ${St.SCHEMA}</p>
      </div>`;
  };
  A["share-link"] = async el => {
    const url = new URL("./",location.href).href + (el.dataset.clip ? "#clip-" + el.dataset.clip : "");
    try {
      if (navigator.share) await navigator.share({title:"Confidence",url});
      else { await navigator.clipboard.writeText(url); U.toast("Link copied"); }
    } catch(e) { if(e.name !== "AbortError") prompt("Copy this link",url); }
  };
  A["cloud-files"] = async () => {
    try {
      const videos = [];
      for (let offset = 0; ; offset += 100) {
        const items = await SQ.cloud.list("videos/",offset);
        videos.push(...items.filter(i => i.id && /^[a-zA-Z0-9_-]+\.(webm|mp4)$/.test(i.name)));
        if (items.length < 100) break;
      }
      if (!videos.length) return U.toast("No videos backed up yet.");
      U.sheet(`<div class="stack"><h2>Practice videos</h2>${videos.reverse().map(v => `<button class="btn wide" data-video="${esc(v.name)}">${esc(v.name)}</button>`).join("")}<button class="btn wide" data-close>Close</button></div>`,root => {
        for (const b of root.querySelectorAll("[data-video]")) b.onclick = async () => {
          b.disabled = true;
          try {
            const r = await SQ.cloud.get("videos/"+b.dataset.video);
            if (!r) throw new Error("This video is no longer available.");
            const blob = await r.blob();
            if (!root.isConnected) return;
            U.sheet(`<div class="stack"><h2>Practice video</h2>
              <video controls playsinline class="replay"></video>
              <button class="btn wide" data-download>Save video</button>
              <button class="btn wide" data-act="cloud-files" data-close>All videos</button>
              <button class="btn wide" data-close>Close</button></div>`, sheet => {
              const player = U.$("video", sheet);
              player.src = URL.createObjectURL(blob);
              player.play().catch(() => {});
              U.$("[data-download]", sheet).onclick = () => U.download(b.dataset.video, blob, blob.type);
            }, "Practice video");
          } catch(e) { U.toast(e.message); }
          finally { b.disabled = false; }
        };
      }, "Practice videos");
    } catch(e) { U.toast(e.message); }
  };
  A["cloud-backup"] = () => SQ.cloud.backupProgress(S()).then(() => U.toast("Progress backed up")).catch(e => U.toast(e.message));
  A["cloud-out"] = () => SQ.cloud.signOut().then(() => { const s = JSON.parse(JSON.stringify(S())); s.profile.signIn = "skipped"; s.settings.cloudVideos = false; app().commit(s); U.toast("Signed out. Your progress stays on this phone."); app().render(); });
  A["delete-account"] = async el => {
    if (!confirm("Permanently delete your account, cloud progress and every backed-up video? Local practice stays on this device. This cannot be undone.")) return;
    el.disabled = true;
    try {
      await SQ.cloud.deleteAccount();
      const s = structuredClone(S()); s.profile.signIn = "skipped"; s.settings.cloudVideos = false;
      app().commit(s); app().render(); U.toast("Account and cloud backups deleted");
    } catch(e) { U.toast("Deletion incomplete. " + e.message, 6000); }
    finally { el.disabled = false; }
  };
  A["cloud-erase"] = () => U.sheet(`<div class="stack"><h2>Delete your cloud data?</h2><p>This deletes your progress backup and every practice video in your cloud folder. What's on this phone stays.</p>
    <p><b>This can't be undone.</b></p><button class="btn danger wide" id="ce-ok">Delete my cloud data</button><button class="btn wide" data-close>Cancel</button></div>`, root => {
    U.$("#ce-ok", root).onclick = async () => {
      try { const n = await SQ.cloud.eraseAll(); U.closeSheet(); U.toast(`Deleted ${U.plural(n, "file")} from your cloud.`); }
      catch (e) { U.toast(e.message || "Couldn't delete. Try again."); }
    };
  }, "Delete cloud data");
  A["voice-pick"] = el => { SQ.voice.setVoice(el.value); SQ.voice.sample(); };
  A["voice-sample"] = () => SQ.voice.sample();
  A.developer = el => { app().developer = el.checked; U.toast(el.checked ? "Choose any day in Journey" : "Normal schedule restored"); };
  A["set-toggle"] = el => {
    const s = JSON.parse(JSON.stringify(S()));
    if (el.dataset.set === "cues") s.settings.vibration ??= s.settings.cues;
    s.settings[el.dataset.set] = el.checked;
    if (el.dataset.set === "vibration" && el.checked) SQ.haptic(1, [24]);
    app().commit(s);
  };
  A["set-prof"] = el => {
    const s = JSON.parse(JSON.stringify(S())), k = el.dataset.prof;
    s.profile[k] = k === "topics" ? el.value.split("\n").map(t => t.trim()).filter(Boolean) : el.value.trim();
    app().commit(s); U.toast("Saved", 1200);
  };
  A.ics = () => {
    const p = S().profile, [hh, mm] = (p.reminder || "08:00").split(":"), d = SQ.today().replace(/-/g, "");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Confidence//EN", "BEGIN:VEVENT", "UID:speakquest-daily-practice", `DTSTAMP:${stamp}`,
      `DTSTART:${d}T${hh}${mm}00`, "DURATION:PT15M", "RRULE:FREQ=DAILY", "SUMMARY:Confidence: 15 minutes",
      `DESCRIPTION:${(p.ifThen || "Open Confidence and tap Start.").replace(/[,;]/g, " ")}`, "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:Time to practise", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    U.download("confidence-reminder.ics", ics, "text/calendar");
  };
  A["sheet-export"] = () => {
    const json = JSON.stringify(Object.assign({ exported: SQ.today(), app: "Confidence" }, S()), null, 1);
    U.sheet(`<div class="stack"><h2>Download my data</h2><p>Everything Confidence stores in this browser. Recordings aren't included; they stay on your device.</p>
      <button class="btn primary" id="ex-json">Download backup (JSON)</button><button class="btn wide" id="ex-csv">Download sessions (CSV)</button>
      <button class="btn wide" id="ex-copy">Copy backup to clipboard</button><p class="small mute">If downloads are blocked where you opened this page, use Copy and paste into a note.</p>
      <button class="btn wide" data-close>Close</button></div>`, root => {
      U.$("#ex-json", root).onclick = () => U.download(`confidence-backup-${SQ.today()}.json`, json, "application/json");
      U.$("#ex-csv", root).onclick = () => U.download(`confidence-sessions-${SQ.today()}.csv`, St.toCSV(S()), "text/csv");
      U.$("#ex-copy", root).onclick = () => U.copy(json);
    }, "Download my data");
  };
  A.import = el => {
    const f = el.files && el.files[0]; if (!f) return;
    f.text().then(t => {
      let next;
      try { next = St.migrate(JSON.parse(t)); } catch (e) { U.toast(e && /newer/.test(e.message) ? e.message : "That file isn't a Confidence or Speaker Coach backup."); return; }
      const n = Object.keys(next.progress.completed).length;
      U.sheet(`<div class="stack"><h2>Replace your data?</h2><p>This backup has ${U.plural(n, "completed day")}. It will replace what's in this browser now.</p>
        <button class="btn primary" id="im-ok">Replace with backup</button><button class="btn wide" data-close>Cancel</button></div>`, root => {
        U.$("#im-ok", root).onclick = () => { next.profile.onboarded = true; app().commit(next); U.closeSheet(); U.toast("Backup restored"); app().go("today"); };
      }, "Import backup");
    });
    el.value = "";
  };

  // ---------- 10 Reset progress, and local erase (stands in for 11 until accounts exist) ----------
  A["sheet-reset"] = () => U.sheet(`<div class="stack"><h2>Reset progress?</h2>
    <p>This clears your days, streak, scores, notes, milestones and saved benchmark recordings, and starts you again at day 1. Your name, plan and settings stay.</p>
    <p><b>This can't be undone.</b> Download your data first if you might want it.</p>
    <button class="btn danger wide" id="rs-ok">Reset to day 1</button><button class="btn wide" data-close>Cancel</button></div>`, root => {
    U.$("#rs-ok", root).onclick = () => { app().commit(St.resetProgress(S())); SQ.camera.clearTakes(); U.closeSheet(); U.toast("Progress reset. Day 1 is ready."); app().go("today"); };
  }, "Reset progress");
  A["sheet-erase"] = () => U.sheet(`<div class="stack"><h2>Erase everything?</h2>
    <p>This removes your name, plan, settings, progress and recordings from this browser. Type <b>DELETE</b> to confirm.</p>
    <label class="f">Type DELETE<input id="er-in" autocomplete="off" autocapitalize="characters"></label>
    <button class="btn danger wide" id="er-ok" disabled>Erase everything</button><button class="btn wide" data-close>Cancel</button></div>`, root => {
    const inp = U.$("#er-in", root), ok = U.$("#er-ok", root);
    inp.oninput = () => { ok.disabled = inp.value.trim() !== "DELETE"; };
    ok.onclick = async () => { await SQ.cloud.signOut(); SQ.storage.erase(); SQ.camera.clearTakes(); app().commit(St.blank()); U.closeSheet(); U.toast("Local data erased"); app().go("today"); };
  }, "Erase everything");

  SQ.screens.dayFpm = dayFpm;
})(globalThis);
