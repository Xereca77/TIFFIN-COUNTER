/**
 * Tiffin Counter dashboard.
 * Hash routes keep GitHub Pages hosting simple, with no server rewrite rules.
 */

import {
  CURRENCIES,
  MEALS,
  THEMES,
  addDays,
  addMonths,
  buildCalendar,
  buildReport,
  BACKUP_REMINDER_DAYS,
  LAST_BACKUP_KEY,
  endOfMonth,
  entriesBetween,
  filterEntries,
  findDuplicate,
  formatLong,
  formatMoney,
  formatMonth,
  formatQuantity,
  formatShort,
  formatTiffins,
  groupEntries,
  isIsoDate,
  linePaise,
  mealBreakdown,
  mealLabel,
  parseISODate,
  paymentEntries,
  periodRange,
  priceForMeal,
  pricesFromDefault,
  reportToCsv,
  sortEntries,
  startOfMonth,
  stateToJson,
  summarize,
  todayISO,
  parseBackup,
  validateEntry,
} from "./logic.js?v=10";
import { createStore } from "./store.js?v=10";
import { barChart } from "./charts.js?v=10";
import { confirmDialog, downloadFile, el, field, icon, setErrors, toast } from "./ui.js?v=10";

const PAGES = [
  { id: "dashboard", label: "Dashboard", eyebrow: "Overview" },
  { id: "add", label: "Add Tiffin", eyebrow: "Records" },
  { id: "history", label: "History", eyebrow: "Records" },
  { id: "calendar", label: "Calendar", eyebrow: "Planning" },
  { id: "expenses", label: "Expenses", eyebrow: "Money" },
  { id: "reports", label: "Reports", eyebrow: "Insights" },
  { id: "settings", label: "Settings", eyebrow: "Preferences" },
];

const store = createStore();
const ui = {
  history: { query: "", mealType: "all", from: "", to: "", mode: "daily", month: "all" },
  historySearchFocused: false,
  calendarMonth: startOfMonth(todayISO()),
  calendarSelected: todayISO(),
  reportPreset: "month",
  reportMode: "daily",
  paymentPeriod: "unpaid",
  editingId: "",
  addDate: "",
  priceTouched: false,
  saving: false,
};

const view = document.getElementById("view");
const bannerRoot = document.getElementById("bannerRoot");
const pageTitle = document.getElementById("pageTitle");
const pageEyebrow = document.getElementById("pageEyebrow");

function money(paise) {
  return formatMoney(paise, store.getState().settings.currency);
}

