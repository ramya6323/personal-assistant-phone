import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../js/store.js";
import { dayTimes, deleteJob, jobs, saveJob, setDay } from "../js/jobs.js";
import { cycleFields, paydays } from "../js/money.js";
import { fmt, planWeek } from "../js/planner.js";

const MONDAY = "2026-12-14", none = Array(7).fill(null);
const cafe = { name: "Cafe", where: "", travel_to: 20, travel_home: 20, week: none.with(5, ["10:00", "15:00"]).with(6, "tbd") };
const plan = () => planWeek(MONDAY, store.planConfig());
let id;

test("the first two jobs come from the settings shared with the laptop", () => {
  assert.deepEqual(jobs().map((j) => j.id), ["day_job", "shift"]);
  assert.deepEqual(jobs()[0].week[0], ["07:00", "15:30"]);
});
test("saving a job without changing it changes nothing", () => {
  const before = JSON.stringify(store.planConfig());
  const usual = JSON.stringify(store.get("usual_week"));
  jobs().forEach(saveJob);
  assert.equal(JSON.stringify(store.get("usual_week")), usual);
  assert.deepEqual({ ...JSON.parse(before), settings: 0 }, { ...store.planConfig(), settings: 0 });
});
test("a third job gets its shifts, travel and a note when the time is missing", () => {
  id = saveJob(cafe);
  store.write("day_overrides", "2026-12-19", { day_job: false, shift: null });
  store.write("day_overrides", "2026-12-20", { day_job: false, shift: null });
  const p = plan();
  assert.ok(p[5].blocks.some((b) => b.label === "Cafe shift" && fmt(b.start) === "10:00 AM"));
  assert.equal(p[5].blocks.filter((b) => b.kind === "travel").length, 2);
  assert.deepEqual(p[6].unknown, ["Cafe"]);
});
test("two shifts back to back skip the trip home, and overlapping ones are flagged", () => {
  setDay("2026-12-19", { shift: ["15:30", "20:00"] });
  let p = plan()[5];
  assert.deepEqual(p.blocks.filter((b) => b.kind === "travel").map((b) => b.label), ["Travel to Cafe", "Travel to Retail job", "Travel home"]);
  setDay("2026-12-19", { shift: ["14:00", "20:00"] });
  p = plan()[5];
  assert.ok(p.warnings.some((w) => w.includes("overlaps Cafe")));
  assert.ok(p.blocks.every((b) => b.end > b.start));
});
test("changing a day back to usual forgets the change", () => {
  const usual = dayTimes("2026-12-14");
  setDay("2026-12-14", { [id]: ["18:00", "21:00"] });
  assert.deepEqual(dayTimes("2026-12-14")[id], ["18:00", "21:00"]);
  assert.ok(store.read("day_overrides", "2026-12-14").day_job);
  setDay("2026-12-14", { [id]: null });
  assert.equal(store.read("day_overrides", "2026-12-14"), undefined);
  assert.deepEqual(dayTimes("2026-12-14"), usual);
});
test("one day can have different hours at the main job", () => {
  const job = jobs()[0];
  saveJob({ ...job, week: job.week.with(4, ["08:00", "12:00"]) });
  assert.deepEqual(jobs()[0].week[4], ["08:00", "12:00"]);
  assert.deepEqual(jobs()[0].week[0], ["07:00", "15:30"]);
  saveJob(job);
});
test("renaming a job keeps its paydays, and deleting can be undone", () => {
  const [first, shift] = jobs(), all = JSON.stringify(store.backup());
  saveJob({ ...shift, name: "Shoe shop" });
  assert.ok(store.get("income").some((x) => x.source === "Shoe shop"));
  saveJob(shift);
  for (const j of [first, shift, { id }]) {
    const undo = deleteJob(j.id, MONDAY);
    assert.ok(!jobs().some((x) => x.id === j.id));
    assert.ok(plan().every((p) => p.blocks.every((b) => Number.isFinite(b.start))));
    undo();
    assert.deepEqual(JSON.parse(JSON.stringify(store.backup())), JSON.parse(all));
  }
});
test("monthly pay is saved so the laptop app can still read it", () => {
  const job = { source: "A", first_payday: "2026-12-31", ...cycleFields("month") };
  assert.equal(job.every_days, 30);
  assert.deepEqual(paydays([job], "2027-01-01", 3).map((p) => p.date), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.deepEqual(paydays([{ ...job, every_days: 14 }], "2027-01-01", 1).map((p) => p.date), ["2027-01-14"]);
});
test("the time zone follows the phone until one is picked", () => {
  assert.equal(store.zone(), undefined);
  store.put("settings", { ...store.get("settings"), timezone_auto: false });
  assert.equal(store.zone(), "America/Vancouver");
});
