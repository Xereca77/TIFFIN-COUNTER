/**
 * Pure domain logic for Tiffin Counter.
 * No DOM and no localStorage, so the calculations can be tested directly.
 * Dates are ISO strings (YYYY-MM-DD) interpreted in the local calendar.
 */

export const MEALS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "snacks", label: "Snacks" },
];

export const MEAL_IDS = MEALS.map((meal) => meal.id);
export const THEMES = ["dark", "charcoal", "light"];
export const CURRENCIES = ["INR", "USD", "EUR", "GBP"];
export const MAX_ENTRIES = 5000;
export const STORAGE_KEY = "tiffinRecords";
export const LEGACY_BACKUP_KEY = "tiffinRecords_v1_backup";
export const CORRUPT_BACKUP_KEY = "tiffinRecords_corrupt_raw";
export const PREVIOUS_BACKUP_KEY = "tiffinRecords_previous";
export const LAST_BACKUP_KEY = "tiffinRecords_last_backup";
export const BACKUP_REMINDER_DAYS = 7;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function defaultSettings() {
  return {
    theme: "dark",
    currency: "INR",
    monthlyBudget: 0,
    defaultMeal: "lunch",
    defaultQuantity: 1,
    defaultPrice: 0,
    markNewAsPaid: true,
    prices: {
      breakfast: 0,
      lunch: 0,
      dinner: 0,
      snacks: 0,
    },
  };
}

export function emptyState() {
  return { version: 2, settings: defaultSettings(), entries: [] };
}

export function mealLabel(id) {
  return MEALS.find((meal) => meal.id === id)?.label || "Meal";
}

export function priceForMeal(settings, mealType) {
  const mealPrice = Number(settings?.prices?.[mealType]);
  if (Number.isFinite(mealPrice) && mealPrice > 0) return mealPrice;
  const fallback = Number(settings?.defaultPrice);
  return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
}

export function pricesFromDefault(price) {
  const value = sanitizePrice(price);
  return {
    breakfast: value,
    lunch: value,
    dinner: value,
    snacks: value,
  };
}

export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = parseISODate(value);
  return toISODate(date) === value;
}

export function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISODate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function todayISO(now = new Date()) {
  return toISODate(now);
}

export function addDays(iso, amount) {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + amount);
  return toISODate(date);
}

export function startOfWeek(iso) {
  const date = parseISODate(iso);
  const weekday = date.getDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  date.setDate(date.getDate() + mondayOffset);
  return toISODate(date);
}

export function startOfMonth(iso) {
  return `${iso.slice(0, 7)}-01`;
}

export function endOfMonth(iso) {
  const date = parseISODate(iso);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return toISODate(end);
}

export function addMonths(iso, amount) {
  const date = parseISODate(startOfMonth(iso));
  const next = new Date(date.getFullYear(), date.getMonth() + amount, 1);
  return toISODate(next);
}

