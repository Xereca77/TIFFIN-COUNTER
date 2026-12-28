/**
 * Browser persistence. The original app stored a date map in `tiffinRecords`.
 * That key is still used so existing records are found and migrated in place.
 */

import {
  CORRUPT_BACKUP_KEY,
  LEGACY_BACKUP_KEY,
  PREVIOUS_BACKUP_KEY,
  STORAGE_KEY,
  createId,
  emptyState,
  normalizeState,
  roundMoney,
  sanitizeSettings,
  todayISO,
  validateEntry,
} from "./logic.js?v=10";

export function loadFromStorage(storage) {
  let rawText = null;
  try {
    rawText = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: emptyState(), warning: "unavailable", memoryOnly: true, migrated: false, dropped: 0 };
  }
  if (!rawText) {
    return { state: emptyState(), warning: null, memoryOnly: false, migrated: false, dropped: 0 };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    stashCorrupt(storage, rawText);
    return { state: emptyState(), warning: "corrupt", memoryOnly: false, migrated: false, dropped: 0 };
  }

  const normalized = normalizeState(parsed);
  if (!normalized || normalized.error) {
    stashCorrupt(storage, rawText);
    return { state: emptyState(), warning: "corrupt", memoryOnly: false, migrated: false, dropped: 0 };
  }

  if (normalized.migrated) {
    try {
      if (!storage.getItem(LEGACY_BACKUP_KEY)) storage.setItem(LEGACY_BACKUP_KEY, rawText);
    } catch {
      /* Backup is best-effort. The converted records are still kept in memory. */
    }
  }

  return {
    state: normalized.state,
    warning: normalized.dropped ? "dropped" : null,
    memoryOnly: false,
    migrated: normalized.migrated,
    dropped: normalized.dropped,
  };
}

function stashCorrupt(storage, rawText) {
  try {
    storage.setItem(CORRUPT_BACKUP_KEY, rawText);
  } catch {
    /* Ignore a second storage failure. */
  }
}

export function createStore(storage = globalThis.localStorage, now = () => new Date()) {
  const loaded = loadFromStorage(storage);
  let state = loaded.state;
  const meta = {
    memoryOnly: loaded.memoryOnly,
    warning: loaded.warning,
    migrated: loaded.migrated,
    dropped: loaded.dropped,
  };
  const listeners = new Set();

  function persist() {
    if (meta.memoryOnly && meta.warning === "unavailable") return false;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      meta.memoryOnly = true;
      meta.warning = meta.warning || "quota";
      return false;
    }
  }

  function commit(next) {
    state = next;
    persist();
    listeners.forEach((listener) => listener(state));
  }

  if ((loaded.migrated || loaded.dropped) && !meta.memoryOnly) persist();

  function saveEntry(input, id) {
    const errors = validateEntry(input, todayISO(now()));
    if (Object.keys(errors).length) return { ok: false, errors };
    const current = id ? state.entries.find((entry) => entry.id === id) : null;
    if (id && !current) return { ok: false, errors: { form: "That entry no longer exists." } };
    const entry = {
      id: id || createId(),
      date: input.date,
      mealType: input.mealType,
      quantity: Number(input.quantity),
      price: roundMoney(input.price),
      notes: String(input.notes || "").trim(),
      paid: Boolean(input.paid),
      createdAt: current?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      legacy: id ? Boolean(current.legacy) : false,
    };
    const entries = id
      ? state.entries.map((item) => (item.id === id ? entry : item))
      : [...state.entries, entry];
    commit({ ...state, entries });
    return { ok: true, entry };
  }

  return {
    getState: () => state,
    getMeta: () => ({ ...meta }),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    addEntry(input) {
      return saveEntry(input);
    },
    updateEntry(id, input) {
      return saveEntry(input, id);
    },
    deleteEntry(id) {
      commit({ ...state, entries: state.entries.filter((entry) => entry.id !== id) });
    },
    updateSettings(patch) {
      commit({
        ...state,
        settings: sanitizeSettings({
          ...state.settings,
          ...patch,
          prices: { ...state.settings.prices, ...(patch.prices || {}) },
        }),
      });
    },
    replaceState(next) {
      try {
        storage.setItem(PREVIOUS_BACKUP_KEY, JSON.stringify(state));
      } catch {
        /* A downloaded file is the user's other copy. */
      }
      commit(next);
    },
    reset() {
      try {
        storage.setItem(PREVIOUS_BACKUP_KEY, JSON.stringify(state));
      } catch {
        /* Ignore. */
      }
      commit(emptyState());
    },
  };
}
