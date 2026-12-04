"""Builds data/trades.xlsx: DEMO data for 10 made-up traders.
Run:  python3 tools/make-demo-data.py      (needs: pip install openpyxl)
To use your own data, replace data/trades.xlsx with a file that has the same sheet and column names (see the README sheet inside it)."""
import random, datetime as dt
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
random.seed(7)
END = dt.datetime(2026, 12, 3, 8, 0)           # "now" for the demo
START = END - dt.timedelta(days=120)
INS = {  # base price, decimals, pip size, USD per pip per lot, typical stop in pips (H1)
 'EUR/USD': (1.0862, 5, 0.0001, 10.0, 12), 'GBP/USD': (1.2946, 5, 0.0001, 10.0, 15),
 'USD/JPY': (149.35, 3, 0.01, 6.7, 15),   'XAU/USD': (2650.0, 2, 0.1, 10.0, 80),
 'US30': (43500.0, 1, 1.0, 1.0, 60),       'NAS100': (20500.0, 1, 1.0, 1.0, 70)}
TFM = {'M1': .3, 'M5': .5, 'M15': .8, 'M30': 1, 'H1': 1.5, 'H4': 2.5, 'D1': 5, 'W1': 10, 'MN1': 20}
DUR = {'M1': (3, 20), 'M5': (10, 90), 'M15': (30, 240), 'M30': (60, 480), 'H1': (120, 1440),
       'H4': (480, 5760), 'D1': (2880, 14400), 'W1': (10080, 30240), 'MN1': (43200, 64800)}  # minutes
# name, win rate, avg win R, lots, instrument weights, timeframe weights, hours (SAST), trades, country, last login hours ago
T = [
 ('Thabo M.',  .58, 1.7, [.05,.1,.2], dict(zip(INS, [5,1,1,9,2,1])), {'M5':3,'M15':5,'H1':4,'H4':1},         (9,17),  190, 'South Africa', 1),
 ('Lerato K.', .52, 1.4, [.1,.2],     dict(zip(INS, [8,4,2,2,1,1])), {'M15':2,'H1':6,'H4':4,'D1':1},         (9,16),  150, 'South Africa', 3),
 ('Sipho N.',  .44, 1.9, [.1,.3,.5],  dict(zip(INS, [2,1,1,3,8,6])), {'M1':4,'M5':6,'M15':2},                (15,22), 210, 'South Africa', 26),
 ('Aisha P.',  .61, 1.5, [.05,.1],    dict(zip(INS, [6,5,3,1,1,1])), {'H1':3,'H4':6,'D1':3,'W1':1},          (8,15),  110, 'Botswana',     2),
 ('Johan V.',  .49, 2.1, [.2,.5,1],   dict(zip(INS, [1,1,1,2,9,7])), {'M5':2,'M15':4,'M30':4,'H1':3},       (15,21), 170, 'South Africa', 50),
 ('Nomsa D.',  .55, 1.6, [.05,.1,.15],dict(zip(INS, [4,2,6,5,1,1])), {'M15':4,'M30':3,'H1':5},               (3,10),  130, 'Namibia',      5),
 ('Pieter L.', .40, 1.3, [.3,.5,1],   dict(zip(INS, [3,3,2,8,2,1])), {'M1':5,'M5':5,'M15':1},                (10,23), 240, 'South Africa', 74),
 ('Zanele S.', .63, 1.8, [.05,.1],    dict(zip(INS, [2,1,1,10,1,1])),{'H1':2,'H4':5,'D1':4,'W1':2,'MN1':1},  (9,14),   90, 'South Africa', 0.5),
 ('Kabelo R.', .50, 1.6, [.1,.2,.3],  dict(zip(INS, [4,4,4,4,4,4])), {'M5':1,'M15':3,'M30':2,'H1':4,'H4':2}, (8,22),  160, 'Zimbabwe',     8),
 ('Megan C.',  .57, 1.5, [.1,.2],     dict(zip(INS, [7,6,2,1,2,2])), {'M15':3,'H1':5,'H4':3},               (9,17),  140, 'South Africa', 4),
]
def pick(w): return random.choices(list(w), weights=list(w.values()))[0]
rows = []
for name, wr, avgw, lots, iw, tw, (h0, h1), n, _, _ in T:
    for _ in range(n):
        day = START + dt.timedelta(days=random.random() * 120)
        while day.weekday() > 4: day -= dt.timedelta(days=1)
        ent = day.replace(hour=random.randint(h0, h1 - 1), minute=random.randint(0, 59), second=random.randint(0, 59), microsecond=0)
        if ent > END - dt.timedelta(hours=1): ent -= dt.timedelta(days=random.randint(1, 3))
        ins, tf, side = pick(iw), pick(tw), random.choice(['Buy', 'Sell'])
        base, dec, pip, pv, stop = INS[ins]
        entry = round(base * (1 + random.uniform(-.03, .03)), dec)
        risk = stop * TFM[tf] * random.uniform(.7, 1.4)
        win = random.random() < wr
        pips = risk * random.uniform(max(.8, avgw - .7), avgw + .9) if win else -risk * random.uniform(.8, 1.05)
        lot = random.choice(lots)
        d = 1 if side == 'Buy' else -1
        exit_t = ent + dt.timedelta(minutes=random.uniform(*DUR[tf]))
        if exit_t > END:                                   # still open
            rows.append([name, ins, side, tf, lot, ent, entry, None, None, None]); continue
        rows.append([name, ins, side, tf, lot, ent, entry, exit_t, round(entry + d * pips * pip, dec), round(pips * pv * lot, 2)])
