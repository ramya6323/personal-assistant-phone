import * as store from "../store.js";
import { DAY_NAMES } from "../dates.js";
import { fmt, toMin } from "../planner.js";
import { closeSheet, field, giveFile, html, openSheet, options, toast, toggle } from "../ui.js";
import { CURRENCY_CODES } from "../money.js";
import { accountCard } from "./account.js";
import { askWeek, weekProblem, weekRecords } from "./setup.js";

export const title = () => "Settings";
const REMINDERS = { water: "Water", meals: "Meals and snacks", shift_prep: "Leaving for a shift", class: "Class or activity", bedtime: "Bedtime", wake_up: "Wake-up" };
const LIMITS = [["sleep_hours", 5, 10, "Your sleep goal"], ["wake_before_day_job_min", 15, 180, "Getting ready time"], ["water_goal", 4, 16, "Your water goal"]];
const number = (name, value, min, max, step = 1) => html`<input type="number" inputmode="decimal" required name="${name}" value="${value}" min="${min}" max="${max}" step="${step}">`;
const text = (name, value) => html`<input type="text" required maxlength="80" name="${name}" value="${value}">`;
const time = (name, value) => html`<input type="time" required name="${name}" value="${value}">`;

export function render() {
  const s = store.get("settings"), n = store.get("names"), r = store.get("reminders"), week = store.get("usual_week");
  return html`${accountCard()}
  ${store.isSample() ? null : html`<form data-form="settings" novalidate>
    <section><div class="head"><h2>Your week</h2></div>${askWeek({ names: n, settings: s, hours: store.get("day_job_hours"), week })}</section>
    <section><div class="head"><h2>Sleep and water</h2></div>
      <div class="two">${field("Sleep goal (hours)", number("sleep_hours", s.sleep_hours, 5, 10, 0.25))}${field("Up on days off", time("wake_day_off", s.wake_day_off || "07:30"))}</div>
      ${n.day_job && field("Getting ready before work (min)", number("wake_before_day_job_min", s.wake_before_day_job_min, 15, 180))}
      <div class="two">${field("Water goal (glasses)", number("water_goal", s.water_goal, 4, 16))}${field("Water reminder", html`<select name="water_every_min">${options([60, 90, 120, 150, 180].map((m) => [m, `every ${m} min`]), s.water_every_min)}</select>`)}</div></section>
    <section><div class="head"><h2>Reminders listed on Today</h2></div>${Object.entries(REMINDERS).map(([k, label]) => toggle(`r_${k}`, label, r[k]))}</section>
    <section><div class="head"><h2>Place and currency</h2></div>
      ${field("Currency", html`<select name="currency">${options(CURRENCY_CODES, store.get("currency", "CAD"))}</select>`)}
      ${field("Time zone", text("timezone", s.timezone), "For example America/Vancouver")}</section>
    <p class="problem" role="alert"></p><button class="btn main">Save settings</button>
  </form>
  ${n.shift && html`<section><div class="head"><h2>Same shift every week?</h2><span>tap to set times</span></div>
    <ul class="rows">${week.map((u, i) => html`<li><button class="line" data-act="usual-day" data-arg="${i}"><span class="what">${DAY_NAMES[i]}
      <small>${Array.isArray(u.shift) ? u.shift.map((t) => fmt(toMin(t))).join(" to ") : u.shift === "tbd" ? "Time varies" : "No shift"}</small></span></button></li>`)}</ul></section>`}`}
  <section><div class="head"><h2>Backup</h2></div><p class="empty">A file with everything in the app. Keep it somewhere private.</p>
    <button class="btn" data-act="backup">Save a backup file</button>
    <button class="btn quiet" data-act="restore">Restore a backup file</button></section>
  <p class="empty">Test version 0.2</p>`;
}

export const actions = {
  "usual-day": (i) => {
    const u = store.get("usual_week")[i], n = store.get("names"), on = Array.isArray(u.shift);
    openSheet(`Usual ${DAY_NAMES[i]}`, html`<form data-form="usual-day"><input type="hidden" name="i" value="${i}">
      ${field(n.shift, html`<select name="mode">${options([["none", "No shift"], ["shift", "Same shift every week"], ["tbd", "Working, time varies"]], on ? "shift" : u.shift === "tbd" ? "tbd" : "none")}</select>`)}
      <div class="two">${field("Shift starts", time("start", on ? u.shift[0] : "16:30"))}${field("Shift ends", time("end", on ? u.shift[1] : "21:30"))}</div>
      <p class="problem" role="alert"></p><button class="btn main">Save</button></form>`);
  },
  backup: () => giveFile("assistant-backup.json", JSON.stringify(store.backup(), null, 2), "application/json"),
};
export const forms = {
  "usual-day": (f) => {
    if (f.mode === "shift" && toMin(f.end) <= toMin(f.start)) return "The shift has to end after it starts, before midnight.";
    const week = store.get("usual_week");
    week[Number(f.i)] = { ...week[Number(f.i)], shift: f.mode === "shift" ? [f.start, f.end] : f.mode === "tbd" ? "tbd" : null };
    store.put("usual_week", week);
    closeSheet();
    toast("Saved");
  },
  settings: (f) => {
    const zone = f.timezone.trim(), old = { names: store.get("names"), settings: store.get("settings"), week: store.get("usual_week") };
    try { new Intl.DateTimeFormat("en", { timeZone: zone || "none" }); } catch { return "That time zone isn't one I know. Try America/Vancouver."; }
    const problem = weekProblem(f) || LIMITS.filter(([k]) => k in f).map(([k, min, max, what]) =>
      (Number(f[k]) >= min && Number(f[k]) <= max ? "" : `${what} has to be between ${min} and ${max}.`)).find(Boolean);
    if (problem) return problem;
    const w = weekRecords(f, old);
    for (const [k] of [...LIMITS, ["water_every_min"]]) if (k in f) w.settings[k] = Number(f[k]);
    w.settings = { ...w.settings, timezone: zone, wake_day_off: f.wake_day_off || "07:30" };
    for (const [key, value] of Object.entries(w)) store.put(key, value);
    store.put("currency", f.currency);
    store.put("reminders", Object.fromEntries(Object.keys(REMINDERS).map((k) => [k, Boolean(f[`r_${k}`])])));
    toast("Settings saved");
  },
};