function route() {
  const raw = (location.hash || "#/dashboard").replace(/^#\/?/, "");
  const [page, extra] = raw.split("/");
  const known = PAGES.some((item) => item.id === page) ? page : "dashboard";
  return { page: known, extra: extra || "" };
}

function go(page, extra = "") {
  location.hash = extra ? `#/${page}/${extra}` : `#/${page}`;
}

function applyTheme() {
  document.documentElement.dataset.theme = store.getState().settings.theme;
}

function navButton(page, compact = false) {
  const current = route().page;
  return el("button", {
    class: `nav-link${current === page.id ? " active" : ""}`,
    type: "button",
    onClick: () => go(page.id),
  }, [
    icon(page.id === "add" ? "add" : page.id),
    compact ? page.label.split(" ")[0] : page.label,
  ]);
}

function renderNav() {
  document.getElementById("sideNav").replaceChildren(...PAGES.map((page) => navButton(page)));
  document.getElementById("bottomNav").replaceChildren(...PAGES.map((page) => navButton(page, true)));
}

function renderBanners() {
  const meta = store.getMeta();
  const banners = [];
  if (meta.migrated) {
    banners.push(banner("Your earlier afternoon and night records were converted into lunch and dinner entries.", "warning"));
  }
  if (meta.warning === "corrupt") {
    banners.push(banner("Saved data could not be read, so a safe empty copy was loaded. The unreadable text was kept as a backup in this browser.", "warning"));
  }
  if (meta.warning === "dropped") {
    banners.push(banner(`${meta.dropped} invalid saved ${meta.dropped === 1 ? "entry was" : "entries were"} skipped.`, "warning"));
  }
  if (meta.memoryOnly) {
    banners.push(banner("This browser is not saving data right now. Export a backup before you close the page.", "warning"));
  } else if (needsBackupReminder()) {
    banners.push(banner(
      "Browser storage can be wiped. Export a backup so your tiffin records are not lost.",
      "warning",
      { label: "Export backup", onClick: exportBackup },
    ));
  }
  bannerRoot.replaceChildren(...banners);
}

function banner(message, kind, action) {
  return el("div", { class: `banner ${kind}` }, [
    el("p", { text: message }),
    action ? el("button", { class: "btn small", type: "button", text: action.label, onClick: action.onClick }) : null,
  ]);
}

function lastBackupAt() {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

function markBackupExported() {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  } catch {
    /* Reminder state is optional. */
  }
}

function needsBackupReminder() {
  if (!store.getState().entries.length) return false;
  const last = lastBackupAt();
  if (!last) return true;
  const age = Date.now() - Date.parse(last);
  return !Number.isFinite(age) || age > BACKUP_REMINDER_DAYS * 86400000;
}

function exportBackup() {
  downloadFile("tiffin-counter-backup.json", stateToJson(store.getState()), "application/json");
  markBackupExported();
  toast("Backup downloaded.");
  render();
}

function emptyState(title, message, actionLabel, onAction) {
  return el("div", { class: "card empty" }, [
    el("h2", { text: title }),
    el("p", { text: message }),
    actionLabel ? el("button", { class: "btn", type: "button", text: actionLabel, onClick: onAction }) : null,
  ]);
}

function statCard(label, value, hint) {
  return el("article", { class: "stat" }, [
    el("p", { class: "stat-label", text: label }),
    el("strong", { text: value }),
    hint ? el("small", { text: hint }) : null,
  ]);
}

function entryCard(entry, { editable = true } = {}) {
  return el("article", { class: "entry" }, [
    el("div", { class: "entry-top" }, [
      el("div", {}, [
        el("h3", { text: `${mealLabel(entry.mealType)} · ${formatQuantity(entry.quantity)}` }),
        el("p", { class: "muted", text: formatLong(entry.date) }),
      ]),
      el("span", { class: `badge${entry.paid ? "" : " unpaid"}`, text: entry.paid ? "Paid" : "Unpaid" }),
    ]),
    el("p", { text: `${money(linePaise(entry))} · ${money(linePaise({ ...entry, quantity: 1 }))} each` }),
    entry.notes ? el("p", { class: "muted", text: entry.notes }) : null,
    editable ? el("div", { class: "actions" }, [
      el("button", {
        class: `btn small ${entry.paid ? "ghost" : ""}`,
        type: "button",
        text: entry.paid ? "Mark unpaid" : "Mark paid",
        onClick: () => togglePaid(entry),
      }),
      el("button", {
        class: "btn small ghost",
        type: "button",
        text: "Edit",
        onClick: () => {
          ui.editingId = entry.id;
          go("add");
        },
      }),
      el("button", {
        class: "btn small danger",
        type: "button",
        text: "Delete",
        onClick: () => deleteEntry(entry),
      }),
    ]) : null,
  ]);
}

function togglePaid(entry) {
  const result = store.updateEntry(entry.id, { ...entry, paid: !entry.paid });
  if (!result.ok) {
    toast(result.errors.form || "Could not update payment status.");
    return;
  }
  toast(result.entry.paid ? "Marked as paid." : "Marked as unpaid.");
  render();
}

async function deleteEntry(entry) {
  const ok = await confirmDialog({
    title: "Delete this tiffin?",
    message: `${mealLabel(entry.mealType)} on ${formatLong(entry.date)} will be removed.`,
    confirmLabel: "Delete",
    danger: true,
  });
  if (!ok) return;
  store.deleteEntry(entry.id);
  toast("Tiffin deleted.");
  render();
}

function renderDashboard() {
  const { entries, settings } = store.getState();
  const today = todayISO();
  const stats = summarize(entries, settings, today);
  const recent = sortEntries(entries).slice(0, 5);
  const priceForm = el("form", { class: "price-row" }, [
    el("label", { class: "field" }, [
      el("span", { text: "Default tiffin price" }),
      el("input", {
        class: "input",
        type: "number",
        name: "defaultPrice",
        min: "0",
        step: "0.01",
        value: String(settings.defaultPrice || 0),
      }),
    ]),
    el("button", { class: "btn", type: "submit", text: "Save price" }),
  ]);
  priceForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const defaultPrice = Number(priceForm.elements.defaultPrice.value);
    store.updateSettings({
      defaultPrice,
      prices: pricesFromDefault(defaultPrice),
    });
    toast("Default tiffin price saved.");
    render();
  });

  return [
    el("section", { class: "grid stats simple-stats" }, [
      statCard("Total tiffins", formatQuantity(stats.totalQuantity), "All saved records"),
      statCard("Unpaid tiffins", formatQuantity(stats.unpaidQuantity), money(stats.totalUnpaidPaise)),
      statCard("Today", formatQuantity(stats.todayQuantity), money(stats.todaySpendPaise)),
      statCard("Unpaid amount", money(stats.totalUnpaidPaise), `${formatTiffins(stats.unpaidQuantity)} still to pay`),
    ]),
    el("div", { class: "dashboard-layout" }, [
      el("section", { class: "card" }, [
        el("h2", { text: "Default price" }),
        el("p", { class: "hint", text: "New tiffins use this price until you change it on one entry." }),
        priceForm,
      ]),
      recent.length ? el("section", { class: "card" }, [
        el("div", { class: "group-head" }, [
          el("h2", { text: "Recent tiffins" }),
          el("button", { class: "btn small ghost", type: "button", text: "All history", onClick: () => go("history") }),
        ]),
        el("div", { class: "grid" }, recent.map((entry) => entryCard(entry))),
      ]) : emptyState("No tiffins yet", "Add today's tiffin, or pick an earlier date to fill a previous month.", "Add tiffin", () => go("add")),
    ]),
  ];
}

