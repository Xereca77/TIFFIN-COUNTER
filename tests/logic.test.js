import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCalendar,
  buildReport,
  filterEntries,
  findDuplicate,
  formatTiffins,
  paymentEntries,
  normalizeState,
  parseBackup,
  priceForMeal,
  reportToCsv,
  summarize,
  validateEntry,
} from "../js/logic.js";

test("migrates afternoon and night records into lunch and dinner", () => {
  const result = normalizeState({
    "2026-12-01": { afternoon: true, night: true },
    "2026-12-02": { afternoon: false, night: true },
  });
  assert.equal(result.migrated, true);
  assert.equal(result.state.entries.length, 3);
  assert.deepEqual(
    result.state.entries.map((entry) => entry.mealType).sort(),
    ["dinner", "dinner", "lunch"],
  );
});

test("uses the saved default price when a meal price is not set", () => {
  assert.equal(priceForMeal({ defaultPrice: 45, prices: { lunch: 0 } }, "lunch"), 45);
  assert.equal(priceForMeal({ defaultPrice: 45, prices: { lunch: 60 } }, "lunch"), 60);
});

test("allows a previous month date", () => {
  const errors = validateEntry({
    date: "2026-11-15",
    mealType: "lunch",
    quantity: 1,
    price: 50,
    notes: "",
  }, "2026-12-25");
  assert.deepEqual(errors, {});
});

test("rejects future dates and invalid quantities", () => {
  const errors = validateEntry({
    date: "2026-12-26",
    mealType: "lunch",
    quantity: 0,
    price: 40,
    notes: "",
  }, "2026-12-25");
  assert.equal(errors.date, "Pick today or an earlier date.");
  assert.equal(errors.quantity, "Quantity must be a whole number from 1 to 50.");
});

test("summarizes live totals from saved entries", () => {
  const stats = summarize([
    { date: "2026-12-25", mealType: "lunch", quantity: 2, price: 50, paid: true },
    { date: "2026-12-24", mealType: "dinner", quantity: 1, price: 40, paid: false },
    { date: "2026-11-20", mealType: "lunch", quantity: 2, price: 70, paid: false },
  ], { monthlyBudget: 200 }, "2026-12-25");
  assert.equal(stats.totalQuantity, 5);
  assert.equal(stats.todayQuantity, 2);
  assert.equal(stats.monthSpendPaise, 14000);
  assert.equal(stats.remainingPaise, 6000);
  assert.equal(stats.unpaidQuantity, 3);
  assert.equal(stats.totalUnpaidPaise, 18000);
});

test("filters history and finds duplicates", () => {
  const entries = [
    { id: "1", date: "2026-12-25", mealType: "lunch", quantity: 1, price: 50, notes: "office", paid: true },
    { id: "2", date: "2026-12-24", mealType: "dinner", quantity: 1, price: 40, notes: "", paid: true },
  ];
  assert.equal(filterEntries(entries, { query: "office" }).length, 1);
  assert.equal(findDuplicate(entries, entries[0]).id, "1");
});

test("builds calendar cells, reports, and csv output", () => {
  const entries = [
    { date: "2026-12-02", mealType: "breakfast", quantity: 1, price: 30, paid: true, createdAt: "2026-12-02T08:00:00.000Z", notes: "" },
  ];
  const cells = buildCalendar(2026, 11, entries).filter(Boolean);
  assert.equal(cells[1].quantity, 1);
  const report = buildReport(entries, "2026-12-01", "2026-12-03");
  assert.equal(report.quantity, 1);
  assert.match(reportToCsv(report, "daily"), /Total tiffins/);
});

test("lists last month tiffins for payment marking", () => {
  const entries = [
    { id: "1", date: "2026-12-25", mealType: "lunch", quantity: 1, price: 50, paid: true },
    { id: "2", date: "2026-11-20", mealType: "dinner", quantity: 1, price: 40, paid: false },
  ];
  assert.deepEqual(paymentEntries(entries, "this", "2026-12-26").map((entry) => entry.id), ["1"]);
  assert.deepEqual(paymentEntries(entries, "last", "2026-12-26").map((entry) => entry.id), ["2"]);
  assert.deepEqual(paymentEntries(entries, "unpaid", "2026-12-26").map((entry) => entry.id), ["2"]);
});

test("uses singular tiffin wording for a count of one", () => {
  assert.equal(formatTiffins(1), "1 tiffin");
  assert.equal(formatTiffins(0), "0 tiffins");
  assert.equal(formatTiffins(2), "2 tiffins");
});

test("parses both legacy and versioned backups", () => {
  const legacy = parseBackup(JSON.stringify({ "2026-12-01": { afternoon: true, night: false } }));
  assert.equal(legacy.ok, true);
  assert.equal(legacy.state.entries[0].mealType, "lunch");
  const invalid = parseBackup("{");
  assert.equal(invalid.ok, false);
});
