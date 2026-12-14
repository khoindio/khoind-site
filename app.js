/* ============================================================
   khoind — phim online
   ============================================================ */
'use strict';

const CFG = {
  pageSize: 24,
  rowSize: 18,
  kinds: {
    main:  { bases: ['/api', '/api2'], label: 'Phim' },
    adult: { bases: ['/api3'],          label: '18+' },
    vn:    { bases: ['/api4'],          label: 'Việt' }
  },
  // nguồn 18+ có vài mục không phù hợp -> ẩn khỏi danh mục
  hideAdultCats: ['14'],
  years: [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018]
};

/* ── tiện ích ───────────────────────────── */
const $  = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const esc = t => String(t ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => (Number(n) || 0).toLocaleString('vi-VN');

const DB = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
};
const K = {
  users: 'khoind.users',
  user:  'khoind.user',
  fav:   'khoind.favs',
  hist:  'khoind.hist',
  cm:    'khoind.comments',
  adult: 'khoind.adult'
};

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}

/* ── gọi nguồn dữ liệu (tự chuyển tuyến khi nguồn chính lỗi) ── */
const LINE = { main: 0, adult: 0, vn: 0 };
const DEAD = { main: new Set(), adult: new Set(), vn: new Set() };

async function api(kind, params) {
  const cfg = CFG.kinds[kind] || CFG.kinds.main;
  const order = [];
  for (let i = 0; i < cfg.bases.length; i++) {
    const idx = (LINE[kind] + i) % cfg.bases.length;
    if (!DEAD[kind].has(idx)) order.push(idx);
  }
  if (!order.length) { DEAD[kind].clear(); order.push(LINE[kind]); }

  let err = null;
  for (const idx of order) {
    try {
      const u = new URL(cfg.bases[idx], location.origin);
      Object.entries(params).forEach(([k, v]) => {
        if (v !== null && v !== undefined && v !== '') u.searchParams.set(k, v);
      });
      const r = await fetch(u.toString(), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      if (!d || (d.code !== 1 && !d.list && !d.class && d.status !== true && d.status !== 'success')) throw new Error('payload');
      LINE[kind] = idx;
      return d;
    } catch (e) {
      err = e;
      DEAD[kind].add(idx);
    }
  }
  throw err || new Error('no source');
}

/* ── dịch nhãn nguồn sang tiếng Việt ────── */
const VN_CAT = {
  '电影': 'Phim lẻ', '连续剧': 'Phim bộ', '电视剧': 'Phim bộ', '综艺': 'Gameshow', '动漫': 'Hoạt hình',
  '资讯': 'Tin tức', '伦理片': 'Phim 18+', '动作片': 'Hành động', '喜剧片': 'Hài', '爱情片': 'Tình cảm',
  '科幻片': 'Viễn tưởng', '恐怖片': 'Kinh dị', '剧情片': 'Chính kịch', '战争片': 'Chiến tranh',
  '惊悚片': 'Giật gân', '家庭片': 'Gia đình', '古装片': 'Cổ trang', '历史片': 'Lịch sử',
  '悬疑片': 'Bí ẩn', '犯罪片': 'Tội phạm', '灾难片': 'Thảm họa', '记录片': 'Tài liệu',
  '纪录片': 'Tài liệu', '短片': 'Phim ngắn', '动画片': 'Hoạt hình', '国产剧': 'Phim Trung Quốc',
  '香港剧': 'Phim Hồng Kông', '韩国剧': 'Phim Hàn Quốc', '欧美剧': 'Phim Âu Mỹ', '台湾剧': 'Phim Đài Loan',
  '日本剧': 'Phim Nhật Bản', '海外剧': 'Phim nước ngoài', '泰国剧': 'Phim Thái Lan', '爽文短剧': 'Phim ngắn',
  '国产动漫': 'Anime Trung Quốc', '欧美动漫': 'Anime Âu Mỹ', '日本动漫': 'Anime Nhật Bản', '里番动漫': 'Anime 18+',
  '电影片': 'Phim lẻ', '连续剧片': 'Phim bộ', '综艺片': 'Gameshow', '动漫片': 'Hoạt hình',
  '亚洲情色': 'Châu Á', '国产主播': 'Live Trung Quốc', '国产自拍': 'Tự quay', '无码专区': 'Không che',
  '欧美性爱': 'Âu Mỹ', '熟女人妻': 'Vợ người khác', '强奸乱伦': 'Loạn luân', '巨乳美乳': 'Ngực khủng',
  '中文字幕': 'Có phụ đề', '制服诱惑': 'Đồng phục', '女同性恋': 'Lesbian', '卡通动画': 'Hoạt hình',
  '视频伦理': 'Phim 18+', '重口色情': 'Nặng đô', '人兽性交': 'Thú tính', '福利姬': 'Gái xinh'
};
const VN_AREA = {
  '中国大陆': 'Trung Quốc', '大陆': 'Trung Quốc', '中国': 'Trung Quốc', '香港': 'Hồng Kông',
  '台湾': 'Đài Loan', '韩国': 'Hàn Quốc', '日本': 'Nhật Bản', '美国': 'Mỹ', '泰国': 'Thái Lan',
  '英国': 'Anh', '法国': 'Pháp', '德国': 'Đức', '印度': 'Ấn Độ', '欧美': 'Âu Mỹ', '其它': 'Khác',
  '其他': 'Khác', '越南': 'Việt Nam', '俄罗斯': 'Nga', '西班牙': 'Tây Ban Nha', '意大利': 'Ý'
};
const vnCat = n => VN_CAT[n] || n || '';
const vnArea = n => VN_AREA[n] || n || '';
function vnRem(r) {
  if (!r) return '';
  let t = String(r).trim();
  t = t.replace(/更新至第?(\d+)集/g, 'Tập $1')
       .replace(/更新至第?(\d+)期/g, 'Tập $1')
       .replace(/更新到第?(\d+)集/g, 'Tập $1')
       .replace(/全(\d+)集/g, 'Trọn bộ $1 tập')
       .replace(/全(\d+)期/g, 'Trọn bộ $1 tập')
       .replace(/^第(\d+)集$/, 'Tập $1')
       .replace(/已完结|已完結/g, 'Hoàn thành')
       .replace(/正片/g, 'Bản chính')
       .replace(/更新中/g, 'Đang cập nhật');
  return t;
}

/* ── chuẩn hoá dữ liệu phim ─────────────── */
const fixPic = u => {
  if (!u) return '';
  u = String(u).trim();
  if (u.startsWith('//')) return 'https:' + u;
  return u.replace(/^http:\/\//i, 'https://');
};

function norm(v, kind) {
  return {
    id: String(v.vod_id ?? ''),
    kind,
    name: (v.vod_name || '').trim() || 'Không tên',
    pic: fixPic(v.vod_pic),
    cat: vnCat(v.type_name || v.vod_class || ''),
    year: String(v.vod_year || '').slice(0, 4) || String(v.vod_time || '').slice(0, 4),
    area: vnArea(v.vod_area || ''),
    rem: vnRem(v.vod_remarks || ''),
    score: parseFloat(v.vod_score) || 0,
    actor: v.vod_actor || '',
    director: v.vod_director || '',
    time: v.vod_time || ''
  };
}

/* ── danh mục ───────────────────────────── */
const CATS = { main: null, adult: null };

/* ── nguồn Việt Nam (phimapi, API khác cấu trúc) ── */
const VN_CDN = 'https://phimimg.com';
const fixVnPic = u => {
  if (!u) return '';
  u = String(u).trim();
  if (u.startsWith('//')) return 'https:' + u;
  if (!/^https?:/i.test(u)) return VN_CDN + '/' + u.replace(/^\//, '');
  return u.replace(/^http:\/\//i, 'https://');
};
const vnEps = it => {
  const out = [];
  (it.episodes || []).forEach(srv => {
    const eps = (srv.server_data || []).map(e => {
      const url = e.link_m3u8 || e.link_embed || '';
      return url ? { name: (e.name || '').trim() || 'Tập', url } : null;
    }).filter(Boolean);
    if (eps.length) out.push({ server: srv.server_name || 'Vietsub', eps });
  });
  return out;
};

async function vnApi(path, params = {}) {
  const u = new URL('/api4/' + path.replace(/^\//, ''), location.origin);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') u.searchParams.set(k, v);
  });
  const r = await fetch(u.toString(), { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  if (!d || (d.status !== true && d.status !== 'success') || !d.data) throw new Error('payload');
  return d.data;
}

function normVn(it) {
  return {
    id: it.slug || it._id || '',
    kind: 'vn',
    name: (it.name || '').trim() || 'Không tên',
    pic: fixVnPic(it.poster_url || it.thumb_url),
    cat: Array.isArray(it.category) ? it.category.map(c => c.name).join(', ') : '',
    year: String(it.year || ''),
    area: Array.isArray(it.country) ? it.country.map(c => c.name).join(', ') : '',
    rem: it.episode_current || '',
    score: (it.tmdb && it.tmdb.vote_average) || (it.imdb && it.imdb.vote_average) || 0,
    actor: Array.isArray(it.actor) ? it.actor.join(', ') : '',
    director: Array.isArray(it.director) ? it.director.join(', ') : '',
    time: (it.modified && it.modified.time) || '',
    type: it.type || 'single'
  };
}

const VN_ROWS = [
  { path: 'danh-sach/phim-moi-cap-nhat', title: 'Việt · Mới cập nhật', href: '#/danh-sach-vn?slug=phim-moi-cap-nhat&title=M%E1%BB%9Bi%20c%E1%BA%ADp%20nh%E1%BA%ADt' },
  { path: 'danh-sach/phim-le',           title: 'Việt · Phim lẻ',      href: '#/danh-sach-vn?slug=phim-le&title=Phim%20l%E1%BA%BB' },
  { path: 'danh-sach/phim-bo',           title: 'Việt · Phim bộ',      href: '#/danh-sach-vn?slug=phim-bo&title=Phim%20b%E1%BB%99' },
  { path: 'danh-sach/tv-shows',          title: 'Việt · TV Shows',     href: '#/danh-sach-vn?slug=tv-shows&title=TV%20Shows' },
  { path: 'danh-sach/hoat-hinh',         title: 'Việt · Hoạt hình',    href: '#/danh-sach-vn?slug=hoat-hinh&title=Ho%E1%BA%A1t%20h%C3%ACnh' }
];

async function vnRow(path, limit = CFG.rowSize) {
  const d = await vnApi(path, { page: 1, limit });
  return (d.items || []).map(normVn).filter(x => x.pic);
}

async function loadCats(kind) {
  if (CATS[kind]) return CATS[kind];
  try {
    const d = await api(kind, { ac: 'list' });
    let all = (d.class || []).map(c => ({
      id: String(c.type_id), name: vnCat(c.type_name), pid: String(c.type_pid ?? 0)
    }));
    if (kind === 'adult') all = all.filter(c => !CFG.hideAdultCats.includes(c.id));
    const hasKids = id => all.some(x => x.pid === String(id));
    const parents = all.filter(c => c.pid === '0' && hasKids(c.id));
    const leaves = all.filter(c => !hasKids(c.id));
    CATS[kind] = {
      all, parents, leaves,
      childrenOf: id => all.filter(c => c.pid === String(id))
    };
  } catch (_) {
    CATS[kind] = { all: [], parents: [], leaves: [], childrenOf: () => [] };
  }
  return CATS[kind];
}

/* mục cha (Phim lẻ / Phim bộ / Hoạt hình) không chứa phim —
   phim nằm ở các mục con, nên gom nhiều mục con rồi trộn theo thời gian */
async function groupFetch(kind, parentId, opts = {}) {
  const cat = await loadCats(kind);
  let kids = cat.childrenOf(parentId).map(c => c.id);
  if (!kids.length) kids = [String(parentId)];
  kids = kids.slice(0, opts.maxKids || 8);
  const res = await Promise.all(kids.map(id => api(kind, {
    ac: 'videolist',
    pg: opts.pg || 1,
    pagesize: opts.per || 10,
    t: id,
    year: opts.year || null,
    isend: opts.st === 'full' ? 1 : null
  }).catch(() => null)));
  const seen = new Set();
  const out = [];
  res.forEach(d => {
    (d && d.list ? d.list : []).forEach(v => {
      const id = String(v.vod_id);
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push(norm(v, kind));
    });
  });
  out.sort((a, b) => String(b.time).localeCompare(String(a.time)));
  return out;
}

/* ── ảnh lazy load ──────────────────────── */
const io = ('IntersectionObserver' in window) ? new IntersectionObserver(es => {
  es.forEach(e => {
    if (!e.isIntersecting) return;
    const img = e.target;
    io.unobserve(img);
    const src = img.dataset.src;
    if (!src) { img.style.display = 'none'; return; }
    img.src = src;
    img.onload = () => img.classList.add('in');
    img.onerror = () => {
      img.onerror = null;
      img.remove();
      const t = img.closest('.thumb, .dt-poster, .hero-bg');
      if (t) t.classList.add('no-img');
    };
  });
}, { rootMargin: '300px' }) : null;

const bindLazy = root => {
  const imgs = $$('img[data-src]', root || document);
  if (!io) { imgs.forEach(i => { i.src = i.dataset.src; i.classList.add('in'); }); return; }
  imgs.forEach(i => io.observe(i));
};

/* ── yêu thích / lịch sử ────────────────── */
const favKey = v => v.kind + ':' + v.id;
const isFav = v => DB.get(K.fav, []).some(f => favKey(f) === favKey(v));

function toggleFav(v) {
  const list = DB.get(K.fav, []);
  const i = list.findIndex(f => favKey(f) === favKey(v));
  if (i >= 0) { list.splice(i, 1); DB.set(K.fav, list); toast('Đã bỏ khỏi yêu thích'); return false; }
  list.unshift({ ...v, savedAt: Date.now() });
  DB.set(K.fav, list.slice(0, 300));
  toast('Đã thêm vào yêu thích');
  return true;
}

function pushHistory(item, epName, epIndex) {
  const list = DB.get(K.hist, []).filter(h => favKey(h) !== favKey(item));
  list.unshift({ ...item, ep: epName || '', epIndex: epIndex || 0, at: Date.now() });
  DB.set(K.hist, list.slice(0, 200));
}

/* ── tài khoản (lưu trên thiết bị này) ──── */
const hashPw = pw => {
  let h = 5381;
  const s = 'khoind|' + pw;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36) + s.length.toString(36);
};
const currentUser = () => DB.get(K.user, null);

function registerUser(name, pw) {
  name = (name || '').trim();
  if (name.length < 2) return { err: 'Tên phải từ 2 ký tự.' };
  if ((pw || '').length < 4) return { err: 'Mật khẩu phải từ 4 ký tự.' };
  const users = DB.get(K.users, {});
  const key = name.toLowerCase();
  if (users[key]) return { err: 'Tên này đã được dùng trên thiết bị này.' };
  users[key] = { name, pw: hashPw(pw), at: Date.now() };
  DB.set(K.users, users);
  DB.set(K.user, { name, key });
  return { ok: true };
}

function loginUser(name, pw) {
  const users = DB.get(K.users, {});
  const key = (name || '').trim().toLowerCase();
  const u = users[key];
  if (!u) return { err: 'Chưa có tài khoản này trên thiết bị.' };
  if (u.pw !== hashPw(pw || '')) return { err: 'Mật khẩu không đúng.' };
  DB.set(K.user, { name: u.name, key });
  return { ok: true };
}

function syncAccountBtn() {
  const u = currentUser();
  const el = $('#accName');
  const btn = $('#accBtn');
  if (!el) return;
  el.textContent = u ? u.name : 'Đăng nhập';
  btn.classList.toggle('on', !!u);
}

/* ── bình luận ──────────────────────────── */
const cmAll = () => DB.get(K.cm, {});
const cmOf = key => cmAll()[key] || [];

function addComment(key, body) {
  const u = currentUser();
  if (!u) return { err: 'Đăng nhập để bình luận.' };
  body = (body || '').trim();
  if (!body) return { err: 'Nội dung trống.' };
  const all = cmAll();
  (all[key] = all[key] || []).unshift({ u: u.name, t: body.slice(0, 800), at: Date.now() });
  DB.set(K.cm, all);
  return { ok: true };
}

function delComment(key, at) {
  const all = cmAll();
  all[key] = (all[key] || []).filter(c => c.at !== at);
  DB.set(K.cm, all);
}

const timeAgo = ts => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'vừa xong';
  if (s < 3600) return Math.floor(s / 60) + ' phút trước';
  if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
  if (s < 2592000) return Math.floor(s / 86400) + ' ngày trước';
  return new Date(ts).toLocaleDateString('vi-VN');
};

/* ── thẻ phim ───────────────────────────── */
function card(v) {
  const fav = isFav(v);
  return `<a class="card" href="#/${v.kind === 'vn' ? 'phim-vn' : 'phim'}/${encodeURIComponent(v.id)}?k=${v.kind}" data-card="${esc(favKey(v))}">
    <div class="thumb">
      ${v.rem ? `<span class="badge badge-ep">${esc(v.rem.slice(0, 18))}</span>` : ''}
      <img data-src="${esc(v.pic)}" alt="${esc(v.name)}" loading="lazy">
      <button class="fav-btn${fav ? ' on' : ''}" type="button" data-fav="${esc(favKey(v))}" aria-label="Yêu thích">
        <svg viewBox="0 0 24 24" fill="${fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 2.5-3.2 2.5-5.2A4.8 4.8 0 0 0 16.7 4c-1.7 0-3.2.9-4.7 2.6C10.5 4.9 9 4 7.3 4A4.8 4.8 0 0 0 2.5 8.8c0 2 1 3.7 2.5 5.2L12 21z"/></svg>
      </button>
      <span class="play-hint"><span><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></span>
    </div>
    <div class="c-name">${esc(v.name)}</div>
    <div class="c-sub">
      ${v.cat ? `<span class="c-cat">${esc(v.cat)}</span>` : ''}
      ${v.year ? `<span>·</span><span>${esc(v.year)}</span>` : ''}
    </div>
  </a>`;
}

const cardRow = list => list.map(card).join('');
const gridHtml = list => `<div class="grid">${cardRow(list)}</div>`;
const skeleton = (n = 18) => `<div class="grid">${'<div class="sk"></div>'.repeat(n)}</div>`;

/* lưu map id -> item để bấm tim không cần gọi lại API */
const POOL = new Map();
const remember = list => list.forEach(v => POOL.set(favKey(v), v));

/* ── khối trạng thái ────────────────────── */
function stateBox(title, sub, extra = '') {
  return `<div class="state">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>
    <p>${esc(title)}</p><small>${esc(sub)}</small>${extra}
  </div>`;
}

/* ── thanh cuộn ngang ───────────────────── */
function rowBlock(title, list, moreHref) {
  if (!list || !list.length) return '';
  return `<section class="sec">
    <div class="sec-hd">
      <h2>${esc(title)}</h2>
      ${moreHref ? `<a class="more" href="${moreHref}">Xem tất cả
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></a>` : ''}
    </div>
    <div class="row-wrap">
      <button class="row-nav prev" type="button" aria-label="Trước"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m15 6-6 6 6 6"/></svg></button>
      <div class="row" data-row>${cardRow(list)}</div>
      <button class="row-nav next" type="button" aria-label="Sau"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></button>
    </div>
  </section>`;
}

/* ── trang chủ ──────────────────────────── */
async function viewHome() {
  const view = $('#view');
  view.innerHTML = `<div class="pad" style="padding-top:1.2rem">${skeleton(12)}</div>`;
  const adultOK = DB.get(K.adult, false);

  const jobs = [
    api('main', { ac: 'videolist', pg: 1, pagesize: CFG.rowSize }).catch(() => null),
    groupFetch('main', 1, { per: 9 }).catch(() => []),
    groupFetch('main', 2, { per: 9 }).catch(() => []),
    groupFetch('main', 4, { per: 9 }).catch(() => []),
    vnRow('danh-sach/phim-moi-cap-nhat', 12).catch(() => []),
    adultOK ? api('adult', { ac: 'videolist', pg: 1, pagesize: CFG.rowSize }).catch(() => null) : null
  ];
  const [dNew, le, bo, hh, vnNewRaw, d18] = await Promise.all(jobs);

  const pick = d => (d && d.list ? d.list.map(x => norm(x, d === d18 ? 'adult' : 'main')) : []);
  const newer = pick(dNew);
  const vnNew = Array.isArray(vnNewRaw) ? vnNewRaw : [];
  if (!newer.length) {
    view.innerHTML = stateBox('Chưa tải được phim', 'Nguồn dữ liệu đang bận, thử lại sau ít giây.', '<button class="btn primary" style="margin-top:.8rem" data-retry>Thử lại</button>');
    return;
  }
  const p18 = d18 ? pick(d18) : [];
  [newer, le, bo, hh, p18, vnNew].forEach(remember);

  const heroFilm = newer.find(v => v.pic && v.rem) || newer.find(v => v.pic) || newer[0];
  const heroBg = heroFilm.pic
    ? `<div class="hero-bg"><img src="${esc(heroFilm.pic)}" alt="" style="filter:blur(16px) saturate(1.05) brightness(.72);transform:scale(1.14)"></div>`
    : '<div class="hero-bg"></div>';

  view.innerHTML = `
    <section class="hero">
      ${heroBg}
      <div class="hero-in">
        <span class="hero-badge">Mới cập nhật hôm nay</span>
        <h1>${esc(heroFilm.name)}</h1>
        <div class="hero-meta">
          ${heroFilm.score ? `<span class="dt-score">★ ${heroFilm.score.toFixed(1)}</span>` : ''}
          ${heroFilm.year ? `<span>${esc(heroFilm.year)}</span><span class="dot"></span>` : ''}
          ${heroFilm.cat ? `<span>${esc(heroFilm.cat)}</span><span class="dot"></span>` : ''}
          ${heroFilm.area ? `<span>${esc(heroFilm.area)}</span><span class="dot"></span>` : ''}
          ${heroFilm.rem ? `<span class="chip-line">${esc(heroFilm.rem)}</span>` : ''}
        </div>
        <p class="hero-desc">${esc(heroFilm.name)} — bấm xem là chạy, chọn tập ngay bên dưới trình phát. Toàn bộ phim trên khoind đều xem trực tiếp, không cần cài app.</p>
        <div class="hero-btns">
          <a class="btn primary" href="#/${heroFilm.kind === 'vn' ? 'phim-vn' : 'phim'}/${encodeURIComponent(heroFilm.id)}?k=${heroFilm.kind}">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Xem ngay
          </a>
          <button class="btn ghost" type="button" data-fav="${esc(favKey(heroFilm))}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg> Yêu thích
          </button>
        </div>
      </div>
    </section>

    ${rowBlock('Mới cập nhật', newer.slice(0, CFG.rowSize), '#/danh-sach?k=main&c=0')}
    ${rowBlock('Phim lẻ', le, '#/danh-sach?k=main&g=1')}
    ${rowBlock('Phim bộ', bo, '#/danh-sach?k=main&g=2')}
    ${rowBlock('Hoạt hình', hh, '#/danh-sach?k=main&g=4')}
    ${vnNew.length ? rowBlock('Phim lậu Việt · thuyết minh / vietsub', vnNew, '#/danh-sach-vn?slug=phim-moi-cap-nhat&title=M%E1%BB%9Bi%20c%E1%BA%ADp%20nh%E1%BA%ADt') : ''}
    ${p18.length ? rowBlock('Phim 18+ mới nhất', p18, '#/danh-sach?k=adult&c=0') : ''}
    ${!adultOK ? `<section class="sec pad">
      <div class="info-block" style="display:flex;gap:1rem;align-items:center;flex-wrap:wrap">
        <div style="flex:1 1 220px">
          <h3 style="margin-bottom:.2rem">Khu vực 18+</h3>
          <p style="font-size:.85rem">Có thêm một kho phim người lớn riêng. Bấm vào để xác nhận bạn đã đủ 18 tuổi.</p>
        </div>
        <button class="btn sm" type="button" data-open18>Mở kho 18+</button>
      </div>
    </section>` : ''}
  `;
  bindLazy(view);
}

/* ── trang danh sách / lọc ──────────────── */
async function viewList(q) {
  const view = $('#view');
  const kind = (q.get('k') === 'adult') ? 'adult' : 'main';
  if (kind === 'adult' && !DB.get(K.adult, false)) { askAdult(); return; }

  const c = q.get('c') || '0';
  const g = q.get('g') || '';
  const y = q.get('y') || '';
  const st = q.get('st') || '';
  const p = Math.max(1, parseInt(q.get('p') || '1', 10));

  view.innerHTML = `<div class="wrap-page"><div class="page-title">Đang tải…</div></div>`;
  const cat = await loadCats(kind);

  const href = o => '#/danh-sach?' + new URLSearchParams(o).toString();
  let list = [], total = 0, pages = 1, title = '', subCats = [], gMode = !!g;

  if (gMode) {
    const parent = cat.all.find(x => x.id === g);
    title = parent ? parent.name : 'Danh mục';
    subCats = cat.childrenOf(g);
    list = await groupFetch(kind, g, { year: y, st, per: 10, maxKids: 8 });
    total = list.length;
  } else {
    const params = { ac: 'videolist', pg: p, pagesize: CFG.pageSize };
    if (c !== '0') params.t = c;
    if (y) params.year = y;
    if (st === 'full') params.isend = 1;
    let d = null;
    try { d = await api(kind, params); } catch (_) {}
    if (!d || !d.list) {
      view.innerHTML = stateBox('Không tải được danh sách', 'Nguồn dữ liệu đang bận. Bấm thử lại hoặc đổi danh mục khác.',
        '<button class="btn primary" style="margin-top:.8rem" data-retry>Thử lại</button>');
      return;
    }
    list = d.list.map(x => norm(x, kind));
    pages = Math.max(1, parseInt(d.pagecount || 1, 10));
    total = parseInt(d.total || list.length, 10);
    title = c === '0'
      ? (kind === 'adult' ? 'Tất cả phim 18+' : 'Tất cả phim')
      : (cat.all.find(x => x.id === c)?.name || 'Danh mục');
  }
  remember(list);

  const chipsFor = (items, cur, extra = {}) => items.map(x =>
    `<a class="chip${String(x.id) === String(cur) ? ' on' : ''}" href="${href({ k: kind, ...(gMode && !extra.solo ? { g } : {}), c: x.id, ...(y ? { y } : {}), ...(st ? { st } : {}) })}">${esc(x.name)}</a>`
  ).join('');

  const catItems = gMode
    ? [{ id: '0', name: 'Tất cả' }, ...subCats]
    : [{ id: '0', name: 'Tất cả' }, ...(cat.leaves.length ? cat.leaves : cat.all)];
  const catChips = gMode
    ? [ `<a class="chip${c === '0' ? ' on' : ''}" href="${href({ k: kind, g, ...(y ? { y } : {}), ...(st ? { st } : {}) })}">Tất cả ${esc(title)}</a>`,
        subCats.map(x => `<a class="chip${String(x.id) === String(c) ? ' on' : ''}" href="${href({ k: kind, c: x.id, ...(y ? { y } : {}), ...(st ? { st } : {}) })}">${esc(x.name)}</a>`).join('') ].join('')
    : catItems.map(x => `<a class="chip${String(x.id) === String(c) ? ' on' : ''}" href="${href({ k: kind, c: x.id, ...(y ? { y } : {}), ...(st ? { st } : {}) })}">${esc(x.name)}</a>`).join('');

  const yearChips = [{ y: '', name: 'Mọi năm' }, ...CFG.years.map(v => ({ y: String(v), name: String(v) }))]
    .map(x => `<a class="chip${x.y === y ? ' on' : ''}" href="${href({ k: kind, ...(g ? { g } : { c }), y: x.y, ...(st ? { st } : {}) })}">${esc(x.name)}</a>`).join('');

  const stChips = [{ v: '', name: 'Tất cả' }, { v: 'full', name: 'Đã trọn bộ' }]
    .map(x => `<a class="chip${x.v === st ? ' on' : ''}" href="${href({ k: kind, ...(g ? { g } : { c }), ...(y ? { y } : {}), st: x.v })}">${esc(x.name)}</a>`).join('');

  let pager = '';
  if (!gMode && pages > 1) {
    const nums = [];
    const from = Math.max(1, p - 2), to = Math.min(pages, p + 2);
    for (let i = from; i <= to; i++) nums.push(i);
    const pageHref = n => href({ k: kind, c, ...(y ? { y } : {}), ...(st ? { st } : {}), p: n });
    pager = `<div class="pager">
      ${p > 1 ? `<a class="btn sm ghost" href="${pageHref(p - 1)}">‹ Trước</a>` : ''}
      ${nums.map(n => `<a class="btn sm ${n === p ? 'primary' : 'ghost'}" href="${pageHref(n)}">${n}</a>`).join('')}
      ${p < pages ? `<a class="btn sm ghost" href="${pageHref(p + 1)}">Sau ›</a>` : ''}
      <span class="info">Trang ${p}/${num(pages)}</span>
    </div>`;
  }

  view.innerHTML = `
    <div class="wrap-page">
      <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>${esc(title)}</span>${y ? `<span class="sep">/</span><span>${esc(y)}</span>` : ''}</div>
      <h1 class="page-title">${esc(title)}${y ? ` · ${esc(y)}` : ''}</h1>
      <p class="page-sub">${gMode ? `${num(total)} phim mới nhất trong ${num(subCats.length)} mục` : `${num(total)} phim`}${st === 'full' ? ' · chỉ phim đã trọn bộ' : ''}</p>

      <div class="filters">
        <div class="fgroup"><span class="fl">Thể loại</span><div class="chips">${catChips}</div></div>
        <div class="fgroup"><span class="fl">Năm</span><div class="chips">${yearChips}</div></div>
        <div class="fgroup"><span class="fl">Trạng thái</span><div class="chips">${stChips}</div></div>
      </div>

      ${list.length ? `<div class="grid">${cardRow(list)}</div>` : stateBox('Chưa có phim ở mục này', 'Thử bỏ bộ lọc năm / trạng thái, hoặc chọn mục con khác.')}
      ${pager}
    </div>`;
  bindLazy(view);
}

/* ── tìm kiếm ───────────────────────────── */
async function viewSearch(q) {
  const view = $('#view');
  const kw = (q.get('q') || '').trim();
  if (!kw) { view.innerHTML = `<div class="wrap-page">${stateBox('Nhập tên phim để tìm', 'Ví dụ: hoa thiên cốt, người nhện, running man…')}</div>`; return; }
  view.innerHTML = `<div class="wrap-page"><div class="page-title">Đang tìm “${esc(kw)}”…</div>${skeleton(12)}</div>`;

  const adultOK = DB.get(K.adult, false);
  const jobs = [
    api('main', { ac: 'videolist', wd: kw, pagesize: 30 }).catch(() => null),
    adultOK ? api('adult', { ac: 'videolist', wd: kw, pagesize: 30 }).catch(() => null) : null,
    vnApi('tim-kiem', { keyword: kw, limit: 30 }).catch(() => null)
  ];
  const [m, a, v] = await Promise.all(jobs);
  const mainList = m && m.list ? m.list.map(x => norm(x, 'main')) : [];
  const adultList = a && a.list ? a.list.map(x => norm(x, 'adult')) : [];
  const vnList = v && v.items ? v.items.map(normVn).filter(x => x.pic) : [];
  remember(mainList); remember(adultList); remember(vnList);

  view.innerHTML = `
    <div class="wrap-page">
      <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>Tìm kiếm</span></div>
      <h1 class="page-title">Kết quả cho “${esc(kw)}”</h1>
      <p class="page-sub">${num(mainList.length + adultList.length + vnList.length)} kết quả</p>
      ${vnList.length ? `<div class="sec-hd" style="padding-inline:0"><h2>Phim Việt (thuyết minh / vietsub)</h2><span class="meta">${num(vnList.length)} phim</span></div>${gridHtml(vnList)}` : ''}
      ${mainList.length ? `<div class="sec-hd" style="padding-inline:0"><h2>Phim tổng hợp</h2><span class="meta">${num(mainList.length)} phim</span></div>${gridHtml(mainList)}` : ''}
      ${adultList.length ? `<div class="sec-hd" style="padding-inline:0;margin-top:2rem"><h2>Phim 18+</h2><span class="meta">${num(adultList.length)} phim</span></div>${gridHtml(adultList)}` : ''}
      ${!mainList.length && !adultList.length && !vnList.length ? stateBox('Không tìm thấy phim nào', 'Thử từ khoá ngắn hơn, hoặc tên tiếng Anh / tiếng Trung của phim.') : ''}
    </div>`;
  bindLazy(view);
}

/* ── trang chi tiết + trình phát ────────── */
async function viewDetailVn(slug) {
  const view = $('#view');
  view.innerHTML = `<div class="wrap-page">${skeleton(6)}</div>`;

  let d = null;
  try { d = await vnApi('phim/' + encodeURIComponent(slug)); } catch (_) {}
  const it = d && d.item;
  if (!it) {
    view.innerHTML = `<div class="wrap-page">${stateBox('Không mở được phim này', 'Nguồn dữ liệu đang bận, thử lại sau ít giây.',
      '<button class="btn primary" style="margin-top:.8rem" data-retry>Thử lại</button>')}</div>`;
    return;
  }

  const item = normVn(it);
  remember([item]);
  curItem = item;
  const groups = vnEps(it);
  curGroups = groups;

  const hist = DB.get(K.hist, []).find(h => favKey(h) === favKey(item));
  let startEp = 0;
  if (hist && hist.epIndex > 0 && groups[0] && hist.epIndex < groups[0].eps.length) startEp = hist.epIndex;

  const fav = isFav(item);
  const intro = String(it.content || '').replace(/<[^>]+>/g, '').trim();
  const cdn = d.APP_DOMAIN_CDN_IMAGE || VN_CDN;

  view.innerHTML = `
    <div class="detail">
      <div class="dt-bg">${item.pic ? `<img src="${esc(item.pic)}" alt="" style="filter:blur(22px) brightness(.6);transform:scale(1.15)">` : ''}</div>
      <div class="dt-top">
        <div class="dt-poster"><img src="${esc(item.pic)}" alt="${esc(item.name)}"></div>
        <div class="dt-info">
          <h1>${esc(item.name)}</h1>
          ${it.origin_name && it.origin_name !== item.name ? `<p style="color:var(--text-3);margin:.2rem 0 .4rem">${esc(it.origin_name)}</p>` : ''}
          <div class="dt-tags">
            ${item.score ? `<span class="dt-score">★ ${Number(item.score).toFixed(1)}</span>` : ''}
            ${item.year ? `<span>${esc(item.year)}</span>` : ''}
            ${it.lang ? `<span class="chip-line">${esc(it.lang)}</span>` : ''}
            ${it.quality ? `<span class="chip-line">${esc(it.quality)}</span>` : ''}
            ${item.rem ? `<span class="chip-line">${esc(item.rem)}</span>` : ''}
          </div>
          <div class="dt-btns">
            ${groups.length ? `<button class="btn primary" type="button" id="playTop">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> ${hist ? 'Xem tiếp' : 'Xem phim'}
            </button>` : ''}
            <button class="btn ghost" type="button" data-fav="${esc(favKey(item))}">
              <svg viewBox="0 0 24 24" fill="${fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 2.5-3.2 2.5-5.2A4.8 4.8 0 0 0 16.7 4c-1.7 0-3.2.9-4.7 2.6C10.5 4.9 9 4 7.3 4A4.8 4.8 0 0 0 2.5 8.8c0 2 1 3.7 2.5 5.2L12 21z"/></svg>
              <span class="fav-label">${fav ? 'Đã yêu thích' : 'Yêu thích'}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="dt-body">
        <div class="player-shell">
          <video id="video" controls playsinline preload="metadata" poster="${esc(item.pic)}"></video>
          <div id="pload" class="pfall" hidden><div class="spin"></div><small style="color:var(--text-3)">Đang tải phim…</small></div>
          <div class="pfall" id="pfall" hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg>
            <p id="pfWhy">Tập này không mở được</p>
            <small id="pfTip">Nguồn phim đang lỗi — chọn tập khác hoặc mở bằng trình phát ngoài.</small>
            <div class="pf-btns"><a id="pfLink" href="#" target="_blank" rel="noopener">Mở bằng trình phát ngoài</a></div>
          </div>
        </div>

        ${groups.length ? `<div class="eps-block" id="epsBlock">${renderEpisodes(groups, 0, startEp)}</div>`
          : `<div class="info-block" style="margin-top:1rem"><p>Phim này hiện chưa có đường dẫn phát. Bạn thử phim khác nhé.</p></div>`}

        <div class="info-block">
          <h3>Nội dung phim</h3>
          <p>${intro ? esc(intro) : 'Nguồn chưa cập nhật mô tả cho phim này.'}</p>
          <div class="info-grid">
            ${item.director ? `<div class="info-item"><b>Đạo diễn</b>${esc(item.director)}</div>` : ''}
            ${item.actor ? `<div class="info-item"><b>Diễn viên</b>${esc(item.actor)}</div>` : ''}
            ${item.year ? `<div class="info-item"><b>Năm</b>${esc(item.year)}</div>` : ''}
            ${item.area ? `<div class="info-item"><b>Quốc gia</b>${esc(item.area)}</div>` : ''}
            ${item.cat ? `<div class="info-item"><b>Thể loại</b>${esc(item.cat)}</div>` : ''}
            ${it.time ? `<div class="info-item"><b>Thời lượng</b>${esc(it.time)}</div>` : ''}
          </div>
        </div>

        <div class="cm-block">
          <h3>
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.4-4.2A8 8 0 1 1 21 12z"/></svg>
            Bình luận <span id="cmCount"></span>
          </h3>
          <div class="cm-form">
            <textarea id="cmBody" placeholder="${currentUser() ? 'Viết cảm nhận của bạn về phim…' : 'Đăng nhập để bình luận…'}"></textarea>
            <button class="btn primary sm" type="button" id="cmSend">Gửi</button>
          </div>
          <div class="cm-list" id="cmList"></div>
        </div>
      </div>
    </div>`;

  curCmKey = favKey(item);
  renderComments(curCmKey);

  if (groups.length) {
    const firstEp = groups[0].eps[startEp];
    const btn = $('#playTop');
    if (btn) btn.addEventListener('click', () => startPlay(firstEp.url, firstEp.name, startEp));
  }
}

async function viewListVn(q) {
  const view = $('#view');
  const slug = q.get('slug') || 'phim-moi-cap-nhat';
  const title = q.get('title') || 'Phim Việt';
  const p = Math.max(1, parseInt(q.get('p') || '1', 10));
  const kw = (q.get('q') || '').trim();
  const limit = CFG.pageSize;

  view.innerHTML = `<div class="wrap-page"><div class="page-title">Đang tải…</div></div>`;
  let d = null;
  try {
    d = kw
      ? await vnApi('tim-kiem', { keyword: kw, page: p, limit })
      : await vnApi('danh-sach/' + slug, { page: p, limit });
  } catch (_) {}
  const items = d && d.items ? d.items.map(normVn).filter(x => x.pic) : [];
  const pg = (d && d.params && d.params.pagination) || {};
  const pages = Math.max(1, parseInt(pg.totalPages || 1, 10));
  const total = parseInt(pg.totalItems || items.length, 10);
  remember(items);

  const href = o => '#/danh-sach-vn?' + new URLSearchParams(o).toString();
  let pager = '';
  if (pages > 1) {
    const nums = [];
    const from = Math.max(1, p - 2), to = Math.min(pages, p + 2);
    for (let i = from; i <= to; i++) nums.push(i);
    const pageHref = n => href(kw ? { q: kw, p: n } : { slug, title, p: n });
    pager = `<div class="pager">
      ${p > 1 ? `<a class="btn sm ghost" href="${pageHref(p - 1)}">‹ Trước</a>` : ''}
      ${nums.map(n => `<a class="btn sm ${n === p ? 'primary' : 'ghost'}" href="${pageHref(n)}">${n}</a>`).join('')}
      ${p < pages ? `<a class="btn sm ghost" href="${pageHref(p + 1)}">Sau ›</a>` : ''}
      <span class="info">Trang ${p}/${num(pages)}</span>
    </div>`;
  }

  view.innerHTML = `
    <div class="wrap-page">
      <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>Phim Việt</span><span class="sep">/</span><span>${esc(title)}</span></div>
      <h1 class="page-title">${kw ? 'Kết quả: ' + esc(kw) : esc(title)} <span class="meta" style="font-size:.85rem;color:var(--text-3)">· nguồn Việt, thuyết minh / vietsub</span></h1>
      <p class="page-sub">${num(total)} phim</p>
      <div class="filters">
        <div class="fgroup"><span class="fl">Mục</span><div class="chips">
          <a class="chip${slug === 'phim-moi-cap-nhat' ? ' on' : ''}" href="${href({ slug: 'phim-moi-cap-nhat', title: 'Mới cập nhật' })}">Mới cập nhật</a>
          <a class="chip${slug === 'phim-le' ? ' on' : ''}" href="${href({ slug: 'phim-le', title: 'Phim lẻ' })}">Phim lẻ</a>
          <a class="chip${slug === 'phim-bo' ? ' on' : ''}" href="${href({ slug: 'phim-bo', title: 'Phim bộ' })}">Phim bộ</a>
          <a class="chip${slug === 'tv-shows' ? ' on' : ''}" href="${href({ slug: 'tv-shows', title: 'TV Shows' })}">TV Shows</a>
          <a class="chip${slug === 'hoat-hinh' ? ' on' : ''}" href="${href({ slug: 'hoat-hinh', title: 'Hoạt hình' })}">Hoạt hình</a>
        </div></div>
      </div>
      ${items.length ? `<div class="grid">${cardRow(items)}</div>` : stateBox('Chưa có phim ở mục này', 'Thử trang khác hoặc mục khác.')}
      ${pager}
    </div>`;
  bindLazy(view);
}

const parseEps = v => {
  const froms = String(v.vod_play_from || '').split('$$$');
  const blocks = String(v.vod_play_url || '').split('$$$');
  return blocks.map((blk, i) => {
    const eps = blk.split('#').filter(Boolean).map(s => {
      const k = s.lastIndexOf('$');
      if (k < 0) return null;
      const name = s.slice(0, k).trim() || 'Tập';
      const url = s.slice(k + 1).trim();
      return url ? { name, url } : null;
    }).filter(Boolean);
    return { server: (froms[i] || ('Nguồn ' + (i + 1))).trim(), eps };
  }).filter(g => g.eps.length);
};

let hls = null;
let playTimer = null;
let curItem = null;
let curGroups = [];
let curCmKey = '';

function showLoading(on) {
  const box = $('#pload');
  if (box) box.hidden = !on;
}

function clearPlayer() {
  clearTimeout(playTimer);
  if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
  const v = $('#video');
  if (v) { try { v.pause(); } catch (_) {} v.removeAttribute('src'); v.load(); }
}

function failPlay(url, why) {
  showLoading(false);
  clearTimeout(playTimer);
  const box = $('#pfall');
  if (!box) return;
  box.hidden = false;
  $('#pfWhy').textContent = why || 'Tập này không mở được';
  $('#pfTip').textContent = 'Nguồn phim đang lỗi hoặc chặn tạm thời — chọn tập khác, hoặc mở bằng trình phát ngoài.';
  const a = $('#pfLink');
  if (url) { a.href = url; a.hidden = false; } else { a.hidden = true; }
  const v = $('#video');
  if (v) v.removeAttribute('controls');
}

function startPlay(url, epName, epIndex) {
  const video = $('#video');
  if (!video) return;
  clearTimeout(playTimer);
  if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
  $('#pfall').hidden = true;
  video.setAttribute('controls', '');
  showLoading(true);

  $$('.ep').forEach(b => b.classList.toggle('on', Number(b.dataset.i) === epIndex));

  const done = () => { if (video.readyState >= 2) showLoading(false); };

  if (/\.m3u8/i.test(url) && window.Hls && window.Hls.isSupported()) {
    hls = new window.Hls({ maxBufferLength: 30, manifestLoadingTimeOut: 20000, fragLoadingTimeOut: 30000 });
    hls.loadSource(url);
    hls.attachMedia(video);
    hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
      showLoading(false);
      video.play().catch(() => {});
    });
    hls.on(window.Hls.Events.ERROR, (_e, data) => {
      if (data && data.fatal) failPlay(url, 'Không tải được phim từ nguồn này');
    });
  } else {
    video.src = url;
    video.onloadedmetadata = () => { showLoading(false); video.play().catch(() => {}); };
    video.onerror = () => failPlay(url, 'Không tải được phim từ nguồn này');
  }

  playTimer = setTimeout(() => {
    if (!video || video.readyState < 2) failPlay(url, 'Nguồn phản hồi quá chậm');
  }, 14000);

  if (curItem) pushHistory(curItem, epName, epIndex);
  try {
    const el = $('.player-shell');
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (_) {}
}

function renderEpisodes(groups, activeG, activeEp) {
  const tabs = groups.length > 1
    ? `<div class="srv-tabs">${groups.map((g, i) =>
        `<button type="button" data-g="${i}" class="${i === activeG ? 'on' : ''}">${esc(g.server)}</button>`).join('')}</div>`
    : '';
  const eps = groups[activeG].eps.map((e, i) =>
    `<button class="ep${i === activeEp ? ' on' : ''}" type="button" data-i="${i}" data-g="${activeG}" data-u="${esc(e.url)}" data-n="${esc(e.name)}" title="${esc(e.name)}">${esc(e.name)}</button>`
  ).join('');
  return `<div class="eps-head"><h3>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>
      Danh sách tập <span style="color:var(--text-3);font-weight:400;font-size:.8rem">(${groups[activeG].eps.length} tập)</span>
    </h3>${tabs}</div>
    <div class="eps" id="eps">${eps}</div>`;
}

async function viewDetail(id, kind) {
  const view = $('#view');
  if (kind === 'adult' && !DB.get(K.adult, false)) { askAdult('adult'); return; }
  view.innerHTML = `<div class="wrap-page">${skeleton(6)}</div>`;

  let v = null;
  try {
    const d = await api(kind, { ac: 'detail', ids: id });
    v = d && d.list && d.list[0];
  } catch (_) {}
  if (!v) {
    view.innerHTML = `<div class="wrap-page">${stateBox('Không mở được phim này', 'Nguồn dữ liệu đang bận, thử lại sau ít giây.',
      '<button class="btn primary" style="margin-top:.8rem" data-retry>Thử lại</button>')}</div>`;
    return;
  }

  const item = norm(v, kind);
  remember([item]);
  curItem = item;
  const groups = parseEps(v);
  curGroups = groups;

  const hist = DB.get(K.hist, []).find(h => favKey(h) === favKey(item));
  const startG = 0;
  let startEp = 0;
  if (hist && hist.epIndex > 0 && groups[startG] && hist.epIndex < groups[startG].eps.length) startEp = hist.epIndex;

  const fav = isFav(item);
  const intro = (v.vod_content || v.vod_blurb || '').replace(/<[^>]+>/g, '').trim();

  view.innerHTML = `
    <div class="detail">
      <div class="dt-bg">${item.pic ? `<img src="${esc(item.pic)}" alt="" style="filter:blur(22px) brightness(.6);transform:scale(1.15)">` : ''}</div>
      <div class="dt-top">
        <div class="dt-poster"><img src="${esc(item.pic)}" alt="${esc(item.name)}"></div>
        <div class="dt-info">
          <h1>${esc(item.name)}</h1>
          <div class="dt-tags">
            ${item.score ? `<span class="dt-score">★ ${item.score.toFixed(1)}</span>` : ''}
            ${item.year ? `<span>${esc(item.year)}</span>` : ''}
            ${item.cat ? `<span class="chip-line">${esc(item.cat)}</span>` : ''}
            ${item.area ? `<span>${esc(item.area)}</span>` : ''}
            ${item.rem ? `<span class="chip-line">${esc(item.rem)}</span>` : ''}
          </div>
          <div class="dt-btns">
            ${groups.length ? `<button class="btn primary" type="button" id="playTop">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> ${hist ? 'Xem tiếp' : 'Xem phim'}
            </button>` : ''}
            <button class="btn ghost" type="button" data-fav="${esc(favKey(item))}">
              <svg viewBox="0 0 24 24" fill="${fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 2.5-3.2 2.5-5.2A4.8 4.8 0 0 0 16.7 4c-1.7 0-3.2.9-4.7 2.6C10.5 4.9 9 4 7.3 4A4.8 4.8 0 0 0 2.5 8.8c0 2 1 3.7 2.5 5.2L12 21z"/></svg>
              <span class="fav-label">${fav ? 'Đã yêu thích' : 'Yêu thích'}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="dt-body">
        <div class="player-shell">
          <video id="video" controls playsinline preload="metadata" poster="${esc(item.pic)}"></video>
          <div id="pload" class="pfall" hidden><div class="spin"></div><small style="color:var(--text-3)">Đang tải phim…</small></div>
          <div class="pfall" id="pfall" hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg>
            <p id="pfWhy">Tập này không mở được</p>
            <small id="pfTip">Nguồn phim đang lỗi — chọn tập khác hoặc mở bằng trình phát ngoài.</small>
            <div class="pf-btns"><a id="pfLink" href="#" target="_blank" rel="noopener">Mở bằng trình phát ngoài</a></div>
          </div>
        </div>

        ${groups.length ? `<div class="eps-block" id="epsBlock">${renderEpisodes(groups, startG, startEp)}</div>`
          : `<div class="info-block" style="margin-top:1rem"><p>Phim này hiện chưa có đường dẫn phát. Bạn thử phim khác trong cùng thể loại nhé.</p></div>`}

        <div class="info-block">
          <h3>Nội dung phim</h3>
          <p>${intro ? esc(intro) : 'Nguồn chưa cập nhật mô tả cho phim này.'}</p>
          <div class="info-grid">
            ${item.director ? `<div class="info-item"><b>Đạo diễn</b>${esc(item.director)}</div>` : ''}
            ${item.actor ? `<div class="info-item"><b>Diễn viên</b>${esc(item.actor)}</div>` : ''}
            ${item.year ? `<div class="info-item"><b>Năm</b>${esc(item.year)}</div>` : ''}
            ${item.area ? `<div class="info-item"><b>Quốc gia</b>${esc(item.area)}</div>` : ''}
            ${item.cat ? `<div class="info-item"><b>Thể loại</b>${esc(item.cat)}</div>` : ''}
            ${item.rem ? `<div class="info-item"><b>Tình trạng</b>${esc(item.rem)}</div>` : ''}
          </div>
        </div>

        <div class="cm-block">
          <h3>
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.4-4.2A8 8 0 1 1 21 12z"/></svg>
            Bình luận <span id="cmCount"></span>
          </h3>
          <div class="cm-form">
            <textarea id="cmBody" placeholder="${currentUser() ? 'Viết cảm nhận của bạn về phim…' : 'Đăng nhập để bình luận…'}"></textarea>
            <button class="btn primary sm" type="button" id="cmSend">Gửi</button>
          </div>
          <div class="cm-list" id="cmList"></div>
        </div>

        <section class="sec" id="relBox"></section>
      </div>
    </div>`;

  curCmKey = favKey(item);
  renderComments(curCmKey);

  // trình phát
  if (groups.length) {
    const firstEp = groups[startG].eps[startEp];
    const btn = $('#playTop');
    if (btn) btn.addEventListener('click', () => startPlay(firstEp.url, firstEp.name, startEp));
  }

  // phim cùng thể loại
  loadRelated(item);
}

function epClickHandler(e) {
  const ep = e.target.closest('.ep');
  if (ep && curGroups.length) {
    const g = Number(ep.dataset.g || 0);
    startPlay(ep.dataset.u, ep.dataset.n, Number(ep.dataset.i || 0));
    return;
  }
  const tab = e.target.closest('.srv-tabs button');
  if (tab && curGroups.length) {
    const g = Number(tab.dataset.g || 0);
    const box = $('#epsBlock');
    if (box) {
      box.innerHTML = renderEpisodes(curGroups, g, 0);
      // phát luôn tập đầu của nguồn vừa chọn
      const first = curGroups[g].eps[0];
      if (first) startPlay(first.url, first.name, 0);
    }
  }
}

async function loadRelated(item) {
  const box = $('#relBox');
  if (!box) return;
  try {
    const params = { ac: 'videolist', pg: 1, pagesize: 14 };
    if (item.cat) {
      const cats = await loadCats(item.kind);
      const c = cats.all.find(x => vnCat(x.name) === item.cat);
      if (c) params.t = c.id;
    }
    const d = await api(item.kind, params);
    let list = (d.list || []).map(x => norm(x, item.kind)).filter(x => x.id !== item.id).slice(0, 14);
    remember(list);
    if (!list.length) return;
    box.innerHTML = `<div class="sec-hd" style="padding-inline:0"><h2>Cùng thể loại</h2></div>
      <div class="row-wrap">
        <button class="row-nav prev" type="button" aria-label="Trước"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m15 6-6 6 6 6"/></svg></button>
        <div class="row" data-row>${cardRow(list)}</div>
        <button class="row-nav next" type="button" aria-label="Sau"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></button>
      </div>`;
    bindLazy(box);
  } catch (_) {}
}

function renderComments(key) {
  const list = $('#cmList');
  if (!list) return;
  const items = cmOf(key);
  const cnt = $('#cmCount');
  if (cnt) cnt.textContent = items.length ? `(${items.length})` : '';
  const me = currentUser();
  if (!items.length) { list.innerHTML = '<p class="cm-empty">Chưa có bình luận nào. Bạn là người đầu tiên?</p>'; return; }
  list.innerHTML = items.map(c => `<div class="cm">
      <div class="av">${esc((c.u || '?').slice(0, 1).toUpperCase())}</div>
      <div class="cm-main">
        <div class="cm-top"><b>${esc(c.u)}</b><time>${timeAgo(c.at)}</time>
          ${me && me.name === c.u ? `<button class="cm-del" type="button" data-cmdel="${c.at}">xoá</button>` : ''}
        </div>
        <p>${esc(c.t)}</p>
      </div>
    </div>`).join('');
}

/* ── 18+ gate ───────────────────────────── */
function askAdult(nextHash) {
  const m = $('#adultModal');
  m.dataset.next = nextHash || '';
  m.hidden = false;
}

/* ── yêu thích / lịch sử ────────────────── */
function viewFavs() {
  const view = $('#view');
  const list = DB.get(K.fav, []);
  view.innerHTML = `<div class="wrap-page">
    <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>Yêu thích</span></div>
    <h1 class="page-title">Phim yêu thích</h1>
    <p class="page-sub">${num(list.length)} phim đã lưu trên thiết bị này</p>
    ${list.length ? gridHtml(list) : stateBox('Chưa có phim nào', 'Bấm dấu ♥ trên poster phim để lưu lại xem sau.')}
  </div>`;
  bindLazy(view);
}

function viewHist() {
  const view = $('#view');
  const list = DB.get(K.hist, []);
  view.innerHTML = `<div class="wrap-page">
    <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>Lịch sử</span></div>
    <h1 class="page-title">Lịch sử xem</h1>
    <p class="page-sub">${num(list.length)} phim đã xem gần đây</p>
    ${list.length ? `<div class="grid">${list.map(v => `
      <a class="card" href="#/${v.kind === 'vn' ? 'phim-vn' : 'phim'}/${encodeURIComponent(v.id)}?k=${v.kind}">
        <div class="thumb">
          ${v.ep ? `<span class="badge badge-ep">${esc(String(v.ep).slice(0, 16))}</span>` : ''}
          <img data-src="${esc(v.pic)}" alt="${esc(v.name)}" loading="lazy">
          <span class="play-hint"><span><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></span>
        </div>
        <div class="c-name">${esc(v.name)}</div>
        <div class="c-sub"><span>${timeAgo(v.at)}</span></div>
      </a>`).join('')}</div>
      <div class="row-actions"><button class="btn sm ghost" type="button" id="clearHist">Xoá lịch sử</button></div>`
      : stateBox('Chưa xem phim nào', 'Bấm xem một phim bất kỳ, lịch sử sẽ hiện ở đây.')}
  </div>`;
  bindLazy(view);
}

/* ── tài khoản ──────────────────────────── */
function viewAccount() {
  const view = $('#view');
  const u = currentUser();
  if (u) {
    const favs = DB.get(K.fav, []).length;
    const hist = DB.get(K.hist, []).length;
    const cms = Object.values(cmAll()).reduce((a, b) => a + b.length, 0);
    view.innerHTML = `<div class="wrap-page">
      <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>Tài khoản</span></div>
      <h1 class="page-title">Xin chào, ${esc(u.name)}</h1>
      <p class="page-sub">Tài khoản được lưu trên chính thiết bị này</p>
      <div class="card-panel">
        <div class="kv">
          <div><div class="k">Yêu thích</div><div class="v">${num(favs)}</div></div>
          <div><div class="k">Đã xem</div><div class="v">${num(hist)}</div></div>
          <div><div class="k">Bình luận</div><div class="v">${num(cms)}</div></div>
        </div>
        <div class="row-actions">
          <a class="btn sm ghost" href="#/yeu-thich">Xem yêu thích</a>
          <a class="btn sm ghost" href="#/lich-su">Xem lịch sử</a>
          <button class="btn sm ghost" type="button" id="logout">Đăng xuất</button>
        </div>
      </div>
      <div class="card-panel">
        <h3>Ghi chú</h3>
        <p style="font-size:.85rem;color:var(--text-2);line-height:1.7">
          Tài khoản, bình luận, danh sách yêu thích và lịch sử xem đang lưu ngay trên trình duyệt của bạn.
          Đổi máy hoặc xoá dữ liệu trình duyệt thì những mục này sẽ mất — phim vẫn xem bình thường.
        </p>
      </div>
    </div>`;
    return;
  }

  view.innerHTML = `<div class="wrap-page">
    <div class="form-card">
      <div class="tabs" id="authTabs">
        <button type="button" class="on" data-tab="login">Đăng nhập</button>
        <button type="button" data-tab="reg">Tạo tài khoản</button>
      </div>
      <h2 id="authTitle">Đăng nhập</h2>
      <p class="hint">Đăng nhập để bình luận và giữ danh sách yêu thích của bạn.</p>
      <div class="field"><label for="aName">Tên</label><input id="aName" type="text" autocomplete="username" placeholder="vd: khoind"></div>
      <div class="field"><label for="aPw">Mật khẩu</label><input id="aPw" type="password" autocomplete="current-password" placeholder="từ 4 ký tự"></div>
      <button class="btn primary" type="button" id="authGo">Đăng nhập</button>
      <p class="form-msg" id="authMsg"></p>
    </div>
  </div>`;

  let mode = 'login';
  const msg = $('#authMsg');
  $$('#authTabs button').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.tab;
    $$('#authTabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#authTitle').textContent = mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản';
    $('#authGo').textContent = mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản';
    msg.textContent = '';
  }));
  $('#authGo').addEventListener('click', () => {
    const name = $('#aName').value, pw = $('#aPw').value;
    const r = mode === 'login' ? loginUser(name, pw) : registerUser(name, pw);
    if (r.err) { msg.className = 'form-msg err'; msg.textContent = r.err; return; }
    msg.className = 'form-msg ok';
    msg.textContent = 'Xong!';
    syncAccountBtn();
    setTimeout(() => { location.hash = '#/tai-khoan'; route(); }, 300);
  });
}

