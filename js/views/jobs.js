// Adding and changing jobs, this week's shift times, and one day.

import * as store from "../store.js";
import { addDays, DAY_NAMES, longDay, mondayOf, planNow, shortDay, weekday } from "../dates.js";
import { cycleFields, cycleName, cycleOf, PAY_CYCLES } from "../money.js";
import { dur, fmt, planWeek, timeline, toMin } from "../planner.js";
import { dayTimes, deleteJob, findJob, jobs, saveJob, setDay, usualHours } from "../jobs.js";
import { blockRow, closeSheet, editLine, field, html, icon, moneyInput, note, openSheet, options, saveBar, toast, toggle } from "../ui.js";

const today = () => planNow(store.zone()).day;
const span = (t) => (t === "tbd" ? "time varies" : `${fmt(toMin(t[0]))} to ${fmt(toMin(t[1]))}`);
const SHORT = DAY_NAMES.map((d) => d.slice(0, 3));

/** "Mon to Fri, 7:00 AM to 3:30 PM" for each different set of hours. */
export function weekSummary(week) {
  const groups = [];
  week.forEach((t, i) => {
    if (!t) return;
    const key = JSON.stringify(t), g = groups.find((x) => x.key === key);
    if (g) g.days.push(i); else groups.push({ key, t, days: [i] });
  });
  return groups.map(({ t, days }) => {
    const row = days.length > 2 && days.at(-1) - days[0] === days.length - 1;
    return `${row ? `${SHORT[days[0]]} to ${SHORT[days.at(-1)]}` : days.map((d) => SHORT[d]).join(", ")}: ${span(t)}`;
  }).join(". ") || "No usual days";
}

// ---- rows of days with a start and end time ---------------------------------------------------

/** `rows` is a list of [name, label, times]. */
const dayRows = (rows, usual) => rows.map(([name, label, t]) => html`<div class="dayrow" data-usual="${usual(name).join()}">
  <label><input type="checkbox" name="on_${name}" data-change="day-on" ${t ? "checked" : ""}><span>${label}</span></label>
  <input type="time" name="from_${name}" aria-label="${label} starts" value="${Array.isArray(t) ? t[0] : ""}"><span class="to">to</span>
  <input type="time" name="to_${name}" aria-label="${label} ends" value="${Array.isArray(t) ? t[1] : ""}"><span class="off">Not working</span></div>`);

/** Reads one row back. Returns the times, or throws the message to show. */
function readRow(f, name, label) {
  if (!f[`on_${name}`]) return null;
  const from = f[`from_${name}`], to = f[`to_${name}`];
  if (!from && !to) return "tbd";
  if (!from || !to) throw new Error(`${label} needs both a start and an end. Leave both empty if you don't know yet.`);
  if (toMin(to) <= toMin(from)) throw new Error(`${label} has to end after it starts, before midnight.`);
  return [from, to];
}
const reading = (fn) => (f) => { try { return fn(f); } catch (e) { return e.message; } };

const rowsNear = (el) => [...(el.closest(".dayrows")?.querySelectorAll(".dayrow") || [])];
const inputs = (row) => row.querySelectorAll("input[type=time]");
const copyButton = html`<button type="button" class="btn small copy" data-act="copy-hours">Use the first day's hours for every day picked</button>`;

// ---- the list of jobs ---------------------------------------------------------------------------

export function jobList() {
  const list = jobs(), pay = store.get("income");
  return html`<section>
    ${list.length ? html`<ul class="rows">${list.map((j) => {
      const p = pay.find((x) => x.source === j.name);
      return editLine("job", j.id, html`<b>${j.name}</b>`, html`${weekSummary(j.week)}<br>${p ? `Paid ${cycleName(p)}` : "No paydays added"}`);
    })}</ul>` : html`<p class="empty">No jobs yet. Add one to see it in your week and get its paydays.</p>`}
    <button class="btn main" data-act="job">${icon("plus")}Add ${list.length ? "another" : "a"} job</button>
    <p class="empty">These are your usual hours. To change just one week, use Week above.</p></section>`;
}

