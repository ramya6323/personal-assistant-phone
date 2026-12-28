// The Settings page: a list where each line opens a small form. Nothing is typed on the page itself, so
// nothing half finished can be lost.

import * as store from "../store.js";
import { nowIn } from "../dates.js";
import { FAMILY } from "../config.js";
import { CURRENCY_CODES } from "../money.js";
import { jobs } from "../jobs.js";
import { fmt, toMin } from "../planner.js";
import { closeSheet, dayPicker, editLine, field, giveFile, html, icon, openSheet, options, pickedDays, toast, toggle } from "../ui.js";
import { accountCard } from "./account.js";

export const title = () => "Settings";
const REMINDERS = { water: "Water", meals: "Meals and snacks", shift_prep: "Leaving for a shift", class: "Class", bedtime: "Bedtime", wake_up: "Wake-up" };
const number = (name, value, min, max, step = 1) => html`<input type="number" inputmode="decimal" required name="${name}" value="${value}" min="${min}" max="${max}" step="${step}">`;
const time = (name, value) => html`<input type="time" name="${name}" value="${value}">`;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const nice = (zone) => (zone || "").split("/").slice(1).join(", ").replaceAll("_", " ") || zone;
const clock = (zone) => fmt(nowIn(zone).minute);
const COMMON = ["America/Vancouver", "America/Edmonton", "America/Winnipeg", "America/Toronto", "America/Halifax", "America/St_Johns",
  "America/Los_Angeles", "America/New_York", "Europe/London", "Asia/Kolkata", "Asia/Dubai", "Australia/Sydney"];

export function render() {
  const s = store.get("settings"), n = store.get("names"), r = store.get("reminders"), list = jobs();
  const on = Object.keys(REMINDERS).filter((k) => r[k]);
  const auto = s.timezone_auto !== false, days = s.class_days || [0, 1, 2, 3, 4, 5, 6];
  return html`${accountCard()}
  <section><div class="head"><h2>Your week</h2></div><ul class="rows">
    <li><a class="line" href="#schedule/jobs"><span class="what">Jobs and hours<small>${list.map((j) => j.name).join(", ") || "none yet"}</small></span>${icon("next")}</a></li>
    ${editLine("set-class", "", "Class", n.class ? `${n.class}, ${days.length === 7 ? "every day" : days.map((d) => DAYS[d]).join(", ")} at ${fmt(toMin(s.class_start))}` : "none")}
    ${editLine("set-sleep", "", "Sleep and waking up", `${s.sleep_hours} hours a night`)}</ul></section>
  <section><div class="head"><h2>Your money</h2></div><ul class="rows">
    <li><a class="line" href="#money/pay"><span class="what">Take-home pay and paydays</span>${icon("next")}</a></li>
    ${FAMILY && editLine("set-currency", "", "Currency", store.get("currency", "CAD"))}</ul></section>
  <section><div class="head"><h2>The app</h2></div><ul class="rows">
    ${editLine("set-zone", "", "Time zone", auto ? `Same as this phone, ${clock()} now` : `${nice(s.timezone)}, ${clock(s.timezone)} now`)}
    ${editLine("set-water", "", "Water", `${s.water_goal} glasses, reminder every ${s.water_every_min} min`)}
    ${editLine("set-reminders", "", "Reminders shown on Today", on.map((k) => REMINDERS[k]).join(", ") || "none")}</ul></section>
  <section><div class="head"><h2>Backup</h2></div><p class="empty">A file with everything in the app. Keep it somewhere private.</p>
    <button class="btn" data-act="backup">Save a backup file</button>
    ${FAMILY && html`<button class="btn quiet" data-act="restore">Restore a backup file</button>`}</section>
  ${FAMILY && html`<p class="empty">Test version 0.4</p>`}`;
}

const sheet = (title, name, body) => openSheet(title, html`<form data-form="${name}">${body}<p class="problem" role="alert"></p><button class="btn main">Save</button></form>`);
const update = (changed) => store.put("settings", { ...store.get("settings"), ...changed });
const done = () => { closeSheet(); toast("Saved"); };

