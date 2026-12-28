// Builds the plan for a day or a week, for any mix of a main job, shifts at a second job, and a class.
// A name left empty in cfg.names means the person doesn't have that thing.
//
// Times are minutes after midnight (7:00 AM = 420). A time past midnight keeps
// counting up, so 12:30 AM the next night is 1470.

import { addDays, DAY_NAMES, weekday } from "./dates.js";

export const GROUPS = {
  day_job: "Day job", shift: "Shifts", class: "Class", recording: "Class", travel: "Travel",
  meal: "Meals", ready: "Personal", cook: "Personal", wind: "Personal", free: "Free time", sleep: "Sleep",
};

export const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const toHhmm = (min) => {
  const t = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
/** 420 -> "7:00 AM" */
export function fmt(min) {
  const t = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export function dur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
}

export const blockKey = (b) => `${b.start}-${b.kind}`;
const hasShift = (sp) => Array.isArray(sp.shift);

/** Everything worked that day besides the main job, earliest first, with when to leave (L) and when you're home (H). */
function shiftsOf(sp, cfg) {
  const s = cfg.settings;
  const main = hasShift(sp) ? [{ name: cfg.names.shift, time: sp.shift, to: s.travel_to_min, home: s.travel_home_min, main: true }] : [];
  const extra = sp.extra.filter((x) => Array.isArray(x.time)).map((x) => ({ name: x.name, time: x.time, to: x.travel_to, home: x.travel_home }));
  return [...main, ...extra].map((w) => ({ ...w, start: w.time[0], end: w.time[1], L: w.time[0] - Math.trunc(w.to || 0), H: w.time[1] + Math.trunc(w.home || 0) }))
    .sort((a, b) => a.start - b.start);
}

/** What a day looks like: day job yes/no and its hours, the shift, and the class. */
export function daySpec(day, cfg) {
  const base = cfg.overrides[day] || cfg.usual_week[weekday(day)];
  const s = cfg.settings, n = cfg.names;
  const usualClass = !s.class_days || s.class_days.includes(weekday(day));
  const hasClass = Boolean(n.class && s.class_start && (base.class ?? usualClass));
  const shift = n.shift ? base.shift : null;
  return {
    day_job: Boolean(n.day_job && base.day_job),
    dj_start: toMin(base.dj_start || cfg.day_job_hours.start),
    dj_end: toMin(base.dj_end || cfg.day_job_hours.end),
    shift: Array.isArray(shift) ? shift.map(toMin) : shift ?? null,
    extra: (cfg.extra_jobs || []).map((j) => {
      const own = cfg.overrides[day]?.extra?.[j.id], time = own === undefined ? j.week[weekday(day)] : own;
      return { id: j.id, name: j.name, travel_to: j.travel_to, travel_home: j.travel_home, time: Array.isArray(time) ? time.map(toMin) : time ?? null };
    }).filter((x) => x.time),
    class: hasClass ? [toMin(s.class_start), toMin(s.class_start) + Math.trunc(s.class_min)] : null,
  };
}

const commute = (s) => Math.trunc(s.commute_min || 0);      // travel to the main job, 0 when it's from home

export function wakeTime(sp, cfg) {
  const s = cfg.settings;
  const dayOff = toMin(s.wake_day_off || "07:30");
  const times = [sp.day_job ? sp.dj_start - Math.trunc(s.wake_before_day_job_min) - commute(s) : dayOff];
  for (const w of shiftsOf(sp, cfg)) times.push(Math.max(300, w.L - 90));
  if (sp.class) times.push(Math.max(300, sp.class[0] - 60));
  return Math.min(...times);
}

export function planDay(day, cfg) {
  const s = cfg.settings, n = cfg.names;
  const sp = daySpec(day, cfg);
  const W = wakeTime(sp, cfg);
  const blocks = [], warnings = [], notes = [];
  const add = (start, end, kind, label) => blocks.push({ start, end, kind, label });

  const djS = sp.dj_start, djE = sp.dj_end;
  // Meals are planned around the main shift, or the first other job when there isn't one.
  const works = shiftsOf(sp, cfg);
  const job = works.find((w) => w.main) || works[0];
  const sk = job ? job.time : null, L = job ? job.L : null, H = job ? job.H : null;
  const late = Boolean(sk && sk[0] <= 1080 && sk[1] >= 1170);

  const go = commute(s);
  if (sp.day_job) {
    add(W, W + 20, "ready", "Wake up, water, get ready");
    add(W + 20, W + 40, "meal", "Breakfast");
    if (go) add(djS - go, djS, "travel", `Travel to ${n.day_job}`);
    add(djS, djE, "day_job", n.day_job_where ? `${n.day_job} (${n.day_job_where})` : n.day_job);
    // No travel home when the next stop is the second job.
    if (go && !works.some((w) => w.L >= djS && w.L < djE + go)) add(djE, djE + go, "travel", "Travel home");
    if (720 >= djS && 750 <= djE) add(720, 750, "meal", "Lunch");
    if (900 >= djS && 915 <= djE) add(900, 915, "meal", late ? "Filling snack before your shift later" : "Snack and water");
    notes.push("Take short breaks when you can: water, stretch, a short walk.");
  } else {
    add(W, W + 30, "ready", "Wake up, water, get ready");
    add(W + 30, W + 55, "meal", "Breakfast");
  }

  works.forEach((w, i) => {
    const before = works[i - 1], after = works[i + 1];
    const from = before && w.L < before.H ? before.end : w.L;       // straight from the last job when there's no time to go home
    if (w.start > from) add(from, w.start, "travel", `Travel to ${w.name}`);
    add(w.start, w.end, "shift", `${w.name} shift`);
    if (w.H > w.end && !(after && after.L < w.H)) add(w.end, w.H, "travel", "Travel home");
    if (before && w.start < before.end) warnings.push(`${w.name} overlaps ${before.name}. Check these times.`);
    if (sp.day_job && w.L < djE && w.H > djS) {
      warnings.push(`${w.start >= djE ? "Travel to " : ""}${w.name} overlaps your ${n.day_job} hours. Check these times.`);
    } else if (sp.day_job && w.L >= djE && w.L - djE < 45) {
      warnings.push(`Only ${w.L - djE} min between finishing work and leaving for ${w.name}. `
          + "Pack your bag and dinner ahead of time.");
    }
  });
  const unknown = [sp.shift === "tbd" && n.shift, ...sp.extra.filter((x) => x.time === "tbd").map((x) => x.name)].filter(Boolean);
  for (const name of unknown) warnings.push(`Add your ${name} time for this day so the plan can work around it.`);

  if (!sp.day_job) {
    if (sk && sk[0] <= 750 && sk[1] >= 810) {
      add(L - 40, L - 10, "meal", "Proper lunch before you leave");
      add(H + 5, H + 30, "meal", "Late lunch or snack when you get home");
    } else if (sk && L < 780 && H > 750) {
      add(L - 40, L - 10, "meal", "Lunch before you leave");
    } else {
      add(750, 780, "meal", "Lunch");
    }
  }

  if (late) {
    if (sk[0] - L >= 30) add(L, L + 30, "meal", "Early dinner on the way, if you can");
    else add(L - 35, L - 5, "meal", "Early dinner before you leave");
    add(H + 5, H + 20, "meal", "Light snack if hungry (small, it's close to bedtime)");
    notes.push(`Bring water and something quick to eat to ${job.name}.`);
  } else if (sk && H > 1080 && H < 1290) {
    add(H + 10, H + 40, "meal", "Dinner");
  } else if (sk && sk[0] >= 1110) {
    add(L - 40, L - 10, "meal", "Dinner before you leave");
  } else {
    const dinner = sp.day_job ? Math.max(1110, djE + go + 15) : 1110;
    add(dinner, dinner + 30, "meal", "Dinner");
  }

  const missed = sp.class && works.find((w) => sp.class[0] < w.H && sp.class[1] > w.L);
  if (sp.class && !missed) add(sp.class[0], sp.class[1], "class", n.class);
  if (sp.class && sp.day_job && sp.class[0] < djE + go && sp.class[1] > djS - go) {
    warnings.push(`${n.class} overlaps your ${n.day_job} hours. Check these times.`);
  }

  const cookFrom = djE + go + 60;
  const cookClash = sp.class && sp.class[0] < cookFrom + 60 && sp.class[1] > cookFrom;
  if (sp.day_job && !sk && !unknown.length && !cookClash) {
    add(cookFrom, cookFrom + 60, "cook", "Cook, chores or errands");
  }

  const sleepGoal = Math.round(s.sleep_hours * 60);
  const lastEnd = Math.max(...blocks.filter((b) => b.kind !== "meal").map((b) => b.end));
  const nextWake = wakeTime(daySpec(addDays(day, 1), cfg), cfg) + 1440;
  const bed = Math.max(nextWake - sleepGoal, lastEnd + 30);
  add(bed - 30, bed, "wind", "Wind down: shower, screens off");
  const sleep = nextWake - bed;
  if (sleep < sleepGoal - 10) {
    warnings.push(`Short night: ${dur(sleep)} of sleep. Go straight to the wind-down when you get in.`);
  }

  // Free gaps of 75+ minutes (a meal inside another block doesn't count as busy).
  const inside = (b) => blocks.some((o) => o !== b && o.kind !== "meal" && b.start >= o.start && b.end <= o.end);
  const busy = blocks.filter((b) => b.kind !== "meal" || !inside(b)).sort((a, b) => a.start - b.start);
  const gaps = [];
  let cur = W + 60;
  for (const b of busy) {
    if (b.start - cur >= 75) gaps.push([cur, b.start]);
    cur = Math.max(cur, b.end);
  }

  return {
    day, spec: sp, wake: W, leave: L, blocks, warnings, notes, bed, nextWake, sleep, missesClass: Boolean(missed), missedFor: missed?.name, unknown, leaves: works.map((w) => w.L),
    gaps: gaps.filter((g) => g[1] <= bed - 30), edited: day in cfg.overrides,
  };
}

/** Seven day plans. A class missed for a shift gets a recording slot later in the week. */
export function planWeek(monday, cfg) {
  const week = DAY_NAMES.map((_, i) => planDay(addDays(monday, i), cfg));
  const classLen = Math.trunc(cfg.settings.class_min);
  const recordings = (p) => p.blocks.filter((b) => b.kind === "recording").length;

  week.forEach((p, i) => {
    if (!p.missesClass) return;
    let placed = null;
    // Days with the fewest recordings first, then the earliest.
    const later = [1, 2, 3, 4, 5, 6].map((x) => i + x).filter((j) => j < 7)
      .sort((a, b) => recordings(week[a]) - recordings(week[b]) || a - b);
    for (const j of later) {
      const gap = week[j].gaps.find((g) => g[1] - g[0] >= classLen + 15);
      if (!gap) continue;
      week[j].blocks.push({ start: gap[0], end: gap[0] + classLen, kind: "recording",
        label: `Catch up on ${DAY_NAMES[i]}'s class` });
      gap[0] += classLen + 15;
      placed = DAY_NAMES[j];
      break;
    }
    p.notes.push(placed
      ? `You'll be at ${p.missedFor} during class, so there's time to catch up on ${placed}.`
      : `You'll be at ${p.missedFor} during class. No free hour left this week, `
        + "so catch up early next week.");
  });

  for (const p of week) {
    for (const g of p.gaps) {
      if (g[1] - g[0] >= 75) p.blocks.push({ start: g[0], end: g[1], kind: "free", label: "Free: chores, cooking or rest" });
    }
  }
  return week;
}

/** The day's blocks plus the night's sleep, in time order. */
export function timeline(p) {
  const night = { start: p.bed, end: p.nextWake, kind: "sleep", label: `Sleep, alarm at ${fmt(p.nextWake)}` };
  return [...p.blocks, night].sort((a, b) => a.start - b.start || (a.kind === "meal") - (b.kind === "meal"));
}

/** Today's nudges as [minute, text]. */
export function reminders(p, on, waterEvery) {
  const r = [];
  if (on.wake_up) r.push([p.wake, "Time to get up"]);
  if (on.meals) p.blocks.filter((b) => b.kind === "meal").forEach((b) => r.push([b.start, b.label]));
  if (on.water) for (let t = p.wake + waterEvery; t < p.bed - 59; t += waterEvery) r.push([t, "Drink a glass of water"]);
  if (on.shift_prep && p.leave !== null) {
    p.leaves.forEach((t) => r.push([t - 10, "Leave in 10 min"]));
  }
  if (on.class) p.blocks.filter((b) => b.kind === "class").forEach((b) => r.push([b.start - 10, "Class starts in 10 min"]));
  if (on.bedtime) r.push([p.bed - 30, "Start winding down: shower, screens off"], [p.bed, "Bedtime"]);
  return r.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
}

/** What's on at this minute, and what comes next. */
export function nowAndNext(p, minute) {
  const tl = timeline(p).filter((b) => b.kind !== "free");
  // Prefer the shortest current block, so "Lunch" shows over "Day job".
  const now = tl.filter((b) => b.start <= minute && minute < b.end)
    .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0] || null;
  return { now, next: tl.find((b) => b.start > minute) || null };
}
