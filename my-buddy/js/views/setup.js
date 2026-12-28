// The first things a new person sees: a welcome page, then a short form about their week and pay.
// Settings reuses the same questions (the "ask" functions), so they are only written once.

import * as store from "../store.js";
import * as cloud from "../cloud.js";
import { nowIn } from "../dates.js";
import { CURRENCY_CODES, PAY_CYCLES } from "../money.js";
import { toMin } from "../planner.js";
import { dayPicker, field, html, moneyInput, options, icon, needsHomeScreen, pickedDays, toggle } from "../ui.js";

let filling = false;
export const open = () => filling;
/** Which of the two pages should be on screen. */
export const step = () => (filling || store.isEmptyAccount() ? "form" : "welcome");
export const back = () => { if (!filling || store.isEmptyAccount()) return false; filling = false; return true; };

const phoneZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Vancouver";
const text = (name, value, placeholder = "") => html`<input type="text" name="${name}" maxlength="80" value="${value}" placeholder="${placeholder}">`;
const time = (name, value) => html`<input type="time" name="${name}" value="${value}">`;
const mins = (name, value) => html`<input type="number" inputmode="numeric" min="0" max="240" name="${name}" value="${value}">`;

// ---- the questions about someone's week --------------------------------------------------------

export function askWeek({ names: n, settings: s, hours: h, week }) {
  const on = (test) => week.flatMap((d, i) => (test(d) ? [i] : []));
  return html`
  <div class="part">${toggle("has_job", "I have a main job", Boolean(n.day_job))}
    ${field("What to call it", text("day_job", n.day_job, "Work"))}
    ${dayPicker("job", "Days you usually work", on((d) => d.day_job))}
    <div class="two">${field("Starts", time("job_start", h.start))}${field("Ends", time("job_end", h.end))}</div>
    ${field("Travel each way (min)", mins("commute_min", s.commute_min || 0), "0 if you work from home")}</div>
  <div class="part">${toggle("has_shift", "I work shifts that change", Boolean(n.shift))}
    ${field("What to call it", text("shift", n.shift, "Shop, hospital, second job"))}
    ${dayPicker("shift", "Days you usually have a shift", on((d) => d.shift))}
    ${field("Travel each way (min)", mins("travel_to_min", s.travel_to_min))}
    <p class="empty">Add each shift's times on the Schedule page as you get them. You can add more jobs there too.</p></div>
  <div class="part">${toggle("has_class", "I have a regular class or activity", Boolean(n.class))}
    ${field("What to call it", text("class", n.class, "College, gym, yoga"))}
    ${dayPicker("class", "Which days", s.class_days || [0, 1, 2, 3, 4, 5, 6])}
    <div class="two">${field("Starts", time("class_start", s.class_start))}${field("Length (min)", mins("class_min", s.class_min))}</div></div>`;
}

/** Checks the week answers. Returns a message for the person if something needs fixing. */
export function weekProblem(f) {
  if (f.has_job && !pickedDays(f, "job").length) return "Pick at least one day for your main job, or turn it off.";
  if (f.has_job && (!f.job_start || !f.job_end || toMin(f.job_end) <= toMin(f.job_start))) return "Your main job has to end after it starts, before midnight.";
  if (f.has_class && (!f.class_start || !(Number(f.class_min) > 0))) return "Add a start time and length for your class or activity.";
  if (f.has_class && !pickedDays(f, "class").length) return "Pick at least one day for your class or activity, or turn it off.";
  return "";
}

/** The saved form of the week answers. Usual shift times that were already set are kept. */
export function weekRecords(f, { names, settings, week }) {
  const jobs = pickedDays(f, "job"), shifts = pickedDays(f, "shift");
  const travel = Number(f.travel_to_min) || 0;
  return {
    names: { ...names, day_job: f.has_job ? f.day_job.trim() || "Work" : "", shift: f.has_shift ? f.shift.trim() || "Shifts" : "",
      class: f.has_class ? f.class.trim() || "Class" : "" },
    settings: { ...settings, commute_min: Number(f.commute_min) || 0, travel_to_min: travel,
      travel_home_min: travel === settings.travel_to_min ? settings.travel_home_min : travel,
      class_start: f.class_start || settings.class_start, class_min: Number(f.class_min) || settings.class_min, class_days: pickedDays(f, "class") },
    day_job_hours: { start: f.job_start || "09:00", end: f.job_end || "17:00" },
    usual_week: week.map((d, i) => ({ ...d, day_job: Boolean(f.has_job) && jobs.includes(i),
      shift: f.has_shift && shifts.includes(i) ? d.shift || "tbd" : null })),
  };
}

// ---- the welcome page and the setup form ---------------------------------------------------------

const BLANK = {
  names: { day_job: "", day_job_where: "", shift: "", shift_where: "", class: "" },
  settings: { sleep_hours: 8, water_goal: 8, water_every_min: 120, travel_to_min: 30, travel_home_min: 30, commute_min: 0,
    wake_before_day_job_min: 60, wake_day_off: "07:30", class_start: "18:00", class_min: 60 },
  hours: { start: "09:00", end: "17:00" },
  week: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ day_job: i < 5, shift: null })),
};
const STARTER_BUDGET = ["Rent or mortgage", "Groceries", "Transport", "Phone and internet", "Eating out", "Personal expenses", "Savings"];

