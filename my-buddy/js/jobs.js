// Every job in one simple shape, however it is saved:
//   { id, name, where, travel_to, travel_home, week: [Monday to Sunday] }
// Each day is ["09:00", "17:00"], "tbd" (working, time not known yet) or null (not working).
//
// The first two jobs ("day_job" and "shift") live in the settings the laptop app also reads.
// Any more are in "extra_jobs", which the laptop app keeps safe but doesn't show.

import * as store from "./store.js";
import { weekday } from "./dates.js";

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function jobs() {
  const n = store.get("names"), s = store.get("settings"), h = store.get("day_job_hours"), week = store.get("usual_week");
  const list = [];
  if (n.day_job) {
    const travel = s.commute_min || 0;
    list.push({ id: "day_job", name: n.day_job, where: n.day_job_where || "", travel_to: travel, travel_home: travel,
      week: week.map((d) => (d.day_job ? [d.dj_start || h.start, d.dj_end || h.end] : null)) });
  }
  if (n.shift) {
    list.push({ id: "shift", name: n.shift, where: n.shift_where || "", travel_to: s.travel_to_min, travel_home: s.travel_home_min,
      week: week.map((d) => d.shift ?? null) });
  }
  return [...list, ...store.get("extra_jobs", [])];
}
export const findJob = (id) => jobs().find((j) => j.id === id);

/** The start and end this job has most often, for filling in a new day. */
export function usualHours(job) {
  const count = {};
  for (const t of job?.week || []) if (Array.isArray(t)) count[t.join()] = (count[t.join()] || 0) + 1;
  const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0].split(",") : ["09:00", "17:00"];
}

/** Save a new or changed job. Returns its id. */
export function saveJob(job) {
  const n = store.get("names"), before = findJob(job.id);
  // A new job takes a free laptop slot if there is one. The main job slot always needs known hours.
  const id = job.id || (!n.day_job && !job.week.includes("tbd") ? "day_job" : !n.shift ? "shift" : crypto.randomUUID());
  const next = { id, name: job.name, where: job.where, travel_to: job.travel_to, travel_home: job.travel_home, week: job.week };
  if (id === "day_job") {
    const usual = usualHours(next);
    store.put("names", { ...n, day_job: next.name, day_job_where: next.where });
    store.put("settings", { ...store.get("settings"), commute_min: next.travel_to });
    store.put("day_job_hours", { start: usual[0], end: usual[1] });
    store.put("usual_week", store.get("usual_week").map(({ dj_start, dj_end, ...d }, i) => {
      const t = next.week[i];
      return { ...d, day_job: Boolean(t), ...(t && !same(t, usual) && { dj_start: t[0], dj_end: t[1] }) };
    }));
  } else if (id === "shift") {
    store.put("names", { ...n, shift: next.name, shift_where: next.where });
    store.put("settings", { ...store.get("settings"), travel_to_min: next.travel_to, travel_home_min: next.travel_home });
    store.put("usual_week", store.get("usual_week").map((d, i) => ({ ...d, shift: next.week[i] })));
  } else {
    const extra = store.get("extra_jobs", []), at = extra.findIndex((j) => j.id === id);
    if (at < 0) extra.push(next); else extra[at] = next;
    store.put("extra_jobs", extra);
  }
  // Its paydays follow a new name.
  if (before && before.name !== next.name) {
    store.put("income", store.get("income").map((x) => (x.source === before.name ? { ...x, source: next.name } : x)));
  }
  return id;
}

/** Remove a job, its paydays and its coming shifts. Returns a function that puts everything back. */
export function deleteJob(id, today) {
  const job = findJob(id), keys = ["names", "settings", "usual_week", "income", "extra_jobs"];
  const old = keys.map((k) => [k, store.get(k)]);
  const coming = () => store.all("day_overrides").filter(([day]) => day >= today);
  const oldDays = coming();
  if (id === "day_job" || id === "shift") {
    store.put("names", { ...store.get("names"), [id]: "", [`${id}_where`]: "" });
    store.put("usual_week", store.get("usual_week").map((d) => ({ ...d, [id]: id === "day_job" ? false : null })));
  } else {
    store.put("extra_jobs", store.get("extra_jobs", []).filter((j) => j.id !== id));
  }
  store.put("income", store.get("income").filter((x) => x.source !== job.name));
  for (const [day, spec] of coming()) {
    if (id === "day_job") spec.day_job = false;
    else if (id === "shift") spec.shift = null;
    else if (spec.extra) delete spec.extra[id];
    store.write("day_overrides", day, spec);
  }
  return () => {
    for (const [k, v] of old) store.write("kv", k, v ?? undefined);
    for (const [day, spec] of oldDays) store.write("day_overrides", day, spec);
  };
}

/** What each job looks like on one date, as { job id: times }. */
export function dayTimes(day) {
  const spec = store.read("day_overrides", day), h = store.get("day_job_hours");
  return Object.fromEntries(jobs().map((j) => {
    const usual = j.week[weekday(day)];
    if (!spec) return [j.id, usual];
    if (j.id === "day_job") return [j.id, spec.day_job ? [spec.dj_start || h.start, spec.dj_end || h.end] : null];
    if (j.id === "shift") return [j.id, spec.shift ?? null];
    return [j.id, spec.extra?.[j.id] === undefined ? usual : spec.extra[j.id]];
  }));
}

/** Change one date only. `times` is { job id: times }; jobs left out stay as they are. */
export function setDay(day, times, hasClass) {
  const all = jobs(), wd = weekday(day), old = store.read("day_overrides", day), next = { ...dayTimes(day), ...times };
  const klass = hasClass ?? old?.class;
  const usualDays = store.get("settings").class_days;
  const usualClass = klass === undefined || klass === (!usualDays || usualDays.includes(wd));
  if (usualClass && all.every((j) => same(next[j.id], j.week[wd]))) {
    store.write("day_overrides", day, undefined);         // the same as usual, so there's nothing to remember
    return;
  }
  const dj = next.day_job, extra = {};
  for (const j of all) if (!["day_job", "shift"].includes(j.id) && !same(next[j.id], j.week[wd])) extra[j.id] = next[j.id];
  store.write("day_overrides", day, { day_job: Boolean(dj), ...(dj && { dj_start: dj[0], dj_end: dj[1] }), shift: next.shift ?? null,
    ...(klass !== undefined && { class: klass }), ...(Object.keys(extra).length && { extra }) });
}
