// Spending, bills and pay. js/views/money.js puts them on the Money page.

import * as store from "../store.js";
import { addDays, addMonths, monthYear, shortDay } from "../dates.js";
import { billDates, cycleFields, cycleName, cycleOf, dollars, grossPerMonth, PAY_CYCLES, paydays, sum } from "../money.js";
import { jobs } from "../jobs.js";
import { closeSheet, editLine, field, html, icon, moneyInput, openSheet, options, tile, toast, toggle } from "../ui.js";
import { calendarToday, expenseSheet } from "./today.js";

let back = 0;                 // months before this one
const firstOfMonth = () => `${calendarToday().slice(0, 7)}-01`;
const month = () => addMonths(firstOfMonth(), -back);
const inMonth = (list, first) => list.filter((x) => x.day.startsWith(first.slice(0, 7)));
const total = (list, key = "amount") => sum(list.map((x) => Number(x[key]) || 0));

export function spending() {
  const list = inMonth(store.list("expenses"), month()).reverse(), budget = store.get("budget"), by = {};
  for (const e of list) by[e.category] = (by[e.category] || 0) + Number(e.amount);
  const rows = budget.map((b, i) => ({ i, name: b.item, note: b.note, budget: Number(b.budget), spent: by[b.item] || 0 }));
  // Anything logged under a name that's no longer in the budget still counts.
  for (const name of Object.keys(by)) if (!rows.some((r) => r.name === name)) rows.push({ name, budget: 0, spent: by[name] });
  return html`
  <button class="btn main" data-act="expense">${icon("plus")}Add an expense</button>
  <select class="month" data-change="month" aria-label="Month">${options(Array.from({ length: 12 }, (_, i) => [i, monthYear(addMonths(firstOfMonth(), -i))]), back)}</select>
  <div class="tiles">${tile("Spent", dollars(total(list)), monthYear(month()))}${tile("Budget", dollars(total(budget, "budget")), "a month")}</div>
  <section><div class="head"><h2>Budget</h2><span>tap to change an amount</span></div>
    <ul class="meters">${rows.map((r) => {
      const over = r.budget > 0 && r.spent > r.budget;
      const body = html`<span>${r.name}${r.note && html`<br><small class="plain-note">${r.note}</small>`}</span><span><b>${dollars(r.spent)}</b> ${r.budget ? `of ${dollars(r.budget)}` : "no limit"}</span>`;
      const meter = html`<div class="meter ${over ? "over" : ""}"><i style="width:${Math.min(100, r.budget ? r.spent / r.budget * 100 : 0)}%"></i></div>
        ${over && html`<small>${dollars(r.spent - r.budget)} over budget</small>`}`;
      return html`<li>${r.i === undefined ? html`${body}${meter}` : html`<button data-act="budget-row" data-arg="${r.i}">${body}${icon("next")}${meter}</button>`}</li>`;
    })}</ul>
    <button class="btn" data-act="budget-row">${icon("plus")}Add a budget category</button></section>
  <section><div class="head"><h2>Expenses</h2>${list.length > 0 && html`<span>tap to change</span>`}</div>
    ${list.length ? html`<ul class="rows">${list.map((e) => html`<li><button class="line" data-act="edit-expense" data-arg="${e.id}">
      <span class="when wide">${shortDay(e.day)}</span><span class="what">${e.description || e.category}<small>${e.category}, ${e.method}</small></span><b>${dollars(Number(e.amount))}</b></button></li>`)}</ul>`
      : html`<p class="empty">Nothing logged for this month yet.</p>`}</section>`;
}

/** The expense that records this bill as paid this month, if there is one. */
const payment = (name) => inMonth(store.list("expenses"), firstOfMonth()).find((e) => e.description === `${name} bill`);