function mealOptions(selected) {
  return MEALS.map((meal) => el("option", { value: meal.id, text: meal.label, selected: meal.id === selected }));
}

function currentFormEntry() {
  if (!ui.editingId) return null;
  return store.getState().entries.find((entry) => entry.id === ui.editingId) || null;
}

function renderAdd() {
  const { settings } = store.getState();
  const existing = currentFormEntry();
  const date = existing?.date || ui.addDate || todayISO();
  const mealType = existing?.mealType || settings.defaultMeal;
  const quantity = existing?.quantity || settings.defaultQuantity;
  const price = existing ? existing.price : priceForMeal(settings, mealType);
  const paid = existing ? existing.paid : settings.markNewAsPaid;
  const total = (Number(quantity) || 0) * (Number(price) || 0);

  const form = el("form", { class: "card", id: "entryForm", novalidate: true }, [
    el("h2", { text: existing ? "Edit tiffin" : "Add tiffin" }),
    el("div", { class: "form-grid" }, [
      field("Date", el("input", { class: "input", type: "date", name: "date", value: date, max: todayISO(), required: true })),
      field("Meal type", el("select", { class: "input", name: "mealType" }, mealOptions(mealType))),
      field("Quantity", el("input", { class: "input", type: "number", name: "quantity", min: "1", max: "50", step: "1", value: String(quantity), required: true })),
      field("Price per tiffin", el("input", { class: "input", type: "number", name: "price", min: "0", max: "100000", step: "0.01", value: String(price), required: true })),
      el("div", { class: "full" }, [
        field("Notes", el("textarea", { class: "input", name: "notes", maxlength: "300", text: existing?.notes || "" })),
      ]),
      el("label", { class: "check full" }, [
        el("input", { type: "checkbox", name: "paid", checked: paid }),
        el("span", { text: "Mark as paid" }),
      ]),
    ]),
    el("p", { class: "hint", id: "costPreview", text: `Total cost: ${money(Math.round(total * 100))}` }),
    el("p", { class: "hint", text: "You can pick last month or any earlier date." }),
    el("div", { class: "form-actions" }, [
      el("button", { class: "btn", type: "submit", text: existing ? "Save changes" : "Save tiffin" }),
      existing ? el("button", {
        class: "btn ghost",
        type: "button",
        text: "Cancel edit",
        onClick: () => {
          ui.editingId = "";
          render();
        },
      }) : el("button", {
        class: "btn ghost",
        type: "button",
        text: "Quick add default meal",
        onClick: () => quickAdd(),
      }),
    ]),
  ]);

  const mealSelect = form.elements.mealType;
  const priceInput = form.elements.price;
  const quantityInput = form.elements.quantity;
  const preview = form.querySelector("#costPreview");

  function refreshPreview() {
    const next = (Number(quantityInput.value) || 0) * (Number(priceInput.value) || 0);
    preview.textContent = `Total cost: ${money(Math.round(next * 100))}`;
  }

  mealSelect.addEventListener("change", () => {
    if (!ui.priceTouched && !existing) {
      priceInput.value = String(priceForMeal(store.getState().settings, mealSelect.value));
    }
    refreshPreview();
  });
  priceInput.addEventListener("input", () => {
    ui.priceTouched = true;
    refreshPreview();
  });
  quantityInput.addEventListener("input", refreshPreview);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    saveForm(form);
  });

  const recent = sortEntries(store.getState().entries).slice(0, 4);
  return [
    form,
    recent.length ? el("section", { class: "card" }, [
      el("h2", { text: "Recent entries" }),
      el("div", { class: "grid" }, recent.map((entry) => entryCard(entry))),
    ]) : null,
  ];
}