function jobSheet(id) {
  const j = id ? findJob(id) : { name: "", where: "", travel_to: 0, travel_home: 0, week: Array(7).fill(null) };
  const p = store.get("income").find((x) => id && x.source === j.name), usual = usualHours(j);
  const cycle = p ? cycleOf(p) : 14, known = PAY_CYCLES.some(([v]) => v === cycle);
  const mins = (name, value) => html`<input type="number" inputmode="numeric" min="0" max="240" name="${name}" value="${value}">`;
  const varies = id && id !== "day_job" && j.week.some(Boolean) && j.week.every((t) => !t || t === "tbd");
  openSheet(id ? `Edit ${j.name}` : "Add a job", html`<form data-form="job" novalidate><input type="hidden" name="id" value="${id || ""}">
    ${field("Job name", html`<input type="text" name="name" maxlength="80" placeholder="Shop, office, tutoring" value="${j.name}">`)}
    <fieldset><legend>Days and hours</legend>
      ${id !== "day_job" && toggle("varies", "Hours change every week", varies)}
      <p class="empty">Tap the days you usually work.</p>
      <div class="dayrows">${dayRows(j.week.map((t, i) => [i, SHORT[i], t]), () => usual)}${copyButton}</div></fieldset>
    <fieldset><legend>Travel</legend>
      ${id === "day_job" ? field("Each way (min)", mins("travel_to", j.travel_to), "0 if you work from home")
        : html`<div class="two">${field("To work (min)", mins("travel_to", j.travel_to))}${field("Back home (min)", mins("travel_home", j.travel_home))}</div>`}
      ${field("Where (optional)", html`<input type="text" name="where" maxlength="80" value="${j.where}">`)}</fieldset>
    <fieldset><legend>Pay</legend><div class="part">${toggle("has_pay", "Show its paydays", Boolean(p) || !id)}
      <div class="two">${field("Paid", html`<select name="every">${options(known ? PAY_CYCLES : [...PAY_CYCLES, [cycle, `every ${cycle} days`]], cycle)}</select>`)}
        ${field("A recent payday", html`<input type="date" name="first" value="${p?.first_payday || today()}">`)}</div>
      <div class="two">${field("Hourly, optional ($)", moneyInput("hourly", p?.hourly || ""))}
        ${field("Hours a week", html`<input type="number" inputmode="decimal" step="0.25" min="0" name="hours" value="${p?.hours_per_week || ""}">`)}</div></div></fieldset>
    ${id && html`<button type="button" class="btn quiet" data-act="job-delete" data-arg="${id}">Delete this job</button>`}
    ${saveBar("Save job")}</form>`);
}

/** Checks a job form. Used by the save button below. */
const saveJobForm = reading((f) => {
  const name = f.name.trim(), before = f.id && findJob(f.id);
  if (!name) return "Give the job a name first.";
  if (jobs().some((j) => j.name === name && j.id !== f.id)) return "You already have a job with that name.";
  const week = DAY_NAMES.map((d, i) => (f.varies ? (f[`on_${i}`] ? "tbd" : null) : readRow(f, i, d)));
  if (f.id === "day_job" && week.includes("tbd")) return `Add the hours for ${DAY_NAMES[week.indexOf("tbd")]}.`;
  if (f.has_pay && !f.first) return "Add a recent payday, or turn paydays off.";
  const to = Number(f.travel_to) || 0;
  saveJob({ id: f.id, name, where: f.where.trim(), travel_to: to, travel_home: f.id === "day_job" ? to : Number(f.travel_home) || 0, week });
  const income = store.get("income"), at = income.findIndex((x) => x.source === name || (before && x.source === before.name));
  if (f.has_pay) {
    const row = { ...income[at], source: name, ...cycleFields(f.every), first_payday: f.first, hourly: Number(f.hourly) || 0, hours_per_week: Number(f.hours) || 0 };
    if (at < 0) income.push(row); else income[at] = row;
  } else if (at >= 0) income.splice(at, 1);
  store.put("income", income);
  closeSheet();
  toast(`Saved ${name}`);
});

// ---- this week's hours, for any job ---------------------------------------------------------------

/** `arg` is "monday" or "monday|job id". */
function weekSheet(arg = "") {
  const list = jobs();
  if (!list.length) { jobSheet(); return; }
  const [monday = "", want] = (arg || mondayOf(today())).split("|");
  const days = DAY_NAMES.map((_, i) => addDays(monday, i)), times = days.map(dayTimes);
  const open = (want && list.find((j) => j.id === want)) || list.find((j) => times.some((t) => t[j.id] === "tbd")) || list.find((j) => j.id !== "day_job") || list[0];
  openSheet(`Hours, ${shortDay(monday)} to ${shortDay(days[6])}`, html`<form data-form="week-hours" novalidate><input type="hidden" name="monday" value="${monday}">
    ${list.length > 1 && field("Job", html`<select name="job" data-change="week-job">${options(list.map((j) => [j.id, j.name]), open.id)}</select>`)}
    <p class="empty">Only this week changes. Leave the times empty if you don't know them yet.</p>
    ${list.map((j) => html`<div class="dayrows" data-job="${j.id}" ${j === open ? "" : "hidden"}>
      ${dayRows(days.map((d, i) => [`${j.id}_${i}`, `${SHORT[i]} ${Number(d.slice(8))}`, times[i][j.id]]), () => usualHours(j))}
      ${copyButton}<button type="button" class="btn small" data-act="copy-last-week" data-arg="${monday}|${j.id}">Copy last week</button></div>`)}
    ${saveBar("Save this week")}</form>`);
}

