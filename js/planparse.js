// Planeamento do PortalDOV em PDF ("Individual duty plan" do NetLine/Crew): escala de um mês, em duas colunas por página.
// Recebe as páginas do pdf.js (texto com posições) e devolve o mesmo formato do iCal: actividades e pernas de voo.
// O PDF não traz a tripulação nem a matrícula. As horas vêm todas em UTC (confirmado pelo piloto): as actividades passam
// para a hora de Lisboa e as pernas para a hora local de cada aeroporto, como no iCal.
import { category, apt } from './parse.js';

const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const p2 = (n) => String(n).padStart(2, '0');
const addDay = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const hhmm = (t) => `${t.slice(0, 2)}:${t.slice(2, 4)}`;

export const looksLikePlanPDF = (pages) => pages.some((p) => p.items.some((i) => /Individual duty plan/i.test(i.str)));

/** Linhas de texto de cada página, pela ordem de leitura (coluna da esquerda e depois a da direita). */
function pageLines(page) {
  const its = page.items.filter((i) => i.str && i.str.trim());
  const h = its.find((i) => /Individual duty plan/i.test(i.str)); const f = its.find((i) => i.str.trim() === 'for');
  // a página pode vir rodada (paisagem): então a linha é o x e a posição na linha é o y
  const rot = h && f && Math.abs(h.x - f.x) < 2;
  const P = its.map((i) => ({ s: i.str.trim(), line: rot ? i.x : i.y, pos: rot ? -i.y : i.x }));
  const heads = P.filter((i) => i.s === 'date').sort((a, b) => a.pos - b.pos);
  if (!heads.length) return [];
  const top = heads[0].line, split = heads.length > 1 ? heads[1].pos - 10 : Infinity;
  const cols = [[], []];
  for (const i of P) if (i.line < top - 1) cols[i.pos >= split ? 1 : 0].push(i);
  const out = [];
  for (const c of cols) {
    c.sort((a, b) => b.line - a.line || a.pos - b.pos);
    let cur = null;
    for (const i of c) {
      if (cur && Math.abs(cur.line - i.line) < 1.5) cur.items.push(i);
      else { cur = { line: i.line, items: [i] }; out.push(cur); }
    }
  }
  return out.map((l) => l.items.sort((a, b) => a.pos - b.pos).map((i) => i.s).join(' ').replace(/\s+/g, ' '));
}

/**
 * Lê o PDF do planeamento. toLocal(isoUTC, aeroporto) converte "AAAA-MM-DDTHH:MM" UTC para a hora local do aeroporto;
 * toBase(isoUTC) para a hora de Lisboa (sem elas, ficam em UTC). homes = bases (um serviço só acaba quando o C/O é numa delas).
 */
