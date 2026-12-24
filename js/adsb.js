// Teste (experimental): horas de calços, descolagem e aterragem a partir de dados públicos de ADS-B.
// Só se envia a matrícula/código do avião e a data. Nada é guardado; o resultado serve para decidir se vale a pena integrar.
import * as M from './model.js';
import { S } from './model.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const p2 = (n) => String(n).padStart(2, '0');
const hhmmZ = (ms) => { const d = new Date(ms); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}Z`; };
const regN = (r) => { let t = String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (/^[A-Z]{3}$/.test(t)) t = 'CS' + t; return t.length > 2 ? t.slice(0, 2) + '-' + t.slice(2) : t; };

/** Voos recentes da escala com matrícula (hoje e os 3 dias anteriores). */
function recent() {
  const t = M.todayISO(), from = M.addDays(t, -3);
  return S.roster.legs.filter((l) => !l.self_dhc && l.date >= from && l.date <= t && l.flight)
    .sort((a, b) => (b.date + (b.dep_t || '')).localeCompare(a.date + (a.dep_t || ''))).slice(0, 12);
}

export function card() {
  const L = recent(), U = UI;
  return `<section class="card"><h2>Teste das horas por ADS-B <span class="badge">experimental</span></h2>
    <p class="small">Procura o voo em fontes públicas de ADS-B e mostra as horas que se conseguem tirar: saída de calços, descolagem, aterragem e chegada a calços. Só envia a matrícula e a data. Nada fica guardado nem muda a caderneta.</p>
    ${L.length ? `<label class="f">Voo da escala<select id="axleg">${L.map((l, i) => `<option value="${i}">${esc(l.date.slice(8))}/${esc(l.date.slice(5, 7))} ${esc(l.flight)} ${esc(l.dep)}→${esc(l.arr)} ${esc(l.dep_t || '')}${l.reg ? ' · ' + esc(M.regFmt(l.reg)) : ''}</option>`).join('')}</select></label>` : ''}
    <div class="grid2"><label class="f">Matrícula<input id="axreg" autocapitalize="characters" placeholder="CS-TVH" value="${esc(U.reg || (L[0] ? M.regFmt(L[0].reg || '') : ''))}"></label>
      <label class="f">Data<input id="axdate" type="date" value="${esc(U.date || (L[0] ? L[0].date : M.todayISO()))}"></label></div>
    <div class="grid2"><label class="f">Origem<input id="axdep" maxlength="4" autocapitalize="characters" value="${esc(U.dep || (L[0]?.dep || ''))}"></label><label class="f">Destino<input id="axarr" maxlength="4" autocapitalize="characters" value="${esc(U.arr || (L[0]?.arr || ''))}"></label></div>
    <label class="f">Código ICAO do avião <small>(opcional, 6 caracteres, ex.: 4951c8; se vazio, a app procura-o)</small><input id="axhex" maxlength="6" autocomplete="off" value="${esc(U.hex || '')}"></label>
    <details class="small"><summary>Conta OpenSky (opcional)</summary><p class="note">Sem conta o OpenSky pode recusar. Com uma conta gratuita em opensky-network.org, cria um “API client” e cola aqui o client id e o secret. Ficam só neste dispositivo.</p>
      <label class="btn" role="button" tabindex="0">Carregar credentials.json<input type="file" id="axcred" accept=".json,application/json" hidden></label>
      <label class="f">Client id<input id="axcid" autocomplete="off" value="${esc(S.settings.oskId || '')}"></label><label class="f">Client secret<input id="axcs" type="password" autocomplete="off" value="${esc(S.settings.oskSecret || '')}"></label></details>
    <div class="btns"><button class="btn primary" data-ax="run">Testar</button><button class="btn" data-ax="copy">Copiar resultado</button></div>
    <div id="axout" class="calcout small" role="status"></div></section>`;
}
const UI = {};
let LOG = [];

async function fetchJSON(url, opt = {}, ms = 12000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { ...opt, signal: ac.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch { /* */ }
    return { ok: r.ok, status: r.status, json: j, text: txt };
  } catch (e) { return { ok: false, status: 0, err: e.name === 'AbortError' ? 'sem resposta (12 s)' : 'bloqueado pelo browser ou sem rede (CORS?)' }; } finally { clearTimeout(t); }
}

/** matrícula → código ICAO de 24 bits (hex) */
async function hexOf(reg) {
  const a = await fetchJSON(`https://hexdb.io/reg-hex?reg=${encodeURIComponent(reg)}`);
  if (a.ok && /^[0-9A-F]{6}$/i.test((a.text || '').trim())) { log('hexdb.io', 'ok', `${reg} = ${a.text.trim().toLowerCase()}`); return a.text.trim().toLowerCase(); }
  log('hexdb.io', a.ok ? 'sem dados' : 'falhou', a.err || `HTTP ${a.status}`);
  const b = await fetchJSON(`https://api.adsbdb.com/v0/aircraft/${encodeURIComponent(reg)}`);
  const h = b.json?.response?.aircraft?.mode_s;
  if (h) { log('adsbdb.com', 'ok', `${reg} = ${h.toLowerCase()}`); return h.toLowerCase(); }
  log('adsbdb.com', b.ok ? 'sem dados' : 'falhou', b.err || `HTTP ${b.status}`);
  return '';
}

