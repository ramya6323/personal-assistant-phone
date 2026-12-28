// Saving and loading. Views only use the functions here, never the phone's storage directly.
//
// Everything is a "record" named "collection/key", for example "water/2026-12-22" or
// "kv/take_home". Changes are saved on the phone straight away (so the app works offline)
// and marked as pending. sync() then sends pending changes and fetches the other device's.
//
// Whose data it is: null = the made-up sample, "local" = this person, kept only on this phone,
// anything else = the id of the login it syncs to.

import * as cloud from "./cloud.js";
import { sampleRecords } from "./sample.js";
import { useCurrency } from "./money.js";
import { SAVE_AS } from "./config.js";

const LOCAL = "local";

const SAVED = `${SAVE_AS}.data`;
// Settings the app can't run without. Until they have all arrived, the data isn't ready.
const REQUIRED = ["settings", "reminders", "names", "day_job_hours", "usual_week", "take_home", "income",
  "per_paycheck", "budget", "bills", "cards", "monthly_card_payment"];

let data = load();           // { owner, records, pending, cursor, looking }
useCurrency(data.records["kv/currency"]);
let status = "idle";         // idle, saving, offline, signin, waiting, error
let running = null;
let timer = null;
const listeners = new Set();

const blank = (owner) => ({ owner, records: {}, pending: {}, cursor: null });
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVED));
    if (d?.records) return d;
  } catch { /* nothing saved yet */ }
  return { owner: null, records: sampleRecords(), pending: {}, cursor: null };
}

function save() {
  useCurrency(data.records["kv/currency"]);
  try { localStorage.setItem(SAVED, JSON.stringify(data)); return true; } catch { setStatus("error"); return false; }
}

export const onChange = (fn) => listeners.add(fn);
const announce = (what) => listeners.forEach((fn) => fn(what));
function setStatus(s) { if (s !== status) { status = s; announce("status"); } }

export const isSample = () => data.owner === null;
export const isLocal = () => data.owner === LOCAL;
/** Nobody has set the app up yet, or chosen to look around the sample. */
export const isNew = () => isSample() && !data.looking && !cloud.user();
/** Signed in with a login that has nothing saved yet. */
export const isEmptyAccount = () => !isSample() && !isLocal() && !ready() && status === "waiting";
export function lookAround() { data = { ...blank(null), records: sampleRecords(), looking: true }; save(); }

/** Start with this person's own answers, on this phone or in the login they're signed in to. */
export function begin(records) {
  data = blank(cloud.user()?.id || LOCAL);
  for (const [key, value] of Object.entries(records)) put(key, value);
  save();
  announce("data");
}

/** Erase everything on this phone and go back to the welcome page. */
export function startOver() {
  data = { ...blank(null), records: sampleRecords() };
  localStorage.removeItem(SAVED);
  announce("data");
}
export const syncStatus = () => status;
export const pendingCount = () => Object.keys(data.pending).length;
export const ready = () => isSample() || REQUIRED.every((k) => `kv/${k}` in data.records);

// ---- reading and writing records ---------------------------------------------------------

const copy = (v) => (v === undefined ? undefined : structuredClone(v));
export const read = (collection, key) => copy(data.records[`${collection}/${key}`]);

/** All records in a collection as [key, value] pairs. */
export function all(collection) {
  const start = `${collection}/`;
  return Object.entries(data.records).filter(([id]) => id.startsWith(start)).map(([id, v]) => [id.slice(start.length), copy(v)]);
}

/** Save one record. Passing undefined deletes it. */
export function write(collection, key, value) {
  const id = `${collection}/${key}`;
  if (value === undefined) delete data.records[id];
  else data.records[id] = copy(value);
  if (!isSample() && !isLocal()) {
    data.pending[id] = Date.now() + Math.random();     // a new stamp, so an edit during a sync isn't lost
    clearTimeout(timer);
    timer = setTimeout(sync, 1200);
    setStatus("saving");
  }
  save();
}

export const get = (key, fallback = null) => read("kv", key) ?? fallback;
export const put = (key, value) => write("kv", key, value);

/** Things with their own id: expenses, deposits, appointments. */
export const list = (collection) => all(collection).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
export function saveItem(collection, item) {
  const { id = crypto.randomUUID(), ...rest } = item;
  write(collection, id, rest);
  return id;
}

/** The time zone to use: undefined means the phone's own, which is right even while travelling. */
export const zone = () => { const s = get("settings"); return s.timezone_auto === false ? s.timezone : undefined; };

export const planConfig = () => ({
  settings: get("settings"), names: get("names"), day_job_hours: get("day_job_hours"),
  usual_week: get("usual_week"), extra_jobs: get("extra_jobs", []), overrides: Object.fromEntries(all("day_overrides")),
});

