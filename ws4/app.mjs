import icons from "./icons.js";
import {
  modes,
  keys,
  shuffle,
  prefix,
  correct,
  newState,
  select,
  makeRound,
  mark,
  total,
  hint,
  pieces,
} from "./engine.mjs";
const $ = (s) => document.querySelector(s),
  page = $("#page"),
  popup = $("#popup");
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icon = (id, n = 20) =>
  `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</svg>`;
const btn = (action, label, cls = "", attrs = "") =>
  `<button type="button" class="${cls}" data-do="${action}" ${attrs}>${label}</button>`;
const ib = (action, sym, label, cls = "") =>
  btn(
    action,
    icon(sym, 22),
    cls,
    `aria-label="${esc(label)}" title="${esc(label)}"`,
  );
let ctx,
  s,
  key,
  en,
  rows,
  notes,
  byId,
  view = "home",
  part = "A",
  mode = "flip",
  face = false,
  level = 0,
  cycle = 0,
  paused = false;
let warningTimer, statusTimer, utterance;
const tr = (a, b) => (en ? b : a);
const label = (m) =>
  ({
    flip: ["中英翻卡", "Flashcards"],
    match: ["詞義配對", "Match"],
    spell: ["聽寫", "Dictation"],
    read: ["跟讀課文", "Read aloud"],
    blank: ["填充", "Fill gaps"],
    puzzle: ["句子拼圖", "Rebuild"],
    choose: ["選背句", "Choose"],
    recite: ["遮字背誦", "Recite"],
    sounds: ["拼音表", "Sounds"],
    listen: ["聽音分類", "Listen"],
    prefix: ["補字首", "Add letters"],
    exam: ["模擬默書", "Mock test"],
    retry: ["錯題重練", "Retry mistakes"],
  })[m][+en];
const title = (p) =>
  ({
    A: ["詞語寶盒", "Word treasure"],
    B: ["故事劇場", "Story time"],
    C: ["背句挑戰", "Recite sentences"],
    D: ["拼音偵探", "Sound detective"],
  })[p][+en];
const partRows = (p) => rows.filter((q) => q.id[0] === p),
  stars = (p) => s.stars.filter((id) => id[0] === p).length;
const count = (p) => partRows(p).length;
const sound = (id, short = false) =>
  short
    ? ib("say:" + id, "Volume2", tr("朗讀", "Listen") + " " + id, "mini")
    : btn("say:" + id, icon("Volume2") + tr("聽一聽", "Listen"), "soft");
const qr = () =>
  ib("qr", "QrCode", tr("掃描影片 QR code", "Scan video QR code"), "qr");
const video = (tiny = false) =>
  `<a class="video ${tiny ? "small" : ""}" target="_blank" rel="noopener noreferrer" href="${esc(ctx.lesson.url)}">${icon("Youtube", tiny ? 21 : 24)}${tiny ? "YouTube" : tr("YouTube 跟讀", "Read with YouTube")}${tiny ? "" : icon("ExternalLink", 16)}</a>`;
