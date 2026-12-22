// Limites de tempo de voo e de serviço: FTL do OM-A (cap. 7, EU 965/2012 ORO.FTL + DL 139/2004) e Acordo de Empresa PNT
// (RUPT / RRRGS do ROV). Tudo calculado no dispositivo, à data de referência.
// Análise geral e indicativa: as horas vêm da escala (iCal) salvo quando o piloto confirma as horas reais de um serviço.
import * as M from './model.js';
import { S } from './model.js';

export const DISCLAIMER = 'A app faz uma análise geral e indicativa. Qualquer decisão operacional deve basear-se nos manuais (OM-A, ROV) e na regulamentação oficial em vigor, e não na app.';

const H = 36e5, MIN = 6e4, DAY = 864e5;
const LIS = 'Europe/Lisbon';
const OFF = new Map();
/** Diferença (min) entre a hora local de um fuso e UTC. */
export function offset(tz, ms) {
  if (!tz) tz = LIS;
  const k = `${tz}|${Math.floor(ms / H)}`; if (OFF.has(k)) return OFF.get(k);
  let v = 0;
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    v = Math.round((Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - Math.floor(ms / MIN) * MIN) / MIN);
  } catch { v = 0; }
  OFF.set(k, v); return v;
}
/** Minuto do dia (0–1439) na hora local de um fuso. */
export const minOfDay = (ms, tz) => { const t = ms + offset(tz, ms) * MIN; return Math.floor((((t % DAY) + DAY) % DAY) / MIN); };
/** Minutos de [s, e] que caem na janela diária [a, b) (minutos locais; b < a = atravessa a meia-noite). */
export function overlap(s, e, tz, a, b) {
  if (!(e > s)) return 0;
  const o = offset(tz, s) * MIN, ls = s + o, le = e + o; let ov = 0;
  const len = (b > a ? b - a : b + 1440 - a) * MIN;
  for (let k = Math.floor(ls / DAY) - 1; k <= Math.floor(le / DAY); k++) { const ws = k * DAY + a * MIN, we = ws + len; ov += Math.max(0, Math.min(le, we) - Math.max(ls, ws)); }
  return Math.round(ov / MIN);
}
const hhmm = (h, m = 0) => h * 60 + m;
const homesList = () => (S.settings.homeBases || '').toUpperCase().split(/[\s,;]+/).filter(Boolean);
const tz = (c) => M.tzOfAirport(c) || null;

// ---------------------------------------------------------------- tabelas
// OM-A 7.1C: FDP máximo diário, aclimatizado; colunas 1–2, 3, 4, … 10 sectores
const T71C = [
  [hhmm(6), hhmm(13, 30), [780, 750, 720, 690, 660, 630, 600, 570, 540]],
  [hhmm(13, 30), hhmm(14), [765, 735, 705, 675, 645, 615, 585, 555, 540]],
  [hhmm(14), hhmm(14, 30), [750, 720, 690, 660, 630, 600, 570, 540, 540]],
  [hhmm(14, 30), hhmm(15), [735, 705, 675, 645, 615, 585, 555, 540, 540]],
  [hhmm(15), hhmm(15, 30), [720, 690, 660, 630, 600, 570, 540, 540, 540]],
  [hhmm(15, 30), hhmm(16), [705, 675, 645, 615, 585, 555, 540, 540, 540]],
  [hhmm(16), hhmm(16, 30), [690, 660, 630, 600, 570, 540, 540, 540, 540]],
  [hhmm(16, 30), hhmm(17), [675, 645, 615, 585, 555, 540, 540, 540, 540]],
  [hhmm(17), hhmm(5), [660, 630, 600, 570, 540, 540, 540, 540, 540]],
  [hhmm(5), hhmm(5, 15), [720, 690, 660, 630, 600, 570, 540, 540, 540]],
  [hhmm(5, 15), hhmm(5, 30), [735, 705, 675, 645, 615, 585, 555, 540, 540]],
  [hhmm(5, 30), hhmm(5, 45), [750, 720, 690, 660, 630, 600, 570, 540, 540]],
  [hhmm(5, 45), hhmm(6), [765, 735, 705, 675, 645, 615, 585, 555, 540]],
];
// OM-A 7.1D: estado de aclimatização desconhecido (9–10 sectores não permitido)
const T71D = [660, 630, 600, 570, 540, 540, 540];
// OM-A 7.1E: com extensão de 1 h, sem descanso a bordo; colunas 1–2, 3, 4, 5 sectores
const T71E = [
  [hhmm(6, 15), hhmm(6, 30), [795, 765, 735, 705]], [hhmm(6, 30), hhmm(6, 45), [810, 780, 750, 720]], [hhmm(6, 45), hhmm(7), [825, 795, 765, 735]],
  [hhmm(7), hhmm(13, 30), [840, 810, 780, 750]], [hhmm(13, 30), hhmm(14), [825, 795, 765]], [hhmm(14), hhmm(14, 30), [810, 780, 750]],
  [hhmm(14, 30), hhmm(15), [795, 765, 735]], [hhmm(15), hhmm(15, 30), [780, 750, 720]], [hhmm(15, 30), hhmm(16), [765]], [hhmm(16), hhmm(16, 30), [750]],
  [hhmm(16, 30), hhmm(17), [735]], [hhmm(17), hhmm(17, 30), [720]], [hhmm(17, 30), hhmm(18), [705]], [hhmm(18), hhmm(18, 30), [690]], [hhmm(18, 30), hhmm(19), [675]],
];
const inBand = (m, a, b) => (a < b ? m >= a && m < b : m >= a || m < b);
const secIdx = (n) => (n <= 2 ? 0 : n - 2);
export function omaMax(refMin, sectors, acc) {
  if (acc === 'X') return sectors > 8 ? null : T71D[secIdx(sectors)];
  if (sectors > 10) return null;
  const r = T71C.find(([a, b]) => inBand(refMin, a, b)); return r ? r[2][secIdx(sectors)] : null;
}
export function omaExt(refMin, sectors) {
  const r = T71E.find(([a, b]) => inBand(refMin, a, b)); return r ? r[2][secIdx(sectors)] ?? null : null;
}
// AE (RUPT cl. 35.ª): médio-curso, hora de Lisboa; [1–4 aterragens, 5+]; 18h–23h59 com 3–4 aterragens = 10h15
const AE35 = [[0, 5, [600, 540]], [5, 6, [630, 585]], [6, 7, [660, 615]], [7, 8, [720, 690]], [8, 12, [750, 705]], [12, 14, [735, 675]], [14, 16, [690, 645]], [16, 17, [660, 615]], [17, 18, [660, 600]], [18, 24, [630, 585]]];
export function aeMedium(lisMin, ldg) {
  const h = Math.floor(lisMin / 60); const r = AE35.find(([a, b]) => h >= a && h < b);
  if (h >= 18 && ldg >= 3 && ldg <= 4) return 615;
  return r[2][ldg >= 5 ? 1 : 0];
}
// AE (RUPT cl. 43.ª): longo-curso, hora local de partida; [aclimatizado 1..4 aterragens], [não aclimatizado 1..4]
const AE43 = [[7, 14, [795, 795, 765, 735], [660, 660, 660, 660]], [14, 16, [720, 720, 705, 690], [660, 660, 660, 660]], [16, 19, [705, 705, 660, null], [600, 600, 600, null]], [19, 7, [690, 675, 600, null], [570, 540, 480, null]]];
export function aeLong(localMin, ldg, acc) {
  const h = Math.floor(localMin / 60); const r = AE43.find(([a, b]) => (a < b ? h >= a && h < b : h >= a || h < b));
  if (ldg > 4) return null; return (acc ? r[2] : r[3])[Math.max(1, ldg) - 1];
}
// OM-A 7.1A: estado de aclimatização (B = hora de referência de partida, D = hora local, X = desconhecido)
function acclim(tdH, elapsedH) {
  if (tdH <= 2) return 'A';
  if (elapsedH < 48) return 'B';
  if (tdH < 4) return 'D';
  if (tdH <= 6) return elapsedH < 72 ? 'X' : 'D';
  if (tdH <= 9) return elapsedH < 96 ? 'X' : 'D';
  return elapsedH < 120 ? 'X' : 'D';
}
const mediumArea = (codes) => codes.every((c) => { const p = M.posOf(c); return !p || (p.la >= 23 && p.la <= 75 && p.lo >= -35 && p.lo <= 25); });

