// Mapa de rotas em SVG (funciona offline): arcos de grande círculo, zoom com dois dedos / roda.
let AP = null, LAND = null;
export async function loadGeo() {
  if (!AP) [AP, LAND] = await Promise.all([fetch('data/airports.json').then((r) => r.json()), fetch('data/land.json').then((r) => r.json())]);
  return AP;
}
// códigos IATA (3 letras) ou ICAO (4 letras: os da aviação geral sem IATA vêm de airportsdata, Europa)
const rec = (c) => (!AP || !c ? null : AP[c] && c !== '_icao' ? AP[c] : AP[AP._icao?.[c]] || null);
export const tzOf = (c) => rec(c)?.[5] || null;
export const airport = (c) => { const r = rec(c); return r ? { la: r[0], lo: r[1], n: r[2], c: r[3], k: r[4] } : null; };

const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const R = Math.PI / 180;
const merc = (la) => Math.log(Math.tan(Math.PI / 4 + Math.max(-80, Math.min(80, la)) * R / 2));

/** routes: [{a, b, n, esc}] ; ops: Map(código → {n}) */
export function drawMap(wrap, routes, ops) {
  wrap.replaceChildren();
  const codes = [...ops.keys()].filter((c) => airport(c));
  if (!codes.length) { wrap.innerHTML = '<p class="muted pad">Sem voos neste período.</p>'; return; }
  const lats = codes.map((c) => airport(c).la), lons = codes.map((c) => airport(c).lo);
  const padX = Math.max(8, (Math.max(...lons) - Math.min(...lons)) * 0.2), padY = Math.max(5, (Math.max(...lats) - Math.min(...lats)) * 0.15);
  const box = [Math.min(...lons) - padX, Math.min(...lats) - padY, Math.max(...lons) + padX, Math.max(...lats) + padY];
  const W = 1000; let y0 = merc(box[3]), y1 = merc(box[1]);
  // proporção agradável no telemóvel: altura entre 65% e 120% da largura
  const span = () => (box[2] - box[0]) * R;
  if (y0 - y1 < span() * 0.65) { const add = (span() * 0.65 - (y0 - y1)) / 2; y0 += add; y1 -= add; }
  if (y0 - y1 > span() * 1.2) { const add = ((y0 - y1) / 1.2 / R - (box[2] - box[0])) / 2; box[0] -= add; box[2] += add; }
  const H = Math.round(W * (y0 - y1) / span());
  const px = (lo, la) => [((lo - box[0]) / (box[2] - box[0])) * W, ((merc(la) - y0) / (y1 - y0)) * H];
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Mapa de rotas' });
  let vb = [0, 0, W, H];
  const gL = el('g'), gR = el('g'), gA = el('g'); svg.append(gL, gR, gA);
  const inBox = (ring) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < ring.length; i += 2) { a = Math.min(a, ring[i]); b = Math.max(b, ring[i]); c = Math.min(c, ring[i + 1]); d = Math.max(d, ring[i + 1]); } return !(b < box[0] - 30 || a > box[2] + 30 || d < box[1] - 20 || c > box[3] + 20); };
  let d = '';
  for (const ring of LAND) {
    if (!inBox(ring)) continue;
    d += 'M';
    for (let i = 0; i < ring.length; i += 2) { const p = px(ring[i], ring[i + 1]); d += (i ? 'L' : '') + p[0].toFixed(1) + ',' + p[1].toFixed(1); }
    d += 'Z';
  }
  gL.appendChild(el('path', { class: 'land', d }));
  const arc = (a, b, n = 48) => {
    const v = (lo, la) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
    const A = v(a.lo, a.la), B = v(b.lo, b.la);
    const dd = Math.acos(Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = Math.sin(dd) || 1, k1 = Math.sin((1 - t) * dd) / s, k2 = Math.sin(t * dd) / s;
      const x = k1 * A[0] + k2 * B[0], y = k1 * A[1] + k2 * B[1], z = k1 * A[2] + k2 * B[2];
      pts.push(px(Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R));
    }
    return 'M' + pts.map((p) => p.map((q) => q.toFixed(1)).join(',')).join('L');
  };
  const maxR = Math.max(1, ...routes.map((r) => r.n));
  for (const r of [...routes].sort((p, q) => p.n - q.n)) {
    const A = airport(r.a), B = airport(r.b); if (!A || !B) continue;
    const p = el('path', { class: 'route' + (r.esc === r.n ? ' esc' : ''), d: arc(A, B), 'data-sw': (1 + 3 * r.n / maxR).toFixed(2) });
    const t = el('title'); t.textContent = `${r.a} ⇄ ${r.b}: ${r.n} voo(s)`; p.appendChild(t); gR.appendChild(p);
  }
  const maxO = Math.max(1, ...codes.map((c) => ops.get(c).n));
  for (const c of codes) {
    const A = airport(c); const [x, y] = px(A.lo, A.la); const o = ops.get(c);
    const g = el('g'); const rr = 2.5 + 4 * Math.sqrt(o.n / maxO);
    g.appendChild(el('circle', { class: 'ap', cx: x, cy: y, 'data-r': rr, 'data-sw': 1.2 }));
    const l = el('text', { class: 'lbl', 'data-x': x, 'data-y': y, 'data-off': rr + 2 }); l.textContent = c; g.appendChild(l);
    const t = el('title'); t.textContent = `${c} – ${A.n} (${A.c}): ${o.n}`; g.appendChild(t);
    gA.appendChild(g);
  }
  const rescale = () => {
    const k = vb[2] / (svg.clientWidth || W);
    svg.querySelectorAll('[data-r]').forEach((e) => e.setAttribute('r', e.dataset.r * k));
    svg.querySelectorAll('[data-sw]').forEach((e) => e.setAttribute('stroke-width', e.dataset.sw * k));
    svg.querySelectorAll('text').forEach((e) => { e.setAttribute('font-size', 11 * k); e.setAttribute('x', +e.dataset.x + e.dataset.off * k); e.setAttribute('y', +e.dataset.y + 4 * k); e.style.strokeWidth = 3 * k; });
  };
  const setVB = () => { svg.setAttribute('viewBox', vb.join(' ')); rescale(); };
  const zoom = (f, cx = vb[0] + vb[2] / 2, cy = vb[1] + vb[3] / 2) => {
    const w = Math.min(W, Math.max(W / 20, vb[2] * f)), h = w * H / W;
    vb = [cx - (cx - vb[0]) * w / vb[2], cy - (cy - vb[1]) * h / vb[3], w, h]; setVB();
  };
  const ctr = document.createElement('div'); ctr.className = 'zoom';
  for (const [lab, fn] of [['+', () => zoom(0.6)], ['−', () => zoom(1 / 0.6)], ['⟲', () => { vb = [0, 0, W, H]; setVB(); }]]) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = lab; b.onclick = fn; ctr.appendChild(b);
  }
  const pts = new Map(); let lastD = 0;
  const toSvg = (e) => { const r = svg.getBoundingClientRect(); return [vb[0] + (e.clientX - r.left) / r.width * vb[2], vb[1] + (e.clientY - r.top) / r.height * vb[3]]; };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
  svg.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    const r = svg.getBoundingClientRect();
    if (pts.size === 1) { vb[0] -= (e.clientX - prev[0]) / r.width * vb[2]; vb[1] -= (e.clientY - prev[1]) / r.height * vb[3]; setVB(); } else if (pts.size === 2) {
      const [a, b] = [...pts.values()]; const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastD) { const m = toSvg({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }); zoom(lastD / dist, m[0], m[1]); }
      lastD = dist;
    }
  });
  const up = (e) => { pts.delete(e.pointerId); lastD = 0; };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', (e) => { e.preventDefault(); const m = toSvg(e); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, m[0], m[1]); }, { passive: false });
  wrap.append(svg, ctr);
  requestAnimationFrame(rescale);
  new ResizeObserver(rescale).observe(svg);
}
