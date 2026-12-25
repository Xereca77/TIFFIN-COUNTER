# Tiffin Counter

Personal tiffin and meal manager. Track breakfast, lunch, dinner, and snacks, then review history, calendar, expenses, and reports.

Live app: https://xereca77.github.io/TIFFIN-COUNTER/

## Features

- Dashboard totals and charts from saved records
- Add, edit, and delete meal entries with quantity, price, notes, and paid status
- Searchable history with daily, weekly, and monthly grouping
- Monthly calendar with per-day totals
- Configurable meal prices, monthly budget, and unpaid tracking
- CSV reports plus JSON backup and restore
- Existing afternoon/night records are converted to lunch and dinner

## Run locally

This is a static site. Serve the folder over HTTP so JavaScript modules can load:

```bash
python -m http.server 8765
```

Then open http://localhost:8765

## Tests

```bash
node --test
```

Records are stored in the browser under `tiffinRecords`. There is no backend.