export function bills() {
  const list = store.get("bills"), left = list.filter((b) => !payment(b.bill));
  const order = list.map((b, i) => ({ ...b, i })).sort((a, b) => (a.due_day || 99) - (b.due_day || 99));
  const next = billDates(left, calendarToday(), 31)[0];
  return html`
  <button class="btn main" data-act="bill-row">${icon("plus")}Add a bill</button>
  ${list.length > 0 && html`<div class="tiles">${tile("Left to pay", dollars(total(left)), `${monthYear(firstOfMonth())}, ${left.length} of ${list.length} bills`)}
    ${tile("Next due", next ? shortDay(next.date) : "None", next ? next.bill : left.length ? "add due days below" : "all paid this month")}</div>`}
  <section><div class="head"><h2>${monthYear(firstOfMonth())}</h2>${list.length > 0 && html`<span>tick when paid</span>`}</div>
    ${list.length ? html`<ul class="rows">${order.map((b) => html`<li class="bill"><label class="tick"><input type="checkbox" aria-label="${b.bill} paid" data-change="bill-paid" data-arg="${b.i}" ${payment(b.bill) ? "checked" : ""}></label>
      <button class="line" data-act="bill-row" data-arg="${b.i}"><span class="what">${b.bill}<small>${payment(b.bill) ? "paid" : b.due_day ? `due on day ${b.due_day}` : "add a due day"}</small></span>
        <b>${dollars(Number(b.amount))}</b>${icon("next")}</button></li>`)}</ul>
      <p class="empty">Ticking a bill also adds it to this month's spending. Unticking takes it out.</p>` : html`<p class="empty">No bills yet.</p>`}</section>`;
}

export function pay() {
  const per = store.get("per_paycheck"), skip = new Set(store.get("no_transfer_days") || []), notes = store.get("payday_notes") || {};
  const today = calendarToday(), income = store.get("income"), list = jobs(), deposits = store.list("deposits").reverse();
  const takeHome = Number(store.get("take_home")), left = takeHome - total(store.get("budget"), "budget");
  const others = income.map((x, i) => ({ ...x, i })).filter((x) => !list.some((j) => j.name === x.source));
  const gross = sum(income.map((j) => grossPerMonth(j.hourly || 0, j.hours_per_week || 0)));
  const transfers = [per.savings && `${dollars(per.savings)} to savings`, per.cards && `${dollars(per.cards)} to cards`].filter(Boolean).join(", ");
  return html`
  <button class="btn main" data-act="deposit">${icon("plus")}Add a paycheque</button>
  <div class="tiles">${tile("Take-home pay", dollars(takeHome), store.get("take_home_is_estimate") ? "a month, estimate" : "a month", "take-home")}
    ${tile(store.get("cards").length ? "Left for cards" : "Left over", dollars(left), "after your budget")}</div>
  <section><div class="head"><h2>Who pays you</h2><span>tap to change</span></div>
    <ul class="rows">${list.map((j) => {
      const p = income.find((x) => x.source === j.name);
      return editLine("job", j.id, j.name, p ? `paid ${cycleName(p)}${p.hourly ? `, ${dollars(p.hourly)} an hour` : ""}` : "add its paydays");
    })}${others.map((x) => editLine("income-row", x.i, x.source, `paid ${cycleName(x)}`))}</ul>
    <button class="btn" data-act="job">${icon("plus")}Add a job</button>
    <button class="btn quiet" data-act="income-row">Add other income</button>
    ${gross > 0 && html`<p class="empty">Before tax, your hourly rates come to about ${dollars(gross)} a month.</p>`}</section>
  <section><div class="head"><h2>Each payday</h2></div>
    <ul class="rows">${editLine("transfers", "", "Money to set aside", transfers || "nothing set aside yet")}</ul></section>
  ${income.length > 0 && html`<section><div class="head"><h2>Next paydays</h2></div>
    <ul class="rows">${paydays(income, addDays(today, -14), 8).map((p) => html`<li class="line ${p.date < today ? "past" : ""}"><span class="when wide">${shortDay(p.date)}</span>
      <span class="what">${p.from}${(skip.has(p.date) || notes[p.date]) && html`<small>${[skip.has(p.date) && "nothing set aside", notes[p.date]].filter(Boolean).join(". ")}</small>`}</span></li>`)}</ul></section>`}
  <section><div class="head"><h2>Paycheques received</h2>${deposits.length > 0 && html`<span>tap to change</span>`}</div>
    ${deposits.length ? html`<ul class="rows">${deposits.map((d) => html`<li><button class="line" data-act="deposit" data-arg="${d.id}"><span class="when wide">${shortDay(d.day)}</span>
      <span class="what">${d.source}</span><b>${dollars(Number(d.amount))}</b></button></li>`)}</ul>` : html`<p class="empty">None yet. Add what actually landed in your account.</p>`}</section>`;
}

