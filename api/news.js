// High-impact economic calendar, proxied and cached (free public feed, no key).
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  const urls = ['https://nfs.faireconomy.media/ff_calendar_thisweek.json', 'https://nfs.faireconomy.media/ff_calendar_nextweek.json'];
  const out = [];
  let ok = 0;
  for (const u of urls) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(u, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 GoldDiggersFX' } });
      clearTimeout(t);
      if (!r.ok) continue;
      const j = await r.json(); ok++;
      for (const e of j) if (/high/i.test(e.impact || '')) out.push({ title: String(e.title || '').slice(0, 80), country: String(e.country || '').slice(0, 3), date: e.date, impact: 'High', forecast: String(e.forecast || ''), previous: String(e.previous || '') });
    } catch (e) { /* try the next feed */ }
  }
  if (!ok) { res.status(502).json({ error: 'calendar unavailable', events: [] }); return; }
  res.status(200).json({ events: out });
};
