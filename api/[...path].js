/* khoind proxy — MacCMS vod passthrough (serverless, no state) */
const SOURCES = {
  api:  'https://api.wujinapi.com/api.php/provide/vod/',
  api2: 'https://360zy.com/api.php/provide/vod/',
  api3: 'https://ikunzyapi.com/api.php/provide/vod/'
};

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=600');
  if (req.method === 'OPTIONS') return res.status(204).end();

  // path after rewrite: /api/?x=y keeps source in ?src= or falls back to api
  const url = new URL(req.url, 'https://placeholder.local');
  const srcKey = url.searchParams.get('src') || req.headers['x-api-src'] || guessSource(req.url);
  const upstream = SOURCES[srcKey] || SOURCES.api;

  const out = new URL(upstream);
  for (const [k, v] of url.searchParams) {
    if (k !== 'src') out.searchParams.set(k, v);
  }

  try {
    const r = await fetch(out.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (khoind)' },
      cache: 'no-store'
    });
    if (!r.ok) return res.status(502).json({ code: 0, msg: 'upstream ' + r.status });
    const body = await r.text();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).send(body);
  } catch (e) {
    return res.status(502).json({ code: 0, msg: 'upstream error' });
  }
}

function guessSource(u) {
  if (u.includes('/api2/')) return 'api2';
  if (u.includes('/api3/')) return 'api3';
  return 'api';
}
