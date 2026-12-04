# Gold Diggers FX

A browser tool for watching forex, gold and US index charts, with a rule-based "AI" that explains what the chart is doing.
It is a plain website: no build step, no framework. Edit a file on GitHub, Vercel redeploys, refresh the page.

> Educational use only. Not financial advice.

## What each file does

| File | What it is | When you would edit it |
|---|---|---|
| `index.html` | The page layout: header, panels, buttons | Change wording, add or move a button |
| `styles.css` | All colours and spacing | Change the look. Colours are the `--bg`, `--panel`, `--ink` lines (light theme: the `html.light` lines) |
| `tailwind.css` | Generated utility styles | Do not edit by hand (see below) |
| `dashboard.html` | The trader dashboard page (layout) | Change headings, add a figure tile |
| `dashboard/dashboard.css` | Dashboard colours and layout (light and dark) | Change the look. Colours are at the top |
| `dashboard/dashboard.js` | Reads the Excel file, applies filters, draws everything | Add a chart or a column |
| `data/trades.xlsx` | The data the dashboard shows (demo: 10 traders) | Replace with your own, same column names |
| `tools/make-demo-data.py` | Makes the demo Excel file again | Only to make new demo data |
| `login.html` | Sign in / sign up page | Change login wording |
| `auth-config.js` | Your Supabase address and public key | Only if the Supabase project changes |
| `img/` | Logo and tab icon | Replace the pictures (keep the names) |
| `js/01-settings-and-data.js` | **Markets, timeframes, tools, indicator maths** | **Add a market: add a line to `PAIRS`** |
| `js/02-charts.js` | Draws the chart | Chart look |
| `js/03-live-data.js` | Gets prices (Binance, Kraken, Alpha Vantage, indices) | Change price sources |
| `js/04-ai-coach.js` | Support/resistance and the "Next move" coach | Coach wording and rules |
| `js/05-realtime-stream.js` | Live price streaming | Rarely |
| `js/06-drawing-tools.js` | Lines, boxes, Fibonacci | Rarely |
| `js/07-analysis-plan-alerts.js` | Market analysis, trade plan, alerts | Plan and alert behaviour |
| `js/08-indicators-render.js` | Indicators and the main paint function | Indicator settings |
| `js/09-controls.js` | Buttons, menus, theme, start-up | Menu behaviour |
| `js/10-ask-ai.js` | Ask AI desk and reports | Report wording and scoring |
| `js/11-desk-tools.js` | Tools desk: backtest, journal, alerts, risk tool, news, sync, badge | Those features |
| `api/quote.js`, `api/news.js` | Small server functions (index prices, news calendar) | Rarely |
| `supabase-setup.sql` | Database setup, run in Supabase SQL Editor | Only when the database changes |
| `tests/` | Automatic checks (not part of the live site) | See "Checking your changes" |

The `js/` files load in number order and share names, so a file can use things defined in a lower-numbered file.

## Common edits

- **Change a colour:** `styles.css`, the `:root{--...}` lines (dark) or `html.light{--...}` (light).
- **Add a market:** `js/01-settings-and-data.js`, copy an existing line in `PAIRS` and change the name and numbers. A new market also needs a price source in `js/03-live-data.js`.
- **Change the disclaimer:** search `deskDisclaimer` in `js/11-desk-tools.js`.
- **Change text on screen:** search for the words in `index.html`.

## About `tailwind.css`

The page uses Tailwind utility classes (`flex`, `p-4`, ...). `tailwind.css` is a small file generated from the classes found in `index.html` and `js/*.js`.
If you add a *new* Tailwind class somewhere and it has no effect, the CSS needs regenerating. Ask Claude to "rebuild tailwind.css", or run
`npx tailwindcss -i in.css -o tailwind.css --minify` with a config pointing at `index.html` and `js/*.js`.
Changes to `styles.css` never need this.

## Setting up the services

1. **Vercel**: connected to this GitHub repo, branch `main`. Every push redeploys.
2. **Supabase** (logins and cloud sync): run `supabase-setup.sql` once in SQL Editor. Authentication settings: custom SMTP, Confirm email on, site URL set to your Vercel address.
3. **Make yourself admin** (optional, shows sign-up stats in Desk, Account): run the last comment line in `supabase-setup.sql` with your username.
4. **Live data**: works without keys (Binance, Kraken, an indicative index feed). A broker feed (MetaApi) is the planned upgrade.

## Checking your changes

`tests/` holds automatic checks that open the app in a hidden browser with fake prices and confirm the important things still work
(page loads, timeframes visible, badge, tab title, chart jumps on market change, Ask AI report, backtest, journal, risk tool, login rules).

```
cd tests
npm install
npx playwright install chromium
npm test
```
Every line says PASS or FAIL. You do not need to run these to use or deploy the site.

## Good to know

- Your login lasts only while the tab is open. "Remember my login" on the sign-in page is optional.
- Prices in the app can differ from your broker's. The badge next to the price says LIVE, DELAYED or SIMULATED.
- Cloud sync keeps drawings, alerts, journal, signal history, trade plan and theme on your account.

## The trader dashboard
Open `/dashboard.html` (also linked from the Tools desk, Account tab).
- **Your data:** replace `data/trades.xlsx` and push, or press **Upload Excel** on the page (nothing is sent anywhere).
- **Columns** on the `Trades` sheet: Trader, Instrument, Side, Timeframe, Lots, EntryTime, EntryPrice, ExitTime, ExitPrice, Profit. Leave exit and profit empty for open trades. Names like Symbol, Pair or PnL also work.
- **Optional `Traders` sheet:** Trader, LastLogin, Status (Online or Offline) feeds the "Traders online" figure.
- **Public warning:** the page and the Excel file are public to anyone with the link. Use demo or anonymised data until sign-in protection is added.