export function render() {
  if (step() === "form") return form();
  return html`<section class="hero opening"><h2 class="huge">Your day and your money, in one place</h2>
      <p>Plan your week around work and classes, keep appointments, and see where your money goes.</p></section>
    ${needsHomeScreen() && html`<section class="account"><h2>First, add it to your Home Screen</h2>
      <ol class="steps"><li>Open this page in Safari and tap Share ${icon("share")}. You may need to tap the ••• button first.</li>
        <li>Tap Add to Home Screen. You may need to tap More or scroll down to see it.</li>
        <li>Keep "Open as Web App" on if you see it, then tap Add.</li><li>Open the new Personal assistant icon and set it up there.</li></ol>
      <p class="empty">What you enter here in the browser won't move to the icon.</p></section>`}
    <section><button class="btn ${needsHomeScreen() ? "" : "main"}" data-act="set-up">${needsHomeScreen() ? "Use it in the browser instead" : "Set up my own"}</button>
      <button class="btn" data-act="look">Look around with made-up data</button>
      <button class="btn quiet" data-act="restore">Restore a backup file</button>
      ${cloud.configured() && html`<button class="btn quiet" data-act="login">I was given a login</button>`}
      <p class="empty">What you enter stays on this phone unless you sign in with a login.</p></section>`;
}

const form = () => html`<form data-form="setup" novalidate>
  <section><div class="head"><h2>About your week</h2></div>
    <p class="empty">Turn on what fits. You can change all of this later in Settings.</p>${askWeek(BLANK)}</section>
  <section><div class="head"><h2>Sleep</h2></div>
    <div class="two">${field("Sleep goal (hours)", html`<input type="number" inputmode="decimal" name="sleep_hours" min="5" max="10" step="0.25" value="8">`)}
      ${field("Up on days off", time("wake_day_off", BLANK.settings.wake_day_off))}</div></section>
  <section><div class="head"><h2>Your money</h2><span>optional</span></div>
    <div class="two">${field("Currency", html`<select name="currency">${options(CURRENCY_CODES, "CAD")}</select>`)}
      ${field("Take-home pay a month", moneyInput("take_home", ""))}</div>
    <div class="part">${toggle("has_pay", "Show my paydays", false)}
      ${field("Paid", html`<select name="every">${options(PAY_CYCLES, 14)}</select>`)}
      ${field("Last payday", html`<input type="date" name="first_payday" value="${nowIn(phoneZone()).day}">`)}</div>
    <p class="empty">Add your bills, budget and cards on the Money page when you're ready.</p></section>
  <p class="problem" role="alert"></p><button class="btn main">Start using the app</button>
  ${store.isEmptyAccount() ? html`<button type="button" class="btn quiet" data-act="sign-out">Sign out</button>` : html`<button type="button" class="btn quiet" data-act="setup-back">Go back</button>`}</form>`;

function pickBackup() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = async () => {
    const { toast } = await import("../ui.js");
    try { store.restore(await input.files[0].text()); filling = false; toast("Your backup is back"); } catch (e) { toast(e.message); }
  };
  input.click();
}

export const actions = {
  "set-up": () => { document.getElementById("sheet").close(); filling = true; scrollTo(0, 0); },
  "setup-back": () => { back(); scrollTo(0, 0); },
  look: () => { store.lookAround(); scrollTo(0, 0); },
  restore: pickBackup,
};

export const forms = {
  setup: (f) => {
    const sleep = Number(f.sleep_hours);
    const problem = weekProblem(f) || (!(sleep >= 5 && sleep <= 10) && "Pick a sleep goal between 5 and 10 hours.")
      || (f.has_pay && !f.first_payday && "Add your last payday, or turn paydays off.");
    if (problem) return problem;
    const w = weekRecords(f, BLANK);
    store.begin({ ...w,
      settings: { ...w.settings, timezone: phoneZone(), sleep_hours: sleep, wake_day_off: f.wake_day_off || "07:30" },
      reminders: { water: true, meals: true, shift_prep: Boolean(f.has_shift), class: Boolean(f.has_class), bedtime: true, wake_up: false },
      currency: f.currency, take_home: Number(f.take_home) || 0, take_home_is_estimate: true,
      income: f.has_pay ? [{ source: w.names.day_job || w.names.shift || "Pay", hourly: 0, hours_per_week: 0, first_payday: f.first_payday, every_days: Number(f.every) || f.every }] : [],
      per_paycheck: { savings: 0, cards: 0 }, payday_notes: {}, no_transfer_days: [],
      budget: STARTER_BUDGET.map((item) => ({ item, budget: 0, note: "" })), bills: [], cards: [], monthly_card_payment: 0, spreadsheet_plan: null,
    });
    filling = false;
    location.hash = "today";
    scrollTo(0, 0);
    return "";
  },
};