/* ── quản trị ───────────────────────────── */
async function viewAdmin() {
  const view = $('#view');
  const favs = DB.get(K.fav, []).length;
  const hist = DB.get(K.hist, []).length;
  const cms = Object.values(cmAll()).reduce((a, b) => a + b.length, 0);
  const adultOK = DB.get(K.adult, false);
  const user = currentUser();

  view.innerHTML = `<div class="wrap-page">
    <div class="crumb"><a href="#/">Trang chủ</a><span class="sep">/</span><span>Quản trị</span></div>
    <h1 class="page-title">Bảng điều khiển</h1>
    <p class="page-sub">Kiểm tra nguồn phim, xem thống kê, bật/tắt khu 18+</p>

    <div class="card-panel">
      <h3>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>
        Nguồn phim
      </h3>
      <div id="srcList">
        <div class="src-row"><span class="src-dot"></span><span class="src-name">Đang kiểm tra…</span></div>
      </div>
      <div class="row-actions"><button class="btn sm ghost" type="button" id="srcTest">Kiểm tra lại</button></div>
    </div>

    <div class="card-panel">
      <h3>Thống kê</h3>
      <div class="kv">
        <div><div class="k">Người dùng</div><div class="v">${num(Object.keys(DB.get(K.users, {})).length)}</div></div>
        <div><div class="k">Yêu thích</div><div class="v">${num(favs)}</div></div>
        <div><div class="k">Lịch sử</div><div class="v">${num(hist)}</div></div>
        <div><div class="k">Bình luận</div><div class="v">${num(cms)}</div></div>
      </div>
    </div>

    <div class="card-panel">
      <h3>Cài đặt</h3>
      <div class="src-row"><span class="src-name">Khu phim 18+</span>
        <span class="src-tag">${adultOK ? 'đang bật' : 'đang tắt'}</span>
        <button class="btn sm ghost" type="button" id="toggle18">${adultOK ? 'Tắt' : 'Bật'}</button>
      </div>
      <div class="src-row"><span class="src-name">Tài khoản đăng nhập</span>
        <span class="src-tag">${user ? esc(user.name) : 'chưa đăng nhập'}</span>
      </div>
      <div class="row-actions">
        <button class="btn sm ghost" type="button" id="clearFav">Xoá yêu thích</button>
        <button class="btn sm ghost" type="button" id="clearHist2">Xoá lịch sử</button>
        <button class="btn sm ghost" type="button" id="clearCm">Xoá bình luận</button>
      </div>
    </div>
  </div>`;

  const testSources = async () => {
    const box = $('#srcList');
    box.innerHTML = '<div class="src-row"><span class="src-dot"></span><span class="src-name">Đang kiểm tra…</span></div>';
    const rows = [];
    for (const kind of ['main', 'adult']) {
      for (const [i, base] of CFG.kinds[kind].bases.entries()) {
        const label = `${kind === 'adult' ? '18+' : 'Phim'} · tuyến ${i + 1}`;
        let ok = false, total = 0;
        try {
          const u = new URL(base, location.origin);
          u.searchParams.set('ac', 'list');
          const r = await fetch(u.toString(), { headers: { Accept: 'application/json' } });
          const d = await r.json();
          ok = !!(d && (d.list || d.class));
          total = parseInt(d && d.total || 0, 10);
        } catch (_) {}
        rows.push(`<div class="src-row">
          <span class="src-dot ${ok ? 'ok' : 'bad'}"></span>
          <span class="src-name">${esc(label)} · <code style="color:var(--text-3);font-size:.78rem">${esc(base)}</code></span>
          <span class="src-tag">${ok ? num(total) + ' phim' : 'không phản hồi'}</span>
        </div>`);
      }
    }
    box.innerHTML = rows.join('');
  };
  testSources();
  $('#srcTest').addEventListener('click', testSources);
  $('#toggle18').addEventListener('click', () => {
    DB.set(K.adult, !DB.get(K.adult, false));
    toast(DB.get(K.adult, false) ? 'Đã bật khu 18+' : 'Đã tắt khu 18+');
    viewAdmin();
  });
  $('#clearFav').addEventListener('click', () => { DB.set(K.fav, []); toast('Đã xoá danh sách yêu thích'); viewAdmin(); });
  $('#clearHist2').addEventListener('click', () => { DB.set(K.hist, []); toast('Đã xoá lịch sử xem'); viewAdmin(); });
  $('#clearCm').addEventListener('click', () => { DB.set(K.cm, {}); toast('Đã xoá bình luận'); viewAdmin(); });
}

