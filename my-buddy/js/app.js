// The starting point: draws the header, the tabs and the current page, and sends taps to the right page.

import * as store from "./store.js";
import * as cloud from "./cloud.js";
import { closeSheet, html, icon, runUndo } from "./ui.js";
import * as today from "./views/today.js";
import * as schedule from "./views/schedule.js";
import * as jobs from "./views/jobs.js";
import * as appointments from "./views/appointments.js";
import * as money from "./views/money.js";
import * as budget from "./views/budget.js";
import * as debt from "./views/debt.js";
import * as settings from "./views/settings.js";
import * as add from "./views/add.js";
import * as account from "./views/account.js";
import * as setup from "./views/setup.js";

const PAGES = { today, schedule, money, settings };
const TABS = [["today", "Today"], ["schedule", "Schedule"], ["add"], ["money", "Money"], ["settings", "Settings"]];
// Where the old pages went.
const MOVED = { appointments: "schedule/appointments", budget: "money/spending", debt: "money/cards" };
const $ = (id) => document.getElementById(id);
const views = [...Object.values(PAGES), jobs, appointments, budget, debt, add, account, setup];
const actions = Object.assign({ close: closeSheet, undo: runUndo, retry: () => store.sync() }, ...views.map((v) => v.actions || {}));
const forms = Object.assign({}, ...views.map((v) => v.forms || {}));
const changes = Object.assign({}, ...views.map((v) => v.changes || {}));

// Someone new sees the welcome and setup pages, without the tabs, until they've answered.
const setting = () => store.isNew() || setup.open() || store.isEmptyAccount();
/** The page and its part from the address, like #money/bills. */
function where() {
  const hash = location.hash.slice(1), [name, part] = (MOVED[hash] || hash).split("/");
  const page = name in PAGES ? name : "today", all = PAGES[page].PARTS?.map(([id]) => id);
  return { page, part: all && (all.includes(part) ? part : all[0]) };
}
const current = () => where().page;

function statusChip() {
  if (store.isSample()) return html`<button class="chip" data-act="account">Sample data</button>`;
  if (store.isLocal()) return "";
  const text = { idle: "Synced", saving: "Saving", offline: "Offline", signin: "Sign in again", waiting: "Setting up", error: "Not synced" }[store.syncStatus()];
  return html`<button class="chip" data-act="account">${text}</button>`;
}

function drawTop() {
  if (setting()) { $("top").innerHTML = html`<h1>Personal assistant</h1>`; return; }
  const page = current();
  $("top").innerHTML = html`<h1>${store.ready() ? PAGES[page].title() : "Personal assistant"}</h1>${statusChip()}`;
}

function draw() {
  const { page, part } = setting() ? { page: "setup" } : where();
  drawTop();
  $("tabs").hidden = page === "setup";
  if (page === "setup") {
    // Never redraw a half-filled form.
    if ($("page").className !== `setup ${setup.step()}`) $("page").innerHTML = setup.render();
    $("page").className = `setup ${setup.step()}`;
    return;
  }
  // Sections that were opened stay open when the same page is redrawn.
  const name = part ? `${page} part-${part}` : page, same = $("page").className === name;
  // So does anything half typed.
  const typed = same ? [...$("page").querySelectorAll("form :is(input, select, textarea)")].map(({ value, checked, defaultValue, defaultChecked }) => ({ value, checked, changed: value !== defaultValue || checked !== defaultChecked })) : [];
  const open = same ? [...$("page").querySelectorAll("details")].map((d) => d.open) : [];
  $("page").innerHTML = store.ready() ? PAGES[page].render(part) : account.waiting();
  $("page").className = name;
  $("page").querySelectorAll("details").forEach((d, i) => { d.open = Boolean(open[i]); });
  $("tabs").innerHTML = html`${TABS.map(([id, label]) => (id === "add" ? html`<button class="add" data-act="add" aria-label="Add or update something"><span>${icon("plus")}</span></button>`
    : html`<a href="#${id}" ${id === page ? 'aria-current=page' : ""}>${icon(id)}<span>${label}</span></a>`))}`;
  $("page").querySelectorAll("form :is(input, select, textarea)").forEach((el, i) => { if (typed[i]?.changed) { el.value = typed[i].value; el.checked = typed[i].checked; } });
  if (store.ready()) PAGES[page].after?.();
}

// Don't redraw under someone's fingers while they are typing.
let stale = false;
const typing = () => $("page").contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)
  && document.activeElement.type !== "checkbox";
function drawSoon() { if (typing()) { stale = true; drawTop(); } else { stale = false; draw(); } }
document.addEventListener("focusout", () => setTimeout(() => { if (stale) drawSoon(); }));

document.addEventListener("click", (e) => {
  if (e.target === $("sheet")) { closeSheet(); return; }       // tapped outside the sheet
  const el = e.target.closest("[data-act]");
  if (!el || el.type === "checkbox") return;
  actions[el.dataset.act]?.(el.dataset.arg, el);
  if (!["close", "account", "add"].includes(el.dataset.act) && !$("sheet").open) drawSoon();
});

document.addEventListener("change", (e) => {
  const act = e.target.dataset.change;
  if (!act) return;
  changes[act]?.(e.target.dataset.arg, e.target);
  if (!$("sheet").open && e.target.type !== "text") draw();
});

document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  const problem = form.querySelector(".problem");
  const show = (text) => { if (problem) { problem.textContent = text; problem.scrollIntoView({ block: "nearest" }); } };
  show("");
  // A form's handler returns a message if something needs fixing.
  Promise.resolve(forms[form.dataset.form](Object.fromEntries(new FormData(form)), form)).then((text) => {
    if (text) show(text);
    else { form.reset(); document.activeElement?.blur?.(); draw(); }
  });
});

window.addEventListener("hashchange", () => { closeSheet(); draw(); scrollTo(0, 0); });
store.onChange((what) => (what === "status" ? drawTop() : drawSoon()));

const wake = () => { if (document.visibilityState === "visible") { drawSoon(); store.sync(); } };
document.addEventListener("visibilitychange", wake);
window.addEventListener("online", wake);
setInterval(wake, 60000);          // keeps "Now" right, and picks up changes made elsewhere

draw();
if (cloud.user()) store.sync();

// Android's Back button: close what's open, then go back to Today, then leave the app.
window.goBack = () => {
  if ($("sheet").open) { closeSheet(); return true; }
  if (setup.back()) { draw(); scrollTo(0, 0); return true; }
  if (!setting() && current() !== "today") { location.hash = "today"; return true; }
  return false;
};

// The web version keeps a copy of its own files so it opens with no internet. The Android app has them built in.
if (!window.AndroidApp && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