export function inclusiveDays(from, to) {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return 0;
  let count = 0;
  let cursor = from;
  while (cursor <= to && count < 4000) {
    count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

export function formatLong(iso) {
  return parseISODate(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatShort(iso) {
  return parseISODate(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function formatMonth(yearMonth) {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function formatWeekday(iso) {
  return parseISODate(iso).toLocaleDateString("en-IN", { weekday: "short" });
}

export function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function toPaise(amount) {
  const number = Number(amount);
  if (!Number.isFinite(number)) return 0;
  return Math.round(number * 100);
}

export function linePaise(entry) {
  return toPaise(entry.price) * entry.quantity;
}

export function formatMoney(paise, currency = "INR") {
  const code = CURRENCIES.includes(currency) ? currency : "INR";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((Number(paise) || 0) / 100);
}

export function formatQuantity(value) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 1,
  }).format(value || 0);
}

export function formatTiffins(value) {
  const quantity = Number(value) || 0;
  return `${formatQuantity(quantity)} ${Math.abs(quantity) === 1 ? "tiffin" : "tiffins"}`;
}

export function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

export function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function createId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `entry_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizePrice(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return roundMoney(Math.min(number, 100000));
}

function sanitizeBudget(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return roundMoney(Math.min(number, 10000000));
}

function clampQuantity(value) {
  const number = Math.floor(Number(value));
  if (!Number.isInteger(number) || number < 1) return 1;
  return Math.min(number, 50);
}

export function sanitizeSettings(input = {}) {
  const defaults = defaultSettings();
  const prices = input && typeof input.prices === "object" && input.prices ? input.prices : {};
  return {
    theme: THEMES.includes(input.theme) ? input.theme : defaults.theme,
    currency: CURRENCIES.includes(input.currency) ? input.currency : defaults.currency,
    monthlyBudget: sanitizeBudget(input.monthlyBudget),
    defaultMeal: MEAL_IDS.includes(input.defaultMeal) ? input.defaultMeal : defaults.defaultMeal,
    defaultQuantity: clampQuantity(input.defaultQuantity ?? defaults.defaultQuantity),
    defaultPrice: sanitizePrice(input.defaultPrice ?? defaults.defaultPrice),
    markNewAsPaid: input.markNewAsPaid !== false,
    prices: {
      breakfast: sanitizePrice(prices.breakfast),
      lunch: sanitizePrice(prices.lunch),
      dinner: sanitizePrice(prices.dinner),
      snacks: sanitizePrice(prices.snacks),
    },
  };
}

export function sanitizeEntry(input) {
  if (!input || typeof input !== "object") return null;
  if (!isIsoDate(input.date)) return null;
  if (!MEAL_IDS.includes(input.mealType)) return null;
  const quantity = Math.floor(Number(input.quantity));
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) return null;
  const price = Number(input.price);
  if (!Number.isFinite(price) || price < 0 || price > 100000) return null;
  const notes = String(input.notes || "").trim().slice(0, 300);
  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim().slice(0, 80) : createId();
  const createdAt = typeof input.createdAt === "string" ? input.createdAt : new Date().toISOString();
  const updatedAt = typeof input.updatedAt === "string" ? input.updatedAt : createdAt;
  return {
    id,
    date: input.date,
    mealType: input.mealType,
    quantity,
    price: roundMoney(price),
    notes,
    paid: input.paid !== false,
    createdAt,
    updatedAt,
    legacy: Boolean(input.legacy),
  };
}

function legacyEntry(date, mealType, notes) {
  return {
    id: `legacy_${date}_${mealType}`,
    date,
    mealType,
    quantity: 1,
    price: 0,
    notes,
    paid: true,
    createdAt: `${date}T00:00:00.000Z`,
    updatedAt: `${date}T00:00:00.000Z`,
    legacy: true,
  };
}

/**
 * Accept the versioned model and the original date-keyed afternoon/night map.
 * Returns null when the payload is not a recognizable backup.
 */
export function normalizeState(raw) {
  if (raw == null) return { state: emptyState(), migrated: false, dropped: 0 };
  if (typeof raw !== "object" || Array.isArray(raw)) return null;

  if (raw.version === 2) {
    const settings = sanitizeSettings(raw.settings);
    const entries = [];
    const seen = new Set();
    let dropped = 0;
    const source = Array.isArray(raw.entries) ? raw.entries : [];
    if (source.length > MAX_ENTRIES) {
      return { error: `A backup can contain at most ${MAX_ENTRIES} entries.` };
    }
    for (const item of source) {
      const entry = sanitizeEntry(item);
      if (!entry) {
        dropped += 1;
        continue;
      }
      if (seen.has(entry.id)) entry.id = createId();
      seen.add(entry.id);
      entries.push(entry);
    }
    return { state: { version: 2, settings, entries }, migrated: false, dropped };
  }

  const keys = Object.keys(raw);
  const dateKeys = keys.filter((key) => isIsoDate(key));
  const unknownKeys = keys.filter((key) => !isIsoDate(key));
  if (unknownKeys.length && dateKeys.length === 0) return null;

  const entries = [];
  for (const date of dateKeys) {
    const record = raw[date];
    if (!record || typeof record !== "object") continue;
    if (record.afternoon === true) {
      entries.push(legacyEntry(date, "lunch", "Migrated from afternoon tiffin"));
    }
    if (record.night === true) {
      entries.push(legacyEntry(date, "dinner", "Migrated from night tiffin"));
    }
  }
  return {
    state: { version: 2, settings: defaultSettings(), entries },
    migrated: entries.length > 0,
    dropped: 0,
  };
}

export function validateEntry(input, today) {
  const errors = {};
  if (!isIsoDate(input?.date)) errors.date = "Choose a valid date.";
  else if (input.date < "2000-01-01") errors.date = "Date is too far in the past.";
  else if (today && input.date > today) errors.date = "Pick today or an earlier date.";

  if (!MEAL_IDS.includes(input?.mealType)) errors.mealType = "Choose a meal type.";

  const quantity = Number(input?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    errors.quantity = "Quantity must be a whole number from 1 to 50.";
  }

  if (input?.price === "" || input?.price == null) {
    errors.price = "Enter a price. Use 0 if this meal was free.";
  } else {
    const price = Number(input.price);
    if (!Number.isFinite(price) || price < 0 || price > 100000) {
      errors.price = "Enter a price from 0 to 100000.";
    }
  }

  if (String(input?.notes || "").trim().length > 300) {
    errors.notes = "Notes must be 300 characters or fewer.";
  }
  return errors;
}

export function entrySignature(entry) {
  return [
    entry.date,
    entry.mealType,
    Number(entry.quantity),
    toPaise(entry.price),
    String(entry.notes || "").trim(),
    entry.paid ? "1" : "0",
  ].join("|");
}

export function findDuplicate(entries, input, ignoreId = "") {
  const signature = entrySignature({
    date: input.date,
    mealType: input.mealType,
    quantity: Number(input.quantity),
    price: input.price,
    notes: input.notes || "",
    paid: Boolean(input.paid),
  });
  return entries.find((entry) => entry.id !== ignoreId && entrySignature(entry) === signature) || null;
}

function sumQuantity(entries) {
  return entries.reduce((total, entry) => total + entry.quantity, 0);
}

function sumPaise(entries) {
  return entries.reduce((total, entry) => total + linePaise(entry), 0);
}

export function entriesBetween(entries, from, to) {
  return entries.filter((entry) => entry.date >= from && entry.date <= to);
}

export function summarize(entries, settings, today) {
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);
  const inMonth = entriesBetween(entries, monthStart, monthEnd);
  const inWeek = entriesBetween(entries, weekStart, weekEnd);
  const todayEntries = entries.filter((entry) => entry.date === today);
  const unpaidEntries = entries.filter((entry) => !entry.paid);
  const elapsed = parseISODate(today).getDate();
  const monthSpendPaise = sumPaise(inMonth);
  const budgetPaise = toPaise(settings.monthlyBudget || 0);
  return {
    totalQuantity: sumQuantity(entries),
    todayQuantity: sumQuantity(todayEntries),
    weekQuantity: sumQuantity(inWeek),
    monthQuantity: sumQuantity(inMonth),
    monthSpendPaise,
    todaySpendPaise: sumPaise(todayEntries),
    weekSpendPaise: sumPaise(inWeek),
    paidPaise: sumPaise(inMonth.filter((entry) => entry.paid)),
    unpaidPaise: sumPaise(inMonth.filter((entry) => !entry.paid)),
    totalUnpaidPaise: sumPaise(unpaidEntries),
    unpaidQuantity: sumQuantity(unpaidEntries),
    averageDaily: round2(sumQuantity(inMonth) / elapsed),
    budgetPaise,
    remainingPaise: budgetPaise > 0 ? budgetPaise - monthSpendPaise : null,
    utilization: budgetPaise > 0 ? monthSpendPaise / budgetPaise : null,
  };
}

export function mostFrequentMeal(entries) {
  if (!entries.length) return null;
  const totals = new Map();
  for (const entry of entries) {
    totals.set(entry.mealType, (totals.get(entry.mealType) || 0) + entry.quantity);
  }
  let best = null;
  for (const [id, quantity] of totals) {
    if (!best || quantity > best.quantity || (quantity === best.quantity && id < best.id)) {
      best = { id, quantity };
    }
  }
  return best;
}

export function highestConsumptionDay(entries) {
  const totals = new Map();
  for (const entry of entries) {
    totals.set(entry.date, (totals.get(entry.date) || 0) + entry.quantity);
  }
  let best = null;
  for (const [date, quantity] of totals) {
    if (!best || quantity > best.quantity || (quantity === best.quantity && date > best.date)) {
      best = { date, quantity };
    }
  }
  return best;
}

export function dailySeries(entries, endISO, days) {
  const start = addDays(endISO, -(days - 1));
  const points = [];
  for (let index = 0; index < days; index += 1) {
    const date = addDays(start, index);
    const list = entries.filter((entry) => entry.date === date);
    points.push({
      date,
      label: formatShort(date),
      quantity: sumQuantity(list),
      spendPaise: sumPaise(list),
    });
  }
  return points;
}

export function weeklySeries(entries, today, weeks = 8) {
  const current = startOfWeek(today);
  const points = [];
  for (let index = weeks - 1; index >= 0; index -= 1) {
    const start = addDays(current, -7 * index);
    const end = addDays(start, 6);
    const list = entriesBetween(entries, start, end);
    points.push({
      start,
      end,
      label: formatShort(start),
      quantity: sumQuantity(list),
      spendPaise: sumPaise(list),
    });
  }
  return points;
}

export function monthlySeries(entries, today, months = 6) {
  const points = [];
  for (let index = months - 1; index >= 0; index -= 1) {
    const start = addMonths(today, -index);
    const end = endOfMonth(start);
    const list = entriesBetween(entries, start, end);
    const date = parseISODate(start);
    points.push({
      start,
      end,
      label: date.toLocaleDateString("en-IN", { month: "short" }),
      quantity: sumQuantity(list),
      spendPaise: sumPaise(list),
    });
  }
  return points;
}

export function paymentEntries(entries, preset, today) {
  if (preset === "unpaid") {
    return sortEntries(entries.filter((entry) => !entry.paid));
  }
  const range = periodRange(preset === "last" ? "lastMonth" : "month", today);
  return sortEntries(entriesBetween(entries, range.from, range.to));
}

export function periodRange(preset, today) {
  if (preset === "today") return { from: today, to: today, label: "Today" };
  if (preset === "last7") return { from: addDays(today, -6), to: today, label: "Last 7 days" };
  if (preset === "last30") return { from: addDays(today, -29), to: today, label: "Last 30 days" };
  if (preset === "week") {
    const from = startOfWeek(today);
    return { from, to: today, label: "This week" };
  }
  if (preset === "lastMonth") {
    const end = addDays(startOfMonth(today), -1);
    return { from: startOfMonth(end), to: end, label: "Last month" };
  }
  return { from: startOfMonth(today), to: today, label: "This month" };
}

export function filterEntries(entries, { query = "", mealType = "all", from = "", to = "" } = {}) {
  const needle = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (mealType && mealType !== "all" && entry.mealType !== mealType) return false;
    if (from && entry.date < from) return false;
    if (to && entry.date > to) return false;
    if (!needle) return true;
    const haystack = `${entry.date} ${formatLong(entry.date)} ${mealLabel(entry.mealType)} ${entry.notes}`.toLowerCase();
    return haystack.includes(needle);
  });
}

export function groupEntries(entries, mode) {
  const sorted = [...entries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  const groups = [];
  const index = new Map();
  for (const entry of sorted) {
    let key = entry.date;
    let label = formatLong(entry.date);
    if (mode === "weekly") {
      key = startOfWeek(entry.date);
      label = `Week of ${formatLong(key)}`;
    } else if (mode === "monthly") {
      key = entry.date.slice(0, 7);
      label = formatMonth(key);
    }
    if (!index.has(key)) {
      const group = { key, label, entries: [], quantity: 0, spendPaise: 0 };
      index.set(key, group);
      groups.push(group);
    }
    const group = index.get(key);
    group.entries.push(entry);
    group.quantity += entry.quantity;
    group.spendPaise += linePaise(entry);
  }
  return groups;
}

export function mealBreakdown(entries) {
  return MEALS.map((meal) => {
    const list = entries.filter((entry) => entry.mealType === meal.id);
    return {
      id: meal.id,
      label: meal.label,
      quantity: sumQuantity(list),
      spendPaise: sumPaise(list),
    };
  });
}

export function buildCalendar(year, monthIndex, entries) {
  const first = new Date(year, monthIndex, 1);
  const leading = (first.getDay() + 6) % 7;
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];
  for (let index = 0; index < leading; index += 1) cells.push(null);
  for (let day = 1; day <= days; day += 1) {
    const date = toISODate(new Date(year, monthIndex, day));
    const list = entries.filter((entry) => entry.date === date);
    cells.push({
      date,
      day,
      quantity: sumQuantity(list),
      spendPaise: sumPaise(list),
      records: list.length,
    });
  }
  return cells;
}

export function eachDay(from, to) {
  const days = [];
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) return days;
  let cursor = from;
  while (cursor <= to && days.length < 400) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function buildReport(entries, from, to) {
  const list = entriesBetween(entries, from, to).sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt).localeCompare(String(b.createdAt)));
  const spendPaise = sumPaise(list);
  const days = inclusiveDays(from, to);
  const daily = eachDay(from, to).map((date) => {
    const dayEntries = list.filter((entry) => entry.date === date);
    return { key: date, label: formatLong(date), quantity: sumQuantity(dayEntries), spendPaise: sumPaise(dayEntries) };
  });
  const weeklyMap = new Map();
  const monthlyMap = new Map();
  for (const entry of list) {
    const week = startOfWeek(entry.date);
    const month = entry.date.slice(0, 7);
    addGrouped(weeklyMap, week, `Week of ${formatLong(week)}`, entry);
    addGrouped(monthlyMap, month, formatMonth(month), entry);
  }
  return {
    from,
    to,
    entries: list,
    quantity: sumQuantity(list),
    spendPaise,
    days,
    averageCostPaise: days ? Math.round(spendPaise / days) : 0,
    averageQuantity: days ? round2(sumQuantity(list) / days) : 0,
    mostFrequent: mostFrequentMeal(list),
    highestDay: highestConsumptionDay(list),
    daily,
    weekly: [...weeklyMap.values()],
    monthly: [...monthlyMap.values()],
  };
}

function addGrouped(map, key, label, entry) {
  if (!map.has(key)) map.set(key, { key, label, quantity: 0, spendPaise: 0 });
  const group = map.get(key);
  group.quantity += entry.quantity;
  group.spendPaise += linePaise(entry);
}

export function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function reportToCsv(report, mode) {
  const rows = [
    ["Report", mode],
    ["From", report.from],
    ["To", report.to],
    ["Total tiffins", report.quantity],
    ["Total expenditure", (report.spendPaise / 100).toFixed(2)],
    ["Average cost per day", (report.averageCostPaise / 100).toFixed(2)],
    ["Average tiffins per day", report.averageQuantity],
    ["Most frequent meal", report.mostFrequent ? mealLabel(report.mostFrequent.id) : ""],
    ["Most frequent quantity", report.mostFrequent ? report.mostFrequent.quantity : ""],
    ["Highest consumption day", report.highestDay ? report.highestDay.date : ""],
    ["Highest consumption quantity", report.highestDay ? report.highestDay.quantity : ""],
    [],
  ];
  if (mode === "entries") {
    rows.push(["Date", "Meal", "Quantity", "Price", "Total", "Status", "Notes"]);
    for (const entry of report.entries) {
      rows.push([
        entry.date,
        mealLabel(entry.mealType),
        entry.quantity,
        entry.price.toFixed(2),
        (linePaise(entry) / 100).toFixed(2),
        entry.paid ? "Paid" : "Unpaid",
        entry.notes,
      ]);
    }
  } else {
    rows.push(["Period", "Quantity", "Expenditure"]);
    const groups = mode === "weekly" ? report.weekly : mode === "monthly" ? report.monthly : report.daily;
    for (const group of groups) {
      rows.push([group.label, group.quantity, (group.spendPaise / 100).toFixed(2)]);
    }
  }
  return `\uFEFF${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
}

export function stateToJson(state) {
  return JSON.stringify({ version: 2, settings: state.settings, entries: state.entries }, null, 2);
}

export function parseBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not valid JSON." };
  }
  const normalized = normalizeState(raw);
  if (!normalized) return { ok: false, error: "This file is not a Tiffin Counter backup." };
  if (normalized.error) return { ok: false, error: normalized.error };
  return { ok: true, state: normalized.state, dropped: normalized.dropped, migrated: normalized.migrated };
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
}