// ---------------------------------------------------------------- repouso no longo-curso (AE PNT cl. 41.ª)
const fmt = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
/** tsv: serviço anterior (min, da apresentação ao fim, cl. 6.ª n.º 40); rep/arr: hora local da apresentação e da chegada (min do dia);
 *  block: maior block-time ininterrupto (min); zones: diferença horária entre partida e chegada (h). */
export function longRest({ atBase, tsv = 0, rep = null, arr = null, block = 0, zones = 0 }) {
  const base = atBase ? 720 : 660; let min = Math.max(base, tsv);
  const src = [`mín. ${fmt(min)}${tsv > base ? ' igual ao serviço anterior' : ''} (cl. 25.ª n.º 2)`];
  if (tsv > 615) { min += 180; src.push('+3 h serviço de voo > 10:15 (a)'); }
  if (rep != null && (rep >= hhmm(18) || rep < hhmm(8))) { min += 180; src.push('+3 h apresentação 18h–8h (b)'); }
  if (arr != null && (arr >= hhmm(22) || arr < hhmm(14))) { min += 180; src.push('+3 h chegada 22h–14h (c)'); }
  if (block > 600) { min += 720; src.push('+12 h block > 10 h (d)'); }
  if (zones > 2) { const x = Math.round((zones - 2) * 60); min += x; src.push(`+${fmt(x)} fuso acima de 2 h (e)`); }
  const floor = zones >= 6 ? 1440 : zones >= 3 ? 840 + Math.floor(zones - 3) * 30 : 0;
  if (floor > min) { min = floor; src.push(`mín. ${fmt(floor)} por ${Math.floor(zones)} zonas (n.º 2 ${zones >= 6 ? 'b), com uma noite local' : 'a)'})`); }
  return { min, src: 'cl. 41.ª n.º 1: ' + src.join(', ') };
}

// ---------------------------------------------------------------- folgas no longo-curso (AE PNT cl. 38.ª)
/** dias + períodos críticos + conjuntos de 45° de longitude, a dividir por 2 e arredondar para cima; mínimo 2. */
export function lhFormula(days, crit, lon) {
  const sum = days + crit + lon; return { days, crit, lon, sum, n: Math.max(2, Math.ceil(sum / 2)) };
}
function lhFolgas(rot, homes) {
  const lisDate = (ms) => new Date(ms + offset(LIS, ms) * MIN).toISOString().slice(0, 10);
  const first = rot[0], last = rot[rot.length - 1];
  const days = M.daysBetween(lisDate(first.sMs), lisDate(last.eMs)) + 1;
  // períodos críticos (02:00–06:00): hora da base até 3 fusos; acima, hora da base nas primeiras 48 h e depois a hora local
  const leftMs = first.legs[0].depU; const keys = new Set();
  for (const d of rot) {
    const dep = d.legs[0].dep; const zd = Math.abs(offset(tz(dep) || LIS, d.sMs) - offset(LIS, d.sMs)) / 60;
    const z = zd > 3 && d.sMs - leftMs > 48 * H ? (tz(dep) || LIS) : LIS;
    for (let t = d.sMs - DAY; t < d.eMs + DAY; t += DAY) {
      const day = new Date(t + offset(z, t) * MIN).toISOString().slice(0, 10);
      const w0 = Date.parse(day + 'T02:00:00Z') - offset(z, t) * MIN, w1 = w0 + 4 * H;
      if (d.sMs < w1 && d.eMs > w0) keys.add(day);
    }
  }
  const b = M.posOf(homes[0] || first.legs[0].dep);
  const lonDiff = b ? Math.max(0, ...rot.flatMap((d) => d.legs.flatMap((l) => [l.dep, l.arr])).map((c) => { const p = M.posOf(c); if (!p) return 0; let x = Math.abs(p.lo - b.lo); if (x > 180) x = 360 - x; return x; })) : 0;
  const r = lhFormula(days, keys.size, Math.floor(lonDiff / 45));
  return { ...r, lonDeg: Math.round(lonDiff), from: lisDate(first.sMs), to: lisDate(last.eMs) };
}