// ---- pontos [ms, lat, lon, ground(bool), gs(kt)] → horas ----
const dist = (a, b, c, d) => { const R = 6371, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r * Math.cos(((a + c) / 2) * r); return R * Math.hypot(x, y); };
function analyse(pts, dep, arr) {
  pts = pts.filter((p) => p[0] && p[1] != null).sort((a, b) => a[0] - b[0]);
  if (!pts.length) return null;
  const P = (c) => M.posOf(c); const pd = P(dep), pa = P(arr);
  const near = (p, q, km) => q && dist(p[1], p[2], q.la, q.lo) <= km;
  // descolagem: primeira passagem chão → ar perto da origem; aterragem: primeira ar → chão perto do destino depois disso
  let to = null, ld = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (!to && a[3] && !b[3] && (!pd || near(a, pd, 8))) to = { t: b[0], gap: Math.round((b[0] - a[0]) / 1000) };
    if (to && !ld && !a[3] && b[3] && b[0] > to.t && (!pa || near(b, pa, 8))) ld = { t: b[0], gap: Math.round((b[0] - a[0]) / 1000) };
  }
  // calços: primeiro movimento no chão antes da descolagem; último movimento no chão depois da aterragem
  const g = pts.filter((p) => p[3]);
  const gBefore = to ? g.filter((p) => p[0] < to.t && (!pd || near(p, pd, 6))) : [];
  const gAfter = ld ? g.filter((p) => p[0] >= ld.t && (!pa || near(p, pa, 6))) : [];
  const off = gBefore.find((p, i) => p[4] != null && p[4] > 3 && i > 0) || null;
  let on = null; for (let i = gAfter.length - 1; i > 0; i--) if (gAfter[i - 1][4] != null && gAfter[i - 1][4] > 3) { on = gAfter[i]; break; }
  return { n: pts.length, nGround: g.length, first: pts[0][0], last: pts[pts.length - 1][0], to, ld, off: off && { t: off[0], seen: gBefore.length }, on: on && { t: on[0], seen: gAfter.length } };
}
function fmtA(a) {
  if (!a) return 'sem pontos';
  const q = (x, lbl) => x ? `${lbl} <b>${hhmmZ(x.t)}</b>${x.gap != null && x.gap > 60 ? ` <small>(intervalo de ${Math.round(x.gap / 60)} min nos dados)</small>` : ''}` : `${lbl} —`;
  return `${a.n} pontos (${a.nGround} no chão), ${hhmmZ(a.first)}–${hhmmZ(a.last)}<br>${q(a.off, 'Calços (saída)')} · ${q(a.to, 'Descolagem')} · ${q(a.ld, 'Aterragem')} · ${q(a.on, 'Calços (chegada)')}`;
}

