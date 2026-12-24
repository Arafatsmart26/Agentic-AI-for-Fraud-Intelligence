"use strict";
const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const paths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  folder:
    "M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10h18",
  flow: "M3 7h17l-4-4 M21 17H4l4 4",
  bot: "M12 3v4 M10 3h4 M4 10a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z M2 12v3 M22 12v3 M9 12v2 M15 12v2",
  log: "M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2",
  shield: "M12 2 3 6v5q1 7 9 11 8-4 9-11V6z M8 12l3 3 5-6",
  chevron: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  right: "M3 12h17m-6-6 6 6-6 6",
  alert: "M10 4 2 18q-1 3 2 3h16q3 0 2-3L14 4q-2-3-4 0z M12 9v4 M12 17v.1",
  flag: "M5 22V4c6-5 8 4 15 0v11c-7 4-9-5-15 0",
  upload: "M12 16V3m-5 5 5-5 5 5 M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5",
  calendar:
    "M4 5h16a1 1 0 0 1 1 1v14H3V6a1 1 0 0 1 1-1z M7 3v4 M17 3v4 M3 10h18",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z M16 16l5 5",
  x: "M6 6l12 12M6 18 18 6",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0z M9 9a3 3 0 1 1 5 2q-2 1-2 3 M12 17v.1",
  database:
    "M4 6a8 3.5 0 1 1 16 0 8 3.5 0 1 1-16 0v12a8 3.5 0 0 0 16 0V6M4 12a8 3.5 0 0 0 16 0",
  spark: "m10 3 2.5 7 6.5 2-6.5 2.5L10 22l-2.5-7.5L1 12l6.5-2z M19 2v6 M16 5h6",
  coin: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0z M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9 M12 6v2 M12 16v2",
  download: "M12 3v13m-5-5 5 5 5-5 M4 16v5h16v-5",
  book: "M12 5Q8 2 2 4v15q6-2 10 1 4-3 10-1V4q-6-2-10 1v15",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3",
};
const icon = (k, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const num = (n) => n.toLocaleString("en-US");
const usd = (n, compact = false) =>
  (n / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : {}),
  });
const date = (d) =>
  new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const colors = {
  Critical: "#ef5367",
  High: "#ff914d",
  Medium: "#f6c344",
  Low: "#32b897",
};
const pages = [
  "Overview",
  "Investigations",
  "Transactions",
  "AI agents",
  "Audit log",
];
const riskList = Object.keys(colors);
let data,
  page = 0,
  days = 30,
  metric = 0,
  query = "",
  risk = "",
  state = "",
  offset = 0,
  current,
  tab = 0,
  busy = "",
  notice;
const modal = $("dialog");
const btn = (a, t, cl = "") =>
  `<button class="${cl}" data-action="${a}">${t}</button>`;