/* ── router ─────────────────────────────── */
function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathStr, qs] = raw.split('?');
  const parts = pathStr.split('/').filter(Boolean);
  const q = new URLSearchParams(qs || '');
  const head = parts[0] || '';

  closeMenu();
  window.scrollTo({ top: 0 });
  $$('#nav a').forEach(a => a.classList.remove('on'));
  if (head === '' ) { const n = $('#nav a[data-nav="home"]'); if (n) n.classList.add('on'); }
  if (head === 'danh-sach') {
    const gq = q.get('g');
    const k = q.get('k') === 'adult' ? '18' : (gq === '2' ? 'bo' : gq === '1' ? 'le' : gq === '4' ? 'hh' : '');
    const n = $(`#nav a[data-nav="${k}"]`); if (n) n.classList.add('on');
  }
  if (head === 'danh-sach-vn' || head === 'phim-vn') { const n = $('#nav a[data-nav="vn"]'); if (n) n.classList.add('on'); }

  clearPlayer();
  curItem = null;
  curGroups = [];

  if (!head) return viewHome();
  if (head === 'phim') return viewDetail(decodeURIComponent(parts[1] || ''), q.get('k') === 'adult' ? 'adult' : 'main');
  if (head === 'phim-vn') return viewDetailVn(decodeURIComponent(parts[1] || ''));
  if (head === 'danh-sach') return viewList(q);
  if (head === 'danh-sach-vn') return viewListVn(q);
  if (head === 'tim-kiem') return viewSearch(q);
  if (head === 'yeu-thich') return viewFavs();
  if (head === 'lich-su') return viewHist();
  if (head === 'tai-khoan') return viewAccount();
  if (head === 'quan-tri') return viewAdmin();
  return viewHome();
}