function readForm(form) {
  return {
    date: form.elements.date.value,
    mealType: form.elements.mealType.value,
    quantity: Number(form.elements.quantity.value),
    price: form.elements.price.value === "" ? "" : Number(form.elements.price.value),
    notes: form.elements.notes.value,
    paid: form.elements.paid.checked,
  };
}

async function saveForm(form) {
  if (ui.saving) return;
  const input = readForm(form);
  const errors = validateEntry(input, todayISO());
  if (Object.keys(errors).length) {
    setErrors(form, errors);
    return;
  }
  if (Number(input.price) === 0) {
    const proceed = await confirmDialog({
      title: "Save a free tiffin?",
      message: `This tiffin is ${money(0)}. Save it as free, or cancel and enter a price.`,
      confirmLabel: "Save as free",
    });
    if (!proceed) return;
  }
  const duplicate = findDuplicate(store.getState().entries, input, ui.editingId);
  if (duplicate) {
    const proceed = await confirmDialog({
      title: "Possible duplicate",
      message: "A matching tiffin is already saved for this date, meal, quantity, price, and notes.",
      confirmLabel: "Save anyway",
    });
    if (!proceed) return;
  }
  ui.saving = true;
  const result = ui.editingId ? store.updateEntry(ui.editingId, input) : store.addEntry(input);
  ui.saving = false;
  if (!result.ok) {
    setErrors(form, result.errors);
    if (result.errors.form) toast(result.errors.form);
    return;
  }
  ui.editingId = "";
  ui.addDate = "";
  ui.priceTouched = false;
  toast(result.entry ? "Tiffin saved." : "Tiffin saved.");
  go("history");
}

async function quickAdd() {
  const { settings, entries } = store.getState();
  const last = sortEntries(entries)[0];
  const mealType = last?.mealType || settings.defaultMeal;
  const input = {
    date: todayISO(),
    mealType,
    quantity: last?.quantity || settings.defaultQuantity,
    price: last ? last.price : priceForMeal(settings, mealType),
    notes: "",
    paid: settings.markNewAsPaid,
  };
  if (Number(input.price) === 0) {
    const proceed = await confirmDialog({
      title: "Save a free tiffin?",
      message: `This tiffin is ${money(0)}. Save it as free, or cancel and enter a price.`,
      confirmLabel: "Save as free",
    });
    if (!proceed) return;
  }
  const result = store.addEntry(input);
  if (!result.ok) {
    toast("Could not quick-add that meal. Check Settings for default values.");
    return;
  }
  toast(`Quick-added ${mealLabel(mealType)} for today.`);
  render();
}

function historyMonthRange(month, today) {
  if (month === "this") return { from: startOfMonth(today), to: today };
  if (month === "last") {
    const end = addDays(startOfMonth(today), -1);
    return { from: startOfMonth(end), to: end };
  }
  return { from: ui.history.from, to: ui.history.to };
}

function renderHistory() {
  const today = todayISO();
  const filters = ui.history;
  const monthRange = historyMonthRange(filters.month, today);
  const filtered = filterEntries(store.getState().entries, {
    ...filters,
    from: monthRange.from,
    to: monthRange.to,
  });
  const groups = groupEntries(filtered, filters.mode);
  const quantity = filtered.reduce((sum, entry) => sum + entry.quantity, 0);
  const spend = filtered.reduce((sum, entry) => sum + linePaise(entry), 0);

  const toolbar = el("section", { class: "card" }, [
    el("div", { class: "form-grid" }, [
      field("Search", el("input", {
        class: "input",
        type: "search",
        value: filters.query,
        placeholder: "Date, meal, or notes",
        onInput: (event) => {
          ui.history.query = event.target.value;
          ui.historySearchFocused = true;
          render();
        },
      })),
      field("Meal type", el("select", {
        class: "input",
        onChange: (event) => {
          ui.history.mealType = event.target.value;
          render();
        },
      }, [el("option", { value: "all", text: "All meals", selected: filters.mealType === "all" }), ...mealOptions(filters.mealType)])),
      field("Month", el("select", {
        class: "input",
        onChange: (event) => {
          ui.history.month = event.target.value;
          render();
        },
      }, [
        ["all", "All months"],
        ["this", "This month"],
        ["last", "Last month"],
      ].map(([value, label]) => el("option", { value, text: label, selected: filters.month === value })))),
      field("From", el("input", {
        class: "input",
        type: "date",
        value: filters.from,
        disabled: filters.month !== "all",
        onChange: (event) => {
          ui.history.from = event.target.value;
          render();
        },
      })),
      field("To", el("input", {
        class: "input",
        type: "date",
        value: filters.to,
        disabled: filters.month !== "all",
        onChange: (event) => {
          ui.history.to = event.target.value;
          render();
        },
      })),
    ]),
    el("div", { class: "chip-row" }, ["daily", "weekly", "monthly"].map((mode) => el("button", {
      class: `btn small ${filters.mode === mode ? "" : "ghost"}`,
      type: "button",
      text: mode[0].toUpperCase() + mode.slice(1),
      onClick: () => {
        ui.history.mode = mode;
        render();
      },
    }))),
    el("p", { class: "hint", text: `${formatTiffins(quantity)} · ${money(spend)}` }),
  ]);

  if (!store.getState().entries.length) {
    return [emptyState("No history yet", "Saved tiffins will appear here, grouped by date.", "Add tiffin", () => go("add"))];
  }
  if (!filtered.length) {
    return [toolbar, emptyState("No matching records", "Try a different search, meal, or date range.")];
  }

  return [
    toolbar,
    ...groups.map((group) => el("section", { class: "card" }, [
      el("div", { class: "group-head" }, [
        el("h3", { text: group.label }),
        el("p", { class: "muted", text: `${formatTiffins(group.quantity)} · ${money(group.spendPaise)}` }),
      ]),
      el("div", { class: "grid" }, group.entries.map((entry) => entryCard(entry))),
    ])),
  ];
}

