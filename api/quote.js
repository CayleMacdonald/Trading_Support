// Vercel serverless function: index futures quotes for US30 (Dow) and NAS100 (Nasdaq 100).
// No API key. Source: a public futures quote endpoint. Prices are indicative and may lag; not for order execution.
const SYM = { US30: 'YM=F', NAS100: 'NQ=F' };
const IV = new Set(['1m', '5m', '15m', '30m', '60m', '1d', '1wk', '1mo']);
const RG = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', '10y']);

async function chart(sym, iv, rg) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
  try {
    const r = await fetch(
      'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?interval=' + iv + '&range=' + rg + '&includePrePost=true',
      { signal: c.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; GoldDiggersFX)', accept: 'application/json' } }
    );
    if (!r.ok) throw new Error('upstream HTTP ' + r.status);
    const j = await r.json(), x = j && j.chart && j.chart.result && j.chart.result[0];
    if (!x) throw new Error('no data');
    return x;
  } finally { clearTimeout(t); }
}
const bars = (x) => {
  const q = x.indicators.quote[0], ts = x.timestamp || [], out = [];
  for (let i = 0; i < ts.length; i++) {
    const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
    if (o == null || h == null || l == null || c == null) continue;
    out.push({ time: ts[i], open: o, high: h, low: l, close: c });
  }
  return out;
};

module.exports = async (req, res) => {
  try {
    const q = req.query || {};
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (q.q) { // tab quotes: last price and change vs previous daily close
      const out = {};
      await Promise.all(Object.keys(SYM).map(async (k) => {
        try {
          const x = await chart(SYM[k], '1d', '5d'), b = bars(x), p = x.meta.regularMarketPrice, prev = b.length > 1 ? b[b.length - 2].close : x.meta.chartPreviousClose;
          if (p > 0 && prev > 0) out[k] = { p, chg: p - prev, pct: (p / prev - 1) * 100, t: x.meta.regularMarketTime };
        } catch (e) { /* skip this index */ }
      }));
      res.setHeader('Cache-Control', 'public, s-maxage=2, stale-while-revalidate=10');
      return res.status(200).json(out);
    }
    const sym = SYM[String(q.s || '').toUpperCase()];
    if (!sym) return res.status(400).json({ error: 'unknown symbol' });
    if (q.live) { // lightweight price poll
      const x = await chart(sym, '1m', '1d');
      res.setHeader('Cache-Control', 'public, s-maxage=1, stale-while-revalidate=3');
      return res.status(200).json({ p: x.meta.regularMarketPrice, t: x.meta.regularMarketTime });
    }
    const iv = String(q.i || '5m'), rg = String(q.r || '5d');
    if (!IV.has(iv) || !RG.has(rg)) return res.status(400).json({ error: 'bad interval or range' });
    const x = await chart(sym, iv, rg);
    res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
    return res.status(200).json({ bars: bars(x), p: x.meta.regularMarketPrice, t: x.meta.regularMarketTime });
  } catch (e) {
    return res.status(502).json({ error: String(e && e.message || e) });
  }
};
