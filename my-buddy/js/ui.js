// Shared building blocks: safe HTML, the pop-up sheet, the short message, and the day ribbon.

import { GROUPS, fmt } from "./planner.js";
import { symbol } from "./money.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
class Html { constructor(text) { this.text = text; } toString() { return this.text; } }
const show = (v) => (v instanceof Html ? v.text : Array.isArray(v) ? v.map(show).join("")
  : v === null || v === undefined || v === false ? "" : String(v).replace(/[&<>"']/g, (c) => ESC[c]));
/** html`<b>${name}</b>`: anything put in is treated as plain text, so typed words can't break the page. */
export const html = (parts, ...values) => new Html(parts.reduce((out, p, i) => out + show(values[i - 1]) + p));

const $ = (id) => document.getElementById(id);

// ---- icons (simple line drawings) ----------------------------------------------------------
const PATHS = {
  today: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M18.4 5.6l1.4-1.4M4.2 19.8l1.4-1.4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  schedule: "M4 7h10M18 7h2M4 12h4M12 12h8M4 17h7M15 17h5",
  appointments: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM4 10h16M8 3v4M16 3v4M12 13v4M10 15h4",
  budget: "M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 10v.01M18 15v.01",
  share: "M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1",
  debt: "M4 5v15h16M8 9l4 3 3 0 4 4M19 12v4h-4",
  money: "M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 10v.01M18 15v.01",
  job: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  bill: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  card: "M3 6h18v12H3zM3 10h18M6 15h4",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2",
  task: "M4 5h16v14H4zM8 12l3 3 5-6",
  steps: "M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5ZM5.500 16h5v2a2.500 2.500 0 0 1-5 0ZM16 6c-2 0-3 2-3 5s1 5 3 5 3-2 3-5-1-5-3-5ZM13.500 19h5v0a2.500 2.500 0 0 1-5 0Z",
  cart: "M3 4h3l2 11h10l2-8H7M9 20v.01M17 20v.01",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", close: "M6 6l12 12M18 6 6 18", plus: "M12 5v14M5 12h14",
  calendar: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM4 10h16M8 3v4M16 3v4",
  alert: "M12 9v4M12 16.5v.01M10.6 4.2 2.8 18a1.6 1.6 0 0 0 1.4 2.4h15.6a1.6 1.6 0 0 0 1.4-2.4L13.4 4.2a1.6 1.6 0 0 0-2.8 0Z",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15ZM10 21h4",
};
export const icon = (name) => html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

// ---- pieces used on several pages ----------------------------------------------------------
export const note = (kind, body) => html`<div class="note ${kind}">${icon(kind === "warn" ? "alert" : "bell")}<div>${body}</div></div>`;
export const tile = (label, value, sub, act) => (act
  ? html`<button class="tile" data-act="${act}"><span>${label}${icon("edit")}</span><b>${value}</b><small>${sub}</small></button>`
  : html`<div class="tile"><span>${label}</span><b>${value}</b><small>${sub}</small></div>`);
/** The buttons at the top of a page that switch between its parts, like #money/bills. */
export const parts = (page, items, selected) => html`<div class="pick parts" role="navigation" aria-label="Parts of this page">${items.map(([id, text]) =>
  html`<a href="#${page}/${id}" ${id === selected ? "aria-current=page" : ""}>${text}</a>`)}</div>`;
/** One line of a list that opens something to edit. */
export const editLine = (act, arg, what, small, end = "") => html`<li><button class="line" data-act="${act}" data-arg="${arg}">
  <span class="what">${what}${small && html`<small>${small}</small>`}</span>${end && html`<b>${end}</b>`}${icon("next")}</button></li>`;
export const saveBar = (label) => html`<div class="savebar"><p class="problem" role="alert"></p><button class="btn main">${label}</button></div>`;
export const field = (label, control, hint) => html`<label class="field"><span>${label.replace("($)", `(${symbol()})`)}</span>${control}${hint && html`<small>${hint}</small>`}</label>`;
export const toggle = (name, label, on) => html`<label class="toggle"><span>${label}</span><input type="checkbox" role="switch" name="${name}" ${on ? "checked" : ""}></label>`;
export const options = (list, selected) => list.map((o) => {
  const [value, label] = Array.isArray(o) ? o : [o, o];
  return html`<option value="${value}" ${String(value) === String(selected) ? "selected" : ""}>${label}</option>`;
});
export const moneyInput = (name, value, extra = "") => html`<input name="${name}" type="number" inputmode="decimal" step="0.01" min="0" value="${value ?? ""}" ${extra}>`;
export const pick = (act, items, selected, label) => html`<div class="pick" role="group" aria-label="${label}">${items.map(([v, text]) =>
  html`<button data-act="${act}" data-arg="${v}" aria-pressed="${v === selected}">${text}</button>`)}</div>`;

// ---- the day ribbon: one bar from 5 AM to 5 AM -----------------------------------------------
const FROM = 300, SPAN = 1440;
const at = (m) => (Math.min(Math.max(m, FROM), FROM + SPAN) - FROM) / SPAN * 100;
export const groupClass = (kind) => `g-${GROUPS[kind].toLowerCase().replace(" ", "-")}`;
export function ribbon(blocks, nowMinute = null) {
  const bars = blocks.filter((b) => b.kind !== "meal" && b.kind !== "free" && b.end > FROM && b.start < FROM + SPAN);
  return html`<span class="ribbon" aria-hidden="true">${bars.map((b) =>
    html`<i class="${groupClass(b.kind)}" style="left:${at(b.start)}%;width:${at(b.end) - at(b.start)}%"></i>`)}${
    nowMinute !== null && html`<em style="left:${at(nowMinute)}%"></em>`}</span>`;
}
export const hours = html`<span class="hours" aria-hidden="true">${[[540, "9 AM"], [780, "1 PM"], [1020, "5 PM"], [1260, "9 PM"], [1500, "1 AM"]]
  .map(([m, t]) => html`<i style="left:${at(m)}%">${t}</i>`)}</span>`;
export const ribbonKey = (kinds) => html`<p class="key">${["day_job", "shift", "class", "travel", "ready", "sleep"].filter((k) => kinds.has(k)).map((k) =>
  html`<span><i class="${groupClass(k)}"></i>${GROUPS[k]}</span>`)}</p>`;
export const blockRow = (b, extra = "") => html`<span class="when">${fmt(b.start)}</span><i class="dot ${groupClass(b.kind)}"></i><span class="what">${b.label}</span>${extra}`;

// ---- the pop-up sheet and the short message -------------------------------------------------
export function openSheet(title, body) {
  const s = $("sheet");
  document.body.append($("toast"));
  s.innerHTML = html`<div class="sheet-top"><h2 id="sheet-title">${title}</h2>
    <button class="round" data-act="close" aria-label="Close">${icon("close")}</button></div>${body}`;
  if (!s.open) s.showModal();
  s.scrollTop = 0;
}
export function closeSheet() {
  document.body.append($("toast"));
  if ($("sheet").open) $("sheet").close();
}

let hide = null, undoFn = null;
export function toast(message, undo = null) {
  undoFn = undo;
  // Inside an open sheet, so it isn't hidden behind it.
  ($("sheet").open ? $("sheet") : document.body).append($("toast"));
  $("toast").innerHTML = html`<span>${message}</span>${undo && html`<button data-act="undo">Undo</button>`}`;
  $("toast").classList.add("on");
  clearTimeout(hide);
  hide = setTimeout(() => $("toast").classList.remove("on"), undo ? 7000 : 2800);
}
export function runUndo() { $("toast").classList.remove("on"); undoFn?.(); undoFn = null; }

/** Opened in an iPhone's browser, not yet from its Home Screen icon. The two keep separate data. */
export const needsHomeScreen = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;

/** Seven little day buttons, saved as one field per day: name0 for Monday to name6 for Sunday. */
export const dayPicker = (name, label, days) => html`<fieldset class="days"><legend>${label}</legend><div>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) =>
  html`<label><input type="checkbox" name="${name}${i}" ${days.includes(i) ? "checked" : ""}><span>${d}</span></label>`)}</div></fieldset>`;
export const pickedDays = (f, name) => [0, 1, 2, 3, 4, 5, 6].filter((i) => f[`${name}${i}`]);

/** Give the phone a file: the share menu where files can be shared (iPhone), a download otherwise. */
export async function giveFile(name, text, type) {
  // Inside the Android app the page can't download files itself, so the app does it (MainActivity.java).
  if (window.AndroidApp) { window.AndroidApp.saveFile(name, text, type); return; }
  const file = new File([text], name, { type });
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (iphone && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