// readsb (adsb.fi, airplanes.live, adsb.lol): trace_full_<hex>.json → [ms, lat, lon, ground, gs]
const readsb = (j) => (j && Array.isArray(j.trace) ? j.trace.map((p) => [(j.timestamp + p[0]) * 1000, p[1], p[2], p[3] === 'ground', p[4]]) : null);
async function tryReadsb(host, hex, date) {
  const sub = hex.slice(-2); const [y, m, d] = date.split('-');
  const urls = [`https://${host}/globe_history/${y}/${m}/${d}/traces/${sub}/trace_full_${hex}.json`, `https://${host}/data/traces/${sub}/trace_full_${hex}.json`];
  for (const u of urls) {
    const r = await fetchJSON(u); const pts = r.ok ? readsb(r.json) : null;
    const tag = `${host}${u.includes('globe_history') ? ' (histórico)' : ' (últimas horas)'}`;
    if (pts && pts.length) { const dayPts = pts.filter((p) => new Date(p[0]).toISOString().slice(0, 10) === date); log(tag, dayPts.length ? 'ok' : 'sem dados do dia', `${dayPts.length} pontos neste dia`); if (dayPts.length) return dayPts; }
    else log(tag, r.ok ? 'sem dados' : 'falhou', r.err || `HTTP ${r.status}`);
  }
  return null;
}
async function tryOpenSky(hex, date) {
  const H = {}; const cid = S.settings.oskId, cs = S.settings.oskSecret;
  if (cid && cs) {
    const t = await fetchJSON('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=client_credentials&client_id=${encodeURIComponent(cid)}&client_secret=${encodeURIComponent(cs)}` });
    if (t.json?.access_token) { H.Authorization = 'Bearer ' + t.json.access_token; log('OpenSky (conta)', 'ok', 'sessão aberta'); } else log('OpenSky (conta)', 'falhou', t.err || `HTTP ${t.status}`);
  }
  const b = Math.floor(Date.parse(date + 'T00:00:00Z') / 1000), e = b + 86400;
  const f = await fetchJSON(`https://opensky-network.org/api/flights/aircraft?icao24=${hex}&begin=${b}&end=${e}`, { headers: H });
  const fl = Array.isArray(f.json) ? f.json : [];
  log('OpenSky voos', f.ok ? (fl.length ? 'ok' : 'sem dados (só no dia seguinte)') : 'falhou', f.err || (f.ok ? fl.map((x) => `${(x.callsign || '').trim()} ${x.estDepartureAirport || '?'}→${x.estArrivalAirport || '?'} ${hhmmZ(x.firstSeen * 1000)}–${hhmmZ(x.lastSeen * 1000)}`).join(' · ') : `HTTP ${f.status}`));
  const pts = [];
  for (const x of fl.slice(0, 6)) {
    const tr = await fetchJSON(`https://opensky-network.org/api/tracks/all?icao24=${hex}&time=${x.firstSeen}`, { headers: H });
    if (tr.json?.path) pts.push(...tr.json.path.map((p) => [p[0] * 1000, p[1], p[2], !!p[5], null]));
    else { log('OpenSky trajecto', 'falhou', tr.err || `HTTP ${tr.status}`); break; }
  }
  if (pts.length) log('OpenSky trajecto', 'ok', `${pts.length} pontos`);
  return pts.length ? pts : null;
}
function log(src, st, msg) { LOG.push({ src, st, msg }); render(); }
let RES = [];
function render() {
  const o = $('#axout'); if (!o) return;
  o.innerHTML = `<ul class="list">${LOG.map((l) => `<li class="row"><span class="n">${l.st === 'ok' ? '✓' : l.st.startsWith('sem') ? '…' : '✗'}</span><span><b>${esc(l.src)}</b><small style="white-space:normal">${esc(l.st)} · ${esc(l.msg)}</small></span><span class="v"></span></li>`).join('')}</ul>`
    + RES.map((r) => `<p><b>${esc(r.src)}</b>: ${fmtA(r.a)}</p>`).join('');
}
async function run() {
  const reg = regN($('#axreg').value), date = $('#axdate').value, dep = $('#axdep').value.trim().toUpperCase(), arr = $('#axarr').value.trim().toUpperCase();
  Object.assign(UI, { reg, date, dep, arr });
  const cid = $('#axcid')?.value.trim(), cs = $('#axcs')?.value.trim();
  if (cid !== (S.settings.oskId || '') || cs !== (S.settings.oskSecret || '')) { S.settings.oskId = cid; S.settings.oskSecret = cs; await M.save('settings'); }
  LOG = []; RES = []; render();
  if (!reg || !date) { log('Teste', 'falhou', 'indica a matrícula e a data'); return; }
  const hx = ($('#axhex')?.value || '').trim().toLowerCase(); UI.hex = hx;
  const hex = /^[0-9a-f]{6}$/.test(hx) ? hx : await hexOf(reg); if (!hex) { log('Teste', 'falhou', 'não consegui o código do avião'); return; }
  for (const h of ['globe.adsb.fi', 'globe.airplanes.live', 'globe.adsb.lol']) { const p = await tryReadsb(h, hex, date); if (p) { RES.push({ src: h, a: analyse(p, dep, arr) }); render(); } }
  const o = await tryOpenSky(hex, date); if (o) { RES.push({ src: 'OpenSky', a: analyse(o, dep, arr) }); render(); }
  log('Teste', 'ok', `terminado · ${reg} ${date} ${dep}→${arr} (as horas estão em UTC; compara com o ACARS ou a Caderneta do PortalDOV)`);
}
function report() {
  return [`Teste ADS-B ${UI.reg || ''} ${UI.date || ''} ${UI.dep || ''}-${UI.arr || ''}`, ...LOG.map((l) => `${l.src}: ${l.st} · ${l.msg}`),
    ...RES.map((r) => `${r.src}: ${r.a ? `${r.a.n} pontos (${r.a.nGround} chão); calços ${r.a.off ? hhmmZ(r.a.off.t) : '—'}, desc. ${r.a.to ? hhmmZ(r.a.to.t) : '—'}, aterr. ${r.a.ld ? hhmmZ(r.a.ld.t) : '—'}, calços ${r.a.on ? hhmmZ(r.a.on.t) : '—'}` : 'sem pontos'}`)].join('\n');
}
export function init(toast) {
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-ax]'); if (!b) return;
    if (b.dataset.ax === 'run') { b.disabled = true; try { await run(); } finally { b.disabled = false; } }
    if (b.dataset.ax === 'copy') { try { await navigator.clipboard.writeText(report()); toast('Resultado copiado: cola-o na conversa'); } catch { toast('Não foi possível copiar'); } }
  });
  document.addEventListener('change', async (ev) => {
    if (ev.target.id === 'axcred') {
      const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (typeof j.clientId !== 'string' || typeof j.clientSecret !== 'string') throw new Error();
        S.settings.oskId = j.clientId.trim(); S.settings.oskSecret = j.clientSecret.trim(); await M.save('settings');
        $('#axcid').value = S.settings.oskId; $('#axcs').value = S.settings.oskSecret;
        toast('Credenciais do OpenSky guardadas só neste dispositivo. Já podes apagar o ficheiro.', 5000);
      } catch { toast('Este ficheiro não é o credentials.json do OpenSky.'); }
      return;
    }
    if (ev.target.id !== 'axleg') return; const l = recent()[+ev.target.value]; if (!l) return;
    $('#axreg').value = M.regFmt(l.reg || ''); $('#axdate').value = l.date; $('#axdep').value = l.dep; $('#axarr').value = l.arr;
  });
}
export { analyse };