function notify(msg) {
  clearTimeout(statusTimer);
  $("#notice").textContent = msg;
  statusTimer = setTimeout(() => ($("#notice").textContent = ""), 3300);
}
function warn(msg) {
  clearTimeout(warningTimer);
  $("#alert").textContent = msg;
  warningTimer = setTimeout(() => ($("#alert").textContent = ""), 5200);
}
function save() {
  if (paused) return;
  try {
    localStorage.setItem(key, JSON.stringify(s));
  } catch {
    paused = true;
    warn(
      tr(
        "儲存空間不足，只能在本頁練習。",
        "Storage unavailable. Progress is temporary.",
      ),
    );
  }
}
function stop() {
  cycle++;
  window.speechSynthesis?.cancel();
  utterance = null;
  document
    .querySelectorAll(".playing")
    .forEach((x) => x.classList.remove("playing"));
}
function talk(text, slow = false, el) {
  stop();
  const c = cycle,
    synth = window.speechSynthesis;
  const fail = () => {
    if (c === cycle) {
      stop();
      warn(
        tr(
          "裝置未能播放英語。請用 YouTube 跟讀，或按中文提示作答。",
          "No English audio. Use the school video or the written clues.",
        ),
      );
    }
  };
  if (!synth || !window.SpeechSynthesisUtterance) return fail();
  const voices = synth.getVoices(),
    voice =
      voices.find((v) => /^en[-_]GB/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang));
  if (voices.length && !voice) return fail();
  const u = new SpeechSynthesisUtterance(text);
  utterance = u;
  u.lang = voice?.lang || "en-GB";
  if (voice) u.voice = voice;
  u.rate = slow ? 0.65 : 0.89;
  u.onend = () => {
    if (c === cycle) {
      el?.classList.remove("playing");
      utterance = null;
    }
  };
  u.onerror = fail;
  try {
    el?.classList.add("playing");
    synth.speak(u);
  } catch {
    fail();
  }
}
window.addEventListener("pagehide", stop);
window.addEventListener("storage", (event) => {
  if (event.key === key) {
    paused = true;
    warn(
      tr(
        "另一頁更新了進度，請關閉後再進入。",
        "Progress changed in another tab. Please reopen.",
      ),
    );
  }
});
function bar() {
  document.documentElement.lang = en ? "en" : "zh-HK";
  document.title = `${tr("英文默書", "Dictation")} | ${ctx.lesson.title}`;
  $("header").innerHTML =
    `<div class="wrap top"><button data-do="home" class="brand"><img alt="" src="../mark.webp"><span>${tr("小學全方位學習平台", "Primary Learning Hub")}</span></button><div class="row compact">${view !== "home" ? video(true) : `<span class="student">${esc(ctx.name)}</span>`}<span class="tally" aria-label="${tr("已收集星星", "Stars")}">${icon("Star")} ${s.stars.length}<small> / ${rows.length}</small></span>${btn("lang", en ? "中文" : "EN", "lang")}${ctx.close ? ib("close", "X", tr("返回溫習", "Back to revision"), "close") : ""}</div></div>`;
}
function home() {
  const info = {
    A: tr("10 個詞語 · 翻卡與串字", "10 words · Flip and spell"),
    B: notes.title,
    C: tr("5 選 2 · 遮字與拼句", "Pick 2 of 5 · Hide and rebuild"),
    D: tr("st 與 str · 聽音分類", "st and str · Listen and sort"),
  };
  const active = s.active;
  return `<section class="hero"><div class="tag">${icon("GraduationCap", 18)} ${tr("小五英文", "P5 English")} <b>·</b> Reading Aloud W.S. (4)</div><h1>${tr("英文默書大挑戰", "Dictation Quest")}</h1><div class="date">${icon("CalendarDays", 18)}${tr("默書日期：2026 年 11 月 26 日", "Dictation: 26 November 2026")}</div><div class="row">${video()}${qr()}</div></section>
 ${active ? `<div class="resume">${icon("BookMarked")} ${active.part ? `Part ${active.part} · ` : ""}${label(active.mode)}　${active.results.length} / ${active.queue.length}${btn("continue", tr("繼續練習", "Resume") + icon("ArrowRight"), "primary")}</div>` : ""}
 <div class="section-title"><h2>${tr("四個溫習任務", "Revision missions")}</h2>${btn("history", icon("Trophy") + tr("我的成果", "My results"), "text")}</div>
 <div class="missions">${keys.map((p, i) => `<button class="mission ${p}" data-do="part:${p}"><img src="../${["en", "zh", "gs", "pu"][i]}.webp" alt=""><span class="copy"><span class="kicker">Part ${p}<span>·</span>${[tr("50 分", "50 marks"), tr("40 分", "40 marks"), tr("10 分 + 15 獎勵分", "10 + 15 bonus"), tr("5 獎勵分", "5 bonus")][i]}</span><strong>${title(p)}</strong><span class="sub">${info[p]}</span><span class="meter"><progress max="${count(p)}" value="${stars(p)}"></progress>${icon("Star", 15)} ${stars(p)}/${count(p)}</span></span><span class="go">${icon("ChevronRight", 22)}</span></button>`).join("")}</div>
 <div class="bottom"><button class="mock" data-do="exam">${icon("ClipboardCheck", 30)}<span>${label("exam")}<small>${tr("基本 100 分 ＋ 獎勵 20 分", "100 marks + 20 bonus")}</small></span>${icon("ArrowRight", 24)}</button><button class="redo" data-do="retry">${icon("RotateCcw", 24)}${label("retry")}<b>${s.missed.length}</b></button></div>
 <footer>${icon("ShieldCheck", 16)} ${paused ? tr("暫時未能儲存。", "Not saving.") : ctx.close ? tr("進度只會保存在這個瀏覽器。", "Progress is stored in this browser only.") : tr("試做紀錄與學生檔案分開保存。", "Preview progress is separate from student records.")}${!ctx.close ? `<a href="../index.html#/review">${tr("進入學習平台", "Open learning hub")}</a>` : ""}</footer>`;
}
const back = (act = "home", name = tr("任務主頁", "Missions")) =>
  btn(act, icon("ArrowLeft", 18) + name, "text");
