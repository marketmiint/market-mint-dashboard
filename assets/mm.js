/* Market Mint - shared header with section tabs (every page), phone bottom bar, stock search, logo tiles, helpers.
   Include with <script src=".../assets/mm.js"></script> at the top of <body>. It loads nav.css itself. */
(function () {
  const ME = document.currentScript;
  const ROOT = new URL("../", ME.src).href;                  // site root, absolute
  const ON_PAGES = location.hostname.endsWith("github.io");
  // big daily files live on the repo's "data" branch (force-pushed, so they never bloat the site)
  const DATA = ON_PAGES ? "https://raw.githubusercontent.com/marketmiint/marketmiint.github.io/data/" : ROOT + "_data/";
  const TG = "https://t.me/addlist/nbJ1it_56oo0MzM1";
  if (!document.querySelector('link[href*="assets/nav.css"]')) {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = ROOT + "assets/nav.css"; document.head.appendChild(l);
  }

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inr = (v, d = 2) => v == null ? "–" : "₹" + Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
  const crs = v => {
    if (v == null) return "–";
    const a = Math.abs(v);
    if (a >= 100000) return "₹" + (v / 100000).toFixed(2) + " L Cr";
    if (a >= 1000) return "₹" + Math.round(v).toLocaleString("en-IN") + " Cr";
    return "₹" + (a >= 100 ? v.toFixed(0) : v.toFixed(1)) + " Cr";
  };
  const pct = (v, d = 1, sign = true) => v == null ? "–" : (sign && v > 0 ? "+" : "") + Number(v).toFixed(d) + "%";
  // results grades (growth only, see grades.py): pill + "small base" note for growth above 300%
  const RT_OLD = { Excellent: "Strong growth", Great: "Good growth", Good: "Growing", OK: "Flat", Weak: "Falling" };
  const rtName = r => RT_OLD[r] || r;
  const rtPill = r => r ? `<span class="pill rt-${String(rtName(r)).replace(/ /g, "-")}">${rtName(r)}</span>` : "";
  const smallBase = v => v != null && v > 300 ? ' <small class="sbase">small base</small>' : "";
  const cls = v => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
  const capOf = m => !m ? "" : m >= 100000 ? "Large" : m >= 30000 ? "Mid" : m >= 5000 ? "Small" : "Micro";
  const stockUrl = s => ROOT + "s/?" + encodeURIComponent(s);
  const fmtDate = iso => !iso ? "" : new Date(String(iso).slice(0, 10) + "T12:00:00+05:30").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const fmtShort = iso => !iso ? "" : new Date(String(iso).slice(0, 10) + "T12:00:00+05:30").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const STAGE = { fresh: "Fresh breakout", climbing: "Climbing", forming: "Forming", played: "Played out", below: "Below base" };
  const stagePill = st => st ? `<span class="pill st-${esc(st)}">${STAGE[st] || esc(st)}</span>` : "";

  // logo tile: company icon if we have one, else a coloured letter tile
  function logo(s, name, has, size = "") {
    const h = [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
    const letters = esc(String(name || s).replace(/^the\s+/i, "").split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase());
    const tile = `background:hsl(${h} 70% 95%);color:hsl(${h} 45% 35%);border-color:hsl(${h} 40% 88%)`;
    if (has) return `<span class="mmlogo ${size}"><img src="${DATA}scan/logos/${encodeURIComponent(s)}.png" alt="" loading="lazy" onerror="this.parentNode.setAttribute('style','${tile}');this.replaceWith('${letters}')"></span>`;
    return `<span class="mmlogo ${size}" style="${tile}">${letters}</span>`;
  }
  // company cell: logo + name + small line
  const co = (s, n, has, sub, link = true) => `<${link ? `a href="${stockUrl(s)}"` : "span"} class="co">${logo(s, n, has)}<span class="t"><b>${esc(n)}</b>${sub != null ? `<small>${sub}</small>` : ""}</span></${link ? "a" : "span"}>`;

  async function getJSON(name) {
    const r = await fetch(DATA + "scan/" + name, { cache: "no-cache" });
    if (!r.ok) throw new Error(name + " " + r.status);
    const o = await r.json();
    const kind = name === "indices.json" ? "indices" : name.startsWith("co/") ? "co" : null;
    if (kind) { await live(); applyLive(kind, o); liveObjs.push([kind, o]); }
    return o;
  }

  // ---------- live prices: site/live_prices.py on the server pushes NSE's last price + day % for every stock
  // and index every 2 minutes in market hours to the repo's one-file "live" branch. They replace the last close
  // wherever a price is shown; stages, pivots, charts and the safety light stay end-of-day.
  const LIVE_URL = "https://raw.githubusercontent.com/marketmiint/marketmiint.github.io/live/live.json";
  let liveP = null, liveD = null, liveUsed = false, pollT = null;
  const liveSubs = [], liveObjs = [];
  // GitHub's API serves the newest file within ~1 minute (raw.githubusercontent caches it ~5 min). Each visitor
  // may make 60 API calls an hour (unchanged answers, 304, are free), so a copy from the last minute is reused
  // across pages and the old raw link is the fallback when the limit is hit.
  const LIVE_API = "https://api.github.com/repos/marketmiint/marketmiint.github.io/contents/live.json?ref=live";
  const okL = L => L && L.s && L.t ? L : null;
  const fetchRaw = () => fetch(LIVE_URL + "?m=" + Math.floor(Date.now() / 60000), { cache: "no-cache" })
    .then(r => r.ok ? r.json() : null).then(okL).catch(() => null);
  async function fetchLive() {
    try { const c = JSON.parse(sessionStorage.getItem("mm-live") || "null"); if (c && Date.now() - c.at < 55000 && okL(c.d)) return c.d; } catch (e) {}
    let L = null;
    try {
      const r = await fetch(LIVE_API, { cache: "no-cache", headers: { Accept: "application/vnd.github.raw" } });
      if (r.ok) L = okL(await r.json());
    } catch (e) {}
    if (!L) L = await fetchRaw();
    if (L) try { sessionStorage.setItem("mm-live", JSON.stringify({ at: Date.now(), d: L })); } catch (e) {}
    return L;
  }
  function live() { if (!liveP) liveP = fetchLive().then(L => { liveD = L; return L; }); return liveP; }
  const liveAge = L => (Date.now() - Date.parse(L.t + ":00+05:30")) / 60000;          // minutes; L.t is India time
  const liveOpen = L => !!(L && L.open && liveAge(L) < 20);
  // live beats a saved close only when it is from a later day (the evening files already hold today's close)
  function applyLive(kind, o) {
    const L = liveD; if (!L || !o) return false;
    const day = L.t.slice(0, 10), hm = L.t.slice(11, 16), q = s => L.s[s];
    let used = false;
    if (kind === "index" && day > (o.day || "")) {
      for (const r of o.list) { const x = q(r.s); if (x) { r.p = x[0]; r.c = x[1]; used = true; } }
    } else if (kind === "indices" && day > (o.day || "")) {
      for (const x of o.indices) { const u = String(x.name).toUpperCase(), v = L.i[u] || L.i[u + " INDEX"]; if (v) { x.official = Object.assign({}, x.official, { close: v[0], chg: v[1] }); used = true; } }
    } else if (kind === "co" && o.px && day > (o.px.d || "") || kind === "co" && o.px && o.px.live) {
      const x = q(o.sym); if (x) { Object.assign(o.px, { last: x[0], chg: x[1], d: day, live: liveOpen(L) ? hm : null }); used = true; }
      for (const r of o.peers || []) { const y = q(r.s); if (y) { r.p = y[0]; r.c = y[1]; } }
    }
    if (used) { liveUsed = true; badge(); }
    startPoll();
    return used;
  }
  // small "Live 10:32" / "Close 26 Nov" tag in the header, only on pages that show live prices
  function badge() {
    const e = document.querySelector(".mmh .mmlive"); if (!e || !liveD || !liveUsed) return;
    const op = liveOpen(liveD), hm = liveD.t.slice(11, 16);
    e.hidden = false;
    e.className = "mmlive" + (op ? " on" : "");
    e.innerHTML = op ? `<i></i>Live prices · ${hm}` : liveD.open ? `Prices as of ${hm}, ${fmtDate(liveD.t.slice(0, 10))}` : `Closing prices · ${fmtDate(liveD.t.slice(0, 10))}`;
    e.title = "Prices from NSE, a few minutes behind. Charts update after the close.";
  }
  // keep checking every minute in market hours and tell the page (MM.onLive(fn)) to redraw. It starts even when the
  // page was opened before 9:15, so a tab left open picks up the new day by itself; it also checks on coming back to the tab.
  const marketTime = () => { const d = new Date(Date.now() + 19800000), m = d.getUTCHours() * 60 + d.getUTCMinutes();   // India time
    return d.getUTCDay() % 6 !== 0 && m >= 554 && m <= 960; };
  async function pollLive() {
    const L = await fetchLive();
    if (!L || (liveD && L.t <= liveD.t)) { badge(); return; }
    liveD = L;
    liveObjs.forEach(([k, o]) => applyLive(k, o));
    badge();
    liveSubs.forEach(f => { try { f(L); } catch (e) { console.error(e); } });
  }
  function startPoll() {
    if (pollT) return;
    pollT = setInterval(() => { if (!document.hidden && (marketTime() || liveOpen(liveD))) pollLive(); else badge(); }, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) pollLive(); });
  }
  const onLive = f => liveSubs.push(f);
  // faster prices from outside (mmangel.js: owner-only Angel One ticks) patch the live data in place and redraw the page
  function pushLive(patch) {
    if (!liveD) return false;
    try { patch(liveD); } catch (e) { return false; }
    liveObjs.forEach(([k, o]) => applyLive(k, o));
    liveSubs.forEach(f => { try { f(liveD); } catch (e) { console.error(e); } });
    return true;
  }
  // pages that patch live prices themselves (Breakout Desk) call this to show the header tag and keep polling
  function liveShown() { liveUsed = true; badge(); startPoll(); }

  // ---------- search list (index.json), cached for the browser session
  let idxPromise = null;
  function index() {
    if (!idxPromise) {
      idxPromise = (async () => {
        try {
          const c = JSON.parse(sessionStorage.getItem("mm-idx3") || "null");
          if (c && Date.now() - c.at < 30 * 60 * 1000) return c.d;
        } catch (e) {}
        const raw = await getJSON("index.json");
        const cols = raw.cols;
        raw.list = raw.rows.map(a => Object.fromEntries(cols.map((k, i) => [k, a[i]])));
        raw.by = {};
        delete raw.rows;
        try { sessionStorage.setItem("mm-idx3", JSON.stringify({ at: Date.now(), d: raw })); } catch (e) {}
        return raw;
      })().then(async d => { d.by = Object.fromEntries(d.list.map(r => [r.s, r]));
        await live(); applyLive("index", d); liveObjs.push(["index", d]); return d; });
    }
    return idxPromise;
  }

  function match(list, q) {
    q = q.trim().toUpperCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    const out = [];
    for (const r of list) {
      const s = r.s, n = r.n.toUpperCase();
      let score = -1;
      if (s === q) score = 1000;
      else if (s.startsWith(q)) score = 600 - s.length;
      else if (n.startsWith(q)) score = 500;
      else if (words.every(w => n.includes(w) || s.includes(w))) score = 200;
      if (score >= 0) out.push([score + Math.log10((r.m || 1) + 1) * 10, r]);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, 10).map(x => x[1]);
  }

  // suggestion box under any <input>; Enter opens the top match. onPick(row) overrides opening the stock page.
  function attachSearch(input, onPick, extra) {
    const box = document.createElement("div");
    box.className = "sugg"; box.hidden = true;
    input.parentElement.style.position = input.parentElement.style.position || "relative";
    input.parentElement.appendChild(box);
    let items = [], on = 0;
    const draw = () => {
      if (!input.value.trim()) { box.hidden = true; return; }
      box.innerHTML = items.length ? items.map((r, i) => { const t = r.idx ? "Index" : r.t || "Stock";
          return `<a href="${stockUrl(r.s)}" data-i="${i}" class="${i === on ? "on" : ""}">${logo(r.s, r.n, r.lg, "sm")}
          <span class="l"><b>${esc(r.n)}</b><small>${esc(r.s)}${t === "Index" ? "" : " · NSE"}${r.i ? " · " + esc(r.i) : ""}</small></span>
          <span class="r"><em class="ty ${t}">${t}</em>${r.p != null ? `<br>${inr(r.p)} <span class="${cls(r.c)}">${pct(r.c, 2)}</span>` : ""}</span></a>`; }).join("")
        : `<div class="empty">No NSE stock, ETF or index matches “${esc(input.value)}”.</div>`;
      if (innerWidth <= 760) box.style.top = Math.round(input.getBoundingClientRect().bottom + 8) + "px";
      box.hidden = false;
    };
    const pick = r => { if (onPick) { onPick(r); input.value = ""; box.hidden = true; } else location.href = stockUrl(r.s); };
    box.addEventListener("click", e => { const a = e.target.closest("a[data-i]"); if (a && onPick) { e.preventDefault(); pick(items[+a.dataset.i]); } });
    input.addEventListener("input", async () => {
      const d = await index().catch(() => null);
      items = d ? match(extra ? d.list.concat(typeof extra === "function" ? extra() : extra) : d.list, input.value) : []; on = 0; draw();
    });
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { on = Math.min(on + 1, items.length - 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { on = Math.max(on - 1, 0); draw(); e.preventDefault(); }
      else if (e.key === "Enter" && items[on]) { e.preventDefault(); pick(items[on]); }
      else if (e.key === "Escape") { box.hidden = true; input.blur(); }
    });
    input.addEventListener("focus", () => { if (input.value.trim()) draw(); index().catch(() => {}); });
    document.addEventListener("click", e => { if (!box.contains(e.target) && e.target !== input) box.hidden = true; });
  }

  const I = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    earn: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    order: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    bo: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
    chart: '<path d="M7 4v16M17 6v12"/><rect x="4.5" y="8" width="5" height="7" rx="1"/><rect x="14.5" y="9" width="5" height="5" rx="1"/>',
    mkt: '<path d="M3 3v18h18"/><path d="M7 14l3-3 3 3 5-6"/>',
    str: '<rect x="3" y="13" width="4" height="8" rx="1"/><rect x="10" y="8" width="4" height="13" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>',
    rank: '<path d="M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21.1l1.5-7L2 9.3l7-.8z"/>',
    scr: '<path d="M3 5h18M6 12h12M10 19h4"/>',
    heat: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
    about: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    srch: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  };
  const svg = (p, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  // [path, label, short label, icon, description]
  const TABS = [
    ["earnings/", "Earnings", "Earnings", I.earn, "Every quarterly result, graded"],
    ["orders/", "Order wins", "Orders", I.order, "Live order wins and their size"],
    ["charts/", "Charts", "Charts", I.chart, "Full charts: drawing tools, indicators, every order, result, split and bonus"],
    ["market/", "Market", "Market", I.mkt, "Is it a good time to buy? Safety light, breadth, indices, index valuation, your own index"],
    ["strength/", "Sector strength", "Strength", I.str, "Which industries and indices lead the market"],
    ["screener/?v=inst", "FII + DII buying", "FII + DII", I.scr, "Stocks institutions keep adding"],
    ["about/", "About", "About", I.about, "Who we are, where the numbers come from"],
  ];
  // Earnings has 4 views; the full table (screener/) and heatmap (heatmap/) are their own pages but sit under Earnings
  const EARN_VIEWS = [["earnings/", "Results"], ["screener/", "Full table"], ["heatmap/", "Heatmap"], ["pead/", "PEAD"], ["earnings/?v=upcoming", "Upcoming"]];
  const here = (() => {
    const p = location.href.replace(/[?#].*$/, "");
    if (!p.startsWith(ROOT)) return "";
    const rest = p.slice(ROOT.length);
    if (rest.startsWith("s/") || rest.startsWith("stock/")) return "s/";
    if (rest.startsWith("screener/") && new URLSearchParams(location.search).get("v") === "inst") return "screener/?v=inst";
    if (rest.startsWith("screener/") || rest.startsWith("heatmap/") || rest.startsWith("pead/")) return "earnings/";
    if (rest.startsWith("valuation/")) return "market/";   // Valuation is a view of the Market tab
    return (TABS.find(t => t[0] && rest.startsWith(t[0])) || [""])[0];
  })();

  function header() {
    const h = document.createElement("header");
    h.className = "mmh";
    h.innerHTML = `<div class="in"><div class="row1">
        <a class="brand" href="${ROOT}"><img src="${ROOT}logo.png" alt=""><span>MARKET MINT</span></a>
        <div class="tools"><button type="button" class="tbtn" aria-haspopup="true" aria-expanded="false">${svg(I.more ? '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>' : "", 18)}<span>Products</span><i>▾</i></button>
          <div class="tmenu" hidden>${[["Pages",[0,1,2,5,6]],["Tools",[3,4,7]]].map(g => `<div class="tcol"><div class="tgh">${g[0]}</div>${g[1].map(i => TABS[i]).filter(Boolean).map(t => `<a href="${ROOT}${t[0]}" class="${t[0] === here ? "on" : ""}"><span class="ti">${svg(t[3], 18)}</span><span class="tt">${t[1]}</span></a>`).join("")}</div>`).join("")}</div></div>
        <nav class="tabs" aria-label="Sections">${TABS.map(t => `<a href="${ROOT}${t[0]}" class="${t[0] === here ? "on" : ""}" title="${t[1]}" aria-label="${t[1]}">${svg(t[3])}<span>${t[1]}</span></a>`).join("")}</nav>
        <label class="hs">${svg(I.srch, 16)}<input type="search" placeholder="Search any NSE stock" autocomplete="off" aria-label="Search stocks"></label>
        <span class="mmlive" hidden></span>
        <a class="join" href="${TG}" target="_blank" rel="noopener">Join Telegram</a></div></div>`;
    document.body.prepend(h);
    const tb = h.querySelector(".tbtn"), tm = h.querySelector(".tmenu");
    tb.onclick = e => { e.stopPropagation(); tm.hidden = !tm.hidden; tb.setAttribute("aria-expanded", String(!tm.hidden)); };
    document.addEventListener("click", e => { if (!e.target.closest(".tools")) { tm.hidden = true; tb.setAttribute("aria-expanded", "false"); } });
    document.addEventListener("keydown", e => { if (e.key === "Escape") tm.hidden = true; });
    // wait for the whole page: pages with their own (versioned) mmsync.js tag must not also get an old cached copy
    const addSync = () => { if (!window.MMSync && !document.querySelector('script[src*="mmsync.js"]')) { const sc = document.createElement("script"); sc.src = ROOT + "assets/mmsync.js"; document.head.appendChild(sc); } };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addSync); else addSync();
    // the Products menu must stay on the screen (on tablets it spilled 90px off the right edge)
    tb.addEventListener("click", () => requestAnimationFrame(() => { if (tm.hidden) return; tm.style.marginLeft = "";
      const over = tm.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
      if (over > 0) tm.style.marginLeft = -over + "px"; }));
    attachSearch(h.querySelector(".hs input"));
    // phone bottom bar: 4 main sections + More
    const main = TABS.slice(0, 4), rest = TABS.slice(4);
    const b = document.createElement("nav");
    b.className = "mmb"; b.setAttribute("aria-label", "Sections");
    b.innerHTML = main.map(t => `<a href="${ROOT}${t[0]}" class="${t[0] === here ? "on" : ""}">${svg(t[3])}${t[2]}</a>`).join("")
      + `<button class="${rest.some(t => t[0] === here) ? "on" : ""}">${svg(I.more)}More</button>`;
    const sh = document.createElement("div");
    sh.className = "mmsheet"; sh.hidden = true;
    sh.innerHTML = `<div class="box"><b>More sections</b>${rest.map(t => `<a href="${ROOT}${t[0]}"><span>${svg(t[3])}</span><div>${t[1]}<small>${t[4]}</small></div></a>`).join("")}</div>`;
    b.querySelector("button").onclick = () => { sh.hidden = false; };
    sh.onclick = e => { if (e.target === sh) sh.hidden = true; };
    document.body.append(b, sh);
    // Full table / Heatmap pages draw the Earnings views switch in their own title row (site/season_pages.py)
  }
  function earnViews(on) {
    return `<span class="seg2" aria-label="Earnings views">${EARN_VIEWS.map(([p, t]) => `<a href="${ROOT}${p}" class="${p === on ? "on" : ""}">${t}</a>`).join("")}</span>`;
  }

  function footer() {
    if (document.querySelector("footer.mmf")) return;
    const f = document.createElement("footer");
    f.className = "mmf wrap";
    f.innerHTML = `<b>Disclaimer:</b> Market Mint is not registered with SEBI as an investment adviser or research analyst. Everything on this site is for learning and research only,
      not a recommendation to buy or sell any stock. Do your own research or talk to a SEBI-registered adviser before you invest.
      Numbers come from NSE filings, NSE bhavcopy, niftyindices.com and Yahoo Finance and can have gaps or delays. <span id="mmUpd"></span>
      <br><a href="${ROOT}about/">About Market Mint</a> · <a href="${TG}" target="_blank" rel="noopener">Join us on Telegram</a>`;
    document.body.appendChild(f);
    if (updAt) updated(updAt);
  }
  // pages call MM.updated(date or "YYYY-MM-DD HH:MM") once their data is in: shown in the footer and in any [data-upd] spot
  let updAt = null;
  function updated(t) {
    if (!t) return;
    updAt = t;
    const s = fmtWhen(t);
    const e = document.getElementById("mmUpd");
    if (e) e.textContent = "Data updated " + s + ".";
    document.querySelectorAll("[data-upd]").forEach(x => x.textContent = "Updated " + s + ".");
  }
  function fmtWhen(t) {
    t = String(t);
    const d = fmtDate(t), hm = t.match(/[ T](\d{2}):(\d{2})/);
    if (!hm) return d;
    const h = +hm[1];
    return `${d}, ${(h % 12) || 12}:${hm[2]} ${h >= 12 ? "PM" : "AM"}`;
  }

  // simple SVG line chart; points = numbers; marks = [{i, label, kind}]; base = draw a dotted line at this value
  function lineChart(points, { w = 760, h = 240, marks = [], labels = [], base = null, id = "g" } = {}) {
    const P = { l: 8, r: 54, t: 12, b: 22 };
    const ok = points.filter(v => v != null);
    if (ok.length < 2) return "";
    let lo = Math.min(...ok, base ?? Infinity), hi = Math.max(...ok, base ?? -Infinity);
    if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const X = i => P.l + i * (w - P.l - P.r) / (points.length - 1);
    const Y = v => P.t + (hi - v) * (h - P.t - P.b) / (hi - lo);
    const up = ok[ok.length - 1] >= ok[0];
    const col = up ? "var(--up)" : "var(--down)";
    let d = "";
    points.forEach((v, i) => { if (v != null) d += (d ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); });
    const grid = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const v = hi - f * (hi - lo), y = Y(v);
      return `<line x1="${P.l}" x2="${w - P.r}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="${w - P.r + 6}" y="${y + 4}" font-size="11" fill="var(--muted)">${v >= 1000 ? Math.round(v).toLocaleString("en-IN") : v.toFixed(v >= 100 ? 0 : 1)}</text>`;
    }).join("");
    const bl = base != null ? `<line x1="${P.l}" x2="${w - P.r}" y1="${Y(base)}" y2="${Y(base)}" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${P.l + 4}" y="${Y(base) - 5}" font-size="11" font-weight="700" fill="var(--amber)">pivot ${base.toFixed(1)}</text>` : "";
    const lab = labels.map(([i, t]) => `<text x="${X(i)}" y="${h - 4}" font-size="11" fill="var(--muted)" text-anchor="${i === 0 ? "start" : i >= points.length - 1 ? "end" : "middle"}">${esc(t)}</text>`).join("");
    const mk = marks.filter(m => points[m.i] != null).map(m => {
      const x = X(m.i), y = Y(points[m.i]);
      return m.kind === "result"
        ? `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" transform="rotate(45 ${x} ${y})" fill="var(--teal)" stroke="var(--card)" stroke-width="2"><title>${esc(m.label)}</title></rect>`
        : `<circle cx="${x}" cy="${y}" r="5.5" fill="var(--amber)" stroke="var(--card)" stroke-width="2"><title>${esc(m.label)}</title></circle>`;
    }).join("");
    const last = ok[ok.length - 1];
    const area = d + `L${X(points.length - 1)} ${h - P.b}L${X(points.findIndex(v => v != null))} ${h - P.b}Z`;
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Chart">
      <defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".16"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#${id})"/>${bl}<path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${X(points.length - 1)}" cy="${Y(last)}" r="3.5" fill="${col}"/>${mk}${lab}</svg>`;
  }
  const spark = (a, w = 96, h = 30) => {
    if (!a || a.length < 2) return "";
    const lo = Math.min(...a), hi = Math.max(...a);
    const p = a.map((v, i) => (i ? "L" : "M") + (i * w / (a.length - 1)).toFixed(1) + " " + (h - 2 - (v - lo) / ((hi - lo) || 1) * (h - 4)).toFixed(1)).join("");
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block"><path d="${p}" fill="none" stroke="${a[a.length - 1] >= a[0] ? "var(--up)" : "var(--down)"}" stroke-width="1.6"/></svg>`;
  };

  // breakout stage of a price line (same rule as the server's scan_more.stage)
  function stageOf(sr) {
    sr = sr.filter(v => v != null);
    if (sr.length < 80) return null;
    const last = sr[sr.length - 1], sma50 = sr.slice(-50).reduce((a, b) => a + b, 0) / 50;
    const pivot = Math.max(...sr.slice(-130, -10));
    const vs = last / pivot - 1;
    let st;
    if (last >= pivot) st = Math.min(...sr.slice(-11, -1)) < pivot ? "fresh" : last >= sma50 ? "climbing" : "played";
    else st = vs >= -0.15 && last >= sma50 * 0.97 ? "forming" : "below";
    return { stage: st, pivot, vs_pivot: vs };
  }

  // Share button: phone share sheet (WhatsApp, Telegram, ...) or copy the link on a computer.
  // <button class="shr" data-share-url="..." data-share-text="...">  - one click handler for every page
  function toast(msg) {
    let t = document.querySelector(".mmtoast");
    if (!t) { t = document.createElement("div"); t.className = "mmtoast"; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2200);
  }
  async function share(url, text) {
    if (navigator.share) { try { await navigator.share({ title: "Market Mint", text, url }); } catch (e) {} return; }
    try { await navigator.clipboard.writeText((text ? text + "\n" : "") + url); toast("Link copied, paste it anywhere to share"); }
    catch (e) { window.open("https://t.me/share/url?url=" + encodeURIComponent(url) + "&text=" + encodeURIComponent(text || ""), "_blank", "noopener"); }
  }
  const SHARE_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>';
  const shareBtn = (url, text, label = "") => `<button class="shr" type="button" data-share-url="${esc(url)}" data-share-text="${esc(text || "")}" title="Share" aria-label="Share">${SHARE_ICON}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-share-url]"); if (!b) return;
    e.preventDefault(); e.stopPropagation(); share(b.dataset.shareUrl, b.dataset.shareText);
  });

  // shared top-cards strip: MM.strip(el, title, asof, [{rk, pct, down, name, sub, bars, lines:[[label,value]], ft, href|click}])
  function strip(el, title, asof, items) {
    el.innerHTML = `<section class="panel strip"><h2 class="ph"><span>${esc(title)}</span><span class="muted" style="font-size:13px;font-weight:500">${esc(asof || "")}</span></h2><div class="cards">${items.map((r, i) =>
      `<${r.href ? "a href=\"" + r.href + "\"" : "div"} class="gc${r.down ? " dn" : ""}" data-i="${i}" title="${esc(r.tip || "Click to open")}" ${r.href ? 'style="text-decoration:none;color:inherit"' : ""}><span class="rk">#${i + 1}</span><span class="gp" title="${esc(r.ptip || "")}">${esc(r.pct)}</span><b>${esc(r.name)}</b><small>${esc(r.sub || "")}</small>${r.bars || ""}${(r.lines || []).map(l => `<div class="ln"><span>${esc(l[0])}</span><b style="display:inline;margin:0">${esc(l[1])}</b></div>`).join("")}${r.ft ? `<span class="ft">${esc(r.ft)}</span>` : ""}</${r.href ? "a" : "div"}>`).join("")}</div></section>`;
    el.querySelectorAll(".gc[data-i]").forEach(c => { const r = items[+c.dataset.i]; if (r.click) c.onclick = () => r.click(); });
  }
  // drag-to-resize table columns; widths are remembered per table (double-click a handle to reset)
  function resizable(t, key) {
    if (!t || !t.tHead || !t.tHead.rows[0]) return;
    const K = "mm-cw:" + key; let W = {}; try { W = JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) {}
    const ths = [...t.tHead.rows[0].cells], id = (th, i) => th.dataset.k || th.textContent.replace(/[↑↓]/g, "").trim() || String(i);
    const save = () => { try { localStorage.setItem(K, JSON.stringify(W)); } catch (e) {} };
    const apply = () => {
      if (!ths.some((th, i) => W[id(th, i)])) { t.style.tableLayout = ""; t.style.width = ""; ths.forEach(th => th.style.width = ""); return; }
      t.style.tableLayout = "fixed";
      ths.forEach((th, i) => { th.style.width = (W[id(th, i)] || Math.max(70, th.offsetWidth)) + "px"; });
      t.style.width = ths.reduce((s, th) => s + parseFloat(th.style.width), 0) + "px";
    };
    ths.forEach((th, i) => {
      if (th.querySelector(".rz")) return;
      const h = document.createElement("i"); h.className = "rz"; h.title = "Drag to resize · double-click to reset"; th.appendChild(h);
      h.onclick = e => e.stopPropagation();
      h.ondblclick = e => { e.stopPropagation(); W = {}; save(); apply(); };
      h.onpointerdown = e => {
        e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId);
        ths.forEach((x, j) => { if (!W[id(x, j)]) W[id(x, j)] = Math.max(70, x.offsetWidth); });
        t.style.tableLayout = "fixed"; const x0 = e.clientX, w0 = W[id(th, i)];
        h.onpointermove = m => { W[id(th, i)] = Math.max(60, Math.round(w0 + m.clientX - x0)); apply(); };
        h.onpointerup = () => { h.onpointermove = h.onpointerup = null; save(); };
      };
    });
    apply();
  }
  // every wide table on the site gets resizable columns automatically
  { let tmr = null; const sweep = () => { document.querySelectorAll("select[aria-label]:not([title]),input[aria-label]:not([title]),button[aria-label]:not([title])").forEach(x => x.title = x.getAttribute("aria-label")); document.querySelectorAll(".tscroll table, table.rt").forEach((t, i) => {
      if (!t.tHead || !t.tHead.rows[0] || t.tHead.rows[0].cells.length < 4 || t.tHead.querySelector(".rz") || t.classList.contains("ino")) return;
      resizable(t, location.pathname.replace(/\/$/, "").split("/").pop() + ":" + (t.id || i)); }); };
    new MutationObserver(() => { clearTimeout(tmr); tmr = setTimeout(sweep, 200); }).observe(document.documentElement, { childList: true, subtree: true }); }
  // every table with a few rows gets, automatically on every page (user rule, 29 Nov 2026):
  //  * click a column heading to sort it high-to-low, click again low-to-high, a third time to clear
  //  (the per-column filter boxes were tried and removed: not useful, user 29 Nov 2026)
  // Rows a page keeps behind "Show more" are loaded for you while a filter or sort is on.
  { const st = document.createElement("style");
    st.textContent = ".cfrow th{padding:4px 6px!important;background:var(--card);border-top:0;font-weight:400;cursor:default}.cfrow input{width:100%;min-width:54px;height:26px;border:1px solid var(--line);border-radius:7px;background:var(--card);color:var(--ink);font:inherit;font-size:12px;padding:0 7px;text-align:left}.cfrow input:focus{outline:2px solid var(--mint-d);outline-offset:-1px}.cfrow input.on{border-color:var(--mint-d);background:var(--soft)}"
      + "th.cs{cursor:pointer;user-select:none}th.cs:hover{color:var(--ink)}th.cs[data-sd=desc]::after{content:' \\25BC';font-size:10px;color:var(--mint-d)}th.cs[data-sd=asc]::after{content:' \\25B2';font-size:10px;color:var(--mint-d)}th.cs:not([data-sd])::after{content:' \\21C5';font-size:10px;opacity:.35}";
    document.head.appendChild(st);
    const NUM = s => { s = String(s).replace(/[−–]/g, "-").replace(/,/g, ""); const m = s.match(/-?\d+(\.\d+)?/); if (!m) return null; let v = +m[0]; if (/L\s*Cr/i.test(s)) v *= 1e5; return v; };
    const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
    const DATE = s => { const m = String(s).trim().match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{2,4}))?/); if (!m || !(m[2].toLowerCase() in MON)) return null;
      const now = new Date(); let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : now.getFullYear(); let d = new Date(y, MON[m[2].toLowerCase()], +m[1]);
      if (!m[3] && d > new Date(now.getTime() + 864e5)) d = new Date(y - 1, MON[m[2].toLowerCase()], +m[1]); return d.getTime(); };
    const cellText = (c, forSort) => { if (!c) return ""; const nm = c.querySelector(".co .t b"); if (nm) { const sm = c.querySelector(".co .t small"); return forSort ? nm.textContent : nm.textContent + " " + (sm ? sm.textContent : ""); } if (!c.querySelector("svg")) return c.textContent; const k = c.cloneNode(true); k.querySelectorAll("svg").forEach(x => x.remove()); return k.textContent; };
    const test = (q, txt) => {
      q = q.trim().toLowerCase(); if (!q) return true;
      let m = q.match(/^(>=|<=|>|<|=)\s*(-?[\d.,]+)/);
      if (m) { const v = NUM(txt), x = parseFloat(m[2].replace(/,/g, "")); if (v == null) return false; return m[1] === ">" ? v > x : m[1] === "<" ? v < x : m[1] === ">=" ? v >= x : m[1] === "<=" ? v <= x : v === x; }
      m = q.match(/^(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)$/);
      if (m) { const v = NUM(txt), a = parseFloat(m[1]), b = parseFloat(m[2]); return v != null && v >= Math.min(a, b) && v <= Math.max(a, b); }
      if (q[0] === "!") return !txt.toLowerCase().includes(q.slice(1).trim());
      return txt.toLowerCase().includes(q);
    };
    const STATE = {};
    function colTools(t, key) {
      const head = t.tHead; if (!head || !head.rows.length || t.closest(".pln")) return;   // P&L-style tables (rows are line items) are not sortable
      const hr = head.rows[0], n = hr.cells.length;
      if ([...hr.cells].some(c => c.colSpan > 1) || head.rows.length > 1 && !head.querySelector(".cfrow")) return;
      const S = STATE[key] = STATE[key] || { f: {}, sort: null };
      let expand = 0, tmr = null, obs = null;
      const build = () => {
        [...hr.cells].forEach((th, i) => {            // sort by clicking a heading (not where the page already sorts it itself)
          if (th.dataset.cs) { th.dataset.sd = S.sort && S.sort.i === i ? S.sort.d : ""; if (!th.dataset.sd) delete th.dataset.sd; return; }
          if (th.onclick || getComputedStyle(th).cursor === "pointer" || th.querySelector("button,a,select,input")) { th.dataset.cs = "x"; return; }
          th.dataset.cs = "1"; th.classList.add("cs"); th.title = (th.title ? th.title + " · " : "") + "Click to sort high to low, again for low to high, a third time to clear";
          th.addEventListener("click", e => { if (e.target.closest(".rz")) return;
            S.sort = !S.sort || S.sort.i !== i ? { i, d: "desc" } : S.sort.d === "desc" ? { i, d: "asc" } : null;
            expand = 0; [...hr.cells].forEach((x, j) => { if (x.dataset.cs === "1") { if (S.sort && S.sort.i === j) x.dataset.sd = S.sort.d; else delete x.dataset.sd; } }); apply(); });
          if (S.sort && S.sort.i === i) th.dataset.sd = S.sort.d;
        });
        head.querySelectorAll(".cfrow").forEach(r => r.remove());   // the per-column filter boxes were removed on request (29 Nov 2026); sorting stays
      };
      const apply = () => {
        const act = Object.keys(S.f).filter(i => (S.f[i] || "").trim());
        const tb = t.tBodies[0]; if (!tb) return;
        // group each data row with the detail rows that follow it
        const groups = []; for (const r of tb.rows) { if (r.cells.length >= n || !groups.length) groups.push([r]); else groups[groups.length - 1].push(r); }
        let any = false;
        for (const g of groups) {
          const r = g[0], isData = r.cells.length >= n;
          const ok = !isData || act.every(i => test(S.f[i], cellText(r.cells[i])));
          g.forEach(x => x.style.display = ok ? "" : "none");
        }
        if (S.sort) {
          const i = S.sort.i, dir = S.sort.d === "asc" ? 1 : -1;
          const data = groups.filter(g => g[0].cells.length >= n).map((g, k) => ({ g, k, tx: cellText(g[0].cells[i], true).trim() }));
          const dates = data.filter(x => DATE(x.tx) != null).length, nums = data.filter(x => NUM(x.tx) != null).length, filled = data.filter(x => x.tx).length || 1;
          const kind = dates / filled > .6 ? "d" : nums / filled > .5 ? "n" : "t";
          data.forEach(x => x.v = kind === "d" ? DATE(x.tx) : kind === "n" ? NUM(x.tx) : x.tx.toLowerCase());
          data.sort((a, b) => { const am = a.v == null || a.v === "", bm = b.v == null || b.v === ""; if (am || bm) return am && bm ? a.k - b.k : am ? 1 : -1;
            const c = kind === "t" ? a.v.localeCompare(b.v) * -dir : (a.v - b.v) * dir; return c || a.k - b.k; });
          // numbers and dates: first click = biggest / newest first. Text: first click = A to Z.
          const order = data.map(x => x.g), cur = groups.filter(g => g[0].cells.length >= n);
          if (order.some((g, k) => g !== cur[k])) { const tail = groups.filter(g => g[0].cells.length < n); [...order, ...tail].forEach(g => g.forEach(r => tb.appendChild(r))); }
        }
        if (act.length || S.sort) { const m = (t.closest(".panel,section,main") || document).querySelector("button.more"); if (m && !m.hidden && m.offsetParent !== null && expand++ < 80) setTimeout(() => m.click(), 0); }
        if (obs) obs.takeRecords();
      };
      build(); apply();
      obs = new MutationObserver(() => { clearTimeout(tmr); tmr = setTimeout(() => { build(); apply(); }, 60); });
      obs.observe(t, { childList: true, subtree: true });
    }
    let ft = null;
    const fsweep = () => document.querySelectorAll("table").forEach((t, i) => {
      if (t.dataset.cf || t.classList.contains("ino") || !t.tHead || !t.tHead.rows[0] || t.tHead.rows[0].cells.length < 3) return;
      if ([...t.tBodies].reduce((s, b) => s + b.rows.length, 0) < 5) return;
      t.dataset.cf = "1"; colTools(t, location.pathname.replace(/\/$/, "").split("/").pop() + ":" + (t.id || i));
    });
    new MutationObserver(() => { clearTimeout(ft); ft = setTimeout(fsweep, 300); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  // ---------- explain every dash: any "–" shown as a missing value gets a hover reason (site rule, 1 Dec 2026).
  // The reason comes from the column heading + row name (tables) or the label next to it (cards). A page can force its
  // own wording with data-why="..." on the dash or any parent. Dashes that are symbols (flat arrow in .zone) are skipped.
  { const RULES = [
      [/orders since|new orders/, "No new order wins announced since the company's last results."],
      [/m-?cap.*(÷|order)|mcap.*order/, "Not worked out: the market cap or the order book is missing, so the ratio cannot be calculated."],
      [/^(?!.*growth).*(book ÷|book.*revenue|order book)/, "Not worked out: the company has not disclosed an order book, or there is no yearly revenue to compare it with."],
      [/since results|day after/, "Not available yet: results are too recent, or the share has not traded since, so there is no price move to show."],
      [/results day|result day/, "No price recorded on results day: the share did not trade that day, or the date is not known."],
      [/grade/, "Not graded: a growth grade needs sales, operating profit and net profit for this quarter and the same quarter last year."],
      [/last \d+ quarters|trend/, "Not drawn: a trend needs at least two quarters of results."],
      [/debt.{0,4}\/.{0,4}equity|\bd\/e\b|debt to equity/, "Debt-to-equity is not shown: it is not used for banks and finance companies (borrowing is their business), or the balance sheet is missing."],
      [/ev\/ebitda|ev \/ ebitda/, "EV/EBITDA is not shown: banks and finance companies have no EBITDA, or EBITDA is zero or negative."],
      [/roce/, "ROCE is not shown: it is not used for banks and finance companies, or the company has no capital employed or profit to measure."],
      [/inventor/, "No inventory reported: this type of company (a bank or a services business) does not hold stock."],
      [/fcf ÷|fcf \/|fcf conversion/, "Not worked out: cash from operations is zero or negative (or missing), so free cash flow as a share of it has no meaning."],
      [/cagr|\/yr|per year/, "CAGR is not shown: it needs several years of history and a positive figure at both ends (growth from or to a loss is not meaningful)."],
      [/qoq/, "QoQ growth is not shown: the previous quarter is missing, was reported on a different basis, or was a loss (growth from a loss is not meaningful)."],
      [/yoy|growth|\bchg\b|change|vs\.? last/, "YoY growth is not shown: the same period a year earlier is missing, was reported on a different basis, or was a loss (growth from a loss is not meaningful)."],
      [/share of|pbt|tax rate|\btax\b/, "Not shown: profit before tax is zero, a loss, or missing for this period, so the share cannot be worked out."],
      [/p\/e|\bpe\b/, "No P/E: the company made a loss (or has no earnings to divide by), so the ratio has no meaning."],
      [/p\/b|\bpb\b|price.to.book/, "Price-to-book is not available: book value is missing or negative."],
      [/yield|dividend|\bdy\b/, "No dividend yield: the company has not paid a dividend recently, or we have no dividend data."],
      [/roe|roce|return on/, "Not available: needs positive profit and equity, or the company has not filed the figures."],
      [/opm|margin/, "Margin is not shown: revenue or operating profit is missing for this period (banks and finance companies do not report an operating margin)."],
      [/promoter|holding|shareholding|\bfii\b|\bdii\b|\bmf\b|mutual|public/, "Shareholding is not available: the company has not filed it for this quarter, or it has no identified promoter."],
      [/order|backlog|book-to-bill|\bbr\b|annual value|duration|% of (yearly )?revenue|vs revenue|size/, "Not available: the company did not disclose the order value or period, or there is no yearly revenue to compare it with."],
      [/market cap|m\.?cap|\bmcap\b|cap\b/, "Market cap is not available: the price or share count is missing."],
      [/revenue|sales|income|profit|ebitda|\bpat\b|\beps\b|\bnp\b|expense|cost|tax|interest|depreciation|cash|fcf|capex|borrow|debt|equity|assets|liabilit|reserve|capital|payable|receivable|inventor|invest/, "The company's filing does not report this line for this period, or it does not apply to this type of company (for example banks have no EBITDA)."],
      [/1y|1m|3m|6m|5y|return|r1y|52|high|low|since|day after|d1|performance/, "Not available yet: the share has not traded for long enough, or the price needed for this comparison is missing."],
      [/rising|falling|advance|decline|breadth|above 50|above 200|adv\b|dec\b/, "Market breadth is not available yet: it is worked out after the market closes."],
      [/price|₹|close|ltp|\bp\b|last|open|entry|pivot|\bday\b/, "Price is not available: the share has not traded recently or is not listed on this date."],
      [/\brs\b|rank|rating|score|grade|stage|setup|breakout|strength|zone|signal/, "Not rated yet: needs about a year of price history, or fresh quarterly results."],
      [/result|quarter|\bq[1-4]\b|\bfy\b|date|when|period|filed/, "The company has not reported this yet, or the filing date is not known."],
      [/light|health|market/, "Not available yet: updated after the market closes."]
    ];
    const DEF = "Not available: the source did not have this figure for this company or period.";
    const SKIP = /^(SCRIPT|STYLE|TEXTAREA|OPTION|TITLE|BUTTON|INPUT|SELECT|NOSCRIPT)$/;
    const clean = s => String(s || "").replace(/\s+/g, " ").trim().slice(0, 80).toLowerCase();
    const label = sp => {                              // heading + row name for a table cell, or the label beside a card value
      const td = sp.closest("td,th");
      if (td && td.closest("table")) {
        const t = td.closest("table"), row = td.parentElement; let col = 0;
        for (const c of row.cells) { if (c === td) break; col += c.colSpan || 1; }
        let h = "";
        const hr = t.tHead && t.tHead.rows.length ? t.tHead.rows[t.tHead.rows.length - 1] : [...t.rows].find(r => r.cells.length > 1 && [...r.cells].every(c => c.tagName === "TH")); if (hr) { let a = 0; for (const c of hr.cells) { if (col < a + (c.colSpan || 1)) { h = c.textContent; break; } a += c.colSpan || 1; } }
        const first = row.cells[0] && row.cells[0] !== td ? row.cells[0].textContent : "";
        return [clean(h), clean(first)];
      }
      let n = sp.parentElement, s = "";
      for (let i = 0; i < 3 && n && !s; i++, n = n.parentElement) {
        const kids = [...n.children]; const idx = kids.findIndex(k => k === sp || k.contains(sp));
        for (let j = idx - 1; j >= 0 && !s; j--) { const t = clean(kids[j].textContent); if (t && t !== "–") s = t; }
        if (!s) { const l = n.querySelector("small,label,.k,.lbl"); if (l && !l.contains(sp)) s = clean(l.textContent); }
      }
      return [s];
    };
    const PERIOD = /^(q[1-4]|fy|h[12]|ttm|\d{4}|(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\b|\d{1,2} )/;
    const why = sp => {
      const o = sp.closest("[data-why]"); if (o) return o.dataset.why;
      const [h, r] = label(sp);
      const find = c => { for (const [re, w] of RULES) if (re.test(c)) return w; return null; };
      if (r === undefined) return find(h) || DEF;                // card value: label beside it
      if (h && !PERIOD.test(h)) return find(h) || DEF;           // normal table: the column heading says what it is
      return find(r || "") || DEF;                               // line-item table: the row name says what it is
    };
    const mark = root => {
      if (!root || root.nodeType !== 1 && root.nodeType !== 11) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.data.trim() === "–" ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), hit = [];
      for (let n; (n = w.nextNode());) hit.push(n);
      hit.forEach(n => {
        const p = n.parentElement; if (!p || SKIP.test(p.tagName) || p.closest("svg,.zone,.mmlogo,[data-nodash],header,nav,.hs,.dsh")) return;
        if (p.closest("[title]") && p.closest("[title]") !== p && !p.closest("td,th")) { /* a tip already explains the whole block */ if (p.title) return; }
        if (p.title) return;
        const sp = document.createElement("span"); sp.className = "dsh"; n.parentNode.replaceChild(sp, n); sp.appendChild(n);
        sp.title = why(sp);
      });
    };
    const st = document.createElement("style"); st.textContent = ".dsh{cursor:help;border-bottom:1px dotted currentColor;text-decoration:none}"; document.head.appendChild(st);
    let q = new Set(), tm = 0;
    const flush = () => { tm = 0; const l = [...q]; q = new Set(); l.forEach(r => { if (r.isConnected) mark(r); }); };
    const go = () => { mark(document.body); new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(x => { if (x.nodeType === 1) q.add(x); else if (x.nodeType === 3 && x.parentElement) q.add(x.parentElement); }); if (!tm) tm = setTimeout(flush, 120); }).observe(document.body, { childList: true, subtree: true }); };
    if (!/\/charts\/?$/.test(location.pathname)) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go(); }
    // phones have no hover: tapping a dash opens the same reason in a small bubble
    let bub = null, bt = 0;
    document.addEventListener("click", e => {
      const d = e.target.closest && e.target.closest(".dsh");
      if (bub) { bub.remove(); bub = null; clearTimeout(bt); }
      if (!d || !d.title) return;
      e.stopPropagation();
      bub = document.createElement("div"); bub.textContent = d.title;
      bub.style.cssText = "position:fixed;z-index:99999;max-width:min(280px,86vw);background:#1b2430;color:#fff;font:500 12.5px/1.45 system-ui,sans-serif;padding:9px 12px;border-radius:9px;box-shadow:0 6px 24px rgba(0,0,0,.25);text-align:left;pointer-events:none";
      document.body.appendChild(bub);
      const r = d.getBoundingClientRect(), w = bub.offsetWidth, h = bub.offsetHeight;
      bub.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
      bub.style.top = (r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8) + "px";
      bt = setTimeout(() => { if (bub) { bub.remove(); bub = null; } }, 5000);
    }, true);
    window.MMdash = { mark, why };
  }
  // label for an order a later filing cancelled / amended / updated (rows carry st + was)
  const ost = o => {
    if (!o || !o.st) return "";
    const cx = o.st === "cancelled", was = o.was ? "was " + crs(o.was) : "";
    const t = cx ? "A later filing cancelled this order. It is not counted in totals." : o.st === "updated" ? "A later filing updated this order" + (was ? ", " + was : "") : "A later filing amended the terms of this order";
    return `<span class="ost${cx ? " cx" : ""}" title="${esc(t)}">${cx ? "Cancelled" : o.st === "updated" ? "Updated" + (was ? " · " + was : "") : "Amended"}</span>`;
  };
  // an order link to NSE's data file opens as code: say so beside it
  const noPdf = u => /REG30_PARA_B[^/]*\.xml$/i.test(u || "") ? `<span class="nopdf" style="display:inline-block;align-self:center;font-size:12px;font-weight:500;color:var(--muted)" title="The company's PDF letter has not been matched to this order yet, so the link opens NSE's raw data file, which looks like code.">No PDF letter yet: opens NSE's data file</span>` : "";
  window.MM = { noPdf, ost, strip, resizable, rtName, rtPill, smallBase, share, shareBtn, toast, ROOT, DATA, TG, esc, inr, crs, pct, cls, capOf, stockUrl, fmtDate, fmtShort, index, getJSON, attachSearch, lineChart, spark,
                TABS, svg, I, logo, co, STAGE, stagePill, stageOf, updated, earnViews,
                live, applyLive, onLive, pushLive, liveOpen, liveShown, _liveNow: () => liveD };
  // Show which filters are on: a filter that differs from its starting value gets a green outline,
  // and a Filters menu button turns green while any filter inside it is changed.
  { const base = new WeakMap(), SEL = "select, input[type=number], input[type=text], input[type=search], input[type=range], input[type=checkbox]";
    const skip = e => e.closest("header, nav, .hs, .pg, table, #modal, .md, .tip") || /sort|^ps$|^page/i.test((e.id || "") + " " + (e.getAttribute("aria-label") || ""));
    const val = e => e.type === "checkbox" ? (e.checked ? "1" : "0") : e.value;
    const isOn = e => {
      if (e.tagName === "SELECT") { if (e.options[0] && e.options[0].value === "" && e.selectedIndex > 0) return true; return base.has(e) && e.value !== base.get(e) && !!e.closest(".tool, .fpan, .fbar"); }
      if (e.type === "search" || e.type === "text") return e.value.trim() !== "";
      return base.has(e) && val(e) !== base.get(e) && (e.type === "checkbox" || val(e) !== "");
    };
    let settled = false, tm = null;
    const refresh = () => {
      const all = [...document.querySelectorAll(SEL)].filter(e => !skip(e));
      all.forEach(e => { if (settled && !base.has(e)) base.set(e, val(e)); });
      all.forEach(e => { if (e.type !== "checkbox") e.classList.toggle("mm-on", isOn(e)); });
      document.querySelectorAll(".cm").forEach(w => { const m = w.querySelector(".fpan"), b = w.querySelector(":scope > button"); if (m && b) b.classList.toggle("mm-on", [...m.querySelectorAll(SEL)].some(isOn)); });
    };
    const soon = () => { clearTimeout(tm); tm = setTimeout(refresh, 60); };
    ["input", "change", "click"].forEach(t => document.addEventListener(t, soon, true));
    const settle = () => setTimeout(() => { document.querySelectorAll(SEL).forEach(e => { if (!base.has(e)) base.set(e, val(e)); }); settled = true; refresh(); setInterval(refresh, 800); }, 2500);
    if (document.readyState === "complete") settle(); else window.addEventListener("load", settle);
  }
  header();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", footer); else footer();
})();