function shiftCalendarMonth(amount) {
  ui.calendarMonth = addMonths(ui.calendarMonth, amount);
  const today = todayISO();
  const day = ui.calendarSelected.slice(8);
  const monthEnd = endOfMonth(ui.calendarMonth);
  let selected = `${ui.calendarMonth.slice(0, 7)}-${day}`;
  if (!isIsoDate(selected) || selected > monthEnd) selected = monthEnd;
  if (selected > today) selected = today >= ui.calendarMonth ? today : ui.calendarMonth;
  ui.calendarSelected = selected;
  render();
}

function renderCalendar() {
  const monthDate = parseISODate(ui.calendarMonth);
  const cells = buildCalendar(monthDate.getFullYear(), monthDate.getMonth(), store.getState().entries);
  const selectedEntries = store.getState().entries.filter((entry) => entry.date === ui.calendarSelected);
  const selectedSpend = selectedEntries.reduce((sum, entry) => sum + linePaise(entry), 0);
  const selectedQty = selectedEntries.reduce((sum, entry) => sum + entry.quantity, 0);

  return [
    el("section", { class: "card" }, [
      el("div", { class: "calendar-head" }, [
        el("button", {
          class: "btn ghost small",
          type: "button",
          text: "Previous month",
          onClick: () => shiftCalendarMonth(-1),
        }),
        el("h2", { text: formatMonth(ui.calendarMonth.slice(0, 7)) }),
        el("button", {
          class: "btn ghost small",
          type: "button",
          text: "Next month",
          onClick: () => shiftCalendarMonth(1),
        }),
      ]),
      el("div", { class: "calendar-grid" }, [
        ...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => el("div", { class: "calendar-dow", text: day })),
        ...cells.map((cell) => cell
          ? el("button", {
            class: `calendar-day${cell.date === ui.calendarSelected ? " selected" : ""}${cell.date === todayISO() ? " today" : ""}`,
            type: "button",
            onClick: () => {
              ui.calendarSelected = cell.date;
              render();
            },
          }, [
            el("strong", { text: String(cell.day) }),
            el("span", { class: "muted", text: cell.quantity ? formatTiffins(cell.quantity) : "—" }),
            el("span", { class: "muted", text: cell.spendPaise ? money(cell.spendPaise) : "" }),
          ])
          : el("div", { class: "calendar-day muted-day" })),
      ]),
    ]),
    el("section", { class: "card" }, [
      el("div", { class: "group-head" }, [
        el("h2", { text: formatLong(ui.calendarSelected) }),
        el("button", {
          class: "btn small",
          type: "button",
          text: "Add on this date",
          disabled: ui.calendarSelected > todayISO(),
          onClick: () => {
            ui.addDate = ui.calendarSelected;
            ui.editingId = "";
            go("add");
          },
        }),
      ]),
      el("p", { class: "hint", text: `${formatTiffins(selectedQty)} · ${money(selectedSpend)}` }),
      selectedEntries.length
        ? el("div", { class: "grid" }, selectedEntries.map((entry) => entryCard(entry)))
        : el("p", { class: "muted", text: "No tiffins recorded for this date." }),
    ]),
  ];
}