rows.sort(key=lambda r: r[5])
wb = Workbook(); ws = wb.active; ws.title = 'Trades'
head = ['TradeID', 'Trader', 'Instrument', 'Side', 'Timeframe', 'Lots', 'EntryTime', 'EntryPrice', 'ExitTime', 'ExitPrice', 'Profit']
ws.append(head)
for i, r in enumerate(rows, 1): ws.append(['T-%04d' % i] + r)
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='946508'); c.alignment = Alignment(horizontal='center')
for col, w in zip('ABCDEFGHIJK', [10, 14, 11, 7, 10, 7, 20, 12, 20, 12, 11]): ws.column_dimensions[col].width = w
for r in ws.iter_rows(min_row=2):
    r[6].number_format = r[8].number_format = 'yyyy-mm-dd hh:mm'; r[10].number_format = '#,##0.00'
ws.freeze_panes = 'A2'
w2 = wb.create_sheet('Traders'); w2.append(['Trader', 'LastLogin', 'Status', 'Country'])
for name, *_, country, ago in T:
    last = END - dt.timedelta(hours=ago); w2.append([name, last, 'Online' if ago <= 2 else 'Offline', country])
for c in w2[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='946508')
for col, w in zip('ABCD', [14, 20, 10, 14]): w2.column_dimensions[col].width = w
for r in w2.iter_rows(min_row=2): r[1].number_format = 'yyyy-mm-dd hh:mm'
w3 = wb.create_sheet('README')
for line in [
 ['Gold Diggers FX trader dashboard: data file (DEMO DATA, 10 made-up traders)'], [],
 ['Sheet "Trades" (required): one row per trade. Leave ExitTime / ExitPrice / Profit empty for trades that are still open.'],
 ['  Trader      name of the trader (text)'], ['  Instrument  e.g. EUR/USD, XAU/USD, US30 (any text works)'], ['  Side        Buy or Sell'],
 ['  Timeframe   M1 M5 M15 M30 H1 H4 D1 W1 MN1 (any text works)'], ['  Lots        trade size'], ['  EntryTime   date and time the trade was opened'],
 ['  EntryPrice / ExitPrice / ExitTime / Profit   Profit is in USD, negative for a loss'], [],
 ['Sheet "Traders" (optional): Trader, LastLogin, Status (Online / Offline), Country. Used for the "logged in" column.'], [],
 ['To use your own data: replace this file (data/trades.xlsx) in GitHub, or use the Upload Excel button on the dashboard.']]: w3.append(line)
w3.column_dimensions['A'].width = 110; w3['A1'].font = Font(bold=True, size=13)
wb.save('data/trades.xlsx')
print(len(rows), 'trades,', sum(1 for r in rows if r[7] is None), 'open')