/* ── sự kiện toàn cục ───────────────────── */
function closeMenu() {
  const nav = $('#nav');
  if (nav) nav.classList.remove('open');
  const b = $('#menuBtn');
  if (b) b.setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', e => {
  // menu mobile
  if (e.target.closest('#menuBtn')) {
    const nav = $('#nav');
    nav.classList.toggle('open');
    $('#menuBtn').setAttribute('aria-expanded', nav.classList.contains('open') ? 'true' : 'false');
    return;
  }

  // nút tim
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) {
    e.preventDefault();
    e.stopPropagation();
    const key = favBtn.dataset.fav;
    const item = POOL.get(key);
    if (!item) return;
    const on = toggleFav(item);
    favBtn.classList.toggle('on', on);
    $$(`[data-fav="${key}"]`).forEach(b => {
      b.classList.toggle('on', on);
      const svg = b.querySelector('svg');
      if (svg) svg.setAttribute('fill', on ? 'currentColor' : 'none');
      const lab = b.querySelector('.fav-label');
      if (lab) lab.textContent = on ? 'Đã yêu thích' : 'Yêu thích';
    });
    return;
  }

  // cuộn hàng ngang
  const navBtn = e.target.closest('.row-nav');
  if (navBtn) {
    const wrap = navBtn.closest('.row-wrap');
    const row = wrap && wrap.querySelector('.row');
    if (row) row.scrollBy({ left: (navBtn.classList.contains('next') ? 1 : -1) * Math.round(row.clientWidth * 0.86), behavior: 'smooth' });
    return;
  }

  // mở kho 18+
  if (e.target.closest('[data-open18]')) { askAdult('list'); return; }

  // thử lại
  if (e.target.closest('[data-retry]')) { route(); return; }

  // xoá bình luận
  const del = e.target.closest('[data-cmdel]');
  if (del && curCmKey) {
    delComment(curCmKey, Number(del.dataset.cmdel));
    renderComments(curCmKey);
    return;
  }
});