export function parsePlanPDF(pages, { toLocal = (x) => x, toBase = (x) => x, homes = ['LIS', 'OPO'], srcName = '' } = {}) {
  const all = pages.map((p) => ({ txt: p.items.map((i) => i.str).join(' '), lines: pageLines(p) }));
  const per = /Period:\s*(\d\d)([A-Z][a-z]{2})(\d\d)\s*-\s*(\d\d)([A-Z][a-z]{2})(\d\d)/.exec(all.map((p) => p.txt).join(' '));
  if (!per) throw new Error('não encontrei o período do planeamento');
  const from = `20${per[3]}-${p2(MON[per[2]])}-${per[1]}`, to = `20${per[6]}-${p2(MON[per[5]])}-${per[4]}`;
  const acts = []; const legs = [];
  let date = null; let pairing = null; let ground = null;
  const utc = (d, t) => `${d}T${hhmm(t)}`;
  const iso = (d, t) => toBase(utc(d, t)); // actividades: hora de Lisboa
  const closeGround = () => {
    if (!ground) return;
    const g = ground; ground = null;
    const ev = g.events; const codes = ev.map((e) => e.code).join(' ');
    const start = g.brief || ev[0]?.start; const end = g.debrief || ev[ev.length - 1]?.end;
    if (!start || !end) return;
    let code = g.group || ev[0]?.code || ''; let cat = category(code, '');
    if (g.brief || /FFS|SIM/i.test((g.group || '') + ' ' + codes) || /TRN\d?S$/.test(codes)) { cat = 'Simulador'; code = 'Simulator'; }
    else if (ev.every((e) => /LMS/i.test(e.code))) { cat = 'Formação'; code = 'eLearning'; }
    else if (cat === 'Outro' && /^\dO\d\d/.test(ev[0]?.code || '')) { cat = 'Formação'; code = /GRD/i.test(g.group || '') ? 'Ground Training' : ev[0].code; }
    acts.push({ start, end, code, category: cat, flights: [], events: ev.length > 1 || cat === 'Simulador' || g.group ? ev : [],
      origin: g.ap || '', info: 50, src: srcName });
  };
  const closePairing = (endIso) => {
    const p = pairing; pairing = null; p.end = endIso;
    const op = p.legs.filter((l) => !l.self_dhc);
    const code = (op.length ? op : p.legs).map((l) => l.flight).join(' ').slice(0, 40) || 'Serviço';
    acts.push({ start: p.start, end: p.end, code, category: op.length ? 'Serviço de voo' : 'Posicionamento', flights: p.legs.map((l) => l.flight),
      events: [], origin: op.length ? '' : p.legs[0]?.dep || '', info: 50 + 100 * p.legs.length, src: srcName, ...(p.parts.length > 1 ? { parts: p.parts } : {}) });
  };
  let prevDay = 0, ym = from.slice(0, 7);
  outer: for (const pg of all) for (const raw of pg.lines) {
    if (/^(Flight time|Absence\/Ground|Additional Summary|Monthly)/i.test(raw)) break outer;
    let s = raw.replace(/\s*\[.*$/, '').trim(); // tira a informação à direita ([FT …], [DT …], créditos)
    const dm = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(\d\d)\b\s*/.exec(s);
    if (dm) {
      closeGround();
      const d = +dm[2]; if (prevDay && d < prevDay) { const n = addDay(`${ym}-28`, 7); ym = n.slice(0, 7); }
      prevDay = d; date = `${ym}-${p2(d)}`; s = s.slice(dm[0].length);
      if (!s) continue;
    }
    if (!date || !s || /^\d\]$/.test(s)) continue;
    let m;
    if ((m = /^C\/I\s+([A-Z]{3})\s+(\d{4})$/.exec(s))) { closeGround(); if (!pairing) pairing = { start: iso(date, m[2]), legs: [], parts: [] }; pairing.ci = iso(date, m[2]); continue; }
    if ((m = /^C\/O\s+(\d{4})\s+([A-Z]{3})/.exec(s))) {
      if (pairing) pairing.parts.push({ start: pairing.ci, end: iso(date, m[1]) });
      if (pairing && (homes.includes(m[2]) || pairing.legs[pairing.legs.length - 1]?.arr === pairing.legs[0]?.dep)) closePairing(iso(date, m[1]));
      else if (pairing) pairing.lastCO = iso(date, m[1]);
      continue;
    }
    if ((m = /^(DH\/)?([A-Z0-9]{2})\s*(\d{1,4}[A-Z]?)\s+([A-Z]{3})\s+(\d{4})\s+(\d{4})\s+([A-Z]{3})(?:\s+(\S+))?/.exec(s))) {
      closeGround();
      const [, dh, al, no, dep, t1, t2, arr] = m;
      const flight = al + no;
      const depB = utc(date, t1); const arrB = utc(t2 < t1 ? addDay(date, 1) : date, t2);
      const dl = toLocal(depB, dep), al2 = toLocal(arrB, arr);
      const leg = { flight, date: dl.slice(0, 10), dep: apt(dep), dep_t: dl.slice(11, 16), arr: apt(arr), arr_t: al2.slice(11, 16), reg: '', duty: '',
        self_role: '', self_dhc: !!dh, crew: [] };
      if (pairing) pairing.legs.push(leg);
      else if (dh) { // posicionamento solto (sem C/I nem C/O): fica como actividade, como no iCal
        acts.push({ start: toBase(depB), end: toBase(arrB), code: flight, category: 'Posicionamento', flights: [], events: [], origin: apt(dep), info: 50, src: srcName });
        continue;
      }
      legs.push(leg);
      continue;
    }
    if ((m = /^Briefing\s+([A-Z]{3})\s+(\d{4})$/.exec(s))) { closeGround(); ground = { events: [], brief: iso(date, m[2]), ap: m[1] }; continue; }
    if ((m = /^Debriefing\s+(\d{4})\s+([A-Z]{3})/.exec(s))) { if (ground) ground.debrief = iso(date, m[1]); continue; }
    if ((m = /^(\S+)\s+([A-Z]{3})\s+(\d{4})\s+(\d{4})(?:\s+\S+)?$/.exec(s))) {
      const [, code, ap, t1, t2] = m;
      const cat = category(code, '');
      if (['Folga', 'Férias', 'Licença parental', 'Falta'].includes(cat)) {
        closeGround(); acts.push({ start: `${date}T00:00`, end: `${addDay(date, 1)}T00:00`, code, category: cat, flights: [], events: [], origin: '', info: 10, src: srcName });
        continue;
      }
      if (cat === 'Assistência') { closeGround(); acts.push({ start: iso(date, t1), end: iso(t2 < t1 ? addDay(date, 1) : date, t2), code, category: cat, flights: [], events: [], origin: ap, info: 10, src: srcName }); continue; }
      if (!ground) ground = { events: [], ap };
      ground.events.push({ code, start: iso(date, t1), end: iso(t2 < t1 ? addDay(date, 1) : date, t2) });
      continue;
    }
    if ((m = /^([A-Z0-9]{4,12})$/.exec(s)) && s !== 'X') { // código do grupo (ex.: INST2TR2, INSTGRD1) ou do dispositivo (A2FFS2)
      if (!ground) ground = { events: [], group: m[1] }; else if (!ground.group) ground.group = m[1]; else ground.group += ' ' + m[1];
      continue;
    }
  }
  closeGround();
  if (pairing) closePairing(pairing.lastCO || pairing.start);
  acts.sort((a, b) => a.start.localeCompare(b.start));
  legs.sort((a, b) => (a.date + a.dep_t).localeCompare(b.date + b.dep_t));
  return { owner: null, acts, legs, range: { from, to } };
}
