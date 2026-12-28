// The steps card on Today, and the page that connects the iPhone's own step count.
//
// A web app can't read Apple Health, so a small iPhone Shortcut reads today's steps and sends them to
// the steps_save function in the database (supabase/steps.sql). Steps are saved as "kv" records, one per
// day, because the laptop app passes on every kv record as it is and would delete kinds it doesn't know.

import * as store from "../store.js";
import { SUPABASE_KEY, SUPABASE_URL } from "../config.js";
import { addDays, nowIn, shortDay } from "../dates.js";
import { closeSheet, field, html, openSheet, toast } from "../ui.js";

const today = () => nowIn(store.zone()).day;
const on = (day) => store.get(`steps_${day}`, 0);
const goal = () => store.get("steps_goal", 8000);
const full = (n) => n.toLocaleString("en-CA");
const short = (n) => (n < 9950 ? (n / 1000).toFixed(1) : Math.round(n / 1000));      // thousands, to fit a narrow bar
const address = `${SUPABASE_URL}/rest/v1/rpc/steps_save?apikey=${SUPABASE_KEY}`;

export function card() {
  const day = today(), n = on(day), target = goal();
  const days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13));
  const counts = days.map(on);
  const top = Math.max(target, ...counts);
  return html`<section class="stepcount">
    <div class="head"><h2>Steps</h2><span>${full(n)} of ${full(target)}</span></div>
    <div class="meter" role="img" aria-label="${full(n)} of ${full(target)} steps"><i style="width:${Math.min(100, n / target * 100)}%"></i></div>
    <details><summary>Last 14 days</summary>
      <div class="columns" style="--goal:${target / top}">${days.map((d, i) => html`<div title="${shortDay(d)}: ${full(counts[i])} steps">
        <b>${counts[i] ? short(counts[i]) : ""}</b><i style="height:${counts[i] / top * 98}px"></i></div>`)}</div>
      <p class="ends"><span>${shortDay(days[0])}</span><span>in thousands, dashed line: goal</span><span>Today</span></p>
    </details>
    <button class="btn" data-act="steps">${store.get("steps_key") ? "Edit steps" : "Add steps"}</button></section>`;
}

const copyRow = (label, what) => html`<button type="button" class="btn" data-act="steps-copy" data-arg="${what}">${label}</button>`;

function guide() {
  openSheet("Steps from your iPhone", html`<div class="guide">
    <p>A Shortcut on your iPhone reads your step count and sends it here. You set it up once, in about ten minutes.</p>
    <h3>1. Make the Shortcut</h3>
    <ol>
      <li>Open the <b>Shortcuts</b> app, tap <b>+</b>, and name it <b>Send my steps</b>.</li>
      <li>Search for <b>Find Health Samples</b> and add it. Set Type to <b>Steps</b>, add the filter <b>Start Date is today</b>, and set Group by to <b>Day</b>.</li>
      <li>Add <b>Calculate Statistics</b> and set it to <b>Sum</b> of the Health Samples.</li>
      <li>Add <b>Get Contents of URL</b>. Copy the address below and paste it as the URL.</li>
    </ol>
    ${copyRow("Copy the address", "address")}
    <ol start="5">
      <li>Open that action's options. Set Method to <b>POST</b> and Request Body to <b>JSON</b>.</li>
      <li>Add a Text field named <b>key</b>. Copy your key below and paste it as the value.</li>
    </ol>
    ${copyRow("Copy my key", "key")}
    <ol start="7">
      <li>Add a second Text field named <b>steps</b>. For its value, pick the result of <b>Calculate Statistics</b> from the bar above the keyboard.</li>
      <li>Tap the play button and allow what it asks. It should answer <b>Saved</b> with your step count.</li>
    </ol>
    <h3>2. Make it run by itself</h3>
    <ol>
      <li>In Shortcuts, open <b>Automation</b>, tap <b>+</b>, and choose <b>App</b>.</li>
      <li>Pick an app you open many times a day, such as Messages. Choose <b>Is Opened</b> and <b>Run Immediately</b>.</li>
      <li>Choose <b>Send my steps</b>.</li>
    </ol>
    <p class="empty">The iPhone hides Health data while it's locked, so opening an app works better than a set time.
      Your key can only add steps. Don't share it.</p>
    <button type="button" class="btn quiet" data-act="steps-off">Turn this off</button></div>`);
}

/** The database needs the phone's time zone to know which day the steps belong to. */
export function after() {
  const zone = store.zone() || Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (store.get("steps_key") && store.get("steps_zone") !== zone) store.put("steps_zone", zone);
}

export const actions = {
  steps: () => openSheet("Steps today", html`<form data-form="steps">
    ${field("Steps", html`<input name="steps" type="number" inputmode="numeric" min="0" max="100000" step="1" required value="${on(today()) || ""}">`)}
    ${field("Daily goal", html`<input name="goal" type="number" inputmode="numeric" min="500" max="100000" step="1" required value="${goal()}">`)}
    <p class="problem" role="alert"></p><button class="btn main">Save</button>
    <button type="button" class="btn quiet" data-act="steps-connect">Get them from my iPhone</button></form>`),
  "steps-connect": () => {
    if (store.isSample()) { toast("Sign in first, so your steps are saved to your own data."); return; }
    if (!store.get("steps_key")) {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      store.put("steps_key", Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
    }
    after();
    guide();
  },
  "steps-copy": async (what) => {
    try {
      await navigator.clipboard.writeText(what === "key" ? store.get("steps_key") : address);
      toast("Copied");
    } catch { toast("Couldn't copy. Please try again."); }
  },
  "steps-off": () => {
    const old = store.get("steps_key");
    store.put("steps_key", undefined);
    closeSheet();
    toast("Your iPhone can't add steps any more", () => store.put("steps_key", old));
  },
};
export const forms = {
  steps: (f) => {
    const day = today(), n = Number(f.steps);
    store.put(`steps_${day}`, n || undefined);
    store.put("steps_goal", Number(f.goal));
    closeSheet();
    toast("Steps saved");
  },
};
