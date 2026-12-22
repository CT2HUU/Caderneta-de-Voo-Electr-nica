// Pedidos de upgrade e jumpseat: os que os colegas fazem nos voos do piloto e os que o piloto faz a colegas.
// Os voos vêm da escala (iCal ou PDF do planeamento); os pedidos ficam em S.pedidos (IndexedDB, entram na cópia de segurança).
// Aprovar é sempre possível: a ordem de aprovação (que se muda a arrastar) decide quem fica dentro dos jumpseats do avião,
// que só se sabe ao certo 45 min antes da partida, quando o piloto confirma a matrícula do dia.
import * as M from './model.js';
import { S } from './model.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const p2 = (n) => String(n).padStart(2, '0');
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dObj = (iso) => new Date(iso + 'T12:00:00Z');
const fmtD = (iso) => { if (!iso) return ''; const d = dObj(iso); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}`; };
const sum = (a) => a.reduce((n, r) => n + (Number(r.pax) || 1), 0);

// ---------- tabela de jumpseats por matrícula (FCAP TAP MIS-FLD/CAB, 26 AUG 26) e regras ----------
export const JSG = [
  { regs: 'TTP', ck: 2, cb: 1, crew: '2 PNT, 3 PNC' },
  { regs: 'TTR TTS', ck: 1, cb: 0, crew: '2 PNT, 3 PNC' },
  { regs: 'TJE TJF TJH TJI TJJ TJK TJL TJM TJN', ck: 2, cb: 1, crew: '2 PNT, 5 PNC' },
  { regs: 'TJO TJP TJQ TJR TJS TJT TJU', ck: 2, cb: 2, crew: '2 PNT, 5 PNC' },
  { regs: 'TNJ TNK TNL TNM TNN TNQ TNR TNS TNT TNU TNV TNW TNX TNY ' + [...'ABCDEFGHIJKLMNOPQRSTUV'].map((c) => 'TV' + c).join(' '), ck: 2, cb: 2, crew: '2 PNT, 4 PNC' },
  { regs: [...'ABCDEFGHIJKLM'].map((c) => 'TX' + c).join(' '), ck: 2, cb: 3, crew: '2 PNT, 4 PNC' },
];
const JST = {}; JSG.forEach((g) => g.regs.split(' ').forEach((r) => { JST['CS-' + r] = g; }));
export const normReg = (x) => { let t = String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (/^[A-Z]{3}$/.test(t)) t = 'CS' + t; return t.length > 2 ? t.slice(0, 2) + '-' + t.slice(2) : t; };
export const jsOf = (reg) => JST[normReg(reg)] || null;
export const normFn = (s) => { const t = String(s || '').toUpperCase().replace(/\s/g, ''); const m = t.match(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])0*(\d+)([A-Z]?)$/); return m ? m[1] + m[2] + m[3] : t; };
export const keyOf = (fn, date) => `${date}|${normFn(fn)}`;

const RXT = { UPG: 'Upgrade', JSK: 'Jumpseat cockpit', JSC: 'Jumpseat cabine' };
const RXS = { pend: 'Pendente', ok: 'Aprovado', no: 'Recusado', cx: 'Cancelado' };
const TXS = { draft: 'Por pedir', sent: 'Pedido enviado', ok: 'Aceite', no: 'Recusado', done: 'Utilizado', cx: 'Cancelado' };
const COMP = { TAP: 'TAP', PGA: 'PGA', SATA: 'SATA', OUT: 'Outra companhia' };
const OPS = { TAP: 'TAP Air Portugal', PGA: 'Portugália (PGA)', SATA: 'SATA' };

// ---------- dados ----------
const P = () => S.pedidos || (S.pedidos = {});
const live = () => Object.entries(P()).filter(([, r]) => r && !r.del).map(([id, r]) => ({ ...r, id }));
const get = (id) => { const r = P()[id]; return r && !r.del ? { ...r, id } : null; };
const newId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
async function put(...recs) { for (const r of recs) { const { id, ...d } = r; P()[id] = { ...d, t: M.stamp() }; } await M.save('pedidos'); }
async function del(...ids) { for (const id of ids) P()[id] = { del: 1, t: M.stamp() }; await M.save('pedidos'); }

/** Voos do piloto (a operar, sem posicionamentos) da escala, mais os acrescentados à mão; com a matrícula confirmada e as notas. */
export function flights() {
  const ex = new Map(live().filter((r) => r.kind === 'voo').map((r) => [r.key, r]));
  const map = new Map();
  for (const l of S.roster.legs) {
    if (l.self_dhc || !l.date || !l.flight) continue;
    const key = keyOf(l.flight, l.date);
    map.set(key, { key, fn: normFn(l.flight), date: l.date, dep: l.dep, arr: l.arr, std: l.dep_t || '', sta: l.arr_t || '', reg: M.regFmt(l.reg || ''), roster: true });
  }
  for (const [key, e] of ex) {
    const base = map.get(key) || (e.man ? { key, ...e.man, fn: normFn(e.man.fn), manual: true } : null);
    if (base) map.set(key, { ...base, regOk: e.regOk || '', regAt: e.regAt || 0, jsk: e.jsk ?? '', jsc: e.jsc ?? '', notes: e.notes || '' });
  }
  return [...map.values()];
}
const byDT = (a, b) => (a.date + (a.std || '')).localeCompare(b.date + (b.std || ''));

// ---------- horas: partida na hora local do aeroporto; a matrícula confirma-se 45 min antes ----------
const TZF = { PDL: 'Atlantic/Azores', TER: 'Atlantic/Azores', HOR: 'Atlantic/Azores', FLW: 'Atlantic/Azores', PIX: 'Atlantic/Azores', SMA: 'Atlantic/Azores', FNC: 'Atlantic/Madeira', PXO: 'Atlantic/Madeira' };
function tzOff(tz, ms) {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - ms;
  } catch { return 0; }
}
export function depMs(v) {
  if (!v || !/^\d\d:\d\d$/.test(v.std || '')) return null;
  const tz = M.tzOfAirport(v.dep) || TZF[v.dep] || 'Europe/Lisbon';
  const [y, m, d] = v.date.split('-').map(Number), [h, mi] = v.std.split(':').map(Number), g = Date.UTC(y, m - 1, d, h, mi);
  return g - tzOff(tz, g - tzOff(tz, g));
}
const minus45 = (hm) => { const [h, m] = hm.split(':').map(Number); const t = (h * 60 + m - 45 + 1440) % 1440; return p2(Math.floor(t / 60)) + ':' + p2(t % 60); };
function regWin(v) { const d = depMs(v); return d == null ? { open: true, at: '' } : { open: Date.now() >= d - 45 * 60e3, at: minus45(v.std), dep: d }; }
function until(ms) { const m = Math.round((ms - Date.now()) / 6e4); if (m <= 0) return ''; if (m < 60) return m + ' min'; return Math.floor(m / 60) + 'h' + (m % 60 ? p2(m % 60) : ''); }

// ---------- lotação: a ordem de aprovação decide quem fica dentro ----------
const num = (x) => (x === '' || x == null || isNaN(+x) ? null : +x);
export function capOf(v) { const reg = normReg(v.regOk || v.reg), t = JST[reg]; return { reg, t, ok: !!v.regOk, ck: num(v.jsk) ?? (t ? t.ck : null), cb: num(v.jsc) ?? (t ? t.cb : null) }; }
const ordOf = (r) => r.ord || r.ts || 0;
export function alloc(v, rs) {
  const cap = capOf(v), inMap = new Map(), info = {};
  for (const k of ['JSK', 'JSC', 'UPG']) {
    const lim = k === 'JSK' ? cap.ck : k === 'JSC' ? cap.cb : null; let used = 0;
    rs.filter((r) => r.type === k && r.status === 'ok').sort((a, b) => ordOf(a) - ordOf(b)).forEach((r, i) => {
      const n = Number(r.pax) || 1; inMap.set(r.id, { fits: lim == null ? null : used + n <= lim, pos: i, js: k !== 'UPG' }); used += n;
    });
    info[k] = { lim, used, over: lim != null && used > lim };
  }
  return { cap, inMap, info };
}

// ---------- leitura do print do email "AMADEUS CMDR UPGRADE AUTHORIZED" ----------
export function parseShot(raw) {
  const flat = String(raw || '').replace(/[‐-―]/g, '-').replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim(), o = {};
  const ap = (x) => x.toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B');
  const m = flat.match(/\b([A-Z][A-Z0-9]|[0-9][A-Z])\s?([0-9OIl]{1,4})\s*[/|lI1]\s*(\d{2})\s*[-./]\s*(\d{2})\s*[-./]\s*(\d{4})\s+(\d{1,2})\s*[:.;]\s*(\d{2})\s+([A-Z0-9]{3})\s*-\s*([A-Z0-9]{3})\b/);
  if (m) { o.fn = normFn(m[1] + m[2].replace(/[OIl]/g, (c) => (c === 'O' ? '0' : '1'))); o.date = `${m[5]}-${m[4]}-${m[3]}`; o.std = p2(+m[6]) + ':' + m[7]; o.dep = ap(m[8]); o.arr = ap(m[9]); }
  const n = flat.match(/FOR\s*[:;.]?\s*(.+?)\s*(?:\||!|\]|\[|\s[Il1]\s)\s*([A-Z0-9]{6})\b/i) || flat.match(/FOR\s*[:;.]?\s*([A-Z][A-Z' .-]+?)\s+([A-Z0-9]{6})\s+Request/i);
  if (n) { o.name = n[1].replace(/[^A-Za-zÀ-ÿ' .-]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); o.pnr = n[2].toUpperCase(); }
  const by = flat.match(/submitted by\s*[:;.]?\s*([\d.,]+)\s*-\s*([A-Z ]+?)(?:\s+[A-Z][a-z]|$)/); if (by) o.by = `${by[1]} - ${by[2].trim()}`;
  return o;
}
let ocrWorker = null;
async function ocr(file, onStatus) {
  const { loadScript } = await import('./io.js');
  const T = await loadScript('lib/tesseract/tesseract.min.js', 'Tesseract');
  if (!ocrWorker) {
    onStatus('A preparar a leitura de texto…');
    ocrWorker = await T.createWorker('eng', 1, { workerPath: 'lib/tesseract/worker.min.js', corePath: 'lib/tesseract/', langPath: 'lib/tesseract', gzip: true, workerBlobURL: false,
      logger: (m) => { if (m.status === 'recognizing text') onStatus(`A ler o print… ${Math.round(m.progress * 100)}%`); } });
  }
  // cinzento e, se o fundo for escuro (modo escuro do Outlook), invertido: o Tesseract lê melhor texto escuro em fundo claro
  const img = await createImageBitmap(file); const sc = img.width < 700 ? 2 : 1;
  const c = document.createElement('canvas'); c.width = img.width * sc; c.height = img.height * sc;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data; let s = 0;
  for (let k = 0; k < px.length; k += 4) { const y = 0.299 * px[k] + 0.587 * px[k + 1] + 0.114 * px[k + 2]; px[k] = px[k + 1] = px[k + 2] = y; s += y; }
  if (s / (px.length / 4) < 128) for (let k = 0; k < px.length; k += 4) px[k] = px[k + 1] = px[k + 2] = 255 - px[k];
  g.putImageData(d, 0, 0);
  const r = await ocrWorker.recognize(c);
  return r.data.text;
}

// ---------- interface ----------
let ctx = { rerender: () => {}, toast: () => {}, dlg: null };
const UI = (() => { try { return JSON.parse(localStorage.getItem('ui_ped') || '{}'); } catch { return {}; } })(); UI.sub ||= 'hoje';
const saveUI = () => { try { localStorage.setItem('ui_ped', JSON.stringify({ ...UI, msg: '' })); } catch { /* */ } };
let drag = null, pendingRender = false;
const rr = () => { if (drag) { pendingRender = true; return; } ctx.rerender(); };

const whenCell = (o) => { const d = dObj(o.date), n = M.daysBetween(M.todayISO(), o.date); return `<div class="pd-when ${n >= 0 && n <= 1 ? 'soon' : ''}"><b>${d.getUTCDate()}</b><span>${MO[d.getUTCMonth()]}</span><small>${n === 0 ? 'hoje' : n === 1 ? 'amanhã' : WD[d.getUTCDay()]}</small></div>`; };
const head = (o, tx) => `<div class="pd-top"><b class="pd-fn">${esc(o.fn)}</b><b class="pd-rt">${esc(o.dep)} → ${esc(o.arr)}</b>${o.std ? `<span class="pd-t">${esc(o.std)}${o.sta ? '–' + esc(o.sta) : ''}</span>` : ''}${tx && o.reg ? `<small class="muted">${esc(o.reg)}</small>` : ''}</div>`;
const sel = (map, val, id) => `<select class="chip pd-st ${esc(val)}" data-pst="${esc(id)}" aria-label="Estado">${Object.entries(map).map(([k, l]) => `<option value="${k}"${k === val ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
const RANK = { ok: 0, pend: 1, no: 2, cx: 3 }, TORD = { JSK: 0, JSC: 1, UPG: 2 };

function reqLi(r, a, label) {
  const s = a && a.inMap.get(r.id);
  const badge = s ? `<span class="badge pd-pos">${s.pos + 1}º</span>` + (s.js ? (s.fits === true ? '<span class="badge pd-in">Dentro</span>' : s.fits === false ? '<span class="badge pd-out">Excede · fica de fora</span>' : '<span class="badge">lotação ?</span>') : '') : '';
  const info = [r.asker && 'pedido por ' + r.asker, r.staff && 'nº ' + r.staff, COMP[r.comp] || r.comp, r.pnr && 'PNR ' + r.pnr, r.contact, r.notes, r.src === 'print' && 'print', r.src === 'amadeus' && 'Amadeus'].filter(Boolean).join(' · ');
  return `<li class="pd-req"${s ? ` data-grp="${esc(r.key + '|' + r.type)}" data-id="${esc(r.id)}"` : ''}>${s ? `<button class="pd-grip" data-grip="${esc(r.id)}" aria-label="Arrastar para mudar a prioridade (ou setas)" title="Arrastar para mudar a prioridade">⠿</button>` : '<span></span>'}
    <div class="pd-who">${label ? `<small class="muted">${label}</small><br>` : ''}<b>${r.name ? esc(r.name) : '<i class="muted">nome por preencher</i>'}</b>${Number(r.pax) > 1 ? ` +${Number(r.pax) - 1}` : ''} ${badge}<small>${esc(RXT[r.type] || r.type)}${info ? ' · ' + esc(info) : ''}</small></div>
    <div class="pd-ctl">${sel(RXS, r.status, r.id)}<button class="x" data-pa="erx" data-id="${esc(r.id)}" title="Editar" aria-label="Editar">✎</button></div></li>`;
}
function strip(v, rx, big, past, inDay) {
  const rs = rx.filter((r) => r.key === v.key), a = alloc(v, rs), cap = a.cap;
  rs.sort((x, y) => (RANK[x.status] ?? 9) - (RANK[y.status] ?? 9) || (TORD[x.type] ?? 9) - (TORD[y.type] ?? 9) || ordOf(x) - ordOf(y));
  const pend = rs.filter((r) => r.status === 'pend').length, upg = a.info.UPG.used, jsOk = rs.some((r) => r.type !== 'UPG' && r.status === 'ok');
  const w = regWin(v), pr = normReg(v.reg);
  const regP = cap.ok ? `<span class="badge pd-in">✓ ${esc(cap.reg)} confirmada</span>${pr && pr !== cap.reg ? `<span class="badge">escala ${esc(pr)}</span>` : ''}` : `<span class="badge">${cap.reg ? esc(cap.reg) + ' prevista' : 'matrícula ?'}</span>`;
  const has = (k) => rs.some((r) => r.type === k && r.status !== 'cx' && r.status !== 'no');
  const pj = (k, l) => { const i = a.info[k]; return `<span class="badge ${i.over ? 'pd-out' : has(k) ? 'pd-has' : ''}">${l} ${i.used}/${i.lim ?? '?'}${!cap.ok && i.lim != null ? ' prov.' : ''}</span>`; };
  const w72 = !past && in72(v);
  const over = a.info.JSK.over || a.info.JSC.over;
  const regBtn = past ? '' : w.open ? `<button class="btn ${cap.ok ? '' : 'primary'}" data-pa="reg" data-id="${esc(v.key)}">${cap.ok ? 'Alterar matrícula' : 'Confirmar matrícula'}</button>` : `<button class="btn" disabled title="Só se confirma 45 min antes da partida">Matrícula às ${esc(w.at)}</button>`;
  const warn = over ? `<p class="note pd-warn">${cap.ok ? `Com o ${esc(cap.reg)}, os pedidos marcados “Excede” ficam de fora.` : `Com o ${esc(cap.reg || 'avião previsto')} há jumpseats aprovados a mais. A matrícula só se confirma às ${esc(w.at || '—')}.`}</p>` : jsOk && !cap.ok && w.open && !past ? '<p class="note pd-warn soft">Confirma a matrícula do dia para fechar a lista de jumpseats.</p>' : '';
  const live1 = rs.some((r) => r.status === 'ok' || r.status === 'pend');
  return `<section class="card pd-strip ${big ? 'big' : ''} ${past ? 'past' : ''} ${inDay ? 'inday' : ''} ${w72 ? 'w72' : ''}">${inDay ? '' : whenCell(v)}<div class="pd-mid">${head(v)}
    ${w72 ? '<div class="pd-w72">Já se pode pedir upgrade, está dentro da janela de 72h para o voo.</div>' : ''}
    <div class="pd-badges">${regP}<span class="badge ${has('UPG') ? 'pd-has' : ''}">Upgrade ${upg}</span>${pj('JSK', 'JS cockpit')}${pj('JSC', 'JS cabine')}${pend ? `<span class="badge pd-pend">${pend} por decidir</span>` : ''}${v.manual ? '<span class="badge">manual</span>' : ''}</div>
    ${warn}${v.notes ? `<p class="note">${esc(v.notes)}</p>` : ''}
    ${rs.length ? `<ul class="list pd-reqs">${rs.map((r) => reqLi(r, a)).join('')}</ul>` : ''}
    <div class="btns"><button class="btn primary" data-pa="nrx" data-id="${esc(v.key)}">+ Pedido</button>${regBtn}${rs.some((r) => r.status === 'ok') ? `<button class="btn" data-pa="copy" data-id="${esc(v.key)}">Copiar lista</button>` : ''}<button class="btn" data-pa="ev" data-id="${esc(v.key)}">Notas</button>${live1 && !past ? `<button class="btn" data-pa="cal" data-id="${esc(v.key)}" title="Evento no calendário com lembrete 1 h antes da partida">📅 Lembrete</button>` : ''}${rs.some((r) => r.status !== 'cx') ? `<button class="btn" data-pa="wa" data-id="${esc(v.key)}" title="Responder a quem pediu pelo WhatsApp">💬 WhatsApp</button>` : ''}</div>
  </div></section>`;
}
/** Voos agrupados por dia, como em Voos › Planeado: a data uma vez, hoje assinalado. */
function dayList(list, rx, past) {
  const t = M.todayISO(); const days = [...new Set(list.map((v) => v.date))];
  return days.map((d) => { const o = dObj(d), n = M.daysBetween(t, d), fl = list.filter((v) => v.date === d);
    return `<div class="pd-day ${n === 0 ? 'today' : ''} ${fl.some((v) => !past && in72(v)) ? 'w72' : ''}"><div class="pd-when ${n >= 0 && n <= 1 ? 'soon' : ''}"><b>${o.getUTCDate()}</b><span>${MO[o.getUTCMonth()]}</span><small>${n === 0 ? 'hoje' : n === 1 ? 'amanhã' : WD[o.getUTCDay()]}</small></div>
      <div class="pd-dayfl">${fl.map((v) => strip(v, rx, false, past, true)).join('')}</div></div>`; }).join('');
}
/** Partida nas próximas 72 h (é quando se pode pedir upgrade). */
function in72(v) { const d = depMs(v); if (d == null) { const n = M.daysBetween(M.todayISO(), v.date); return n >= 0 && n <= 2; } const x = d - Date.now(); return x > 0 && x <= 72 * 3600e3; }

// ---------- lembrete no calendário (.ics com alarme 1 h antes da partida) ----------
const icsT = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsX = (s) => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n');
export function icsOf(v, rs) {
  const d = depMs(v); if (d == null) return null;
  const act = rs.filter((r) => r.status === 'ok' || r.status === 'pend').sort((x, y) => (TORD[x.type] ?? 9) - (TORD[y.type] ?? 9) || ordOf(x) - ordOf(y));
  const n = (k) => act.filter((r) => r.type === k).reduce((t, r) => t + (Number(r.pax) || 1), 0);
  const sumTxt = [n('UPG') && `${n('UPG')} upgrade`, n('JSK') && `${n('JSK')} JS cockpit`, n('JSC') && `${n('JSC')} JS cabine`].filter(Boolean).join(', ');
  const desc = act.map((r) => `${RXT[r.type]}: ${r.name || '(sem nome)'}${Number(r.pax) > 1 ? ' +' + (Number(r.pax) - 1) : ''} (${RXS[r.status].toLowerCase()})`).join('\n') + '\nConfirma a matrícula na app 45 min antes.';
  const uid = 'pedidos-' + v.key.replace(/\W/g, '') + '@caderneta';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Caderneta de Voo//Pedidos//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${icsT(Date.now())}`, `SEQUENCE:${Math.floor(Date.now() / 1000)}`,
    `DTSTART:${icsT(d)}`, `DTEND:${icsT(d + 60 * 60e3)}`, `SUMMARY:${icsX(`${v.fn} ${v.dep}→${v.arr} · pedidos: ${sumTxt || '—'}`)}`, `DESCRIPTION:${icsX(desc)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsX(`${v.fn} parte daqui a 1 h · pedidos: ${sumTxt}`)}`, 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
async function addCal(key) {
  const v = flights().find((x) => x.key === key); if (!v) return;
  const txt = icsOf(v, live().filter((r) => r.kind === 'rx' && r.key === key));
  if (!txt) { ctx.toast('Este voo não tem hora de partida: não dá para criar o lembrete.'); return; }
  const { shareOrDownload } = await import('./io.js');
  const r = await shareOrDownload(new Blob([txt], { type: 'text/calendar' }), `pedidos-${v.fn}-${v.date}.ics`, 'text/calendar');
  if (r !== 'cancelado') ctx.toast('Abre o ficheiro e toca em “Adicionar” no calendário. Se o voo ou os pedidos mudarem, toca outra vez em 📅 e apaga o evento antigo.', 7000);
}
// ---------- resposta pelo WhatsApp (abre a conversa; quem envia é o piloto) ----------
export const LUCKY = 'Há dias de sorte, houve lugares!';
/** Número para o wa.me: só dígitos com indicativo; sem indicativo, 9 dígitos portugueses levam 351. */
export function waNumber(txt) {
  const m = String(txt || '').match(/\+?[\d][\d\s().-]{7,}\d/); if (!m) return '';
  let d = m[0].replace(/\D/g, ''); const plus = m[0].trim().startsWith('+');
  if (!plus && d.startsWith('00')) d = d.slice(2);
  else if (!plus && d.length === 9 && /^[29]/.test(d)) d = '351' + d;
  return d.length >= 8 ? d : '';
}
function waDialog(key) {
  const v = flights().find((x) => x.key === key); if (!v) return;
  const rs = live().filter((r) => r.kind === 'rx' && r.key === key && r.status !== 'cx')
    .sort((a, b) => (a.status === 'ok' ? 0 : 1) - (b.status === 'ok' ? 0 : 1) || (waNumber(a.asker) ? 0 : 1) - (waNumber(b.asker) ? 0 : 1) || (TORD[a.type] ?? 9) - (TORD[b.type] ?? 9) || ordOf(a) - ordOf(b));
  const dlg = ctx.dlg;
  dlg.innerHTML = `<div class="dh"><h2>WhatsApp · ${esc(v.fn)} ${esc(fmtD(v.date))}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    <p class="small">A quem respondes?</p>
    ${rs.map((r, i) => { const n = waNumber(r.asker); return `<label class="check"><input type="radio" name="wato" value="${esc(r.id)}"${i === 0 ? ' checked' : ''}><span><b>${esc(r.asker || r.name || '(sem nome)')}</b> <small>${esc(RXT[r.type])}${r.asker && r.name ? ' · ' + esc(r.name) : ''} · ${esc(RXS[r.status])}${n ? '' : ' · sem número: escolhes o contacto no WhatsApp'}</small></span></label>`; }).join('')}
    <div class="btns" style="margin:10px 0"><button type="button" class="chip on" data-wat="lucky">“${esc(LUCKY)}”</button><button type="button" class="chip" data-wat="free">Mensagem livre</button></div>
    <label class="f">Mensagem<textarea id="watxt">${esc(LUCKY)}</textarea></label></div>
    <div class="df"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-pa="wago">Abrir WhatsApp</button></div>`;
  dlg.querySelectorAll('[data-wat]').forEach((b) => b.addEventListener('click', () => {
    dlg.querySelectorAll('[data-wat]').forEach((x) => x.classList.toggle('on', x === b));
    const t = $('#watxt', dlg); t.value = b.dataset.wat === 'lucky' ? LUCKY : ''; t.focus();
  }));
  dlg._pd = { ok() {
    const id = dlg.querySelector('input[name=wato]:checked')?.value, r = rs.find((x) => x.id === id), txt = $('#watxt', dlg).value.trim();
    if (!txt) { ctx.toast('Escreve a mensagem'); return; }
    const n = r ? waNumber(r.asker) : '';
    dlg.close(); window.open(`https://wa.me/${n}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
  } };
  dlg.showModal();
}
/** Depois de guardar um pedido: oferece o lembrete com um toque. */
function offerCal(key) { if (ctx.toastAction) ctx.toastAction('Pedido guardado.', '📅 Lembrete 1 h antes', () => addCal(key)); }
function txCard(r, past) {
  return `<section class="card pd-strip ${past ? 'past' : ''}">${whenCell(r)}<div class="pd-mid">${head(r, true)}
    <div class="pd-badges"><span class="badge">${esc(RXT[r.type] || r.type)}${Number(r.pax) > 1 ? ' × ' + Number(r.pax) : ''}</span><span class="badge">Cmdt. ${r.cmd ? esc(r.cmd) : 'por preencher'}</span>${r.name ? `<span class="badge">${esc(r.name)}</span>` : ''}${r.pnr ? `<span class="badge">PNR ${esc(r.pnr)}</span>` : ''}${r.contact ? `<span class="badge">${esc(r.contact)}</span>` : ''}${r.src === 'print' || r.src === 'amadeus' ? '<span class="badge">upgrade autorizado</span>' : ''}</div>
    ${r.notes ? `<p class="note">${esc(r.notes)}</p>` : ''}
    <div class="btns">${sel(TXS, r.status, r.id)}<button class="btn" data-pa="etx" data-id="${esc(r.id)}">Editar</button>${r.src === 'print' || r.src === 'amadeus' ? `<button class="btn" data-pa="mine" data-id="${esc(r.id)}" title="Assistência, folga ou férias: passa para os teus voos">É um voo meu</button>` : ''}</div>
  </div></section>`;
}

const RULES = `<section class="card"><h2>Jump seats occupancy rules</h2><p class="small muted">Applicable to: ALL</p>
  <ol class="small"><li>Due to Safety and Certification requirements, under no circumstances the number of PAXs shall exceed the number of seats plus the number of jump seats available in the Aircraft.</li>
  <li>No Infants (INF) shall be accepted in a jump seat due to the impossibility of adapting loop belts or Child restraint devices (CRD’s).</li></ol>
  <p class="small"><b>Note:</b> Depending on the commercial version being used some aircraft might have additional non-revenue seats available in the Cabin e.g. CS-TNW, CS-TNX.</p>
  <p class="note">Fonte: FCAP MIS-FLD/CAB P 2/4 de 26 AUG 26</p></section>`;
function rulesView() {
  return `${RULES}<section class="card"><h2>Jump seats availability</h2><p class="small muted">A319/A320/A321 · FCAP TAP MIS-FLD/CAB, 26 AUG 26</p>
    <label class="f">Procurar matrícula<input id="pdregq" type="search" placeholder="ex.: TTR ou CS-TTR" autocomplete="off"></label><p class="small" id="pdregres" role="status"></p>
    <ul class="list">${JSG.map((g) => `<li class="row"><span></span><span><b>${g.regs.split(' ').map((r) => 'CS-' + r).join(', ')}</b><small>Tripulação ${g.crew}</small></span><span class="v">${g.ck} + ${g.cb}<small>cockpit + cabine</small></span></li>`).join('')}</ul>
    <p class="note">Matrículas fora da tabela (por exemplo PGA ou SATA): indica os jumpseats à mão ao confirmar a matrícula.</p></section>`;
}

function hojeView(fl, rx, tx, t) {
  const now = Date.now(), d = dObj(t);
  const hoje = fl.filter((v) => v.date === t).sort(byDT);
  const ni = hoje.findIndex((v) => { const m = depMs(v); return m == null || m > now - 20 * 60e3; });
  const nv = ni >= 0 ? hoje[ni] : null, w = nv && regWin(nv);
  let focus = hoje.length ? 'Voos de hoje concluídos.' : 'Sem voos hoje.';
  if (nv && w.dep) focus = w.open ? (capOf(nv).ok ? `<b>${esc(nv.fn)}</b> parte às ${esc(nv.std)} · matrícula confirmada` : `<b>${esc(nv.fn)}</b> parte às ${esc(nv.std)} · <b class="bad">confirma já a matrícula do dia</b>`)
    : `Próxima partida <b>${esc(nv.fn)}</b> às ${esc(nv.std)} · matrícula às ${esc(w.at)} (daqui a ${until(w.dep - 45 * 60e3)})`;
  const soon = new Set(fl.filter((v) => v.date > t && v.date <= M.addDays(t, 7)).map((v) => v.key));
  const fk = new Map(fl.map((v) => [v.key, v]));
  const pendSoon = rx.filter((r) => r.status === 'pend' && soon.has(r.key)).sort((a, b) => byDT(fk.get(a.key), fk.get(b.key)));
  const txSoon = tx.filter((r) => r.date === t || r.date === M.addDays(t, 1)).sort(byDT);
  const tom = fl.filter((v) => v.date === M.addDays(t, 1)).sort(byDT);
  const next = fl.filter((v) => v.date > t).sort(byDT)[0];
  return `<section class="card"><h2>Hoje, ${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}</h2><p class="small">${focus}</p></section>
    ${hoje.map((v, i) => strip(v, rx, i === ni, false)).join('')}
    ${!hoje.length && next ? `<h3 class="pd-sec">Próximo voo</h3>${strip(next, rx)}` : ''}
    ${pendSoon.length ? `<h3 class="pd-sec">Por decidir nos próximos 7 dias (${pendSoon.length})</h3><section class="card"><ul class="list pd-reqs">${pendSoon.map((r) => { const v = fk.get(r.key); return reqLi(r, null, esc(`${fmtD(v.date)} · ${v.fn} ${v.dep}→${v.arr}${v.std ? ' ' + v.std : ''}`)); }).join('')}</ul></section>` : ''}
    ${txSoon.length ? `<h3 class="pd-sec">Os teus pedidos hoje e amanhã</h3>${txSoon.map((r) => txCard(r)).join('')}` : ''}
    ${tom.length && hoje.length ? `<h3 class="pd-sec">Amanhã</h3>${tom.map((v) => strip(v, rx)).join('')}` : ''}`;
}

/** Separador Pedidos. */
export function view() {
  const t = M.todayISO(), fl = flights(), all = live(), rx = all.filter((r) => r.kind === 'rx'), tx = all.filter((r) => r.kind === 'tx');
  const futKeys = new Set(fl.filter((v) => v.date >= t).map((v) => v.key));
  const nPend = rx.filter((r) => r.status === 'pend' && futKeys.has(r.key)).length, nTx = tx.filter((r) => r.date >= t && (r.status === 'draft' || r.status === 'sent')).length;
  const subs = [['hoje', 'Hoje'], ['prox', 'Próximos voos'], ['meus', `Os meus pedidos${nTx ? ' · ' + nTx : ''}`], ['hist', 'Histórico'], ['regras', 'Regras']];
  let body = '';
  if (UI.sub === 'regras') body = rulesView();
  else if (UI.sub === 'hoje') body = hojeView(fl, rx, tx, t);
  else if (UI.sub === 'prox') {
    const list = fl.filter((v) => v.date >= t).sort(byDT);
    body = list.length ? dayList(list, rx) : '<section class="card empty"><h2>Sem voos planeados</h2><p class="small">Importe a escala (iCal ou PDF do planeamento) em Mais › Importar. Os voos aparecem aqui com os pedidos de upgrade e jumpseat.</p></section>';
  } else if (UI.sub === 'hist') {
    const withReq = new Set([...rx.map((r) => r.key), ...live().filter((r) => r.kind === 'voo' && (r.regOk || r.notes)).map((r) => r.key)]);
    const list = fl.filter((v) => v.date < t && withReq.has(v.key)).sort((a, b) => byDT(b, a));
    const txp = tx.filter((r) => r.date < t).sort((a, b) => byDT(b, a));
    body = (list.length ? list.slice(0, UI.hlim || 40).map((v) => strip(v, rx, false, true)).join('') : '<section class="card"><p class="small muted">Ainda não há voos passados com pedidos.</p></section>')
      + (list.length > (UI.hlim || 40) ? '<button class="more" data-pa="hmore">Mostrar mais</button>' : '')
      + (txp.length ? `<h3 class="pd-sec">Os meus pedidos passados</h3>${txp.slice(0, 40).map((r) => txCard(r, true)).join('')}` : '');
  } else {
    const list = tx.filter((r) => r.date >= t).sort(byDT);
    body = list.length ? list.map((r) => txCard(r)).join('') : '<section class="card empty"><h2>Sem pedidos a colegas</h2><p class="small">Regista aqui os upgrades e jumpseats que pedes a outros comandantes. Os prints de upgrades de voos que não estão na tua escala também vêm parar aqui.</p></section>';
  }
  return `<div class="pd-sum"><div class="kpi"><b>${nPend}</b><span>por decidir</span></div><div class="kpi"><b>${nTx}</b><span>os meus em aberto</span></div></div>
    <div class="seg">${subs.map(([k, l]) => `<button class="chip ${UI.sub === k ? 'on' : ''}" data-pa="sub" data-id="${k}">${l}</button>`).join('')}</div>
    <div class="btns pd-acts"><label class="btn primary" role="button" tabindex="0">Print de upgrade<input type="file" id="pdimg" accept="image/*" multiple hidden></label><button class="btn" data-pa="${UI.sub === 'meus' ? 'ntx' : 'nvoo'}">${UI.sub === 'meus' ? '+ Pedido a colega' : '+ Voo'}</button><span class="small muted" id="pdmsg" role="status">${esc(UI.msg || '')}</span></div>
    ${body}`;
}

// ---------- formulários ----------
function form(title, spec, data, hint, onDel) {
  return new Promise((res) => {
    const dlg = ctx.dlg; let done = false;
    dlg.innerHTML = `<div class="dh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">${hint ? `<p class="note pd-warn soft">${hint}</p>` : ''}
      ${(() => { // campos com a mesma "row" ficam lado a lado; os "more" ficam recolhidos em Mais dados
        const one = (f) => { const v = data[f.k] ?? ''; const a = `id="pf-${f.k}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}`;
          const c = f.t === 'sel' ? `<select ${a}>${Object.entries(f.o).map(([k, l]) => `<option value="${k}"${k === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
            : f.t === 'area' ? `<textarea ${a}>${esc(v)}</textarea>`
            : f.t === 'contact' ? `<span class="pd-pick"><input ${a} list="pf-${f.k}-l" autocomplete="off" value="${esc(v)}">${canPick() ? `<button type="button" class="btn" data-pa="pick" data-id="pf-${f.k}" aria-label="Escolher dos contactos">📇</button>` : ''}</span><datalist id="pf-${f.k}-l">${askers().map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`
            : `<input ${a} type="${f.t === 'num' ? 'number' : f.t || 'text'}"${f.t === 'num' ? ' min="0" inputmode="numeric"' : ''} value="${esc(v)}">`;
          return `<label class="f">${esc(f.l)}${f.req ? ' *' : ''}${c}</label>`; };
        const block = (fs) => { let h = ''; for (let i = 0; i < fs.length; i++) { const f = fs[i]; if (f.row && fs[i + 1]?.row === f.row) { h += `<div class="grid2">${one(f)}${one(fs[i + 1])}</div>`; i++; } else h += one(f); } return h; };
        const main = spec.filter((f) => !f.more), more = spec.filter((f) => f.more);
        return block(main) + (more.length ? `<details class="pd-more"${more.some((f) => data[f.k] && !(f.k === 'comp' && data[f.k] === 'TAP')) ? ' open' : ''}><summary>Mais dados</summary>${block(more)}</details>` : ''); })()}</div>
      <div class="df">${onDel ? '<button class="btn danger" data-pa="fdel">Apagar</button>' : ''}<button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-pa="fok">Guardar</button></div>`;
    const finish = (o) => { if (done) return; done = true; dlg.removeEventListener('close', onClose); res(o); };
    const onClose = () => setTimeout(() => finish(null), 0);
    dlg._pd = {
      ok() {
        const o = {}; for (const f of spec) { const el = $('#pf-' + f.k, dlg); o[f.k] = el.value.trim(); if (f.req && !o[f.k]) { el.focus(); ctx.toast('Preenche os campos obrigatórios'); return; } }
        for (const f of spec) if (f.t === 'num') o[f.k] = o[f.k] === '' ? '' : Math.max(0, +o[f.k]);
        finish(o); dlg.close();
      },
      del() { if (confirm('Apagar?')) { finish({ _del: true }); dlg.close(); } },
    };
    dlg.addEventListener('close', onClose); dlg.showModal();
  });
}
// "Quem pediu": dos contactos do telemóvel onde o browser deixa (Contact Picker: Chrome em Android), senão à mão com sugestões de quem já pediu
const canPick = () => 'contacts' in navigator && 'ContactsManager' in window;
const askers = () => [...new Set(live().filter((r) => r.kind === 'rx' && r.asker).sort((a, b) => (b.t || 0) - (a.t || 0)).map((r) => r.asker))].slice(0, 50);
async function pickContact(inputId) {
  try {
    const [c] = await navigator.contacts.select(['name', 'tel'], { multiple: false }); if (!c) return;
    const el = document.getElementById(inputId); if (el) el.value = [c.name?.[0], c.tel?.[0]].filter(Boolean).join(' · ');
  } catch (e) { ctx.toast('Não foi possível abrir os contactos: escreve o nome à mão.'); }
}
const F_RX = [{ k: 'name', l: 'Nome no bilhete' }, { k: 'asker', l: 'Quem pediu', t: 'contact', ph: 'nome ou telefone' }, { k: 'pnr', l: 'Reserva (PNR)', row: 1 }, { k: 'pax', l: 'Nº de pessoas', t: 'num', row: 1 }, { k: 'notes', l: 'Notas', t: 'area' },
  { k: 'type', l: 'Tipo', t: 'sel', o: { UPG: 'Upgrade', JSK: 'JS cockpit', JSC: 'JS cabine' }, row: 2 }, { k: 'status', l: 'Estado', t: 'sel', o: RXS, row: 2 }];
const F_TX = [{ k: 'date', l: 'Data', t: 'date', req: 1 }, { k: 'std', l: 'Hora de partida (local)', t: 'time' }, { k: 'fn', l: 'Voo', ph: 'TP1712', req: 1 }, { k: 'op', l: 'Operador', t: 'sel', o: OPS }, { k: 'dep', l: 'Origem', ph: 'OPO', req: 1 }, { k: 'arr', l: 'Destino', ph: 'LIS', req: 1 }, { k: 'cmd', l: 'Comandante / colega' }, { k: 'contact', l: 'Contacto do colega' }, { k: 'name', l: 'Passageiro(s)' }, { k: 'pnr', l: 'Reserva (PNR)' }, { k: 'type', l: 'Tipo', t: 'sel', o: RXT }, { k: 'pax', l: 'Nº de pessoas', t: 'num' }, { k: 'status', l: 'Estado', t: 'sel', o: TXS }, { k: 'notes', l: 'Notas', t: 'area' }];
const F_VOO = [{ k: 'date', l: 'Data', t: 'date', req: 1 }, { k: 'std', l: 'Hora de partida (local)', t: 'time' }, { k: 'fn', l: 'Voo', ph: 'TP1931', req: 1 }, { k: 'dep', l: 'Origem', ph: 'OPO', req: 1 }, { k: 'arr', l: 'Destino', ph: 'LIS', req: 1 }, { k: 'reg', l: 'Matrícula prevista', ph: 'CS-TVL' }];
const F_SHOT = [{ k: 'fn', l: 'Voo', req: 1 }, { k: 'date', l: 'Data', t: 'date', req: 1 }, { k: 'std', l: 'Partida (local)', t: 'time' }, { k: 'dep', l: 'Origem', req: 1 }, { k: 'arr', l: 'Destino', req: 1 }, { k: 'name', l: 'Passageiro', req: 1 }, { k: 'pnr', l: 'Reserva (PNR)' }, { k: 'pax', l: 'Nº de pessoas', t: 'num' }, { k: 'notes', l: 'Notas' }];
const up = (o, ...ks) => { for (const k of ks) if (o[k] != null) o[k] = String(o[k]).toUpperCase(); return o; };
const fx = (key) => P()['v|' + key] && !P()['v|' + key].del ? { ...P()['v|' + key] } : { kind: 'voo', key };

async function editRx(key, r) {
  const v = flights().find((x) => x.key === key);
  const o = await form((r ? 'Editar pedido' : 'Novo pedido') + (v ? ` · ${v.fn} ${fmtD(v.date)}` : ''), F_RX, r || { comp: 'TAP', type: 'JSK', pax: 1, status: 'pend' },
    'Podes aprovar à vontade: a ordem (⠿) decide quem fica dentro dos jumpseats. A lotação só fica certa com a matrícula do dia, 45 min antes. Sem INF em jumpseat.', !!r);
  if (!o) return;
  if (o._del) { await del(r.id); return rr(); }
  up(o, 'name', 'pnr');
  const rec = { ...(r || { id: newId('r'), kind: 'rx', key, ts: Date.now() }), ...o };
  if (rec.status === 'ok' && !rec.ord) rec.ord = Date.now();
  await put(rec); rr(); if (rec.status === 'ok' || rec.status === 'pend') offerCal(key);
}
async function editTx(r) {
  const o = await form(r ? 'Editar pedido a colega' : 'Novo pedido a colega', F_TX, r || { op: 'TAP', type: 'JSK', pax: 1, status: 'sent', date: M.todayISO() }, '', !!r);
  if (!o) return;
  if (o._del) { await del(r.id); return rr(); }
  up(o, 'dep', 'arr', 'name', 'pnr'); o.fn = normFn(o.fn);
  await put({ ...(r || { id: newId('t'), kind: 'tx', ts: Date.now() }), ...o }); rr();
}
async function editVoo(v) {
  if (v) {
    const o = await form(`Notas · ${v.fn} ${fmtD(v.date)}`, [{ k: 'notes', l: 'Notas do voo', t: 'area' }], { notes: v.notes || '' }, '', !!v.manual);
    if (!o) return;
    if (o._del) { await del('v|' + v.key, ...live().filter((r) => r.kind === 'rx' && r.key === v.key).map((r) => r.id)); return rr(); }
    await put({ ...fx(v.key), id: 'v|' + v.key, notes: o.notes }); return rr();
  }
  const o = await form('Voo à mão', F_VOO, { date: M.todayISO() }, 'Para um voo que não está na escala (ex.: uma assistência que passou a voo).');
  if (!o) return;
  up(o, 'dep', 'arr'); o.fn = normFn(o.fn); const key = keyOf(o.fn, o.date);
  await put({ ...fx(key), id: 'v|' + key, man: { fn: o.fn, date: o.date, std: o.std, dep: o.dep, arr: o.arr, reg: M.regFmt(o.reg) } }); rr();
}

/** Matrícula do dia (a partir de 45 min antes da partida): fecha a lista de jumpseats. */
function confirmReg(v) {
  const dlg = ctx.dlg, w = regWin(v);
  if (!w.open) { ctx.toast(`A matrícula só se confirma a partir das ${w.at}.`); return; }
  dlg.innerHTML = `<div class="dh"><h2>Matrícula do dia · ${esc(v.fn)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    <p class="note">${v.reg ? `Escala: ${esc(normReg(v.reg))}. ` : ''}O avião muda muitas vezes: confirma a matrícula que vai mesmo fazer o voo.</p>
    <label class="f">Matrícula do dia *<input id="prreg" autocomplete="off" placeholder="CS-TVL" value="${esc(normReg(v.regOk || v.reg || ''))}"></label>
    <p class="small" id="prinfo"></p>
    <label class="f">Jumpseats cockpit <small>(vazio = tabela)</small><input id="prck" type="number" min="0" inputmode="numeric" value="${esc(v.jsk ?? '')}"></label>
    <label class="f">Jumpseats cabine <small>(vazio = tabela)</small><input id="prcb" type="number" min="0" inputmode="numeric" value="${esc(v.jsc ?? '')}"></label></div>
    <div class="df"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-pa="regok">Confirmar</button></div>`;
  const info = () => { const r = normReg($('#prreg', dlg).value), t = JST[r]; $('#prinfo', dlg).textContent = !r ? '' : t ? `${r}: cockpit ${t.ck} · cabine ${t.cb} · tripulação ${t.crew}` : `${r} não está na tabela: indica os jumpseats.`; };
  $('#prreg', dlg).addEventListener('input', info); info();
  dlg._pd = {
    async ok() {
      const reg = normReg($('#prreg', dlg).value), ck = $('#prck', dlg).value.trim(), cb = $('#prcb', dlg).value.trim();
      if (reg.length < 4) { ctx.toast('Indica a matrícula'); return; }
      if (!JST[reg] && (ck === '' || cb === '')) { ctx.toast('Esta matrícula não está na tabela: indica os jumpseats'); return; }
      dlg.close();
      await put({ ...fx(v.key), id: 'v|' + v.key, regOk: reg, regAt: Date.now(), jsk: ck === '' ? '' : Math.max(0, +ck), jsc: cb === '' ? '' : Math.max(0, +cb) });
      const nv = flights().find((x) => x.key === v.key), a = alloc(nv, live().filter((r) => r.kind === 'rx' && r.key === v.key));
      if (a.info.JSK.over || a.info.JSC.over) ctx.toast(`Atenção: o ${reg} tem menos jumpseats do que os aprovados. Vê quem fica de fora.`, 5000);
      rr();
    },
  };
  dlg.showModal();
}

// ---------- prints ----------
async function importPrints(files) {
  const msg = (s) => { UI.msg = s; const el = $('#pdmsg'); if (el) el.textContent = s; };
  let n = 0, mine = 0;
  for (let i = 0; i < files.length; i++) {
    let o = {};
    try { o = parseShot(await ocr(files[i], (s) => msg(files.length > 1 ? `${i + 1}/${files.length} · ${s}` : s))); } catch (e) { console.error(e); msg('Não consegui ler a imagem: ' + e.message); }
    const key = o.fn && o.date ? keyOf(o.fn, o.date) : '', has = key && flights().some((v) => v.key === key);
    const miss = ['fn', 'date', 'name'].some((k) => !o[k]);
    const hint = (miss ? 'Não consegui ler tudo: completa o que falta. ' : 'Confirma o que li no print. ') + (o.fn ? (has ? 'Este voo está na tua escala: o upgrade fica no voo.' : 'Este voo não está na tua escala: fica em Os meus pedidos.') : '');
    const r = await form(`Upgrade lido do print${files.length > 1 ? ` ${i + 1}/${files.length}` : ''}`, F_SHOT, { pax: 1, ...o }, esc(hint));
    if (!r) continue;
    up(r, 'dep', 'arr', 'name', 'pnr'); r.fn = normFn(r.fn);
    if (await savePrint(r)) mine++; n++;
  }
  msg(n ? `${n} upgrade${n > 1 ? 's' : ''} guardado${n > 1 ? 's' : ''}${n - mine ? ` (${n - mine} em Os meus pedidos)` : ''}.` : 'Nenhum upgrade guardado.');
  saveUI(); rr();
}
async function savePrint(o) {
  const key = keyOf(o.fn, o.date), v = flights().find((x) => x.key === key);
  const id = 'p_' + key.replace(/\W/g, '') + '_' + (o.pnr || o.name || '').replace(/\W/g, '').slice(0, 12);
  const ex = get(id) || {};
  const base = { id, type: 'UPG', status: ex.status || 'ok', name: o.name, pnr: o.pnr || '', pax: o.pax || 1, notes: o.notes || ex.notes || '', src: 'print', ts: ex.ts || Date.now(), ord: ex.ord || Date.now() };
  if (v) await put({ ...ex, ...base, kind: 'rx', key, comp: 'TAP' });
  else await put({ ...ex, ...base, kind: 'tx', key, date: o.date, std: o.std || '', fn: o.fn, dep: o.dep, arr: o.arr, op: 'TAP', cmd: ex.cmd || '' });
  return !!v;
}

/** Cópia de segurança da antiga app "Upgrades e Jumpseats" (GitHub): passa os pedidos para aqui. */
export function convertOld(bk) {
  const arr = Array.isArray(bk) ? bk : bk.items;
  if (!Array.isArray(arr)) throw new Error('Cópia da app Upgrades e Jumpseats sem dados.');
  const voos = new Map(arr.filter((x) => x && x.kind === 'voo').map((v) => [v.id, v]));
  const recs = []; let nr = 0, nt = 0;
  for (const v of voos.values()) {
    if (!v.fn || !v.date) continue; const key = keyOf(v.fn, v.date);
    const e = { ...fx(key), id: 'v|' + key };
    if (v.regOk) Object.assign(e, { regOk: normReg(v.regOk), regAt: v.regAt || 0, jsk: v.jsk ?? '', jsc: v.jsc ?? '' });
    if (v.notes) e.notes = v.notes;
    if (!flights().some((f) => f.key === key)) e.man = { fn: normFn(v.fn), date: v.date, std: v.std || '', dep: v.from || '', arr: v.to || '', reg: M.regFmt(v.reg || '') };
    recs.push(e);
  }
  for (const r of arr) {
    if (!r || !r.id) continue;
    if (r.kind === 'rx') { const v = voos.get(r.flight); if (!v) continue; const { flight, upd, ...rest } = r; recs.push({ ...rest, id: 'o_' + r.id, key: keyOf(v.fn, v.date) }); nr++; }
    if (r.kind === 'tx') { const { from, to, upd, ...rest } = r; recs.push({ ...rest, id: 'o_' + r.id, fn: normFn(r.fn), dep: from || r.dep || '', arr: to || r.arr || '', key: keyOf(r.fn, r.date) }); nt++; }
  }
  return { recs, msg: `Upgrades e Jumpseats: ${nr} pedidos nos teus voos e ${nt} pedidos a colegas importados.` };
}
export async function importOld(bk) { const { recs, msg } = convertOld(bk); await put(...recs); return msg; }

// ---------- prioridade: arrastar (rato ou dedo) ou setas ----------
async function commitOrder(ul, grp, focusId) {
  const recs = [...ul.querySelectorAll('li[data-grp]')].filter((x) => x.dataset.grp === grp).map((x) => get(x.dataset.id)).filter(Boolean);
  const ords = recs.map(ordOf).sort((a, b) => a - b); for (let i = 1; i < ords.length; i++) if (ords[i] <= ords[i - 1]) ords[i] = ords[i - 1] + 1;
  const ch = recs.map((r, i) => ({ ...r, ord: ords[i] })).filter((r, i) => recs[i].ord !== ords[i]);
  if (ch.length) await put(...ch);
  ctx.rerender();
  if (focusId) setTimeout(() => $(`.pd-grip[data-grip="${CSS.escape(focusId)}"]`)?.focus(), 50);
}
const sibs = (ul, grp, not) => [...ul.querySelectorAll('li[data-grp]')].filter((x) => x.dataset.grp === grp && x !== not);

async function copyList(key) {
  const v = flights().find((x) => x.key === key); const all = live().filter((r) => r.kind === 'rx' && r.key === key), a = alloc(v, all), c = a.cap;
  const ok = all.filter((r) => r.status === 'ok').sort((x, y) => ordOf(x) - ordOf(y));
  const line = (r) => '- ' + [r.name || '(nome por preencher)', r.staff && 'nº ' + r.staff, COMP[r.comp] || r.comp, r.pnr && 'PNR ' + r.pnr, Number(r.pax) > 1 && r.pax + ' pessoas'].filter(Boolean).join(', ') + ((a.inMap.get(r.id) || {}).fits === false ? ' [EXCEDE]' : '');
  const txt = [`${v.fn} ${v.dep}-${v.arr} ${fmtD(v.date)}${v.std ? ' ' + v.std : ''}${c.reg ? ' · ' + c.reg + (c.ok ? '' : ' (prevista)') : ''}`,
    ...Object.keys(RXT).flatMap((k) => { const g = ok.filter((r) => r.type === k); return g.length ? [RXT[k] + (k !== 'UPG' ? ` (${(k === 'JSK' ? c.ck : c.cb) ?? '?'} lugares)` : '') + ':', ...g.map(line)] : []; })].join('\n');
  try { await navigator.clipboard.writeText(txt); ctx.toast('Lista copiada'); } catch { ctx.toast('Não foi possível copiar'); }
}

/** Liga o separador à app (uma vez). */
export function init(c) {
  ctx = c;
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-pa]'); if (!b) return;
    const a = b.dataset.pa, id = b.dataset.id, dlg = ctx.dlg;
    switch (a) {
      case 'gopd': UI.sub = 'prox'; saveUI(); location.hash = '#pedidos'; break;
      case 'sub': UI.sub = id; UI.msg = ''; saveUI(); ctx.rerender(); break;
      case 'hmore': UI.hlim = (UI.hlim || 40) + 40; ctx.rerender(); break;
      case 'fok': case 'regok': dlg._pd?.ok(); break;
      case 'fdel': dlg._pd?.del(); break;
      case 'nrx': editRx(id); break;
      case 'erx': { const r = get(id); if (r) editRx(r.key, r); break; }
      case 'ntx': editTx(); break;
      case 'etx': { const r = get(id); if (r) editTx(r); break; }
      case 'nvoo': editVoo(); break;
      case 'ev': editVoo(flights().find((x) => x.key === id)); break;
      case 'reg': { const v = flights().find((x) => x.key === id); if (v) confirmReg(v); break; }
      case 'copy': copyList(id); break;
      case 'pick': pickContact(id); break;
      case 'wa': waDialog(id); break;
      case 'wago': dlg._pd?.ok(); break;
      case 'cal': addCal(id); break;
      case 'mine': {
        const r = get(id); if (!r) break; const key = keyOf(r.fn, r.date);
        if (!flights().some((v) => v.key === key)) await put({ ...fx(key), id: 'v|' + key, man: { fn: r.fn, date: r.date, std: r.std || '', dep: r.dep, arr: r.arr, reg: '' } });
        await put({ id: r.id, kind: 'rx', key, type: r.type || 'UPG', status: r.status === 'ok' || r.status === 'done' ? 'ok' : 'pend', pax: r.pax || 1, name: r.name || '', pnr: r.pnr || '', comp: 'TAP', src: r.src, ts: r.ts || Date.now(), ord: r.ord || Date.now(), notes: r.notes || '' });
        ctx.toast('Passou para os teus voos'); rr(); break;
      }
    }
  });
  document.addEventListener('change', async (ev) => {
    const s = ev.target;
    if (s.id === 'pdimg') { const f = [...s.files]; s.value = ''; if (f.length) importPrints(f); return; }
    if (s.dataset?.pst) { const r = get(s.dataset.pst); if (!r || r.status === s.value) return; const n = { ...r, status: s.value }; if (r.kind === 'rx' && n.status === 'ok' && !r.ord) n.ord = Date.now(); await put(n); rr(); }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id !== 'pdregq') return; const v = ev.target.value.trim(), r = normReg(v), t = JST[r];
    $('#pdregres').textContent = !v ? '' : t ? `${r}: cockpit ${t.ck} · cabine ${t.cb} · tripulação ${t.crew}` : `${r}: não está na tabela.`;
  });
  document.addEventListener('pointerdown', (ev) => {
    const g = ev.target.closest('.pd-grip'); if (!g) return; const li = g.closest('li');
    drag = { li, grp: li.dataset.grp, ul: li.parentNode, moved: false }; li.classList.add('dragging');
    try { g.setPointerCapture(ev.pointerId); } catch { /* */ } ev.preventDefault();
  });
  document.addEventListener('pointermove', (ev) => {
    if (!drag) return; const s = sibs(drag.ul, drag.grp, drag.li); if (!s.length) return;
    let before = null; for (const x of s) { const r = x.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { before = x; break; } }
    if (before) { if (drag.li.nextElementSibling !== before) { drag.ul.insertBefore(drag.li, before); drag.moved = true; } } else { const last = s[s.length - 1]; if (last.nextElementSibling !== drag.li) { last.after(drag.li); drag.moved = true; } }
  });
  const end = () => { if (!drag) return; const d = drag; drag = null; d.li.classList.remove('dragging'); if (d.moved) commitOrder(d.ul, d.grp); else if (pendingRender) { pendingRender = false; ctx.rerender(); } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('keydown', (ev) => {
    const g = ev.target.closest?.('.pd-grip'); if (!g || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return; ev.preventDefault();
    const li = g.closest('li'), ul = li.parentNode, grp = li.dataset.grp, all = sibs(ul, grp, null), i = all.indexOf(li);
    if (ev.key === 'ArrowUp' && i > 0) all[i - 1].before(li); else if (ev.key === 'ArrowDown' && i < all.length - 1) all[i + 1].after(li); else return;
    commitOrder(ul, grp, li.dataset.id);
  });
  // o painel de hoje tem contagens até à confirmação da matrícula
  setInterval(() => { if (location.hash === '#pedidos' && UI.sub === 'hoje' && !drag && !ctx.dlg.open) ctx.rerender(); }, 60e3);
}
/** Pedidos por decidir nos voos futuros (para o número no separador). */
export function pendingCount() { const t = M.todayISO(), fut = new Set(flights().filter((v) => v.date >= t).map((v) => v.key)); return live().filter((r) => r.kind === 'rx' && r.status === 'pend' && fut.has(r.key)).length; }

/** Resumo: pedidos nos voos dos próximos 3 dias e matrículas por confirmar nesses voos. */
export function resumoCard() {
  const t = M.todayISO(), end = M.addDays(t, 2), fl = flights().filter((v) => v.date >= t && v.date <= end).sort(byDT);
  const rx = live().filter((r) => r.kind === 'rx' && (r.status === 'ok' || r.status === 'pend'));
  const rows = fl.map((v) => ({ v, rs: rx.filter((r) => r.key === v.key) })).filter((x) => x.rs.length);
  const tx = live().filter((r) => r.kind === 'tx' && r.date >= t && r.date <= end && !['no', 'cx', 'done'].includes(r.status)).sort(byDT);
  if (!rows.length && !tx.length) return '';
  const now = Date.now();
  const li = rows.map(({ v, rs }) => { const c = capOf(v), w = regWin(v), d = depMs(v), past = d != null && d < now - 30 * 60e3;
    const n = (k) => rs.filter((r) => r.type === k).reduce((s, r) => s + (Number(r.pax) || 1), 0), pend = rs.filter((r) => r.status === 'pend').length;
    const what = [n('UPG') && `${n('UPG')} upgrade`, n('JSK') && `${n('JSK')} JS cockpit`, n('JSC') && `${n('JSC')} JS cabine`].filter(Boolean).join(' · ');
    const reg = c.ok ? `<span class="ok">✓ ${esc(c.reg)}</span>` : past ? '' : w.open ? '<b class="bad">confirma já a matrícula</b>' : `<span class="warn">matrícula por confirmar (a partir das ${esc(w.at)})</span>`;
    return `<li class="row" role="button" tabindex="0" data-pa="gopd"><span class="n"></span><span><b>${esc(fmtD(v.date))} · ${esc(v.fn)} ${esc(v.dep)}→${esc(v.arr)}${v.std ? ' ' + esc(v.std) : ''}</b><small>${esc(what)}${pend ? ` · ${pend} por decidir` : ''}${reg ? ' · ' : ''}${reg}</small></span><span class="v"></span></li>`; });
  const lt = tx.map((r) => `<li class="row" role="button" tabindex="0" data-pa="gopd"><span class="n"></span><span><b>${esc(fmtD(r.date))} · ${esc(r.fn)} ${esc(r.dep)}→${esc(r.arr)}${r.std ? ' ' + esc(r.std) : ''}</b><small>o teu pedido: ${esc(RXT[r.type] || r.type)} · ${esc(TXS[r.status] || r.status)}</small></span><span class="v"></span></li>`);
  const nreg = rows.filter(({ v }) => { const d = depMs(v); return !capOf(v).ok && !(d != null && d < now - 30 * 60e3); }).length;
  return `<section class="card pd-resumo"><h2>Pedidos nos próximos 3 dias${nreg ? ` <span class="badge pd-pend">${nreg} matrícula${nreg > 1 ? 's' : ''} por confirmar</span>` : ''}</h2><ul class="list">${li.join('')}${lt.join('')}</ul></section>`;
}