// ---------------------------------------------------------------- tempo de transição (AE PNT cl. 24.ª)
const tmin = (v) => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(v || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
/** Tempo de transição entre dois serviços: na base 4 h entre voos e 2 h entre voo e solo/folga; fora, o da tabela do ROV. */
export function transition(prevFlight, nextFlight, atBase, airport) {
  if (atBase) return prevFlight && nextFlight ? { min: 240, src: 'base, entre voos (cl. 24.ª n.º 3)', ref: 'cl. 24.ª n.º 3' } : prevFlight ? { min: 120, src: 'base, voo e solo (cl. 24.ª n.º 4)', ref: 'cl. 24.ª n.º 4' } : nextFlight ? { min: 120, src: 'base, solo e voo (cl. 24.ª n.º 5)', ref: 'cl. 24.ª n.º 5' } : { min: null, src: '' };
  const t = tmin((S.settings.transitions || {})[String(airport || '').toUpperCase()]);
  return t != null ? { min: t, src: `${airport}, tabela do ROV${S.settings.transRev ? ' ' + S.settings.transRev : ''}`, ref: `tabela do ROV${S.settings.transRev ? ' ' + S.settings.transRev : ''}, cl. 24.ª n.º 2` } : { min: null, src: airport ? `${airport} sem tempo de transição na tabela` : '' };
}

/** Data e hora locais de um aeroporto (ou Lisboa): 'dd/mm HH:MM'. */
export function localStr(ms, code) {
  const z = (code && tz(code)) || LIS; const t = new Date(ms + offset(z, ms) * MIN).toISOString();
  return `${t.slice(8, 10)}/${t.slice(5, 7)} ${t.slice(11, 16)}`;
}

// ---------------------------------------------------------------- análise por serviço
let AC = null;
/** Cada serviço com FDP máximo, repouso antes, horários disruptivos e avisos. */
export function analyze() {
  const D = M.duties(); if (AC && AC.src === D) return AC;
  const homes = homesList(); const instr = M.isInstructor();
  const offActs = M.derived().acts.filter((a) => a.category === 'Folga' || a.category === 'Férias');
  const out = []; let rotStart = null, rotTd = 0, prev = null, extTimes = [], nightRun = [];
  for (const d0 of D) {
    const d = { ...d0, flags: [] };
    const first = d.legs[0], lastPrev = prev?.legs[prev.legs.length - 1];
    const prevAway = prev && lastPrev && !homes.includes(lastPrev.arr) && d.sMs - prev.eMs < 4 * DAY;
    d.atBase = first ? homes.includes(first.dep) : !prevAway;
    if (d.atBase || rotStart == null) { rotStart = d.sMs; rotTd = 0; }
    const depTz = first ? tz(first.dep) : LIS;
    const lisOff = offset(LIS, d.sMs);
    const td = Math.abs(offset(depTz, d.sMs) - lisOff) / 60;
    const dTd = Math.max(0, ...d.legs.flatMap((l) => [l.dep, l.arr]).map((c) => Math.abs(offset(tz(c), d.sMs) - lisOff) / 60));
    rotTd = Math.max(rotTd, dTd); d.td = dTd;
    d.medium = mediumArea(d.legs.flatMap((l) => [l.dep, l.arr]));
    // horários disruptivos (tipo "early"), noite e WOCL — hora de Lisboa (tripulação aclimatizada à base)
    const sL = minOfDay(d.sMs, LIS), eL = minOfDay(d.eMs, LIS);
    d.early = sL >= hhmm(5) && sL < hhmm(6);
    d.late = eL >= hhmm(23) || eL < hhmm(2);
    d.night = overlap(d.sMs, d.eMs, LIS, hhmm(23), hhmm(6, 29)) > 0;
    d.crit = overlap(d.sMs, d.eMs, LIS, hhmm(2), hhmm(6)) > 0;
    // +2 h de repouso (AE cl. 34.ª n.º 2): serviço de voo ou de simulador desde a apresentação (cl. 6.ª n.º 40)
    d.critRest = (d.legs.some((l) => !l.self_dhc) || d.category === 'Simulador') && d.crit;
    // repouso antes deste serviço
    if (prev) {
      const gap = Math.round((d.sMs - prev.eMs) / MIN);
      const pOp = [...prev.legs].reverse().find((l) => !l.self_dhc), nOp = d.legs.find((l) => !l.self_dhc);
      const fromMs = pOp ? pOp.arrU : prev.eMs, toMs = nOp ? nOp.depU : d.sMs;
      const pEnd = prev.end.slice(0, 10);
      const offDays = new Set(offActs.filter((a) => a.date > pEnd && a.date < d.date).map((a) => a.date));
      const prevHome = !lastPrev || homes.includes(lastPrev.arr);
      // só quando a folga/férias preenche todos os dias entre os dois serviços (sem dias desconhecidos pelo meio)
      const between = Math.round((Date.parse(d.date) - Date.parse(pEnd)) / DAY) - 1;
      if (gap > 0 && offDays.size && offDays.size === between && prevHome) {
        // folga ou férias pelo meio (AE cl. 21.ª n.º 12 e cl. 24.ª n.º 4 e 5): calços + repouso + transição + folga + transição
        const pFlight = !!pOp, nFlight = !!nOp;
        let req = Math.max(720, prev.mins); const rsrc = [prev.mins > 720 ? 'igual ao serviço anterior, cl. 34.ª n.º 1' : 'cl. 25.ª n.º 2'];
        if (pFlight && !prev.medium) {
          const pf = prev.legs[0], pl = prev.legs[prev.legs.length - 1];
          const LR = longRest({ atBase: true, tsv: prev.mins, rep: minOfDay(prev.sMs, tz(pf.dep)), arr: minOfDay(pl.arrU, tz(pl.arr)),
            block: Math.max(0, ...prev.legs.map((l) => Math.round((l.arrU - l.depU) / MIN))), zones: Math.abs(offset(tz(pf.dep), pf.depU) - offset(tz(pl.arr), pl.arrU)) / 60 });
          req = LR.min; rsrc.splice(0, 1, LR.src);
        } else if (prev.critRest) { req += 120; rsrc.push('+2 h cl. 34.ª n.º 2'); }
        const t1 = pFlight ? 120 : 0, t2 = nFlight ? 120 : 0, off = offDays.size * 1440;
        // a folga começa no início da hora seguinte ao fim do repouso e da transição (cl. 21.ª n.º 12)
        const fEnd = fromMs + (req + t1) * MIN, round = Math.round((Math.ceil(fEnd / H) * H - fEnd) / MIN);
        const kind = offActs.some((a) => offDays.has(a.date) && a.category === 'Férias') ? (offActs.some((a) => offDays.has(a.date) && a.category === 'Folga') ? 'folga e férias' : 'férias') : 'folga';
        d.off = { days: offDays.size, min: off, kind, req, t1, t2, round, src: rsrc.join(', ') };
        d.c2c = Math.round((toMs - fromMs) / MIN); d.c2cReq = req + t1 + round + off + t2; d.c2cShort = d.c2c < d.c2cReq;
        d.fromMs = fromMs; d.nextFlight = nFlight; d.prevFlight = pFlight; d.ap = d.legs[0]?.dep || lastPrev?.arr || '';
        if (d.c2cShort) d.flags.push('rest');
      } else if (gap > 0 && (gap < 48 * 60 || (!d.atBase && gap < 6 * 24 * 60))) {
        const nFlight = d.legs.length > 0, pFlight = prev.legs.length > 0;
        let oma = null;
        if (nFlight) { oma = Math.max(d.atBase ? 720 : 600, prev.mins); if (!d.atBase && prev.td >= 4) oma = Math.max(oma, 840); }
        let ae; const asrc = [];
        if (pFlight && !prev.medium) {
          // longo-curso (cl. 41.ª): mínimo + factores
          const pf = prev.legs[0], pl = prev.legs[prev.legs.length - 1];
          const z = Math.abs(offset(tz(pf.dep), pf.depU) - offset(tz(pl.arr), pl.arrU)) / 60;
          const LR = longRest({ atBase: d.atBase, tsv: prev.mins, rep: minOfDay(prev.sMs, tz(pf.dep)), arr: minOfDay(pl.arrU, tz(pl.arr)),
            block: Math.max(0, ...prev.legs.map((l) => Math.round((l.arrU - l.depU) / MIN))), zones: z });
          ae = LR.min; asrc.push(LR.src);
        } else {
          const nSim = d.category === 'Simulador';
          const base = !d.atBase ? 660 : nFlight ? 720 : pFlight && instr && nSim ? 720 : 540;
          const al = !d.atBase ? 'e)' : nFlight ? 'a)' : pFlight && instr && nSim ? 'c)' : pFlight ? 'b)' : instr ? 'd)' : '';
          asrc.push(prev.mins > base ? 'igual ao serviço anterior, cl. 34.ª n.º 1' : `cl. 34.ª n.º 1${al ? ' ' + al : ''}`);
          ae = Math.max(base, prev.mins);
          if (prev.critRest) { ae += 120; asrc.push('+2 h cl. 34.ª n.º 2'); }
        }
        const req = Math.max(oma || 0, ae);
        d.rest = { gap, req, oma, ae, short: gap < req, src: oma != null && oma > ae ? 'OM-A' + (prev.mins > (d.atBase ? 720 : 600) ? ', igual ao serviço anterior' : '') : asrc.join(', ') };
        // calços a calços (AE cl. 24.ª): repouso + tempo de transição, da chegada a calços do último voo à saída do seguinte
        const ap = d.legs[0]?.dep || lastPrev?.arr || '';
        const tr = transition(!!pOp, !!nOp, d.atBase, ap);
        d.fromMs = fromMs; d.nextFlight = !!nOp; d.prevFlight = !!pOp; d.ap = ap;
        if ((pOp || nOp) && tr.min != null) {
          d.c2c = Math.round((toMs - fromMs) / MIN);
          d.c2cReq = req + tr.min; d.trans = tr; d.c2cShort = d.c2c < d.c2cReq;
        } else if (pOp && nOp) { d.c2c = Math.round((nOp.depU - pOp.arrU) / MIN); d.trans = tr; }
        if (d.rest.short || d.c2cShort) d.flags.push('rest');
      }
    }
    // FDP máximo
    if (d.sectors > 0) {
      const elapsed = (d.sMs - rotStart) / H;
      const acc = acclim(td, elapsed);
      const refTz = acc === 'B' ? LIS : depTz;
      const refMin = minOfDay(d.sMs, refTz);
      const oma = omaMax(refMin, d.sectors, acc);
      const wocl = overlap(d.sMs, d.fdpEnd, refTz, hhmm(2), hhmm(6));
      const maxExtSec = wocl === 0 ? 5 : wocl <= 120 ? 4 : 2;
      const ext = acc !== 'X' && d.sectors <= maxExtSec ? omaExt(refMin, d.sectors) : null;
      let ae = null;
      if (d.medium) {
        ae = aeMedium(sL, d.sectors);
        const loc = minOfDay(d.sMs, depTz);
        if (!d.atBase && (loc >= hhmm(22) || loc < hhmm(6))) ae = Math.min(ae, 360); // cl. 35.ª n.º 3
      } else {
        const aeAcc = d.atBase || rotTd <= 2 || (d.rest && d.rest.gap >= 36 * 60);
        ae = aeLong(minOfDay(d.sMs, depTz), d.sectors, aeAcc);
      }
      const lim = [oma, ae].filter((x) => x != null);
      const limit = lim.length ? Math.min(...lim) : null;
      let status = 'ok';
      if (d.augmented) status = 'aug';
      else if (limit == null) status = 'over';
      else if (d.fdp > limit) status = oma != null && d.fdp <= oma ? 'ae' : ext != null && d.fdp <= ext ? 'ext' : 'over';
      d.fdpInfo = { acc, refTz, oma, ext, ae, limit, status, wocl };
      if (status === 'ext') {
        extTimes = extTimes.filter((t) => d.sMs - t < 7 * DAY); extTimes.push(d.sMs);
        if (extTimes.length > 2) d.flags.push('ext3');
      }
      if (['ae', 'ext', 'over'].includes(status)) d.flags.push('fdp');
      d.lnd = !d.augmented && d.fdp > 600 && overlap(d.sMs, d.fdpEnd, refTz, hhmm(2), hhmm(5)) > 0;
    }
    // trabalho nocturno (AE cl. 22.ª): máx. 2 seguidos (só um no período crítico) e 3 em 7 dias
    if (d.night) {
      const p = out[out.length - 1];
      nightRun = p && p.night && d.sMs - p.eMs < 34 * H ? [...nightRun, d] : [d];
      if (nightRun.length > 2) d.flags.push('night3');
      if (nightRun.length === 2 && nightRun.every((x) => x.crit)) d.flags.push('night2crit');
      const n7 = out.filter((x) => x.night && d.sMs - x.sMs < 7 * DAY).length + 1;
      if (n7 > 3) d.flags.push('night7');
    }
    out.push(d); prev = d;
  }
  // folgas depois de uma rotação de longo-curso (AE cl. 38.ª)
  let rot = null;
  for (const d of out) {
    if (!d.legs.length) continue;
    const L = d.legs;
    if (homes.includes(L[0].dep)) rot = [d]; else if (rot) rot.push(d); else continue;
    if (homes.includes(L[L.length - 1].arr)) { if (rot.some((x) => !x.medium)) d.lhOff = lhFolgas(rot, homes); rot = null; }
  }
  AC = { src: D, list: out };
  return AC;
}
export const FLAG_TEXT = {
  rest: 'repouso abaixo do mínimo', fdp: 'FDP acima do máximo', ext3: 'mais de 2 extensões em 7 dias',
  night3: 'mais de 2 nocturnos seguidos', night2crit: '2 nocturnos seguidos no período crítico', night7: 'mais de 3 nocturnos em 7 dias',
};
export const STATUS_TEXT = { ok: 'dentro do máximo', ae: 'acima do máximo do AE (dentro do OM-A)', ext: 'com extensão de 1 h (OM-A 7.1E)', over: 'acima do máximo: discrição do comandante?', aug: 'tripulação reforçada (OM-A 7.1F)' };

// ---------------------------------------------------------------- recuperação (OM-A 7.1, rest periods c)
function busyIntervals() {
  const { acts } = M.derived();
  const iv = M.duties().map((d) => [d.sMs, d.eMs]);
  for (const a of acts) if (['Assistência', 'Exame médico', 'Medicina no trabalho'].includes(a.category)) iv.push([M.lisMs(a.start), M.lisMs(a.end)]);
  iv.sort((x, y) => x[0] - y[0]);
  const m = []; for (const v of iv) { const p = m[m.length - 1]; if (p && v[0] <= p[1]) p[1] = Math.max(p[1], v[1]); else m.push([...v]); }
  return m;
}
const localNights = (s, e) => { let n = 0; const o = offset(LIS, s) * MIN; for (let k = Math.floor((s + o) / DAY) - 1; k <= Math.floor((e + o) / DAY); k++) { const ws = k * DAY + hhmm(22) * MIN - o, we = ws + 10 * H; if (Math.min(e, we) - Math.max(s, ws) >= 8 * H) n++; } return n; };
const fullDays = (s, e) => { let n = 0; const o = offset(LIS, s) * MIN; for (let k = Math.floor((s + o) / DAY); k <= Math.floor((e + o) / DAY); k++) { const ds = k * DAY - o; if (ds >= s && ds + DAY <= e) n++; } return n; };
export function recovery() {
  const R = M.ref(); const refEnd = M.lisMs(R + 'T23:59');
  const B = busyIntervals().filter((b) => b[0] <= refEnd); const A = analyze().list.filter((d) => d.sMs <= refEnd);
  const recs = [];
  for (let i = 1; i < B.length; i++) {
    const s = B[i - 1][1], e = B[i][0]; const h = (e - s) / H;
    if (h >= 36 && localNights(s, e) >= 2) recs.push({ s, e, h, days2: fullDays(s, e) >= 2 });
  }
  const issues = [];
  for (let i = 1; i < recs.length; i++) {
    const a = recs[i - 1], b = recs[i];
    if ((b.s - a.e) / H > 168) issues.push({ kind: 'gap', from: a.e, to: b.s, h: (b.s - a.e) / H });
    const dis = A.filter((d) => d.sMs >= a.e && d.sMs < b.s && (d.early || d.late || d.night)).length;
    b.need = dis >= 4 ? 60 : 36; b.dis = dis;
    if (b.h < b.need) issues.push({ kind: 'short60', from: b.s, to: b.e, h: b.h, dis });
  }
  // duas vezes por mês com 2 dias locais completos
  const months = new Map();
  for (const r of recs) if (r.days2) { const k = M.lisLocal(r.s).slice(0, 7); months.set(k, (months.get(k) || 0) + 1); }
  const first = B.length ? M.lisLocal(B[0][0]).slice(0, 7) : R.slice(0, 7);
  const monthList = []; for (let ym = first; ym < R.slice(0, 7); ym = M.addMonths(ym + '-15', 1).slice(0, 7)) if (ym > first) monthList.push({ ym, n: months.get(ym) || 0 });
  const last = recs[recs.length - 1];
  const lastBusy = B[B.length - 1];
  const sinceFree = lastBusy ? (refEnd - lastBusy[1]) / H : 0;
  return { recs, issues, months: monthList, last, deadline: last ? last.e + 168 * H : null, sinceFree, lastBusyEnd: lastBusy?.[1] };
}

// ---------------------------------------------------------------- limites acumulados à data de referência
const sbPct = (kind) => (S.settings.standbyWhere === 'tap' ? (kind === 'oma' ? 1 : 0.5) : 0.25);
function simForAE(R) {
  // AE cl. 30.ª n.º 2: o simulador conta como tempo de voo, excepto em cursos de qualificação (aqui: sessões como aluno num bloco de curso)
  const { blocks } = M.simSessions(); const out = [];
  const course = /type rating|qualifica|curso|convers|transi|upgrade|comando/i;
  const rosterDays = new Set();
  for (const b of blocks) for (const s of b.sess) { rosterDays.add(s.date); if (s.date <= R && !(course.test(b.name || '') && s.role === 'Aluno')) out.push({ date: s.date, mins: s.mins }); }
  for (const i of M.derived().items) if (i.kind === 'FSTD' && i.date <= R && !rosterDays.has(i.date)) out.push({ date: i.date, mins: i.fstd || 0 });
  return out;
}
export function limits() {
  const R = M.ref(); const { items, acts } = M.derived();
  const D = M.duties().filter((x) => x.done);
  const sb = acts.filter((a) => a.done && a.category === 'Assistência');
  const med = acts.filter((a) => a.done && ['Exame médico', 'Medicina no trabalho'].includes(a.category));
  const since = (n) => M.addDays(R, -n);
  const qFrom = `${R.slice(0, 4)}-${String(Math.floor((+R.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
  const after = (from, incl) => (x) => (incl ? x.date >= from : x.date > from) && x.date <= R;
  const dsum = (f, pct) => D.filter(f).reduce((t, x) => t + x.mins, 0) + pct * sb.filter(f).reduce((t, a) => t + a.mins, 0);
  const F = items.filter((i) => (i.kind === 'FLT' || i.kind === 'ESC') && i.date <= R);
  const bt = (i) => (i.kind === 'ESC' ? i.sched || 0 : i.total || 0);
  const bsum = (f) => F.filter(f).reduce((t, i) => t + bt(i), 0);
  const esc = (f) => F.some((i) => i.kind === 'ESC' && f(i));
  const sims = simForAE(R); const ssum = (f) => sims.filter(f).reduce((t, x) => t + x.mins, 0);
  const work = (f) => dsum(f, sbPct('ae')) + med.filter(f).reduce((t, a) => t + a.mins, 0);
  const w7 = after(since(7)), w14 = after(since(14)), w28 = after(since(28)), w52 = after(since(364)), w12m = after(M.addMonths(R, -12)), wq = after(qFrom, true);
  const estD = (f) => D.some((x) => f(x) && x.est);
  const qLabel = `${Math.floor((+R.slice(5, 7) - 1) / 3) + 1}.º trimestre`;
  return {
    oma: [
      { label: 'Duty · 7 dias', mins: dsum(w7, sbPct('oma')), limit: 55 * 60, est: estD(w7) },
      { label: 'Duty · 14 dias', mins: dsum(w14, sbPct('oma')), limit: 110 * 60, est: estD(w14) },
      { label: 'Duty · 28 dias', mins: dsum(w28, sbPct('oma')), limit: 190 * 60, est: estD(w28) },
      { label: 'Block · 28 dias', mins: bsum(w28), limit: 95 * 60, est: esc(w28) },
      { label: 'Block · 52 semanas', mins: bsum(w52), limit: 900 * 60, est: esc(w52) },
      { label: 'Block · 12 meses', mins: bsum(w12m), limit: 1000 * 60, est: esc(w12m) },
    ],
    ae: [
      { label: 'Voo + simulador · 28 dias', mins: bsum(w28) + ssum(w28), limit: 90 * 60, est: esc(w28) },
      { label: `Voo + simulador · ${qLabel}`, mins: bsum(wq) + ssum(wq), limit: 270 * 60, est: esc(wq) },
      { label: 'Voo + simulador · 52 semanas', mins: bsum(w52) + ssum(w52), limit: 850 * 60, est: esc(w52) },
      { label: 'Trabalho · 7 dias', mins: work(w7), limit: 48 * 60, est: estD(w7) },
      { label: 'Trabalho · 28 dias', mins: work(w28), limit: 180 * 60, est: estD(w28) },
      { label: `Trabalho · ${qLabel}`, mins: work(wq), limit: 480 * 60, est: estD(wq) },
      { label: 'Trabalho · 52 semanas', mins: work(w52), limit: 1800 * 60, est: estD(w52) },
    ],
    sbPct: { oma: sbPct('oma'), ae: sbPct('ae') },
  };
}

// ---------------------------------------------------------------- serviços disruptivos e nocturnos
export function disruptive(year) {
  const y = String(year || M.ref().slice(0, 4)); const R = M.ref();
  const L = analyze().list.filter((d) => d.done && d.date.startsWith(y) && d.date <= R);
  const c = (f) => L.filter(f);
  return { year: y, early: c((d) => d.early), late: c((d) => d.late), night: c((d) => d.night), lnd: c((d) => d.lnd), crit: c((d) => d.crit),
    nightIssues: c((d) => d.flags.some((f) => f.startsWith('night'))) };
}
/** Avisos (serviços feitos) por tipo, num ano. */
export function issues(year) {
  const y = String(year || M.ref().slice(0, 4));
  const L = analyze().list.filter((d) => d.done && d.date.startsWith(y));
  return { fdp: L.filter((d) => d.flags.includes('fdp')), rest: L.filter((d) => d.flags.includes('rest')), ext: L.filter((d) => d.fdpInfo?.status === 'ext'), ext3: L.filter((d) => d.flags.includes('ext3')) };
}

// ---------------------------------------------------------------- folgas (OM-A Days off; AE cl. 21.ª)
export function folgas(year) {
  const R = M.ref(); const y = String(year || R.slice(0, 4)); const { acts } = M.derived();
  const F = acts.filter((a) => a.category === 'Folga');
  const LV = acts.filter((a) => a.category === 'Férias'), AB = acts.filter((a) => ['Falta', 'Licença parental'].includes(a.category));
  // períodos de folga: dias de folga seguidos
  const periods = [];
  for (const a of F) {
    const s = M.lisMs(a.start), e = M.lisMs(a.end); const p = periods[periods.length - 1];
    if (p && s - p.e <= 60 * MIN) { p.e = Math.max(p.e, e); p.days++; p.to = a.date; p.acts.push(a); } else periods.push({ s, e, days: 1, from: a.date, to: a.date, acts: [a] });
  }
  const dayset = (L) => new Set(L.map((a) => a.date));
  const lvD = dayset(LV), abD = dayset(AB), fD = dayset(F), actDays = dayset(acts);
  const months = [];
  const lastM = y < R.slice(0, 4) ? 12 : +R.slice(5, 7);
  for (let m = 1; m <= lastM; m++) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    const n = F.filter((a) => a.date.startsWith(ym)).length;
    const lv = [...lvD].filter((d) => d.startsWith(ym)).length, ab = [...abD].filter((d) => d.startsWith(ym)).length;
    const minAE = Math.max(0, 10 - Math.round((2 * (lv + ab)) / 7));
    const long = periods.filter((p) => p.from.startsWith(ym)).map((p) => (p.e - p.s) / H);
    const need72 = n <= 10 && !lv && !ab && !(long.filter((h) => h >= 72).length >= 2 || long.some((h) => h >= 96));
    months.push({ ym, n, lv, ab, free: n + lv, minAE, minOMA: 7, partial: ym === R.slice(0, 7), okAE: n >= minAE, okOMA: n + lv >= 7, need72 });
  }
  const yF = F.filter((a) => a.date.startsWith(y) && a.date <= R).length;
  const yAb = [...abD].filter((d) => d.startsWith(y) && d <= R).length;
  // intervalos entre períodos de folga (máx. 6 dias; 11 no regime alternativo); férias/ausências interrompem a contagem
  const maxGap = S.settings.folgaAlt ? 11 : 6;
  const gaps = [];
  for (let i = 1; i < periods.length; i++) {
    const a = periods[i - 1], b = periods[i]; if (b.from > R) break;
    const days = M.daysBetween(a.to, b.from) - 1;
    let brk = false; for (let d = M.addDays(a.to, 1); d < b.from; d = M.addDays(d, 1)) if (lvD.has(d) || abD.has(d)) { brk = true; break; }
    let empty = 0; for (let d = M.addDays(a.to, 1); d < b.from; d = M.addDays(d, 1)) if (!actDays.has(d)) empty++;
    if (!brk && days > 0) gaps.push({ from: M.addDays(a.to, 1), to: M.addDays(b.from, -1), days, empty, over: days > maxGap });
  }
  // sábado + domingo de folga (início até às 12h00 de sábado), de 6 em 6 semanas; férias e faltas suspendem a contagem
  const wk = periods.filter((p) => p.acts.some((a) => new Date(a.date + 'T12:00:00Z').getUTCDay() === 6 && a.start.slice(11) <= '12:00' && fD.has(M.addDays(a.date, 1))))
    .map((p) => { const sat = p.acts.find((a) => new Date(a.date + 'T12:00:00Z').getUTCDay() === 6).date; return M.addDays(sat, 1); }).filter((d) => d <= R);
  const lastWeekend = wk[wk.length - 1] || '';
  const weeksSince = (from) => { if (!from) return null; let n = 0; for (let d = M.addDays(from, 1); d <= R; d = M.addDays(d, 1)) if (!lvD.has(d) && !abD.has(d)) n++; return n / 7; };
  // 12 semanas (OM-A): 24 dias livres
  const from84 = M.addDays(R, -84);
  const w12 = F.filter((a) => a.date > from84 && a.date <= R).length + [...lvD].filter((d) => d > from84 && d <= R).length;
  // aniversário (folga adicional)
  const bd = (S.settings.birthday || '').match(/^(\d{1,2})[-/](\d{1,2})$/);
  let birthday = null;
  if (bd) {
    const date = `${y}-${bd[2].padStart(2, '0')}-${bd[1].padStart(2, '0')}`;
    const what = acts.filter((a) => a.date === date).map((a) => a.category);
    birthday = { date, folga: fD.has(date), what: [...new Set(what)].join(', ') };
  }
  return { year: y, months, year_n: yF, minYearAE: Math.max(0, 111 - Math.round((2 * yAb) / 7)), minYearOMA: 96, gaps, maxGap, overGaps: gaps.filter((g) => g.over),
    lastWeekend, weeksSince: weeksSince(lastWeekend), weekends: wk.filter((d) => d.startsWith(y)), w12, birthday };
}

// ---------------------------------------------------------------- férias (AE cl. 45.ª–47.ª)
export const LEAVE_TYPES = ['Preferenciais', 'Escolares', 'Variáveis', 'Remanescentes'];
export function leaveTypeOf(code) {
  const m = S.settings.leaveTypes || {}; const c = (code || '').toUpperCase();
  for (const [k, v] of Object.entries(m)) { const K = k.toUpperCase(); if (K.endsWith('*') ? c.startsWith(K.slice(0, -1)) : c === K) return v; }
  return '';
}
const QUINZ = (iso) => {
  const m = +iso.slice(5, 7), h = +iso.slice(8, 10) <= 15 ? 1 : 2;
  const pts = { 1: [-4, -4], 2: [-4, -2], 3: [-2, -2], 4: [-2, 2], 5: [2, 2], 6: [2, 2], 7: [4, 4], 8: [4, 4], 9: [4, 2], 10: [-4, -4], 11: [-2, -2], 12: [-4, 4] }[m][h - 1];
  return { key: `${iso.slice(0, 7)}-${h}`, label: `${h}.ª quinzena de ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][m - 1]}`, pts };
};
export function leaveAE(year) {
  const R = M.ref(); const y = String(year || R.slice(0, 4)); const { acts } = M.derived();
  const LV = acts.filter((a) => a.category === 'Férias' && a.date.startsWith(y));
  const byType = new Map();
  for (const a of LV) { const t = leaveTypeOf(a.code) || `Outros (${a.code})`; const o = byType.get(t) || { type: t, done: 0, planned: 0 }; if (a.done) o.done++; else o.planned++; byType.set(t, o); }
  const ent = { Preferenciais: '21 dias por triénio', Escolares: '14 dias seguidos', Variáveis: '7 dias (marcados pela TAP)', Remanescentes: 'o resto dos 42' };
  // períodos: dias de férias seguidos (um dia sem nada em nenhuma escala não interrompe)
  const actDays = new Set(acts.map((a) => a.date));
  const periods = [];
  for (const a of LV) {
    const p = periods[periods.length - 1]; const gap = p ? M.daysBetween(p.to, a.date) : 0;
    if (p && (gap === 1 || (gap === 2 && !actDays.has(M.addDays(p.to, 1))))) { p.to = a.date; p.days++; p.list.push(a); p.planned = p.planned && !a.done; } else periods.push({ from: a.date, to: a.date, days: 1, list: [a], planned: !a.done });
  }
  for (const p of periods) {
    p.types = [...new Set(p.list.map((a) => leaveTypeOf(a.code) || a.code))];
    p.variable = p.list.every((a) => leaveTypeOf(a.code) === 'Variáveis');
    const q = new Map(); for (const a of p.list) { const x = QUINZ(a.date); const o = q.get(x.key) || { ...x, days: 0 }; o.days++; q.set(x.key, o); }
    p.quinz = [...q.values()];
  }
  const counted = periods.filter((p) => !p.variable);
  const sizes = counted.map((p) => p.days);
  const rules = [
    { ok: periods.length <= 4, msg: `${periods.length} período(s) (máx. 4)` },
    { ok: !sizes.length || Math.max(...sizes) >= 14, msg: `maior período: ${sizes.length ? Math.max(...sizes) : 0} dias (mín. 14)` },
    { ok: !sizes.length || Math.min(...sizes) >= 7, msg: `menor período: ${sizes.length ? Math.min(...sizes) : 0} dias (mín. 7)` },
  ];
  // escolares e preferenciais (cl. 46.ª n.º 3): nunca as duas no mesmo ano; sem preferenciais, 14 dias de escolares
  const nT = (t) => LV.filter((a) => leaveTypeOf(a.code) === t).length; const nPref = nT('Preferenciais'), nEsc = nT('Escolares');
  rules.push({ ok: !(nPref && nEsc), msg: nPref && nEsc ? `escolares (${nEsc} d) e preferenciais (${nPref} d) no mesmo ano: não permitido (cl. 46.ª n.º 3 b))` : 'escolares e preferenciais não estão no mesmo ano (cl. 46.ª n.º 3 b))' });
  if (!nPref) rules.push({ ok: nEsc >= 14, msg: `sem preferenciais: ${nEsc} de 14 dias de escolares` });
  const lastOf = (t) => { const L = acts.filter((a) => a.category === 'Férias' && leaveTypeOf(a.code) === t).sort((a, b) => a.date.localeCompare(b.date));
    const done = L.filter((a) => a.done), pl = L.filter((a) => !a.done);
    const blk = (list, end) => { if (!list.length) return null; let i = end ? list.length - 1 : 0; const step = end ? -1 : 1; let a = list[i]; let from = a.date, to = a.date;
      while (list[i + step] && Math.abs(M.daysBetween(list[i + step].date, list[i].date)) <= 2) { i += step; if (end) from = list[i].date; else to = list[i].date; } return { from, to, days: Math.abs(M.daysBetween(from, to)) + 1 }; };
    return { done: blk(done, true), next: blk(pl, false) }; };
  const last = { Preferenciais: lastOf('Preferenciais'), Escolares: lastOf('Escolares') };
  const t0 = 2009 + Math.floor((+y - 2009) / 3) * 3;
  const pref = acts.filter((a) => a.category === 'Férias' && +a.date.slice(0, 4) >= t0 && +a.date.slice(0, 4) <= t0 + 2 && leaveTypeOf(a.code) === 'Preferenciais').length;
  return { year: y, types: [...byType.values()], ent, periods: periods.reverse(), rules, triennium: `${t0}–${t0 + 2}`, pref, last };
}

// ---------------------------------------------------------------- trabalho em folga / férias (RRRGS cl. 13.ª-B)
export function workOnOff(year) {
  const R = M.ref(); const y = String(year || R.slice(0, 4)); const { items, acts } = M.derived();
  const svc = acts.filter((a) => a.category === 'Serviço de voo');
  const days = new Map(); // data → {folga, ferias, pedido}
  for (const i of items) {
    if (!i.done || !(i.folga || i.ferias || i.pedido)) continue;
    const a = svc.find((x) => i.flightNo && x.flights.includes(i.flightNo) && i.date >= x.date && i.date <= x.end.slice(0, 10));
    const ds = []; if (a) for (let d = a.date; d <= a.end.slice(0, 10); d = M.addDays(d, 1)) ds.push(d); else ds.push(i.date);
    for (const d of ds) { const o = days.get(d) || {}; if (i.folga) o.folga = true; if (i.ferias) o.ferias = true; if (i.pedido) o.pedido = true; days.set(d, o); }
  }
  const all = [...days.keys()].sort();
  const inY = all.filter((d) => d.startsWith(y));
  // convites: dias seguidos de serviço em folga (ou a pedido) contam como um convite
  const inv = []; for (const d of all.filter((x) => days.get(x).folga || days.get(x).pedido)) { const p = inv[inv.length - 1]; if (p && M.daysBetween(p.to, d) <= 1) p.to = d; else inv.push({ from: d, to: d }); }
  const q = (d) => Math.floor((+d.slice(5, 7) - 1) / 3) + 1;
  const quarters = [1, 2, 3, 4].map((n) => ({ q: n, n: inv.filter((x) => x.from.startsWith(y) && q(x.from) === n).length }));
  return { year: y, folgaDays: inY.filter((d) => days.get(d).folga).length, feriasDays: inY.filter((d) => days.get(d).ferias).length, invites: inv.filter((x) => x.from.startsWith(y)), quarters,
    list: inY.map((d) => ({ date: d, ...days.get(d) })) };
}

// ---------------------------------------------------------------- assistências por mês (AE cl. 19.ª n.º 16)
export function standbyMonths(year) {
  const y = String(year || M.ref().slice(0, 4)); const { acts } = M.derived();
  const m = new Map(); for (const a of acts.filter((x) => x.category === 'Assistência' && x.date.startsWith(y))) { const k = a.date.slice(0, 7); m.set(k, (m.get(k) || 0) + 1); }
  const lim = +S.settings.standbyMonth || 6;
  return { limit: lim, months: [...m.entries()].sort().map(([ym, n]) => ({ ym, n, over: n > lim })) };
}

/** Serviço feito mais recente sem horas reais confirmadas (para pedir ao piloto no fim do serviço). */
export function pendingActual() {
  const R = M.ref(); const now = Date.now();
  const L = M.duties().filter((d) => d.sectors > 0 && d.eMs <= now + 30 * MIN && d.date <= R && !d.actual);
  const d = L[L.length - 1];
  return d && now - d.eMs < 3 * DAY && !(S.dutyActual?.[d.key]) ? d : null;
}