const opts = (items, selected) =>
  items
    .map(
      (v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
const select = (id, items, val, label) =>
  `<label class="picker">${icon(id === "days" ? "calendar" : "down", 16)}<select id="${id}" aria-label="${label}">${opts(items, val)}</select>${icon("down", 14)}</label>`;
function toast(message) {
  clearTimeout(notice);
  $("toast").textContent = message;
  $("toast").hidden = false;
  notice = setTimeout(() => ($("toast").hidden = true), 5500);
}
async function api(url, body) {
  const res = await fetch(
    "/api/" + url,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "X-Workspace": "local",
            "Content-Type":
              typeof body === "string" ? "text/csv" : "application/json",
          },
          body: typeof body === "string" ? body : JSON.stringify(body),
        },
  );
  const result = await res.json();
  if (!res.ok)
    throw Error(
      res.status === 409
        ? "This case changed. Reload the page before saving."
        : result.error,
    );
  return result;
}
async function load(id) {
  data = await api(id);
  localStorage.setItem("batch", id);
  render();
}
function range() {
  const last = data.rows.at(-1).timestamp.slice(0, 10);
  const keys = Array.from({ length: days }, (_, i) =>
    new Date(Date.parse(last) - (days - i - 1) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  return {
    keys,
    rows: data.rows.filter((r) => r.timestamp >= keys[0]),
    cases: data.cases.filter((c) => c.day >= keys[0]),
  };
}
function render() {
  const open = data.cases.filter((c) => c.status !== "Closed").length;
  $("rail").innerHTML =
    `<div class="brand"><img src="/static/mark.svg" alt="">Sentinel <small>AI</small></div>
    <div class="label">Workspace</div>${pages.map((p, i) => (i === 3 ? '<div class="label">Intelligence</div>' : "") + btn("nav" + i, icon(["grid", "folder", "flow", "bot", "log"][i], 19) + p + (i === 1 ? `<b>${open}</b>` : ""), i === page ? "active" : "")).join("")}
    <div class="bottom">${btn("guide", icon("book") + "Analyst guide")}
    <div class="identity"><span class="avatar">LA</span><div>Local analyst<small>Fraud operations</small></div></div></div>`;
  $("bar").innerHTML =
    `${btn("menu", icon("menu"), "mobile")}<span class="crumb">Workspace ${icon("chevron", 14)}</span> <strong>${pages[page]}</strong><div class="spacer"></div>
  <span class="local">${icon("lock", 14)} Local only</span><label class="source">${icon("database", 15)}<select id="source" aria-label="Ledger">${data.batches.map((b) => `<option value="${b.id}" ${b.id === data.batch ? "selected" : ""}>${esc(b.name)}${b.id > 1 ? " #" + b.id : ""}</option>`).join("")}</select>${icon("down", 13)}</label>${btn("guide", icon("help", 20), "bare help")}`;
  const subtitles = [
    "Monitor transactions, prioritize alerts and review suspicious activity.",
    "Review evidence and record your decisions across the full ledger.",
    "Explore the full ledger and trace payments to their cases.",
    "See how transactions become evidence and review drafts.",
    "Review analysis runs, AI drafts and analyst decisions. All times are UTC.",
  ];
  $("content").innerHTML =
    `<div class="heading"><div><h1>${page ? pages[page] : "Fraud overview"}</h1><p>${subtitles[page]}</p></div>
  <div class="actions">${!page ? select("days", ["Last 7 days", "Last 14 days", "Last 30 days"], "Last " + days + " days", "Period ending on last transaction") : ""}${page < 3 ? btn("import", icon("upload", 16) + "Import CSV", "primary") : ""}</div></div><div id="view"></div>`;
  if (!page) overview();
  else if (page < 3) {
    $("view").innerHTML =
      `<div class="panel"><div class="filters"><label class="search">${icon("search")}<input id="query" placeholder="Search ${page === 1 ? "cases, accounts or customers" : "transactions or counterparties"}" value="${esc(query)}"></label>${page === 1 ? select("risk", ["All risks", ...riskList], risk, "Risk") + select("state", ["All statuses", ...data.states], state, "Status") : ""}</div><div id="list"></div></div>`;
    listing();
  } else if (page === 3) agentsPage();
  else
    $("view").innerHTML =
      '<div class="panel pad">' + events(data.events) + "</div>";
  document.querySelector(".help").ariaLabel = "Analyst guide";
  document.querySelector(".mobile").ariaLabel = "Navigation";
}
function series(items, keys, value) {
  let map = new Map(keys.map((k) => [k, 0]));
  items.forEach((item) => {
    const key = item.day || item.timestamp.slice(0, 10);
    map.set(key, map.get(key) + value(item));
  });
  return [...map.values()];
}
function curve(vals, w, h, top) {
  const pts = vals.map((v, i) => [
    (i * w) / (vals.length - 1),
    h - (v / top) * h,
  ]);
  return pts.reduce((path, [x, y], i) => {
    if (!i) return "M0 " + y;
    const [a, b] = pts[i - 1],
      m = (x + a) / 2;
    return path + ` C${m} ${b} ${m} ${y} ${x} ${y}`;
  }, "");
}
function area(vals, color, id, w = 96, h = 36, max = Math.max(...vals, 1)) {
  const line = curve(vals, w, h, max);
  return `<svg class="area" viewBox="0 -3 ${w} ${h + 6}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${color}" stop-opacity=".23"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
  <path d="${line}V${h}H0Z" fill="url(#${id})"/><path d="${line}" fill="none" stroke="${color}" stroke-width="${id === "trend" ? 2.7 : 1.9}" vector-effect="non-scaling-stroke"/></svg>`;
}
function overview() {
  const { keys, rows, cases } = range(),
    open = cases.filter((c) => c.status !== "Closed");
  const high = open.filter((c) => ["Critical", "High"].includes(c.risk));
  const stats = [
    ["Transactions", num(rows.length), "flow", "#6957e8", rows, () => 1],
    [
      "Flagged value",
      usd(
        cases.reduce((n, c) => n + c.total, 0),
        true,
      ),
      "coin",
      "#df8823",
      cases,
      (c) => c.total,
    ],
    ["Open cases", num(open.length), "folder", "#3281ed", open, () => 1],
    ["High & critical", num(high.length), "alert", "#e95467", high, () => 1],
  ];
  $("view").innerHTML = `<div class="stats">${stats
    .map(([label, value, symbol, color, items, fn], i) => {
      const v = series(items, keys, fn);
      const spark =
        v.length > 14
          ? v
              .filter((_, j) => j % 2 === 0)
              .map((_, j) => v[j * 2] + (v[j * 2 + 1] || 0))
          : v;
      return `<div class="panel stat"><div><span class="tile" style="color:${color};background:${color}17">${icon(symbol, 17)}</span>${label}</div><div class="value">${value}<span>${area(spark, color, "s" + i)}</span></div></div>`;
    })
    .join("")}</div>
  <div class="graphs"><section class="panel pad"><div class="row"><h2>Transaction activity</h2><div class="toggle">${btn("volume", "Volume", !metric ? "on" : "")}${btn("value", "Value", metric ? "on" : "")}</div></div><div id="plot"></div></section>
  <section class="panel pad"><div class="row"><h2>Risk distribution</h2><span class="muted">All cases</span></div>${donut(cases)}</section></div>
  <section class="panel"><div class="row pad title"><h2>Priority queue</h2>${btn("nav1", "View all cases " + icon("right", 16), "link")}</div>${caseTable(open.slice(0, 6))}</section>
  <footer>${date(keys[0])} – ${date(keys.at(-1))}, ${keys.at(-1).slice(0, 4)} · UTC · USD · Flagged value is gross case activity, not estimated loss.</footer>`;
  plot(keys, rows);
}
function plot(keys, rows) {
  const values = series(rows, keys, (r) => (metric ? r.cents : 1)),
    max = Math.max(...values, 1);
  const power = 10 ** Math.floor(Math.log10(max / 4)),
    step = Math.ceil(max / 4 / power) * power;
  const fmt = (v) => (metric ? usd(v, true) : num(+v.toFixed(2)));
  $("plot").innerHTML =
    `<div class="chart">${[0, 1, 2, 3, 4].map((i) => `<div class="gridline" style="top:${25 * i}%"><span>${fmt((4 - i) * step)}</span></div>`).join("")}
    ${area(values, "#7054ed", "trend", 620, 180, 4 * step)}
    ${keys.map((k, i) => `<div class="point" style="left:${(100 * i) / (keys.length - 1)}%;width:${100 / keys.length}%"><div style="bottom:${(values[i] / (4 * step)) * 100}%"><b>${date(k)} · ${metric ? usd(values[i]) : num(values[i])}</b></div></div>`).join("")}
    <div class="ticks">${Array.from({ length: 6 }, (_, i) => `<span>${date(keys[Math.round((i * (keys.length - 1)) / 5)])}</span>`).join("")}</div></div>`;
}
function donut(cases) {
  let pos = 0,
    arcs = "",
    legend = "";
  for (const [key, color] of Object.entries(colors)) {
    const count = cases.filter((c) => c.risk === key).length,
      portion = (count / (cases.length || 1)) * 100;
    if (count)
      arcs += `<circle cx="60" cy="60" r="51" pathLength="100" stroke="${color}" stroke-dasharray="${Math.max(portion * 0.82, portion - 0.65)} 100" stroke-dashoffset="${-pos}"/>`;
    pos += portion;
    legend += `<div><i style="background:${color}"></i>${key}<strong>${count}</strong></div>`;
  }
  return `<div class="breakdown"><div class="ring"><svg viewBox="0 0 120 120" stroke-width="14" fill="none"><circle cx="60" cy="60" r="51" stroke="#f1f3f8"/>${arcs}</svg><div>${cases.length}<small>Cases</small></div></div><div class="legend">${legend}</div></div>`;
}

function badge(c) {
  return `<span class="badge ${c.risk}"><i></i>${c.risk}</span>`;
}
const statusTag = (s) => `<span class="status ${s.split(" ")[0]}">${s}</span>`;
const table = (heads, rows) =>
  rows
    ? `<div class="scroll"><table><thead><tr>${heads.map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${rows}</tbody></table></div>`
    : '<p class="empty">No matching records.</p>';
function caseTable(cases) {
  return table(
    [
      "Case ID",
      "Customer",
      "Primary signal",
      "Flagged value",
      "Risk",
      "Status",
      "",
    ],
    cases
      .map(
        (c) => `<tr data-action="case${c.id}">
    <td>${btn("case" + c.id, c.id, "link")}</td><td><strong>${esc(c.customer)}</strong></td><td>${c.title}</td><td>${usd(c.total)}</td><td>${badge(c)}</td><td>${statusTag(c.status)}</td><td>${icon("chevron", 15)}</td></tr>`,
      )
      .join(""),
  );
}
function txTable(rows) {
  return table(
    [
      "Transaction",
      "UTC time",
      "Account",
      "Customer",
      "Counterparty",
      "Amount",
      "Case",
    ],
    rows
      .map(
        (r) =>
          `<tr><td>${esc(r.id)}</td><td>${r.timestamp.slice(0, 16).replace("T", " ")}</td><td>${esc(r.account)}</td><td>${esc(r.customer)}</td><td>${esc(r.counterparty)}</td><td>${r.direction === "in" ? "+" : "−"}${usd(r.cents)}</td><td>${r.case ? btn("case" + r.case, r.case, "link") : "—"}</td></tr>`,
      )
      .join(""),
  );
}
function listing() {
  const q = query.toLowerCase().trim();
  const matches = (page === 1 ? data.cases : [...data.rows].reverse()).filter(
    (r) =>
      (!q ||
        [
          r.id,
          r.customer,
          r.account,
          r.case,
          r.counterparty,
          r.title,
          r.day,
          r.timestamp,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)) &&
      (!risk || r.risk === risk) &&
      (!state || r.status === state),
  );
  const entries = matches.slice(offset, offset + 20);
  $("list").innerHTML =
    (page === 1 ? caseTable(entries) : txTable(entries)) +
    `<div class="row pad"><span>${matches.length ? num(offset + 1) + "–" + num(offset + entries.length) + " of " : ""}${num(matches.length)} records</span><div class="actions">${offset ? btn("prev", "Previous") : ""}${matches.length > offset + 20 ? btn("next", "Next") : ""}</div></div>`;
}
function events(items) {
  return (
    items
      .map(
        (
          e,
        ) => `<article><div class="row"><strong>${e.cid ? btn("case" + e.cid, e.cid, "link") + " · " : ""}${esc(e.action)}</strong><small>${e.stamp.slice(0, 19).replace("T", " ")} UTC</small></div>
  ${e.action === "AI review drafted" ? `<details><summary>View saved draft</summary><p>${esc(e.note)}</p></details>` : `<p>${esc(e.note)}</p>`}</article>`,
      )
      .join("") || "<p>No notes yet.</p>"
  );
}
function agentsPage() {
  const models = data.cases.filter((c) => c.anomaly !== null);
  $("view").innerHTML = `<div class="cards">${[
    [
      "flow",
      "Detect",
      "Screening agent",
      "Checks transfers, timing and counterparties. Fits an Isolation Forest on your ledger when at least 100 account-days are available.",
      num(data.rows.length) +
        " transactions · " +
        (models.length
          ? "ML + rules"
          : "Rules" + (data.cases.length ? "" : " · no cases")),
    ],
    [
      "search",
      "Investigate",
      "Investigation agent",
      "Selects evidence, explains the pattern and proposes a legitimate explanation to test.",
      data.model,
    ],
    [
      "shield",
      "Assess",
      "AML review agent",
      "Challenges the explanation, identifies a gap and suggests a due diligence or reporting review check.",
      data.model,
    ],
    [
      "folder",
      "Act",
      "Analyst decision",
      "Record a reason, escalate for internal review or close a case. No external actions are taken.",
      data.events.filter((e) => e.cid && e.action !== "AI review drafted")
        .length + " analyst updates",
    ],
  ]
    .map(
      ([k, stage, title, desc, meta]) =>
        `<section class="panel pad"><div class="purple">${icon(k)} ${stage}</div><h2>${title}</h2><p>${desc}</p><small>${esc(meta)}</small></section>`,
    )
    .join("")}</div>
  <div class="panel pad"><h2>Local investigation</h2><p>Open a case and select Run AI review. Both agents run on demand with Ollama. If the primary model cannot return a valid draft, Qwen 0.6B can select evidence and predefined checks on the CPU. Review every draft against the original transactions.</p>${btn("nav1", "Browse cases " + icon("right"), "primary")}</div>`;
}
function popup(body, drawer = false) {
  modal.className = drawer ? "drawer" : "";
  modal.innerHTML = body;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal.querySelector('[data-action="close"]').ariaLabel = "Close";
}
const closeBtn = () => btn("close", icon("x", 21), "bare");
function guide() {
  popup(`<div class="row"><h2>Analyst guide</h2>${closeBtn()}</div>
  <h3>Detect</h3><p>Import a synthetic USD ledger or explore the demo. The overview period ends on the last transaction. Each case groups one account on one UTC day. Flagged value adds all credits and debits on those account-days.</p>
  <h3>Investigate</h3><p>Open a case to inspect its evidence. Scores add signal weights up to 100. Low starts at 1, Medium at 40, High at 65 and Critical at 95. Scores indicate review priority, never probability of fraud.</p>
  <h3>Assess</h3><p>Run a local AI review to generate two drafts. Verify every claim. Check local requirements and institutional procedures before any decision.</p>
  <h3>Act</h3><p>Save a status with a rationale. Escalations stay in this workspace. Download a case file for offline review and keep it confidential.</p>
  <p class="hint">Single-user prototype. The local database and downloaded reports are unencrypted. Use fictional or de-identified data only.</p>`);
}
function importBox() {
  popup(`<div class="row"><h2>Import transactions</h2>${closeBtn()}</div>
  <p>Each CSV creates a separate local ledger. Use synthetic or de-identified data only. Do not include credentials.</p>
  <p><a href="/sample.csv" download>Download the sample CSV</a></p>
  <p>Up to 10,000 rows, 3 MB, UTF-8. Use a unique transaction ID, timestamp with time zone, account ID, customer, direction (in or out), positive USD amount and counterparty.</p>
  <input id="file" type="file" accept=".csv,text/csv" aria-label="CSV file">
  <p id="error" role="alert"></p>${btn("analyze", "Analyze transactions", "primary")}`);
}
const caseRows = (c) => data.rows.filter((r) => r.case === c.id);
function draft(c) {
  const d = c.draft;
  if (!d)
    return "<p>Run both local agents to investigate the evidence and identify missing information.</p>";
  return `<h3>Investigation · ${d.investigator.evidence}</h3><p>${esc(d.investigator.observation)}</p>
    <p><strong>Alternative to test</strong> · ${esc(d.investigator.alternative)}</p>
    <h3>AML review · ${d.assessor.evidence} · ${d.assessor.review}</h3><p>${esc(d.assessor.gap)}</p><p>${esc(d.assessor.next_check)}</p>
    <small>Drafted by ${esc(d.model)} · Verify against evidence before use.</small>`;
}
function openCase(id, n = 0) {
  current = data.cases.find((c) => c.id === id);
  tab = n;
  const c = current;
  let content;
  if (tab === 0) {
    content = `<div class="summary"><div><small>Gross activity</small><h2>${usd(c.total)}</h2></div><div><small>Transactions</small><h2>${c.count}</h2></div><div><small>Priority score</small><h2>${c.score} / 100</h2></div></div>
    <section class="ai"><div class="row"><strong class="purple">${icon("spark")} AI review</strong><button class="primary" data-action="ai" ${busy ? "disabled" : ""}>${busy ? "Review running…" : c.draft ? "Run again" : "Run AI review"}</button></div>${draft(c)}</section>
    <h3>Detected signals</h3>${c.findings.map((f, i) => `<article><div class="row"><strong>${btn("ref" + i, "E" + (i + 1), "link")} · ${f.title}</strong><span>+${f.points}</span></div><p>${f.detail}</p></article>`).join("")}`;
  } else if (tab === 1) {
    const map = new Map(caseRows(c).map((r) => [r.id, r]));
    content =
      c.findings
        .map(
          (
            f,
            i,
          ) => `<details id="group${i}" ${i === 0 ? "open" : ""}><summary>E${i + 1} · ${f.title} (${f.ids.length})</summary><p>${f.detail}</p>
      ${f.ids
        .map((id) => map.get(id))
        .map(
          (r) =>
            `<article><div class="row"><strong>${esc(r.id)}</strong><strong>${r.direction === "in" ? "+" : "−"}${usd(r.cents)}</strong></div><p>${r.timestamp.slice(11, 19)} UTC · ${r.direction === "in" ? "From" : "To"} ${esc(r.counterparty)}</p></article>`,
        )
        .join("")}</details>`,
        )
        .join("") +
      "<p>Evidence groups can share transactions. The case total counts each ledger row once.</p>";
  } else if (tab === 2) {
    content = `<h3>Customer due diligence · FATF 10</h3><p>Confirm the customer profile, beneficial ownership where relevant, and expected activity.</p>
      ${c.findings.map((f, i) => `<article>${btn("ref" + i, "E" + (i + 1), "link")} · ${f.question}</article>`).join("")}
      <h3>Suspicion review · FATF 20</h3><p>Document what remains unexplained. Have the designated officer promptly check local reporting obligations and deadlines.</p>
      <h3>Confidentiality · FATF 21</h3><p>Keep this review restricted and check tipping-off rules before any contact.</p>
      <p><a href="${data.guidance}" target="_blank" rel="noreferrer">FATF Recommendations ↗</a></p><p>General review prompts only. Apply the relevant jurisdiction and internal policy. No report is filed here.</p>`;
  } else content = events(data.events.filter((e) => e.cid === id));
  popup(
    `<div class="row"><strong>${c.id} &nbsp; ${badge(c)} ${statusTag(c.status)}</strong>${closeBtn()}</div>
  <h1>${esc(c.customer)}</h1><p>${esc(c.account)} · ${c.day} UTC</p>
  <div class="tabs">${["Summary", "Evidence", "AML checks", "History"].map((t, i) => btn("tab" + i, t, tab === i ? "selected" : "")).join("")}</div>
  <div class="body">${content}</div>
  <div class="foot">${btn("download", icon("download", 16) + "Case file")}${btn("decide", "Record decision " + icon("right", 16), "primary")}</div>`,
    true,
  );
}
function decide() {
  popup(`<div class="row"><h2>Record decision · ${current.id}</h2>${closeBtn()}</div>
    <p>${esc(current.customer)} · This update stays local. No report, message or payment action will be sent.</p>
    <label>Status<select id="decision">${opts(data.states, current.status)}</select></label>
    <label>Rationale<textarea id="note" rows="5" maxlength="2000" placeholder="Summarize the evidence and next step"></textarea></label>
    <p role="alert" id="error"></p><div class="row">${btn("back", "Back to case")}${btn("save", "Save decision", "primary")}</div>`);
}
function download() {
  const c = current;
  const report = {
    generated: new Date().toISOString(),
    ledger: data.batch,
    scope: "USD, UTC. Analyst review only. AI drafts are unverified.",
    case: c,
    transactions: caseRows(c),
    checks: [
      "FATF 10: customer due diligence",
      "FATF 20: suspicion review under local rules",
      "FATF 21: confidentiality",
    ],
    guidance: data.guidance,
    history: data.events.filter((e) => e.cid === c.id),
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
  );
  link.download = `ledger-${data.batch}-${c.id}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}

function nav(n) {
  page = n;
  offset = 0;
  query = risk = state = "";
  document.body.classList.remove("menu");
  render();
  window.scrollTo(0, 0);
}
document.addEventListener("input", (e) => {
  if (e.target.id === "query") {
    query = e.target.value;
    offset = 0;
    listing();
  }
});
document.addEventListener("change", async (e) => {
  const v = e.target.value;
  switch (e.target.id) {
    case "source":
      try {
        await load(+v);
        nav(0);
      } catch (error) {
        toast(error.message);
      }
      break;
    case "days":
      days = +v.split(" ")[1];
      overview();
      break;
    case "risk":
      risk = v.startsWith("All") ? "" : v;
      offset = 0;
      listing();
      break;
    case "state":
      state = v.startsWith("All") ? "" : v;
      offset = 0;
      listing();
      break;
  }
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action;
  try {
    if (a.startsWith("nav")) return nav(+a.slice(-1));
    if (a.startsWith("case")) return openCase(a.slice(4));
    if (a.startsWith("tab")) return openCase(current.id, +a.slice(-1));
    if (a.startsWith("ref")) {
      openCase(current.id, 1);
      const group = $("group" + a.slice(3));
      group.open = true;
      group.scrollIntoView({ block: "start" });
      return;
    }
    switch (a) {
      case "menu":
        document.body.classList.toggle("menu");
        break;
      case "close":
        modal.close();
        break;
      case "guide":
        guide();
        break;
      case "volume":
      case "value":
        metric = +(a === "value");
        overview();
        break;
      case "prev":
      case "next":
        offset += a === "next" ? 20 : -20;
        listing();
        break;
      case "import":
        importBox();
        break;
      case "analyze": {
        const f = $("file").files[0];
        if (!f || f.size > 3000000)
          throw Error("Choose a CSV file up to 3 MB.");
        b.disabled = true;
        b.textContent = "Analyzing…";
        const text = new TextDecoder("utf-8", { fatal: true }).decode(
          await f.arrayBuffer(),
        );
        const result = await api("import", text);
        await load(result.batch);
        modal.close();
        nav(0);
        toast("Analysis complete. " + data.cases.length + " cases opened.");
        break;
      }
      case "download":
        download();
        break;
      case "decide":
        decide();
        break;
      case "back":
        openCase(current.id, tab);
        break;
      case "save": {
        b.disabled = true;
        const id = current.id;
        await api(data.batch + "/" + id + "/review", {
          status: $("decision").value,
          note: $("note").value,
          revision: current.revision,
        });
        await load(data.batch);
        openCase(id, 3);
        toast("Decision recorded.");
        break;
      }
      case "ai": {
        const id = current.id,
          batch = data.batch;
        busy = id;
        b.disabled = true;
        b.textContent = "Review running…";
        try {
          await api(batch + "/" + id + "/investigate", {
            revision: current.revision,
          });
          if (batch === data.batch) {
            await load(batch);
            if (
              modal.open &&
              modal.classList.contains("drawer") &&
              current.id === id
            )
              openCase(id, tab);
          }
          toast("AI review saved for " + id + ".");
        } finally {
          busy = "";
          const run = modal.querySelector('[data-action="ai"]');
          if (run) {
            run.disabled = false;
            run.textContent = current.draft ? "Run again" : "Run AI review";
          }
        }
        break;
      }
    }
  } catch (error) {
    b.disabled = false;
    if (a === "analyze") b.textContent = "Analyze transactions";
    if (modal.open && $("error")) $("error").textContent = error.message;
    else if (modal.open) {
      const node = document.createElement("p");
      node.id = "error";
      node.textContent = error.message;
      b.parentElement.after(node);
    } else toast(error.message);
  }
});
load(Number(localStorage.getItem("batch")) || 1)
  .catch(() => load(1))
  .catch(() => {
    $("content").textContent =
      "Unable to load the local ledger. Restart the server and refresh.";
  });