/** Everything, in the same layout as the laptop app's backup file, plus the exact records to restore from. */
export function backup() {
  const days = (c, field) => all(c).map(([day, v]) => ({ day, [field]: v }));
  const pairs = (c) => all(c).map(([k, v]) => [k.slice(0, 10), k.slice(11), v]);
  return {
    records: copy(data.records),
    settings: Object.fromEntries(all("kv")), water: days("water", "glasses"),
    checklist: pairs("checklist").map(([day, item]) => ({ day, item })),
    gratitude: pairs("gratitude").map(([day, slot, text]) => ({ day, slot: Number(slot), text })),
    day_overrides: days("day_overrides", "spec"), balance_history: days("balance_history", "total"),
    expenses: list("expenses"), deposits: list("deposits"), appointments: list("appointments"),
  };
}

/** Put a backup file's contents back. Throws a plain message if the file isn't one of ours. */
export function restore(text) {
  let records;
  try { records = JSON.parse(text).records; } catch { /* handled below */ }
  if (!records || typeof records !== "object" || !REQUIRED.every((k) => `kv/${k}` in records)) {
    throw new Error("That isn't a backup file from this app.");
  }
  if (isSample()) data = blank(LOCAL);
  for (const id of new Set([...Object.keys(data.records), ...Object.keys(records)])) {
    if (same(data.records[id], records[id])) continue;
    const cut = id.indexOf("/");
    write(id.slice(0, cut), id.slice(cut + 1), records[id]);
  }
  announce("data");
}

// Compares two values without caring about the order of their fields.
const sorted = (v) => (v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : Array.isArray(v) ? v.map(sorted) : v);
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ---- keeping an online copy ----------------------------------------------------------------

function useAccount(id) {
  if (data.owner === id) return;
  // Sample data, or another person's data, is never mixed into this account.
  data = blank(id);
  save();
}

async function syncOnce() {
  useAccount(cloud.user().id);
  const owner = data.owner;
  let changed = false;

  const sent = { ...data.pending };
  const ids = Object.keys(sent);
  if (ids.length) {
    await cloud.push(ids.map((id) => {
      const cut = id.indexOf("/"), value = data.records[id];
      return { collection: id.slice(0, cut), key: id.slice(cut + 1), value: value ?? null, deleted: value === undefined };
    }));
    if (data.owner !== owner) return false;
    for (const id of ids) if (data.pending[id] === sent[id]) delete data.pending[id];
    save();
  }

  const { rows, cursor } = await cloud.pull(data.cursor);
  if (data.owner !== owner) return false;       // signed out while we were waiting
  for (const r of rows) {
    const id = `${r.collection}/${r.key}`;
    if (id in data.pending) continue;           // changed on this phone a moment ago: ours is newer
    const next = r.deleted ? undefined : r.value;
    if (same(data.records[id], next)) continue;
    if (next === undefined) delete data.records[id]; else data.records[id] = next;
    changed = true;
  }
  data.cursor = cursor;
  save();
  return changed;
}

/** Send and fetch changes. Safe to call at any time; only one runs at once. */
export function sync() {
  if (!cloud.configured() || !cloud.user() || isLocal()) return Promise.resolve();
  running ??= (async () => {
    try {
      const wasReady = ready() && !isSample();
      const changed = await syncOnce();
      setStatus(!ready() ? "waiting" : pendingCount() ? "saving" : "idle");
      if (changed || wasReady !== ready()) announce("data");
    } catch (e) {
      setStatus(e instanceof cloud.SignedOutError ? "signin" : e.status ? "error" : "offline");
    } finally {
      running = null;
    }
    if (status === "saving") { clearTimeout(timer); timer = setTimeout(sync, 1200); }
  })();
  return running;
}

/** The first sign-in after using the app without a login: what's on the phone goes into the empty account. */
async function moveOnline() {
  let rows;
  try { ({ rows } = await cloud.pull(null)); } catch (e) { await cloud.signOut(); throw e; }
  if (rows.some((r) => !r.deleted)) {
    await cloud.signOut();
    throw new Error("That login already has its own data, and the two can't be combined. To use it here, save a backup file, tap Start over in Settings, then sign in.");
  }
  data = { ...data, owner: cloud.user().id, cursor: null, pending: Object.fromEntries(Object.keys(data.records).map((id) => [id, Date.now()])) };
  save();
}

export async function signIn(email, password) {
  await cloud.signIn(email, password);
  await running;
  if (isLocal()) await moveOnline();
  await sync();
  announce("data");
}

/** Signing out also removes the data from this phone. It stays in the online copy. */
export async function signOut() {
  clearTimeout(timer);
  data = { ...blank(null), records: sampleRecords() };
  localStorage.removeItem(SAVED);
  await cloud.signOut();
  setStatus("idle");
  announce("data");
}