function renderExpenses() {
  const { entries, settings } = store.getState();
  const today = todayISO();
  const stats = summarize(entries, settings, today);
  const monthEntries = entriesBetween(entries, startOfMonth(today), today);
  const paymentList = paymentEntries(entries, ui.paymentPeriod, today);
  const breakdown = mealBreakdown(monthEntries);
  const utilization = stats.utilization == null ? 0 : Math.min(stats.utilization, 1.4);

  const priceForm = el("form", { class: "card", id: "priceForm" }, [
    el("h2", { text: "Meal prices and budget" }),
    el("div", { class: "form-grid" }, [
      ...MEALS.map((meal) => field(`${meal.label} price`, el("input", {
        class: "input",
        type: "number",
        name: meal.id,
        min: "0",
        step: "0.01",
        value: String(settings.prices[meal.id]),
      }))),
      field("Monthly budget", el("input", {
        class: "input",
        type: "number",
        name: "monthlyBudget",
        min: "0",
        step: "0.01",
        value: String(settings.monthlyBudget),
      })),
    ]),
    el("button", { class: "btn", type: "submit", text: "Save prices and budget" }),
  ]);
  priceForm.addEventListener("submit", (event) => {
    event.preventDefault();
    store.updateSettings({
      monthlyBudget: Number(priceForm.elements.monthlyBudget.value),
      prices: Object.fromEntries(MEALS.map((meal) => [meal.id, Number(priceForm.elements[meal.id].value)])),
    });
    toast("Prices and budget saved.");
    render();
  });

  return [
    el("section", { class: "grid stats" }, [
      statCard("Today", money(stats.todaySpendPaise)),
      statCard("This week", money(stats.weekSpendPaise)),
      statCard("This month", money(stats.monthSpendPaise)),
      statCard("Unpaid", money(stats.totalUnpaidPaise), `${money(stats.unpaidPaise)} unpaid this month`),
    ]),
    el("section", { class: "card" }, [
      el("h2", { text: "Budget utilization" }),
      el("div", { class: "budget-row" }, [
        el("p", { text: stats.budgetPaise ? `${money(stats.monthSpendPaise)} of ${money(stats.budgetPaise)}` : "Set a monthly budget to track remaining spend." }),
        el("strong", { text: stats.remainingPaise == null ? "—" : money(stats.remainingPaise) }),
      ]),
      el("div", { class: `progress${stats.utilization > 1 ? " over" : ""}` }, [
        el("span", { style: `width:${Math.round(utilization * 100)}%` }),
      ]),
    ]),
    priceForm,
    el("section", { class: "card" }, [
      el("h2", { text: "This month by meal" }),
      el("div", { class: "table-wrap" }, [
        el("table", {}, [
          el("thead", {}, [el("tr", {}, [el("th", { text: "Meal" }), el("th", { text: "Quantity" }), el("th", { text: "Spend" })])]),
          el("tbody", {}, breakdown.map((row) => el("tr", {}, [
            el("td", { text: row.label }),
            el("td", { text: formatQuantity(row.quantity) }),
            el("td", { text: money(row.spendPaise) }),
          ]))),
        ]),
      ]),
    ]),
    el("section", { class: "card" }, [
      el("div", { class: "group-head" }, [
        el("h2", { text: "Mark payments" }),
        el("div", { class: "chip-row" }, [
          ["unpaid", "Unpaid tiffins"],
          ["this", "This month"],
          ["last", "Last month"],
        ].map(([id, label]) => el("button", {
          class: `btn small ${ui.paymentPeriod === id ? "" : "ghost"}`,
          type: "button",
          text: label,
          onClick: () => {
            ui.paymentPeriod = id;
            render();
          },
        }))),
      ]),
      el("p", { class: "hint", text: "You can mark last month tiffins as paid here, or from History and Calendar." }),
      paymentList.length ? el("div", { class: "grid" }, paymentList.map((entry) => el("article", { class: "entry" }, [
        el("div", { class: "entry-top" }, [
          el("div", {}, [
            el("h3", { text: `${mealLabel(entry.mealType)} · ${formatLong(entry.date)}` }),
            el("p", { class: "muted", text: `${money(linePaise(entry))} · ${entry.paid ? "Paid" : "Unpaid"}` }),
          ]),
          el("button", {
            class: `btn small ${entry.paid ? "ghost" : ""}`,
            type: "button",
            text: entry.paid ? "Mark unpaid" : "Mark paid",
            onClick: () => togglePaid(entry),
          }),
        ]),
      ]))) : el("p", { class: "muted", text: ui.paymentPeriod === "unpaid" ? "No unpaid tiffins." : ui.paymentPeriod === "last" ? "No tiffins recorded last month." : "No tiffins recorded this month." }),
    ]),
  ];
}

