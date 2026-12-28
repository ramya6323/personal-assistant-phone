// The Schedule page: your week, your jobs and your appointments.

import * as store from "../store.js";
import { addDays, dayNumber, mondayOf, monthName, planNow, shortDay } from "../dates.js";
import { dur, fmt, planWeek, timeline } from "../planner.js";
import { hours, html, icon, note, parts, ribbon, ribbonKey } from "../ui.js";
import { jobs } from "../jobs.js";
import { jobList } from "./jobs.js";
import { render as appointments } from "./appointments.js";

let offset = 0;       // weeks away from this week

export const title = () => "Schedule";
export const PARTS = [["week", "Week"], ["jobs", "Jobs"], ["appointments", "Appointments"]];
const today = () => planNow(store.zone());
const times = (s) => `${fmt(s[0])} to ${fmt(s[1])}`;

function summary(p) {
  const n = store.get("names"), list = [];
  if (p.spec.day_job) list.push(`${n.day_job} ${times([p.spec.dj_start, p.spec.dj_end])}`);
  for (const [name, t] of [[n.shift, p.spec.shift], ...p.spec.extra.map((x) => [x.name, x.time])]) if (t) list.push(`${name} ${t === "tbd" ? "time needed" : times(t)}`);
  if (p.spec.class && !p.missesClass) list.push(n.class);
  return list.join(", ") || "Day off";
}

export const render = (part) => html`${parts("schedule", PARTS, part)}${{ week, jobs: jobList, appointments }[part]()}`;

function week() {
  const { day: now, minute } = today(), monday = addDays(mondayOf(now), offset * 7);
  const plan = planWeek(monday, store.planConfig()), unknown = [...new Set(plan.flatMap((p) => p.unknown))];
  return html`
  <div class="weeknav"><button class="round" data-act="week" data-arg="-1" aria-label="Previous week">${icon("back")}</button>
    <b>Week of ${monthName(monday)} ${dayNumber(monday)}</b>
    <button class="round" data-act="week" data-arg="1" aria-label="Next week">${icon("next")}</button></div>
  ${offset !== 0 && html`<button class="btn quiet" data-act="week" data-arg="0">Back to this week</button>`}
  ${unknown.length > 0 && note("warn", html`Some ${unknown.join(" and ")} times aren't in yet.`)}
  ${jobs().length ? html`<button class="btn main" data-act="week-hours" data-arg="${monday}">${icon("edit")}Set this week's hours</button>`
    : html`<button class="btn main" data-act="job">${icon("plus")}Add a job</button>`}
  <section>
    <p class="empty">Tap a day to change it.</p>
    <ul class="week">${plan.map((p) => html`<li><button data-act="day" data-arg="${p.day}" class="${p.day === now ? "is-today" : ""}">
      <b>${shortDay(p.day)}${p.day === now && " (today)"}</b><span class="sum">${summary(p)}${p.edited && html` <em>(changed)</em>`}</span>
      ${ribbon(timeline(p), p.day === now ? minute : null)}
      <small>Up ${fmt(p.wake)}, bed ${fmt(p.bed)}, ${dur(p.sleep)} asleep${p.warnings.length > 0 && html`, <strong>check notes</strong>`}</small></button></li>`)}</ul>
    ${hours}${ribbonKey(new Set(plan.flatMap((p) => timeline(p).map((b) => b.kind))))}
  </section>`;
}

export const actions = {
  week: (n) => { offset = Number(n) ? offset + Number(n) : 0; },
};