function header(p) {
  return `<div class="section-title">${back()}<span class="kicker">Part ${p}　${stars(p)} / ${count(p)} ${icon("Star", 16)}</span></div><h1>${title(p)}</h1><div class="tabs">${modes[p].map((m) => btn("mode:" + m, label(m), m === mode ? "chosen" : "", `aria-pressed="${m === mode}"`)).join("")}</div>`;
}
function show({ reset = false, focus = "" } = {}) {
  const scroll = window.scrollY;
  bar();
  page.className = view === "home" ? "wrap" : "wrap inner " + part;
  page.innerHTML = {
    home,
    study,
    round: question,
    summary,
    exam,
    history: historyPage,
  }[view]();
  if (reset) {
    window.scrollTo(0, 0);
    let heading = $("main h1") || $("main h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  } else window.scrollTo(0, scroll);
  if (focus) {
    let target = [...document.querySelectorAll("[data-do]")].find(
      (el) => el.dataset.do === focus,
    );
    target?.focus({ preventScroll: true });
  }
}
function change(next) {
  stop();
  view = next;
  show({ reset: true });
}
function openModal(title, body) {
  popup.innerHTML = `<div class="section-title"><h2>${title}</h2>${ib("dismiss", "X", tr("關閉", "Close"))}</div>${body}`;
  popup.showModal();
}
function setMode(m) {
  stop();
  mode = m;
  face = false;
  level = 0;
  view = "study";
  show({ focus: "mode:" + m });
}
function go(p) {
  part = p;
  mode = modes[p][0];
  level = 0;
  face = false;
  change("study");
}
function advance(id, d) {
  const list = part === "C" ? selected() : partRows(part);
  s.visits[part] =
    (list.findIndex((q) => q.id === id) + d + list.length) % list.length;
  level = 0;
  face = false;
  save();
  stop();
  show({ focus: "move:" + d });
}
function selected() {
  return partRows("C").filter((q) =>
    [...s.selected, ...s.bonus].includes(q.id),
  );
}
function navigator(q, index, len) {
  return `<div class="row center">${ib("move:-1", "ChevronLeft", tr("上一張", "Previous"), "soft")}<span>${index + 1} / ${len}</span>${ib("move:1", "ChevronRight", tr("下一張", "Next"), "soft")}</div>`;
}
const startButton = (m, txt = tr("開始練習", "Start practice")) =>
  btn("start:" + m, txt + icon("ArrowRight"), "primary");
function study() {
  const list = part === "C" ? selected() : partRows(part),
    idx = (s.visits[part] || 0) % (list.length || 1),
    q = list[idx];
  let content = "";
  if (mode === "flip")
    content = `<div class="center stack"><button data-do="flip" class="flash ${face ? "flipped" : ""}"><span class="kicker">${face ? tr("中文詞義", "Meaning") : tr("英文詞語", "English")}</span><strong>${esc(face ? q.meaning : q.answer)}</strong><span>${icon("Repeat2")} ${tr("按一下翻卡", "Tap to flip")}</span></button><div class="row center">${sound(q.id)}${btn("slow:" + q.id, icon("Headphones") + tr("慢讀", "Slow"), "soft")}</div>${navigator(q, idx, list.length)}${btn("mode:match", tr("試試詞義配對", "Try matching") + icon("ArrowRight"), "text")}</div>`;
  else if (mode === "read")
    content = `<div class="section-title"><h2>${esc(notes.title)}</h2>${btn("all", icon("Volume2") + tr("讀全文", "Read all"), "soft")}</div><p class="muted">${tr("按喇叭跟讀，按底線詞語看解釋。↗ 升調　↘ 降調", "Play each line. Tap an underlined word for its meaning. ↗ Rise　↘ Fall")}</p><div class="passage">${list
      .map((r, i) => {
        if (i === 1) return "";
        let line = esc(i === 0 ? r.answer + " " + list[1].answer : r.answer);
        for (let k = i; k <= (i === 0 ? 1 : i); k++)
          notes.words[k].forEach(
            ([word], j) =>
              (line = line.replace(
                esc(word),
                btn(`gloss:${k}:${j}`, esc(word), "gloss"),
              )),
          );
        return `<div>${sound(i === 0 ? "first" : r.id, true)}<span lang="en">${line} <b>${notes.tones[i || 1]}</b></span></div>`;
      })
      .join(
        "",
      )}</div><div class="row center">${startButton("blank", tr("挑戰填充", "Try filling the gaps"))}</div>`;
  else if (mode === "choose")
    content = `<h2>${tr("選兩句背誦", "Choose two sentences")}　${s.selected.length}/2</h2><p>${tr("先取消已選的句子，就可以換句。其餘三句可加星挑戰，每句獎勵 5 分。", "Uncheck a sentence to replace it. Star up to three others for 5 bonus marks each.")}</p><div class="sentences">${partRows(
      "C",
    )
      .map((r, i) => {
        let sel = s.selected.includes(r.id),
          star = s.bonus.includes(r.id);
        return `<div class="sentence ${sel ? "on" : ""}"><label><input type="checkbox" data-id="${r.id}" ${sel ? "checked" : ""}><span lang="en">${i + 1}. ${esc(r.answer)}</span></label><div class="row compact">${sound(r.id, true)}${btn("bonus:" + r.id, icon("Star", 22), "mini " + (star ? "yellow" : ""), `aria-label="${tr("挑戰句", "Bonus sentence")} ${i + 1}" aria-pressed="${star}" ${sel ? "disabled" : ""}`)}</div></div>`;
      })
      .join(
        "",
      )}</div><div class="row center">${btn("mode:recite", tr("開始背誦", "Start reciting") + icon("ArrowRight"), "primary", s.selected.length !== 2 ? "disabled" : "")}</div>`;
  else if (part === "C" && s.selected.length !== 2)
    content = `<div class="stack center"><p>${tr("請先選好兩句背句。", "Choose two sentences first.")}</p>${btn("mode:choose", label("choose"), "primary")}</div>`;
  else if (mode === "recite")
    content = `<div class="stack center"><h2>${tr("先讀一次，再試試遮住句子。", "Read once, then hide the sentence.")}</h2><div class="reciting"><p>${esc(en ? q.detail : q.prompt)}</p><strong lang="en">${level === 2 ? tr("試試自己背出整句！", "Say the whole sentence!") : esc(hint(q.answer, level))}</strong></div><div class="row center">${sound(q.id)}${btn("hide", icon(level === 2 ? "Eye" : "EyeOff") + [tr("只留字首", "First letters"), tr("遮住整句", "Hide sentence"), tr("核對原句", "Reveal")][level], "soft")}</div>${navigator(q, idx, list.length)}${startButton("puzzle", tr("試試拼句", "Rebuild sentences"))}</div>`;
  else if (mode === "sounds")
    content = `<h2>${tr("聽清楚，多了哪一個音？", "Can you hear the extra sound?")}</h2><p>${tr("str 在 /s/ 和 /t/ 後多了 /r/ 音。試試對比左右兩個詞。", "In str, listen for /r/ after /s/ and /t/. Compare each pair.")}</p><div class="sounds"><h2>st</h2><h2>str</h2>${[
      0, 1, 2, 3, 4,
    ]
      .flatMap((i) => [list[i], list[i + 5]])
      .map((r) => {
        let a = prefix(r.answer);
        return btn(
          "say:" + r.id,
          `<span><strong><b>${a}</b>${r.answer.slice(a.length)}</strong><small>${esc(en ? r.detail : r.prompt)}</small></span>` +
            icon("Volume2"),
          "sound",
        );
      })
      .join(
        "",
      )}</div><div class="row center">${startButton("listen", tr("試試聽音分類", "Try sorting by sound"))}</div>`;
  else {
    const guide = {
      match: tr(
        "讀一讀英文，找出相配的意思。",
        "Match each word to its meaning.",
      ),
      blank: tr("讀句子，填上欠缺的重點詞。", "Fill in the missing word."),
      puzzle: tr(
        "依次按詞卡拼出句子，按已選的詞卡可以放回去。",
        "Tap the tiles in order. Tap a chosen tile to put it back.",
      ),
      spell: tr(
        "聽清楚再默寫。記得冠詞和所有格的撇號。",
        "Listen and type. Remember articles and apostrophes.",
      ),
      prefix: tr(
        "聽發音，看詞義，再補上 st 或 str。",
        "Listen, read the clue and type st or str.",
      ),
      listen: tr(
        "聽一聽，選出正確的開首字母。",
        "Listen and choose the starting letters.",
      ),
    };
    content = `<div class="stack center intro">${icon({ match: "Puzzle", blank: "PenLine", puzzle: "Puzzle", spell: "Headphones", listen: "AudioLines", prefix: "Pencil" }[mode], 56)}<h2>${label(mode)} · ${list.length} ${tr("題", "questions")}</h2><p>${guide[mode]}</p>${startButton(mode)}${s.rounds[part + mode] ? `<small>${tr("上次答對", "Last time")}: ${s.rounds[part + mode]}</small>` : ""}</div>`;
  }
  return header(part) + `<section class="card">${content}</section>`;
}
function exam() {
  return `${back()}<section class="card exam"><h1>${label("exam")}</h1><p>${tr("按喇叭聽寫，逐題核對。大小寫、句末標點和引號不扣分；串字、冠詞和撇號要正確。這是練習計分，並非校方評分準則。", "Listen and type each answer. Case, quotation marks and end punctuation are ignored; spelling, articles and apostrophes count. These are practice rules, not school grading.")}</p>
 <h2>${tr("基本分", "Core")} · 100</h2>${["A", "B", "C"].map((p, i) => `<div class="line"><span>Part ${p}　${title(p)}<small>${[tr("10 個詞語", "10 words"), tr("短文分成 8 段聽寫", "8 dictation chunks"), tr("自選兩句", "2 chosen sentences")][i]}</small></span><b>${[50, 40, 10][i]}</b></div>`).join("")}
 <h2>${tr("獎勵分", "Bonus")} · 20</h2><div class="line"><span>Part C　${tr("加星挑戰句", "Starred sentences")}<small>${tr("每句 5 分，已選", "5 marks each. Selected")}: ${s.bonus.length}/3</small></span><b>+15</b></div><div class="line"><span>Part D　${title("D")}<small>${tr("10 個詞，每個 0.5 分", "10 words, 0.5 each")}</small></span><b>+5</b></div><div class="row center">${btn("part:C", tr("更改背句／加星", "Choose sentences"), "soft")}${s.selected.length === 2 ? startButton("exam", tr("開始默書", "Start test")) : tr("請先選兩句", "Choose two sentences first")}</div></section>`;
}
function historyPage() {
  return `${back()}<section class="card"><h1>${tr("我的成果", "My results")}</h1><p>${tr("每題首次答對可以獲得一顆星。不同玩法答錯的題目，可以在錯題重練再試。", "Earn one star per unique correct item. Retry missed exercises to clear them.")}</p>${keys
    .map(
      (p) =>
        `<div class="line"><span>Part ${p}　${title(p)}<small>${
          modes[p]
            .filter((m) => s.rounds[p + m])
            .map((m) => label(m) + " " + s.rounds[p + m])
            .join(" · ") || tr("未完成練習", "No rounds yet")
        }</small></span><b>${stars(p)}/${count(p)}</b></div>`,
    )
    .join(
      "",
    )}<h2>${label("exam")}</h2>${s.last ? `${tr("上次", "Last")}: ${s.last.base}/100 + ${s.last.bonus}/20<br>${tr("最高總分", "Best total")}: ${s.best.base}/100 + ${s.best.bonus}/20` : `<p>${tr("尚未完成模擬默書。", "No completed mock tests yet.")}</p>`}<div class="row center">${btn("retry", label("retry") + " · " + s.missed.length, "soft")}${btn("exam", label("exam"), "primary")}</div></section>`;
}
function begin(m, replace = false) {
  if (m === "retry" && !s.missed.length) {
    notify(
      tr(
        "暫時沒有錯題，試試其他任務吧！",
        "No mistakes to retry yet. Try another mission!",
      ),
    );
    return;
  }
  const p = ["exam", "retry"].includes(m) ? "" : part;
  if (s.active && !replace) {
    const sameChoice =
      JSON.stringify(
        s.active.queue
          .filter((q) => q.id[0] === "C")
          .map((q) => [q.id, q.extra]),
      ) ===
      JSON.stringify(
        makeRound(rows, p, m, s)
          .filter((q) => q.id[0] === "C")
          .map((q) => [q.id, q.extra]),
      );
    if (s.active.mode === m && s.active.part === p && sameChoice) {
      resume();
      return;
    }
    openModal(
      tr("還有未完成的練習", "A round is in progress"),
      `<p>${tr("開始新一輪會取代未完成的進度。已獲得的星星和錯題會保留。", "Starting another round replaces this one. Your stars and mistakes are kept.")}</p><div class="row">${btn("continue", tr("繼續上一輪", "Resume"), "soft")}${btn("replace:" + m, tr("開新一輪", "Start new round"), "primary")}</div>`,
    );
    return;
  }
  const queue = makeRound(rows, p, m, s);
  if (!queue.length) return;
  s.active = { queue, part: p, mode: m, results: [], index: 0 };
  setup();
  resume();
}
function setup() {
  const a = s.active,
    q = a.queue[a.index],
    r = byId[q.id];
  a.picked = [];
  a.typed = "";
  a.revealed = false;
  a.skipped = false;
  if (q.mode === "puzzle") {
    const tokens = pieces(r.answer);
    a.tiles = shuffle(tokens);
    if (a.tiles.join(" ") === r.answer) a.tiles.reverse();
  }
  if (q.mode === "match")
    a.choices = shuffle([
      r.id,
      ...shuffle(
        partRows("A")
          .map((q) => q.id)
          .filter((x) => x !== q.id),
      ).slice(0, 3),
    ]);
  save();
}
function resume() {
  if (popup.open) popup.close();
  let a = s.active;
  part = a.queue[a.index].id[0];
  mode = a.mode;
  change("round");
}
function solution(q) {
  const r = byId[q.id];
  return ["listen", "prefix"].includes(q.mode)
    ? prefix(r.answer)
    : q.mode === "blank"
      ? notes.words[Number(q.id.slice(1)) - 1][0][0]
      : r.answer;
}
const clue = (r) => esc(en ? r.detail : r.prompt);
function question() {
  const a = s.active,
    q = a.queue[a.index],
    r = byId[q.id],
    p = q.id[0],
    m = q.mode,
    done = a.index < a.results.length,
    ok = a.results[a.index];
  const markInfo =
    a.mode === "exam"
      ? ` · ${q.extra ? tr("獎勵 ", "Bonus ") : ""}${q.points} ${tr("分", "marks")}`
      : "";
  let body = "",
    prompt = "",
    keys = "";
  const speech = `<div class="row center">${sound(q.id)}${btn("slow:" + q.id, icon("Headphones") + tr("慢讀", "Slow"), "soft")}</div>`;
  if (m === "match") {
    prompt = esc(r.answer);
    body = `<div class="answers">${a.choices.map((id) => btn("match:" + id, clue(byId[id]), "option")).join("")}</div>`;
  } else if (m === "listen") {
    prompt = tr("你聽到哪個字首？", "Which sound starts the word?");
    body = `<div class="row center">${["st", "str"].map((v) => btn("listen:" + v, v, "option pair")).join("")}</div>`;
  } else if (m === "puzzle") {
    prompt = clue(r);
    body = `<div class="tray">${a.picked.map((i) => btn("remove:" + i, esc(a.tiles[i]), "tile")).join("") || tr("按下面的詞卡拼句", "Choose the tiles below")}</div><div class="row center tiles">${a.tiles.map((w, i) => btn("pick:" + i, esc(w), "tile", a.picked.includes(i) ? "disabled" : "")).join("")}</div>`;
    keys =
      btn(
        "undo",
        icon("Undo2") + tr("退一步", "Undo"),
        "soft",
        !a.picked.length ? "disabled" : "",
      ) +
      btn(
        "check",
        tr("核對", "Check"),
        "primary",
        a.picked.length < a.tiles.length ? "disabled" : "",
      );
  } else {
    let sentence = ["B", "C"].includes(p) && m === "spell";
    if (m === "blank") prompt = esc(r.answer.replace(solution(q), " ______ "));
    else if (m === "prefix")
      prompt =
        "___" +
        r.answer.slice(solution(q).length) +
        `<small>${clue(r)}</small>`;
    else
      prompt =
        a.mode === "exam"
          ? tr("聽一聽，寫出你聽到的內容。", "Listen and type what you hear.")
          : clue(r);
    const placeholder =
      m === "prefix"
        ? tr("輸入 st 或 str", "Type st or str")
        : tr("在這裏輸入英文", "Type your answer");
    const attr = `id="typed" lang="en" aria-label="${placeholder}" placeholder="${placeholder}" maxlength="300" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"`;
    body = `<form id="answer">${sentence ? `<textarea ${attr} rows="3">${esc(a.typed)}</textarea>` : `<input ${attr} value="${esc(a.typed)}">`}<button type="submit" class="primary">${icon("Check")}${tr("核對", "Check")}</button></form>`;
  }
  const feedback = `<div role="status" class="feedback ${ok ? "yes" : "no"}"><h2>${icon(ok ? "Star" : "Lightbulb", 26)} ${ok ? tr("答對了！繼續加油！", "Well done!") : tr("記住這一題，下次再試！", "Keep practising. Try this one again!")}</h2>${!ok && a.typed ? `<p>${tr("你的答案", "Your answer")}：${esc(a.typed)}</p>` : ""}<strong lang="en">${esc(r.answer)}</strong><p>${clue(r)}</p>${ok && m === "spell" && r.answer !== a.typed.trim() ? `<small>${tr("再留意原文的大小寫和標點。", "Notice the original capitals and punctuation.")}</small>` : ""}</div><div class="row center">${btn("next", (a.index + 1 === a.queue.length ? tr("查看結果", "See results") : tr("下一題", "Next")) + icon("ArrowRight"), "primary")}</div>`;
  return `<div class="section-title">${back("home", tr("儲存並返回", "Save and exit"))}<span class="kicker">${a.index + 1} / ${a.queue.length}</span></div><progress max="${a.queue.length}" value="${a.results.length}"></progress><section class="card center challenge"><div class="kicker">Part ${p} · ${label(a.mode === "exam" ? "exam" : m)}${markInfo}</div><h1>${prompt}</h1>${speech}${done ? feedback : `${a.revealed ? `<p class="tip">${clue(r)}${["listen", "prefix"].includes(m) ? "" : " · " + esc(hint(r.answer, 1))}</p>` : ""}${body}<div class="row center">${keys}</div><div class="row center help">${!a.revealed && m !== "match" ? btn("hint", icon("Lightbulb", 17) + tr("提示", "Hint"), "text") : ""}${btn("skip", tr("我未識，看看答案", "Show answer"), "text")}</div>`}</section>`;
}
function check(value, skip = false) {
  const a = s.active;
  if (!a || a.results.length !== a.index) return;
  const q = a.queue[a.index];
  if (!skip && !value.trim()) {
    warn(tr("先輸入答案，再核對。", "Type an answer first."));
    $("#typed")?.focus();
    return;
  }
  a.typed = value;
  a.skipped = skip;
  const ok = !skip && correct(solution(q), value);
  mark(s, a, ok);
  save();
  stop();
  show({ focus: "next" });
  $("#notice").textContent = "";
  $("#alert").textContent = "";
  const feedback = $(".feedback");
  if (feedback.getBoundingClientRect().bottom > innerHeight - 55)
    feedback.scrollIntoView({ block: "center" });
}
let finished;
function next() {
  const a = s.active;
  if (!a || a.results.length <= a.index) return;
  if (a.results.length < a.queue.length) {
    a.index++;
    setup();
    resume();
    return;
  }
  const score = total(a),
    right = a.results.filter(Boolean).length;
  if (a.mode === "exam") {
    s.last = score;
    if (!s.best || score.base + score.bonus > s.best.base + s.best.bonus)
      s.best = score;
  }
  if (a.part) s.rounds[a.part + a.mode] = `${right}/${a.queue.length}`;
  finished = { ...a, score, right };
  s.active = null;
  save();
  change("summary");
  ctx.complete?.();
}
function summary() {
  const a = finished;
  return `${back()}<section class="card center finish">${icon("Trophy", 62)}<h1>${a.right === a.queue.length ? tr("全對！做得好！", "Perfect round!") : tr("完成這一輪了！", "Round complete!")}</h1><h2>${label(a.mode)} · ${tr("答對", "Correct")} ${a.right} / ${a.queue.length}</h2>${a.mode === "exam" ? `<p>${tr("基本分", "Core")} <b>${a.score.base}/100</b>　${tr("獎勵分", "Bonus")} <b>${a.score.bonus}/20</b></p>` : ""}${a.queue.map((q, i) => (a.results[i] ? "" : `<div class="line"><span>${esc(byId[q.id].answer)}</span>${sound(q.id, true)}</div>`)).join("")}<div class="row center">${s.missed.length ? btn("retry", label("retry") + " · " + s.missed.length, "primary") : ""}${btn("home", tr("返回任務主頁", "Missions"), "soft")}</div></section>`;
}
document.addEventListener("input", (e) => {
  if (e.target.id === "typed" && s.active) {
    s.active.typed = e.target.value;
    save();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "answer") {
    e.preventDefault();
    check($("#typed").value);
  }
});
document.addEventListener("change", (e) => {
  const id = e.target.dataset.id;
  if (!id) return;
  if (!select(s, id))
    warn(
      tr(
        "最多兩句，請先取消其中一句。",
        "Uncheck a sentence before adding another.",
      ),
    );
  s.visits.C = 0;
  save();
  show();
  $(`[data-id="${id}"]`)?.focus({ preventScroll: true });
});
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-do]");
  if (!el) return;
  const [act, arg, b] = el.dataset.do.split(":"),
    a = s.active;

  switch (act) {
    case "lang":
      en = !en;
      s.en = en;
      save();
      show({ focus: "lang" });
      break;
    case "close":
      stop();
      ctx.close?.();
      break;
    case "home":
      change("home");
      break;
    case "part":
      go(arg);
      break;
    case "mode":
      setMode(arg);
      break;
    case "dismiss":
      popup.close();
      break;
    case "qr":
      openModal(
        tr("學校朗讀影片", "School reading video"),
        `<div class="stack center"><img class="code" alt="YouTube QR code" src="data:image/png;base64,${notes.qr}"><span>${esc(ctx.lesson.url)}</span>${video()}</div>`,
      );
      break;
    case "history":
      change("history");
      break;
    case "exam":
      change("exam");
      break;
    case "start":
      begin(arg);
      break;
    case "replace":
      popup.close();
      begin(arg, true);
      break;
    case "continue":
      resume();
      break;
    case "retry":
      begin("retry");
      break;
    case "flip":
      face = !face;
      show({ focus: "flip" });
      break;
    case "move": {
      const list = part === "C" ? selected() : partRows(part);
      advance(list[(s.visits[part] || 0) % list.length].id, Number(arg));
      break;
    }
    case "hide":
      level = (level + 1) % 3;
      show({ focus: "hide" });
      break;
    case "say":
    case "slow":
      if (el.classList.contains("playing")) stop();
      else
        talk(
          arg === "first"
            ? byId.B1.answer + " " + byId.B2.answer
            : byId[arg].answer,
          act === "slow",
          el,
        );
      break;
    case "all":
      if (el.classList.contains("playing")) stop();
      else
        talk(
          partRows("B")
            .map((q) => q.answer)
            .join(" "),
          false,
          el,
        );
      break;
    case "gloss": {
      const [word, zh, eng] = notes.words[arg][b];
      openModal(
        esc(word),
        `<p>${esc(tr(zh, eng))}</p>${btn("word:" + arg + ":" + b, icon("Volume2") + tr("聽發音", "Listen"), "soft")}`,
      );
      break;
    }
    case "word":
      talk(notes.words[arg][b][0], false, el);
      break;
    case "bonus":
      select(s, arg, true);
      s.visits.C = 0;
      save();
      show({ focus: "bonus:" + arg });
      break;
    case "listen":
      check(arg);
      break;
    case "match":
      check(byId[arg].answer);
      break;
    case "pick":
    case "remove":
    case "undo": {
      if (act === "pick") a.picked.push(Number(arg));
      else if (act === "remove")
        a.picked = a.picked.filter((x) => x !== Number(arg));
      else a.picked.pop();
      const free = a.tiles.findIndex((_, i) => !a.picked.includes(i));
      save();
      show({ focus: free < 0 ? "check" : "pick:" + free });
      break;
    }
    case "hint":
      a.revealed = true;
      save();
      show();
      break;
    case "check":
      check(a.picked.map((i) => a.tiles[i]).join(" "));
      break;
    case "skip":
      check(a.typed, true);
      break;
    case "next":
      next();
      break;
  }
});
document.addEventListener("click", (e) => {
  if (e.target.closest("a.video")) stop();
});
function valid(v) {
  const good = (id) => typeof id === "string" && Object.hasOwn(byId, id);
  const list = (a) =>
    Array.isArray(a) &&
    a.length <= 33 &&
    a.every(good) &&
    new Set(a).size === a.length;
  const task = (q) =>
    q &&
    good(q.id) &&
    ["match", "spell", "blank", "listen", "prefix", "puzzle"].includes(
      q.mode,
    ) &&
    modes[q.id[0]].includes(q.mode);
  const a = v?.active;
  return (
    v &&
    list(v.selected) &&
    list(v.bonus) &&
    list([...v.selected, ...v.bonus]) &&
    [...v.selected, ...v.bonus].every((id) => id[0] === "C") &&
    v.selected.length <= 2 &&
    v.bonus.length <= 3 &&
    list(v.stars) &&
    Array.isArray(v.missed) &&
    v.missed.every(task) &&
    v.visits &&
    Object.values(v.visits).every((i) => Number.isInteger(i) && i >= 0) &&
    v.rounds &&
    Object.values(v.rounds).every((x) => /^\d+\/\d+$/.test(x)) &&
    [v.best, v.last].every(
      (x) =>
        x === null || (Number.isFinite(x.base) && Number.isFinite(x.bonus)),
    ) &&
    (!a ||
      (Array.isArray(a.queue) &&
        a.queue.length &&
        a.queue.every(task) &&
        Number.isInteger(a.index) &&
        a.index >= 0 &&
        a.index < a.queue.length &&
        Array.isArray(a.results) &&
        [a.index, a.index + 1].includes(a.results.length) &&
        Array.isArray(a.picked) &&
        ["", ...keys].includes(a.part) &&
        ["exam", "retry", ...Object.values(modes).flat()].includes(a.mode) &&
        (!a.choices || list(a.choices))))
  );
}
window.startLesson = function (options) {
  try {
    ctx = options;
    rows = ctx.lesson.items;
    notes = JSON.parse(ctx.lesson.notes);
    byId = Object.fromEntries(rows.map((q) => [q.id, q]));
    if (
      !/^https:\/\/youtu\.be\/[\w-]{11}$/.test(ctx.lesson.url) ||
      !/^[-a-zA-Z0-9+/=]+$/.test(notes.qr) ||
      rows.length !== 33 ||
      !rows.every((q) => /^[ABCD]\d+$/.test(q.id))
    )
      throw Error("lesson");
    key = `study-bay:ws4:v1:${ctx.student}`;
    s = newState();
    en = !!ctx.english;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const v = JSON.parse(raw);
        if (!valid(v)) throw Error("data");
        s = v;
        en = s.en ?? en;
      }
    } catch {
      paused = true;
      warn(
        tr(
          "未能讀取進度。暫時不會覆蓋原紀錄。",
          "Cannot load progress. Existing data will not be overwritten.",
        ),
      );
    }
    show();
  } catch {
    page.textContent =
      "未能開啟這份教材，請返回溫習頁重試。 Unable to open this lesson.";
  }
};
if (new URLSearchParams(location.search).get("preview") === "1") {
  fetch("../demo.json")
    .then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    })
    .then((data) =>
      window.startLesson({
        lesson: data.lesson,
        name: data.owner,
        student: "~preview",
        english: false,
      }),
    )
    .catch(() => {
      page.textContent =
        "請由學習平台的「溫習」頁開啟私人教材。 Open the lesson from Revision.";
    });
}