// ---- one day ------------------------------------------------------------------------------------------

function daySheet(day) {
  const p = planWeek(mondayOf(day), store.planConfig())[weekday(day)], list = jobs(), times = dayTimes(day), klass = store.get("names").class;
  openSheet(longDay(day), html`
    ${p.warnings.map((w) => note("warn", w))}
    ${list.length || klass ? html`<form data-form="day" novalidate><input type="hidden" name="day" value="${day}">
      <div class="dayrows oneday">${dayRows(list.map((j) => [j.id, j.name, times[j.id]]), (id) => usualHours(findJob(id)))}</div>
      ${klass && toggle("class", klass, Boolean(p.spec.class))}
      <p class="empty">Only this date changes.</p>
      <p class="problem" role="alert"></p><button class="btn main">Save this day</button>
      ${p.edited && html`<button type="button" class="btn quiet" data-act="usual" data-arg="${day}">Back to usual</button>`}</form>`
      : html`<button class="btn main" data-act="job">${icon("plus")}Add a job</button>`}
    <button class="btn" data-act="appt-on" data-arg="${day}">${icon("plus")}Add an appointment on this day</button>
    <div class="head"><h2>Plan for the day</h2><span>${dur(p.sleep)} of sleep</span></div>
    <ul class="rows">${timeline(p).map((b) => html`<li class="line">${blockRow(b, html`<span class="until">to ${fmt(b.end)}</span>`)}</li>`)}</ul>
    ${p.notes.map((n) => html`<p class="empty">${n}</p>`)}`);
}

export const actions = {
  job: jobSheet,
  "job-delete": (id) => {
    const { name } = findJob(id), undo = deleteJob(id, today());
    closeSheet();
    toast(`Deleted ${name}`, undo);
  },
  "week-hours": weekSheet,
  day: daySheet,
  usual: (day) => { store.write("day_overrides", day, undefined); closeSheet(); toast("Back to your usual day"); },
  "copy-hours": (_, el) => {
    const on = rowsNear(el).filter((r) => r.querySelector("[type=checkbox]").checked), from = on.find((r) => inputs(r)[0].value && inputs(r)[1].value);
    if (!from) { toast("Pick a day and add its hours first"); return; }
    for (const r of on) inputs(r).forEach((x, i) => { x.value = inputs(from)[i].value; });
  },
  "copy-last-week": (arg, el) => {
    const [monday, id] = arg.split("|");
    rowsNear(el).forEach((r, i) => {
      const t = dayTimes(addDays(monday, i - 7))[id];
      r.querySelector("[type=checkbox]").checked = Boolean(t);
      inputs(r).forEach((x, n) => { x.value = Array.isArray(t) ? t[n] : ""; });
    });
    toast("Copied. Check it, then save.");
  },
};
export const changes = {
  // A day that's just been turned on starts with the hours of the closest day above, or the job's usual ones.
  "day-on": (_, el) => {
    const row = el.closest(".dayrow"), times = inputs(row);
    if (!el.checked || times[0].value || times[1].value) return;
    const all = row.closest(".oneday") ? [] : rowsNear(el);
    const near = all.slice(0, all.indexOf(row)).reverse().find((r) => r.querySelector("[type=checkbox]").checked && inputs(r)[0].value && inputs(r)[1].value);
    const from = near ? [...inputs(near)].map((x) => x.value) : row.dataset.usual.split(",");
    times.forEach((x, i) => { x.value = from[i]; });
  },
  "week-job": (_, el) => el.form.querySelectorAll("[data-job]").forEach((d) => { d.hidden = d.dataset.job !== el.value; }),
};
export const forms = {
  job: saveJobForm,
  "week-hours": reading((f) => {
    const list = jobs(), days = DAY_NAMES.map((_, i) => addDays(f.monday, i));
    const next = days.map((d, i) => Object.fromEntries(list.map((j) => [j.id, readRow(f, `${j.id}_${i}`, `${j.name} on ${DAY_NAMES[i]}`)])));
    const bad = next.findIndex((t) => t.day_job === "tbd");
    if (bad >= 0) return `Add the ${findJob("day_job").name} hours for ${DAY_NAMES[bad]}.`;
    days.forEach((d, i) => { if (JSON.stringify(next[i]) !== JSON.stringify(dayTimes(d))) setDay(d, next[i]); });
    closeSheet();
    toast("Week saved");
  }),
  day: reading((f) => {
    const times = Object.fromEntries(jobs().map((j) => [j.id, readRow(f, j.id, j.name)]));
    if (times.day_job === "tbd") return `Add the ${findJob("day_job").name} hours.`;
    setDay(f.day, times, store.get("names").class ? Boolean(f.class) : undefined);
    closeSheet();
    toast("Saved");
  }),
};