function renderReports() {
  const today = todayISO();
  const range = periodRange(ui.reportPreset, today);
  const report = buildReport(store.getState().entries, range.from, range.to);
  const rows = ui.reportMode === "weekly" ? report.weekly : ui.reportMode === "monthly" ? report.monthly : report.daily;

  return [
    el("section", { class: "card" }, [
      el("div", { class: "chip-row" }, [
        ["today", "Today"],
        ["week", "This week"],
        ["month", "This month"],
        ["last7", "Last 7 days"],
        ["last30", "Last 30 days"],
        ["lastMonth", "Last month"],
      ].map(([id, label]) => el("button", {
        class: `btn small ${ui.reportPreset === id ? "" : "ghost"}`,
        type: "button",
        text: label,
        onClick: () => {
          ui.reportPreset = id;
          render();
        },
      }))),
      el("p", { class: "hint", text: `${range.label}: ${formatLong(range.from)} to ${formatLong(range.to)}` }),
    ]),
    el("section", { class: "grid stats" }, [
      statCard("Total tiffins", formatQuantity(report.quantity)),
      statCard("Total expenditure", money(report.spendPaise)),
      statCard("Average cost per day", money(report.averageCostPaise)),
      statCard("Most frequent meal", report.mostFrequent ? mealLabel(report.mostFrequent.id) : "—", report.mostFrequent ? `${formatTiffins(report.mostFrequent.quantity)}` : "No records"),
      statCard("Highest consumption day", report.highestDay ? formatShort(report.highestDay.date) : "—", report.highestDay ? formatTiffins(report.highestDay.quantity) : "No records"),
    ]),
    el("section", { class: "grid two" }, [
      el("section", { class: "card" }, [
        el("h2", { text: "Spend per day" }),
        barChart(report.daily.map((point) => ({ ...point, label: formatShort(point.key) })), {
          getValue: (point) => point.spendPaise,
          formatValue: (value) => money(value),
          label: "Spend per day",
        }),
      ]),
      el("section", { class: "card" }, [
        el("h2", { text: "Spend per meal" }),
        barChart(mealBreakdown(report.entries).map((row) => ({ ...row, label: row.label })), {
          getValue: (point) => point.spendPaise,
          formatValue: (value) => money(value),
          label: "Spend per meal",
        }),
      ]),
    ]),
    el("section", { class: "card" }, [
      el("div", { class: "group-head" }, [
        el("h2", { text: "Consumption report" }),
        el("div", { class: "chip-row" }, ["daily", "weekly", "monthly"].map((mode) => el("button", {
          class: `btn small ${ui.reportMode === mode ? "" : "ghost"}`,
          type: "button",
          text: mode[0].toUpperCase() + mode.slice(1),
          onClick: () => {
            ui.reportMode = mode;
            render();
          },
        }))),
      ]),
      rows.length ? el("div", { class: "table-wrap" }, [
        el("table", {}, [
          el("thead", {}, [el("tr", {}, [el("th", { text: "Period" }), el("th", { text: "Quantity" }), el("th", { text: "Expenditure" })])]),
          el("tbody", {}, rows.map((row) => el("tr", {}, [
            el("td", { text: row.label }),
            el("td", { text: formatQuantity(row.quantity) }),
            el("td", { text: money(row.spendPaise) }),
          ]))),
        ]),
      ]) : el("p", { class: "muted", text: "No records in this period." }),
      el("div", { class: "form-actions" }, [
        el("button", {
          class: "btn",
          type: "button",
          text: "Export CSV",
          onClick: () => {
            downloadFile(`tiffin-report-${ui.reportMode}.csv`, reportToCsv(report, ui.reportMode), "text/csv");
            toast("CSV report downloaded.");
          },
        }),
        el("button", {
          class: "btn ghost",
          type: "button",
          text: "Export entries CSV",
          onClick: () => {
            downloadFile("tiffin-entries.csv", reportToCsv(report, "entries"), "text/csv");
            toast("Entry CSV downloaded.");
          },
        }),
      ]),
    ]),
  ];
}

