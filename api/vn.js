/* khoind vn proxy — phimapi.com v1 API passthrough (serverless, no state) */
const UPSTREAM = 'https://phimapi.com/v1/api/';

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=900');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const url = new URL(req.url, 'https://placeholder.local');
  // đường dẫn dạng /v1/api/<rest>: query chứa _path=<rest> do rewrite gắn vào
  const rest = url.searchParams.get('_path') || '';
  const out = new URL(UPSTREAM + rest);

  for (const [k, v] of url.searchParams) {
    if (k !== '_path' && k !== 'src') out.searchParams.set(k, v);
  }

  try {
    const r = await fetch(out.toString(), {
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (khoind)' },
      cache: 'no-store'
    });
    if (!r.ok) return res.status(502).json({ status: false, msg: 'upstream ' + r.status });
    const body = await r.text();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).send(body);
  } catch (e) {
    return res.status(502).json({ status: false, msg: 'upstream error' });
  }
};
