(() => {
  "use strict";

  const C = window.CONFIG;
  const DAYS = window.DAYS || {};
  const POOL = window.POOL;
  const MOODS = ["🥰", "😊", "🙂", "😴", "🥺", "😢", "😤"];
  const WEEK = "日一二三四五六";
  const STORE_KEY = "jy-supply-v1";

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);

  // ---------- 日期工具（一律用台北時間） ----------
  const toUTC = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (s, n) => new Date(toUTC(s) + n * 864e5).toISOString().slice(0, 10);
  const diffDays = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
  const weekday = (s) => WEEK[new Date(toUTC(s)).getUTCDay()];
  const md = (s) => { const [, m, d] = s.split("-").map(Number); return `${m}/${d}`; };
  const taipeiToday = () =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  // ?d=2027-01-01 可以模擬某一天（只在自己電腦上測試時有效，上線後她沒辦法用這招偷看）
  const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
  const fakeDay = isLocal ? params.get("d") : null;
  // 編輯器裡的手機預覽：不存任何紀錄，內容由編輯器即時送進來
  const PREVIEW = isLocal && params.has("preview");
  const TODAY = /^\d{4}-\d{2}-\d{2}$/.test(fakeDay || "") ? fakeDay : taipeiToday();

  const TOTAL = diffDays(C.start, C.end) + 1;
  const DATES = Array.from({ length: TOTAL }, (_, i) => addDays(C.start, i));

  // ---------- 本機狀態 ----------
  const state = (() => {
    try { return Object.assign({ read: {}, tasks: {}, replies: {}, pending: [] }, JSON.parse(localStorage.getItem(STORE_KEY))); }
    catch { return { read: {}, tasks: {}, replies: {}, pending: [] }; }
  })();
  const save = () => { if (PREVIEW) return; try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* 無痕模式存不了也沒關係 */ } };

  // ---------- 每天的內容 ----------
  function entryFor(date) {
    const i = DATES.indexOf(date);
    const custom = DAYS[date] || {};
    return {
      date,
      dayNo: i + 1,
      title: custom.title || `第 ${i + 1} 天的補給`,
      letter: custom.letter || POOL.letters[i % POOL.letters.length],
      task: custom.task || POOL.tasks[(i * 7) % POOL.tasks.length],
      // photos 可以是 ["photos/a.jpg"] 或 [{ src: "photos/a.jpg", caption: "說明" }]；舊寫法 photo: "..." 也可以
      photos: [].concat(custom.photos || custom.photo || []).map((p) => (typeof p === "string" ? { src: p, caption: "" } : p)),
      badge: custom.badge || "",
      effect: custom.effect || "",
      gift: custom.gift || null,
      giftBox: custom.giftBox || null,
      special: !!custom.special,
    };
  }

  // ---------- 小提示 ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2400);
  }

  // ---------- 倒數與進度 ----------
  function renderHero() {
    const left = diffDays(TODAY, C.end);
    const passed = Math.min(Math.max(diffDays(C.start, TODAY), 0), TOTAL - 1);
    const pct = TODAY < C.start ? 0 : Math.round((passed / (TOTAL - 1)) * 100);

    if (TODAY < C.start) {
      $("cdLabel").textContent = "補給站開張倒數";
      $("cdNum").textContent = diffDays(TODAY, C.start);
      $("heroSub").textContent = `${md(C.start)} 皓宇入營那天，第一封信就會解密`;
    } else if (left > 0) {
      $("cdLabel").textContent = "距離皓宇回家還有";
      $("cdNum").textContent = left;
    } else {
      $("cdLabel").textContent = left === 0 ? "就是今天！" : "任務完成";
      $("cdNum").textContent = "🏠";
      $("heroSub").textContent = "皓宇回家了，謝謝靖芸寶貝一路的補給 💚";
    }
    requestAnimationFrame(() => {
      $("marchFill").style.width = pct + "%";
      $("marchSoldier").style.left = pct + "%";
      $("marchPct").textContent = pct + "%";
    });
  }

  // ---------- 日曆格子 ----------
  function cellState(date) {
    if (date > TODAY) return "locked";
    if (date === TODAY) return "today";
    if ((state.replies[date] || []).length) return "replied";
    if (state.read[date]) return "read";
    return "open";
  }

  function paintCell(btn) {
    const date = btn.dataset.date;
    const e = entryFor(date);
    const s = cellState(date);
    btn.className = "cell " + (s === "today" ? "open today" : s === "read" || s === "replied" ? "open " + s : s);
    if (e.special) btn.classList.add("special");
    const icon = btn.querySelector(".cell-icon");
    icon.textContent = s === "replied" ? "💌" : state.tasks[date] ? "✅" : s === "read" ? "📖" : "✉️";
    btn.setAttribute("aria-label", `${md(date)} ${s === "locked" ? "尚未解密" : e.title}`);
  }

  function renderBoard() {
    const board = $("board");
    board.textContent = "";
    let monthKey = "", grid;
    for (const date of DATES) {
      const key = date.slice(0, 7);
      if (key !== monthKey) {
        monthKey = key;
        const sec = document.createElement("section");
        sec.className = "month";
        const h = document.createElement("h3");
        const [y, m] = key.split("-").map(Number);
        h.textContent = `${y} · ${String(m).padStart(2, "0")}`;
        const small = document.createElement("small");
        small.textContent = `${m} 月`;
        h.appendChild(small);
        grid = document.createElement("div");
        grid.className = "grid";
        sec.append(h, grid);
        board.appendChild(sec);
      }
      const e = entryFor(date);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.date = date;
      const d = document.createElement("span"); d.className = "cell-date"; d.textContent = md(date);
      const w = document.createElement("span"); w.className = "cell-week"; w.textContent = "週" + weekday(date);
      const ic = document.createElement("span"); ic.className = "cell-icon";
      btn.append(d, w, ic);
      if (e.badge) { const b = document.createElement("span"); b.className = "badge"; b.textContent = e.badge; btn.appendChild(b); }
      paintCell(btn);
      btn.addEventListener("click", () => onCellClick(date));
      grid.appendChild(btn);
    }
    const todayCell = board.querySelector(".cell.today");
    if (todayCell) setTimeout(() => todayCell.scrollIntoView({ block: "center", behavior: "smooth" }), 600);
  }

  function refreshCell(date) {
    const btn = document.querySelector(`.cell[data-date="${date}"]`);
    if (btn) paintCell(btn);
  }

  function onCellClick(date) {
    if (date > TODAY) {
      const lines = POOL.teases;
      toast(lines[Math.floor(Math.random() * lines.length)].replace("{d}", md(date)));
      return;
    }
    openLetter(date);
  }

  // ---------- 信件視窗 ----------
  let current = null, mood = "";

  function openModal(id) {
    const m = $(id);
    m.hidden = false;
    document.body.style.overflow = "hidden";
    m.querySelector(".letter").scrollTop = 0;
  }
  function closeModal(m) {
    m.hidden = true;
    document.body.style.overflow = "";
  }
  document.querySelectorAll(".modal").forEach((m) =>
    m.addEventListener("click", (ev) => { if (ev.target.closest("[data-close]")) closeModal(m); }));
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") document.querySelectorAll(".modal:not([hidden])").forEach(closeModal);
  });

  function openLetter(date, opts = {}) {
    const e = entryFor(date);
    current = date;
    mood = "";
    $("lMeta").textContent = `DAY ${String(e.dayNo).padStart(3, "0")} · ${md(date)}（${weekday(date)}）`;
    $("lTitle").textContent = e.title;
    $("lBody").textContent = e.letter;
    $("lTask").textContent = e.task;

    const box = $("lPhotos");
    box.textContent = "";
    for (const p of e.photos) {
      const fig = document.createElement("figure");
      fig.className = "polaroid";
      const img = document.createElement("img");
      img.src = p.src;
      img.alt = p.caption || "";
      img.loading = "lazy";
      img.onerror = () => fig.remove();
      fig.appendChild(img);
      if (p.caption) {
        const cap = document.createElement("figcaption");
        cap.textContent = p.caption;
        fig.appendChild(cap);
      }
      box.appendChild(fig);
    }

    $("lTaskDone").checked = !!state.tasks[date];
    $("lStamp").hidden = !state.tasks[date];
    $("lReply").value = "";
    $("lStatus").textContent = C.endpoint ? "" : "（測試模式：還沒接上信箱，回信只會存在這支手機）";
    renderMoods();
    renderHistory();

    $("lGift").hidden = !e.gift;
    if (e.gift) {
      $("lGiftEmoji").textContent = e.gift.emoji || "🎁";
      $("lGiftText").textContent = e.gift.text || "";
    }

    setupGiftBox(e.giftBox, opts.keepScroll);

    state.read[date] = true;
    save();
    refreshCell(date);
    const keepScroll = opts.keepScroll ? $("modal").querySelector(".letter").scrollTop : 0;
    openModal("modal");
    if (keepScroll) $("modal").querySelector(".letter").scrollTop = keepScroll;
    if (e.effect && opts.effect !== false) rain(e.effect);
  }

  // ---------- 可以拆開的禮物盒 ----------
  let boxTimer;
  function setupGiftBox(g, keepState) {
    const wrap = $("lBoxWrap");
    wrap.hidden = !g;
    if (!g) return;
    $("invTo").textContent = g.to || "";
    // 標題有「兌換」就當作兌換券，卡片上方顯示 COUPON
    $("invKicker").textContent = g.kicker || (/兌換/.test(g.title || "") ? "COUPON" : "INVITATION");
    $("invTitle").textContent = g.title || "";
    $("invSub").textContent = g.sub || "";
    $("invLines").textContent = [].concat(g.lines || []).join("\n");
    $("invFrom").textContent = g.from || "";
    // 編輯器即時預覽時，已經拆開的就維持拆開
    if (keepState && !$("lInvite").hidden) return;
    clearTimeout(boxTimer);
    $("lBox").classList.remove("opened");
    $("lBox").hidden = false;
    $("lBoxHint").hidden = false;
    $("lInvite").hidden = true;
  }
  $("lBox").addEventListener("click", () => {
    const box = $("lBox");
    if (box.classList.contains("opened")) return;
    box.classList.add("opened");
    $("lBoxHint").hidden = true;
    rain("gift");
    boxTimer = setTimeout(() => {
      box.hidden = true;
      $("lInvite").hidden = false;
      $("lInvite").scrollIntoView({ block: "center", behavior: "smooth" });
    }, 850);
  });

  // ---------- 飄落特效 ----------
  const EFFECTS = {
    valentine: ["🌹", "🍫", "🌹", "💕", "🍫", "🌹"],
    hearts: ["💚", "💕", "💗", "💚"],
    birthday: ["🎂", "🎉", "🎈", "🎁", "✨"],
    fireworks: ["🎆", "🎇", "✨", "🎉"],
    home: ["🎉", "🏠", "💚", "🎊", "✨"],
    gift: ["✨", "🎄", "⭐", "❄️", "✨", "💍"],
  };
  function rain(kind) {
    const set = EFFECTS[kind];
    if (!set || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = document.createElement("div");
    box.className = "rain";
    for (let i = 0; i < 36; i++) {
      const s = document.createElement("span");
      s.textContent = set[i % set.length];
      s.style.left = Math.random() * 100 + "vw";
      s.style.fontSize = 18 + Math.random() * 22 + "px";
      s.style.animationDuration = 2.6 + Math.random() * 2.4 + "s";
      s.style.animationDelay = Math.random() * 1.6 + "s";
      s.style.setProperty("--spin", (Math.random() * 720 - 360).toFixed(0) + "deg");
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 7000);
  }

  function renderMoods() {
    const box = $("lMoods");
    box.textContent = "";
    for (const m of MOODS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mood";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(m === mood));
      b.textContent = m;
      b.addEventListener("click", () => { mood = mood === m ? "" : m; renderMoods(); });
      box.appendChild(b);
    }
  }

  function renderHistory() {
    const box = $("lHistory");
    box.textContent = "";
    for (const r of state.replies[current] || []) {
      const div = document.createElement("div");
      div.className = "past";
      const meta = document.createElement("div");
      meta.className = "past-meta";
      meta.textContent = `已寄出 ${r.mood || ""} · ${new Date(r.at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false })}`;
      div.append(meta, document.createTextNode(r.message));
      box.appendChild(div);
    }
  }

  $("lTaskDone").addEventListener("change", (ev) => {
    if (!current) return;
    if (ev.target.checked) {
      state.tasks[current] = true;
      $("lStamp").hidden = false;
      toast("任務達成！皓宇以妳為榮 🫡");
      send({ type: "task", date: current, day: DATES.indexOf(current) + 1, mood: "", taskDone: true, message: "（完成今日任務）" });
    } else {
      delete state.tasks[current];
      $("lStamp").hidden = true;
    }
    save();
    refreshCell(current);
  });

  $("lSend").addEventListener("click", async () => {
    const message = $("lReply").value.trim();
    if (!message && !mood) { toast("寫幾個字或選個心情再寄嘛～"); return; }
    const btn = $("lSend");
    btn.disabled = true;
    const payload = {
      type: "reply",
      date: current,
      day: DATES.indexOf(current) + 1,
      mood,
      taskDone: !!state.tasks[current],
      message,
    };
    const result = await send(payload);
    (state.replies[current] = state.replies[current] || []).push({ message, mood, at: Date.now() });
    save();
    $("lReply").value = "";
    mood = "";
    renderMoods();
    renderHistory();
    refreshCell(current);
    btn.disabled = false;
    $("lStatus").textContent =
      result === "sent" ? "已送達前線 📮 皓宇放假就會看到" :
      result === "queued" ? "現在網路不太穩，信先放在背包，下次打開會自動補寄" :
      "已存在這支手機（測試模式）";
  });

  // ---------- 寄信到 Google 試算表 ----------
  async function post(payload) {
    // text/plain 不會觸發跨網域預檢；no-cors 讀不到回應，但信會送到
    await fetch(C.endpoint, { method: "POST", mode: "no-cors", body: JSON.stringify(payload) });
  }

  async function send(payload) {
    if (!C.endpoint) return "local";
    payload.sentAt = new Date().toISOString();
    try { await post(payload); return "sent"; }
    catch { state.pending.push(payload); save(); return "queued"; }
  }

  async function flushPending() {
    if (!C.endpoint || !state.pending.length) return;
    const left = [];
    for (const p of state.pending) {
      try { await post(p); } catch { left.push(p); }
    }
    state.pending = left;
    save();
  }

  // ---------- 皓宇的收信區（網址加 ?hq） ----------
  function setupHQ() {
    openModal("hq");
    $("hqForm").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const status = $("hqStatus");
      const list = $("hqList");
      if (!C.endpoint) { status.textContent = "還沒在 content.js 填入 endpoint 網址喔"; return; }
      status.textContent = "收信中…";
      list.textContent = "";
      try {
        const url = C.endpoint + "?key=" + encodeURIComponent($("hqKey").value);
        const res = await fetch(url);
        const data = await res.json();
        if (!data.ok) { status.textContent = data.error || "密碼不對喔"; return; }
        status.textContent = `共 ${data.rows.length} 封`;
        renderHQ(data.rows);
      } catch {
        status.textContent = "收信失敗，檢查一下網路或 Apps Script 設定";
      }
    });
  }

  function renderHQ(rows) {
    const list = $("hqList");
    if (!rows.length) {
      const p = document.createElement("p"); p.className = "hq-empty"; p.textContent = "信箱還是空的，再等等她 🥺";
      list.appendChild(p);
      return;
    }
    const byDate = {};
    for (const r of rows) (byDate[r.date] = byDate[r.date] || []).push(r);
    for (const date of Object.keys(byDate).sort().reverse()) {
      const day = document.createElement("div");
      day.className = "hq-day";
      const h = document.createElement("h4");
      const e = DATES.includes(date) ? entryFor(date) : null;
      h.textContent = `${md(date)}（${weekday(date)}）${e ? "· " + e.title : ""}`;
      day.appendChild(h);
      for (const r of byDate[date]) {
        const div = document.createElement("div");
        div.className = "past";
        const meta = document.createElement("div");
        meta.className = "past-meta";
        meta.textContent = `${r.mood || ""} ${r.taskDone ? "✅ 任務完成" : ""} · ${r.time || ""}`;
        div.append(meta, document.createTextNode(r.message || ""));
        day.appendChild(div);
      }
      list.appendChild(day);
    }
  }

  // ---------- 啟動 ----------
  renderHero();
  renderBoard();
  flushPending();
  if (params.has("hq")) setupHQ();
  if (fakeDay && !PREVIEW) toast(`預覽模式：假裝今天是 ${md(TODAY)}`);

  if (PREVIEW) {
    window.addEventListener("message", (ev) => {
      if (ev.origin !== location.origin) return;
      const m = ev.data;
      if (!m || m.type !== "jy-preview" || !DATES.includes(m.date)) return;
      if (m.entry) DAYS[m.date] = m.entry; else delete DAYS[m.date];
      if (m.pool) Object.assign(POOL, m.pool);
      refreshCell(m.date);
      const badge = document.querySelector(`.cell[data-date="${m.date}"] .badge`);
      if (badge) badge.textContent = (m.entry && m.entry.badge) || "";
      const wasOpen = !$("modal").hidden && current === m.date;
      openLetter(m.date, { effect: m.effect, keepScroll: wasOpen });
    });
  }
})();