// ---- editing one row of a saved list (budget lines, bills, cards) ------------------------------------
export function saveRow(key, index, row) {
  const list = store.get(key);
  if (index === "") list.push(row); else list[Number(index)] = { ...list[Number(index)], ...row };
  store.put(key, list);
  closeSheet();
  toast("Saved");
}
export function deleteRow(arg) {
  const [key, index] = arg.split("/");
  const before = store.get(key);
  store.put(key, before.filter((_, i) => i !== Number(index)));
  closeSheet();
  toast("Deleted", () => store.put(key, before));
}
export const rowSheet = (name, key, index, body, form) => openSheet(index === undefined ? `Add ${name}` : `Edit ${name.replace(/^an? /, "")}`, html`<form data-form="${form}">
  <input type="hidden" name="index" value="${index ?? ""}">${body}<p class="problem" role="alert"></p><button class="btn main">Save</button>
  ${index !== undefined && html`<button type="button" class="btn quiet" data-act="delete-row" data-arg="${key}/${index}">Delete</button>`}</form>`);
const taken = (key, name, value, index) => store.get(key).some((x, i) => x[name] === value && String(i) !== index);

export const actions = {
  "edit-expense": (id) => expenseSheet({ id, ...store.read("expenses", id) }),
  "budget-row": (i) => {
    const b = i === undefined ? {} : store.get("budget")[i];
    rowSheet("a budget category", "budget", i, html`${field("Name", html`<input name="item" type="text" required maxlength="80" value="${b.item || ""}">`)}
      ${field("Monthly budget ($)", moneyInput("budget", b.budget, "required"))}${field("Note (optional)", html`<input name="note" type="text" maxlength="200" value="${b.note || ""}">`)}`, "budget-row");
  },
  "bill-row": (i) => {
    const b = i === undefined ? {} : store.get("bills")[i];
    rowSheet("a bill", "bills", i, html`${field("Name", html`<input name="bill" type="text" required maxlength="80" value="${b.bill || ""}">`)}
      ${field("Amount ($)", moneyInput("amount", b.amount, "required"))}${field("Due day of the month", html`<input name="due" type="number" inputmode="numeric" min="1" max="31" value="${b.due_day ?? ""}">`, "Leave blank if you don't know it yet.")}`, "bill-row");
  },
  "income-row": (i) => {
    const j = i === undefined ? {} : store.get("income")[i], every = cycleOf(j);
    rowSheet("other income", "income", i, html`${field("Name", html`<input name="source" type="text" required maxlength="80" placeholder="Pension, benefits, rent" value="${j.source || ""}">`)}
      ${field("Paid", html`<select name="every">${options(PAY_CYCLES.some(([v]) => v === every) ? PAY_CYCLES : [...PAY_CYCLES, [every, cycleName(j)]], every)}</select>`)}
      ${field("A recent payday", html`<input type="date" name="first" required value="${j.first_payday || calendarToday()}">`)}`, "income-row");
  },
  "delete-row": deleteRow,
  deposit: (id) => {
    const d = id ? store.read("deposits", id) : {};
    openSheet(id ? "Edit paycheque" : "Add a paycheque", html`<form data-form="deposit"><input type="hidden" name="id" value="${id || ""}">
      ${field("Amount that landed ($)", moneyInput("amount", d.amount, "required"))}
      ${field("From", html`<select name="source">${options([...new Set([...jobs().map((j) => j.name), ...store.get("income").map((j) => j.source), "Other", ...(d.source ? [d.source] : [])])], d.source)}</select>`)}
      ${field("Date", html`<input type="date" name="day" required value="${d.day || calendarToday()}">`)}
      <p class="problem" role="alert"></p><button class="btn main">Save paycheque</button>
      ${id && html`<button type="button" class="btn quiet" data-act="delete-item" data-arg="deposits/${id}">Delete</button>`}</form>`);
  },
  "take-home": () => openSheet("Take-home pay", html`<form data-form="take-home">
    ${field("All your jobs together, a month ($)", moneyInput("take_home", store.get("take_home") || "", "required"), "What lands in your account after tax.")}
    ${toggle("estimate", "This is an estimate", store.get("take_home_is_estimate"))}
    <p class="problem" role="alert"></p><button class="btn main">Save take-home pay</button></form>`),
  transfers: () => {
    const per = store.get("per_paycheck");
    openSheet("Each payday", html`<form data-form="transfers">${field("To savings ($)", moneyInput("savings", per.savings, "required"))}${field("To cards ($)", moneyInput("cards", per.cards, "required"))}
      <p class="problem" role="alert"></p><button class="btn main">Save</button></form>`);
  },
};
export const changes = {
  month: (_, el) => { back = Number(el.value); },
  "bill-paid": (i, el) => {
    const b = store.get("bills")[i], old = payment(b.bill);
    if (el.checked && !old) {
      // Counted under the budget line it belongs to, when the names match.
      const line = store.get("budget").find((x) => b.bill.toLowerCase().startsWith(x.item.toLowerCase()));
      store.saveItem("expenses", { day: calendarToday(), category: line?.item || "Other", description: `${b.bill} bill`, amount: Number(b.amount), method: "Debit" });
      toast(`${b.bill} paid`);
    } else if (!el.checked && old) store.write("expenses", old.id, undefined);
  },
};
export const forms = {
  "budget-row": (f) => {
    const item = f.item.trim();
    if (!item) return "Give it a name first.";
    if (taken("budget", "item", item, f.index)) return "You already have a category with that name.";
    return saveRow("budget", f.index, { item, budget: Number(f.budget), note: f.note.trim() });
  },
  "bill-row": (f) => {
    const bill = f.bill.trim();
    if (!bill) return "Give the bill a name first.";
    if (taken("bills", "bill", bill, f.index)) return "You already have a bill with that name.";
    const old = f.index !== "" && payment(store.get("bills")[Number(f.index)].bill);
    if (old) store.saveItem("expenses", { ...old, description: `${bill} bill`, amount: Number(f.amount) });
    return saveRow("bills", f.index, { bill, amount: Number(f.amount), due_day: f.due ? Number(f.due) : null });
  },
  "income-row": (f) => {
    const source = f.source.trim();
    if (!source) return "Give it a name first.";
    if (taken("income", "source", source, f.index) || jobs().some((j) => j.name === source)) return "You already have a job or income with that name.";
    return saveRow("income", f.index, { ...(f.index === "" && { hourly: 0, hours_per_week: 0 }), source, ...cycleFields(f.every), first_payday: f.first });
  },
  deposit: ({ id, amount, source, day }) => {
    if (!(Number(amount) > 0)) return "Enter an amount above zero.";
    store.saveItem("deposits", { ...(id && { id }), day, source, amount: Number(amount) });
    closeSheet();
    toast(`Saved ${dollars(Number(amount))}`);
  },
  "take-home": (f) => {
    store.put("take_home", Number(f.take_home));
    store.put("take_home_is_estimate", Boolean(f.estimate));
    closeSheet();
    toast(`Take-home pay is now ${dollars(Number(f.take_home))}`);
  },
  transfers: (f) => {
    store.put("per_paycheck", { savings: Number(f.savings), cards: Number(f.cards) });
    closeSheet();
    toast("Saved");
  },
};