function renderSettings() {
  const { settings } = store.getState();
  const form = el("form", { class: "card", id: "settingsForm" }, [
    el("h2", { text: "Preferences" }),
    el("div", { class: "form-grid" }, [
      field("Theme", el("select", { class: "input", name: "theme" }, THEMES.map((theme) => el("option", {
        value: theme,
        text: theme[0].toUpperCase() + theme.slice(1),
        selected: settings.theme === theme,
      })))),
      field("Currency", el("select", { class: "input", name: "currency" }, CURRENCIES.map((currency) => el("option", {
        value: currency,
        text: currency,
        selected: settings.currency === currency,
      })))),
      field("Default tiffin price", el("input", {
        class: "input",
        type: "number",
        name: "defaultPrice",
        min: "0",
        step: "0.01",
        value: String(settings.defaultPrice || 0),
      })),
      field("Default meal", el("select", { class: "input", name: "defaultMeal" }, mealOptions(settings.defaultMeal))),
      field("Default quantity", el("input", { class: "input", type: "number", name: "defaultQuantity", min: "1", max: "50", value: String(settings.defaultQuantity) })),
      field("Monthly budget", el("input", { class: "input", type: "number", name: "monthlyBudget", min: "0", step: "0.01", value: String(settings.monthlyBudget) })),
      ...MEALS.map((meal) => field(`Default ${meal.label.toLowerCase()} price`, el("input", {
        class: "input",
        type: "number",
        name: `price_${meal.id}`,
        min: "0",
        step: "0.01",
        value: String(settings.prices[meal.id]),
      }))),
      el("label", { class: "check full" }, [
        el("input", { type: "checkbox", name: "markNewAsPaid", checked: settings.markNewAsPaid }),
        el("span", { text: "Mark new tiffins as paid" }),
      ]),
    ]),
    el("button", { class: "btn", type: "submit", text: "Save settings" }),
  ]);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    store.updateSettings({
      theme: form.elements.theme.value,
      currency: form.elements.currency.value,
      defaultPrice: Number(form.elements.defaultPrice.value),
      defaultMeal: form.elements.defaultMeal.value,
      defaultQuantity: Number(form.elements.defaultQuantity.value),
      monthlyBudget: Number(form.elements.monthlyBudget.value),
      markNewAsPaid: form.elements.markNewAsPaid.checked,
      prices: Object.fromEntries(MEALS.map((meal) => [meal.id, Number(form.elements[`price_${meal.id}`].value)])),
    });
    applyTheme();
    toast("Settings saved.");
    render();
  });

  const importInput = el("input", { type: "file", accept: "application/json,.json", hidden: true });
  importInput.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      toast(parsed.error);
      return;
    }
    const ok = await confirmDialog({
      title: "Import backup?",
      message: "This replaces the records currently saved in this browser.",
      confirmLabel: "Import",
    });
    if (!ok) return;
    store.replaceState(parsed.state);
    applyTheme();
    toast(parsed.dropped ? `Backup imported. ${parsed.dropped} invalid entries were skipped.` : "Backup imported.");
    render();
  });

  return [
    form,
    el("section", { class: "card" }, [
      el("h2", { text: "Backup and restore" }),
      el("p", { class: "hint", text: "Records stay in this browser. Export a file if you want a copy outside the app." }),
      el("div", { class: "form-actions" }, [
        el("button", {
          class: "btn",
          type: "button",
          text: "Export backup",
          onClick: () => exportBackup(),
        }),
        el("button", {
          class: "btn ghost",
          type: "button",
          text: "Import backup",
          onClick: () => importInput.click(),
        }),
        importInput,
      ]),
    ]),
    el("section", { class: "card" }, [
      el("h2", { text: "Reset application data" }),
      el("p", { class: "hint", text: "This clears saved tiffins and settings in this browser." }),
      el("button", {
        class: "btn danger",
        type: "button",
        text: "Reset all data",
        onClick: async () => {
          const ok = await confirmDialog({
            title: "Reset Tiffin Counter?",
            message: "All saved records and settings in this browser will be cleared.",
            confirmLabel: "Reset",
            danger: true,
            requiredText: "RESET",
          });
          if (!ok) return;
          store.reset();
          applyTheme();
          toast("Application data reset.");
          go("dashboard");
        },
      }),
    ]),
  ];
}

function render() {
  applyTheme();
  renderNav();
  renderBanners();
  const { page, extra } = route();
  if (page === "add" && isIsoDate(extra)) ui.addDate = extra;
  if (page !== "add") {
    ui.saving = false;
  }
  const meta = PAGES.find((item) => item.id === page);
  pageTitle.textContent = page === "add" && ui.editingId ? "Edit Tiffin" : meta.label;
  pageEyebrow.textContent = meta.eyebrow;

  const screens = {
    dashboard: renderDashboard,
    add: renderAdd,
    history: renderHistory,
    calendar: renderCalendar,
    expenses: renderExpenses,
    reports: renderReports,
    settings: renderSettings,
  };
  view.replaceChildren(...screens[page]().filter(Boolean));

  if (page === "history" && ui.historySearchFocused) {
    const search = view.querySelector('input[type="search"]');
    if (search) {
      search.focus();
      const end = search.value.length;
      search.setSelectionRange(end, end);
    }
    ui.historySearchFocused = false;
  }
}

document.getElementById("quickAddButton").addEventListener("click", () => {
  ui.editingId = "";
  ui.addDate = todayISO();
  go("add");
});

window.addEventListener("hashchange", render);

if (!location.hash) location.hash = "#/dashboard";
else render();
