// What the + button opens: everything that can be added, in one place.

import { FAMILY } from "../config.js";
import { closeSheet, html, icon, openSheet } from "../ui.js";

const THINGS = [["expense", "Expense", "cart"], ["deposit", "Paycheque", "money"], ["card-payment", "Card payment", "card"], ["bill-row", "Bill", "bill"],
  ["week-hours", "This week's hours", "clock"], ["appt", "Appointment", "appointments"], ["job", "Job", "job"], ["take-home", "Take-home pay", "edit"],
  FAMILY ? ["go-tasks", "Task", "task"] : ["steps", "Steps", "steps"]];

export const actions = {
  add: () => openSheet("Add or update", html`<div class="adds">${THINGS.map(([act, label, picture]) => html`<button data-act="${act}">${icon(picture)}${label}</button>`)}</div>`),
  "go-tasks": () => { closeSheet(); location.hash = "today"; setTimeout(() => document.querySelector("[data-form=task] [name=title]")?.focus(), 60); },
};
