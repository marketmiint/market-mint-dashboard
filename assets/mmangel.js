/* Owner-only Angel One live ticks for the charts page.
   Needs mm.js and mmsync.js first. Does nothing until MM_ANGEL_URL (below) is filled in, and only for the signed-in owner.
   Everyone else, and the owner whenever this feed is down, keeps the normal NSE prices (about 2 minutes behind).
   The page calls MMAngel.watch(() => ["RELIANCE", ...]) to say which symbols it is showing. */
(function () {
  "use strict";
  const URL_ = window.MM_ANGEL_URL || "";          // e.g. "https://130-210-118-211.nip.io" once the server is set up
  const EVERY = 2000;                               // ask for new ticks every 2 s while the tab is visible in market hours
  let getSyms = () => [], pill, state = { k: "off", why: "" }, timer = null, fails = 0;

  const marketTime = () => { const d = new Date(Date.now() + 19800000), m = d.getUTCHours() * 60 + d.getUTCMinutes();   // India time
    return d.getUTCDay() % 6 !== 0 && m >= 555 && m <= 931; };

  function show(k, why) {
    state = { k, why };
    if (!pill) return;
    const on = k === "live";
    pill.hidden = k === "off";
    pill.className = "mmang" + (on ? " on" : "");
    pill.textContent = on ? "● Live · Angel One" : "Delayed · NSE";
    pill.title = on ? "Live ticks from your Angel One account, about every 2 seconds." : (why || "");
  }

  function mount() {
    if (pill) return;
    const anchor = document.getElementById("acct");
    if (!anchor) { if ((mount.n = (mount.n || 0) + 1) < 60) setTimeout(mount, 250); return; }
    const st = document.createElement("style");
    st.textContent = ".mmang{font:600 11px system-ui,sans-serif;padding:3px 8px;border-radius:10px;margin-right:6px;color:#6b7280;background:rgba(127,127,127,.12);white-space:nowrap}.mmang.on{color:#16a34a;background:rgba(22,163,74,.12)}@media(max-width:640px){.mmang{display:none}.mmang.on{display:inline-block;font-size:0;padding:3px 6px;margin-right:4px}.mmang.on::before{content:'\\25CF';font-size:13px;line-height:1}}";
    document.head.appendChild(st);
    pill = document.createElement("span");
    pill.hidden = true;
    anchor.parentNode.insertBefore(pill, anchor);
    show(state.k, state.why);
  }

  async function token() {
    const f = window.firebase;
    const u = f && f.apps && f.apps.length && f.auth().currentUser;
    return u ? u.getIdToken() : null;
  }

  async function tick() {
    if (document.hidden || !marketTime()) { show("idle", "Live ticks run only while the market is open."); return; }
    const t = await token();
    if (!t) { show("signedout", "Sign in with Google to turn on live ticks."); return; }
    const syms = Array.from(new Set(getSyms().filter(Boolean))).slice(0, 100);
    if (!syms.length) return;
    try {
      const r = await fetch(URL_ + "/ticks?s=" + encodeURIComponent(syms.join(",")), { headers: { Authorization: "Bearer " + t }, cache: "no-store" });
      if (r.status === 401) { show("auth", "This Google account is not allowed to use live ticks."); return; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(); fails = 0;
      const q = j.q || {};
      if (j.state !== "live" || !Object.keys(q).length) { show("down", j.state === "error" ? "Angel One feed is down: " + (j.error || "unknown") + ". Using NSE prices." : "Waiting for Angel One ticks. Using NSE prices."); return; }
      MM.pushLive && MM.pushLive(L => {
        L.s = L.s || {}; L.o = L.o || {};
        for (const s in q) { const x = q[s]; L.s[s] = [x.p, x.c == null ? (L.s[s] ? L.s[s][1] : 0) : x.c]; L.o[s] = [x.o || x.p, x.h || x.p, x.l || x.p, x.v || 0]; }
      });
      show("live");
    } catch (e) {
      if (++fails >= 3) show("down", "Cannot reach the live-price server. Using NSE prices.");
    }
  }

  function start() {
    if (!URL_ || timer) return;
    mount();
    timer = setInterval(tick, EVERY);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  }

  window.MMAngel = { watch: f => { getSyms = f; start(); }, state: () => state };
})();