export const actions = {
  "set-class": () => {
    const s = store.get("settings"), n = store.get("names");
    sheet("Class", "set-class", html`<div class="part">${toggle("on", "I have a regular class or activity", Boolean(n.class))}
      ${field("Name", html`<input type="text" name="name" maxlength="80" placeholder="College, gym, yoga" value="${n.class}">`)}
      ${dayPicker("day", "Which days", s.class_days || [0, 1, 2, 3, 4, 5, 6])}
      <div class="two">${field("Starts", time("start", s.class_start))}${field("Length (min)", number("length", s.class_min, 15, 240))}</div></div>`);
  },
  "set-sleep": () => {
    const s = store.get("settings");
    sheet("Sleep and waking up", "set-sleep", html`${field("Sleep goal (hours)", number("sleep_hours", s.sleep_hours, 5, 10, 0.25))}
      ${field("Up before the main job (min)", number("wake_before_day_job_min", s.wake_before_day_job_min, 15, 180))}
      ${FAMILY && field("Up on days off", time("wake_day_off", s.wake_day_off || "07:30"))}`);
  },
  "set-water": () => {
    const s = store.get("settings");
    sheet("Water", "set-water", html`${field("Goal (glasses a day)", number("water_goal", s.water_goal, 4, 16))}
      ${field("Reminder", html`<select name="water_every_min">${options([60, 90, 120, 150, 180].map((m) => [m, `every ${m} min`]), s.water_every_min)}</select>`)}`);
  },
  "set-reminders": () => {
    const r = store.get("reminders");
    sheet("Reminders shown on Today", "set-reminders", Object.entries(REMINDERS).map(([k, label]) => toggle(k, label, r[k])));
  },
  "set-zone": () => {
    const s = store.get("settings"), all = Intl.supportedValuesOf?.("timeZone") || [], common = [...new Set([s.timezone, ...COMMON])];
    sheet("Time zone", "set-zone", html`${toggle("auto", "Use this phone's time zone", s.timezone_auto !== false)}
      <p class="empty">Your phone says it's ${clock()} (${nice(phoneZone())}). It changes by itself when you travel.</p>
      <div class="zones">${field("Time zone", html`<select name="timezone"><optgroup label="Common">${options(common.map((z) => [z, nice(z)]), s.timezone)}</optgroup>
        <optgroup label="All">${options(all.filter((z) => !common.includes(z)).map((z) => [z, z.replaceAll("_", " ")]), s.timezone)}</optgroup></select>`)}</div>`);
  },
  "set-currency": () => sheet("Currency", "set-currency", field("Currency", html`<select name="currency">${options(CURRENCY_CODES, store.get("currency", "CAD"))}</select>`)),
  backup: () => giveFile("assistant-backup.json", JSON.stringify(store.backup(), null, 2), "application/json"),
};
export const forms = {
  "set-class": (f) => {
    const names = store.get("names");
    if (f.on) {
      const days = pickedDays(f, "day");
      if (!f.name.trim()) return "Give the class a name first.";
      if (!days.length) return "Pick at least one day, or turn the class off.";
      if (!f.start) return "Add a start time.";
      update({ class_start: f.start, class_min: Number(f.length), class_days: days });
    }
    store.put("names", { ...names, class: f.on ? f.name.trim() : "" });
    return done();
  },
  "set-sleep": (f) => { update({ sleep_hours: Number(f.sleep_hours), wake_before_day_job_min: Number(f.wake_before_day_job_min), ...(f.wake_day_off && { wake_day_off: f.wake_day_off }) }); done(); },
  "set-water": (f) => { update({ water_goal: Number(f.water_goal), water_every_min: Number(f.water_every_min) }); done(); },
  "set-reminders": (f) => { store.put("reminders", Object.fromEntries(Object.keys(REMINDERS).map((k) => [k, Boolean(f[k])]))); done(); },
  // The laptop app reads `timezone`, so it is only changed when someone picks one.
  "set-zone": (f) => { update(f.auto ? { timezone_auto: true } : { timezone_auto: false, timezone: f.timezone }); done(); },
  "set-currency": (f) => { store.put("currency", f.currency); done(); },
};