/* chọn tập / đổi nguồn phát */
document.addEventListener('click', epClickHandler);

/* gửi bình luận */
document.addEventListener('click', e => {
  if (!e.target.closest('#cmSend')) return;
  const box = $('#cmBody');
  if (!box) return;
  if (!curCmKey) return;
  if (!currentUser()) { toast('Đăng nhập để bình luận nhé'); location.hash = '#/tai-khoan'; return; }
  const r = addComment(curCmKey, box.value);
  if (r.err) { toast(r.err); return; }
  box.value = '';
  renderComments(curCmKey);
  toast('Đã gửi bình luận');
});

/* 18+ modal */
document.addEventListener('click', e => {
  if (e.target.closest('#adultYes')) {
    DB.set(K.adult, true);
    $('#adultModal').hidden = true;
    location.hash = '#/danh-sach?k=adult&c=0';
    route();
    return;
  }
  if (e.target.closest('#adultNo')) {
    $('#adultModal').hidden = true;
    location.hash = '#/';
    route();
  }
});

/* đăng xuất */
document.addEventListener('click', e => {
  if (!e.target.closest('#logout')) return;
  DB.set(K.user, null);
  syncAccountBtn();
  toast('Đã đăng xuất');
  viewAccount();
});

/* xoá lịch sử */
document.addEventListener('click', e => {
  if (!e.target.closest('#clearHist')) return;
  DB.set(K.hist, []);
  toast('Đã xoá lịch sử xem');
  viewHist();
});

/* ô tìm kiếm */
document.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  const clr = $('#clr');
  if (clr) clr.hidden = !e.target.value;
});

document.addEventListener('submit', e => {
  if (e.target.id !== 'searchForm') return;
  e.preventDefault();
  const kw = ($('#q').value || '').trim();
  if (!kw) return;
  closeMenu();
  location.hash = '#/tim-kiem?q=' + encodeURIComponent(kw);
});

document.addEventListener('click', e => {
  if (!e.target.closest('#clr')) return;
  const q = $('#q');
  q.value = '';
  $('#clr').hidden = true;
  q.focus();
});

/* header đổ bóng khi cuộn */
window.addEventListener('scroll', () => {
  const hd = $('#hd');
  if (hd) hd.classList.toggle('solid', window.scrollY > 20);
}, { passive: true });

/* ── khởi động ──────────────────────────── */
window.addEventListener('hashchange', route);
syncAccountBtn();
route();
