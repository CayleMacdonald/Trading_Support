# Changelog

## Trader dashboard
- New `dashboard.html`: net profit, entries, exits, open trades, win rate, profit factor, online traders, best and worst trade, instruments, timeframes, hours, weekdays, leaderboard and trade log with CSV export.
- Loads `data/trades.xlsx` (demo data, 10 traders) or any Excel/CSV file you upload. Light and dark themes, Table view for every chart.
- Linked from the Tools desk, Account tab. Tests extended to 27 checks.

## Structure update
- Logos moved from the page into `img/` (pages load faster, easier to replace).
- Styles moved to `styles.css`; the one big script split into 11 labelled files in `js/`. No behaviour change.
- Added `tests/` (automatic checks), `README.md`, database limits (`supabase-setup.sql` v3), and caps on journal and alert counts.

## Login and tab
- Sign in every visit; session ends when the tab closes. "Remember my login" is opt-in.
- Browser tab shows the live price.

## Charts
- Switching market or timeframe always jumps to the chart and re-scales.
- LIVE / DELAYED / SIMULATED badge.

## Tools desk
- Backtest, signal history, journal, alerts, risk tool, news warning, account and cloud sync.
- Ask AI shows a confidence score with reasons, a disclaimer on every report, and Print / save PDF.

## Look
- Soft redesign with floating cards; softer, higher-contrast light theme.
- Header Ask AI chip and the keyboard-shortcuts panel removed (Ask AI is in the side rail).
