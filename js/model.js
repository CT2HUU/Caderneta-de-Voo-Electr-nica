// Modelo: estado guardado (IndexedDB), dados derivados e cálculos das estatísticas.
// Nada daqui sai do dispositivo, a não ser que o piloto exporte um ficheiro.
import * as db from './db.js';
import { recordKey, mergeLogbook, mergeRoster, category as baseCategory, apt, anonCrew } from './parse.js';

export const DEFAULT_TAGS = ['LVO', 'GO AROUND', 'MAYDAY', 'PANPAN', 'DIVERSION', 'RTO', 'AUTOLAND', 'MANUAL LDG', 'LINE CHECK', 'TRAINING', 'REFRESCAMENTO'];
export const DEFAULT_SETTINGS = {
  theme: 'system', name: '', licence: '', address: '', logbookNo: 1,
  leaveTotal: 42, standbyLimit: 24, standbyMonth: 6, refDate: '',
  standbyWhere: 'home', // assistências: 'home' (casa: 25%) | 'tap' (instalações/aeroporto: OM-A 100%, AE 50%)
  base: '', // base para o feriado municipal: '' automático | 'OPO' (Maia) | 'LIS' (Lisboa) | 'none'
  birthday: '', // dd-mm (folga de aniversário, AE cl. 21.ª n.º 11); só no dispositivo
  folgaAlt: false, // regime alternativo narrow body: até 11 dias entre folgas (AE cl. 21.ª n.º 6)
  leaveTypes: { PLIC: 'Preferenciais', SLIC: 'Escolares', RLIC: 'Remanescentes' }, // código de férias → tipo do AE
  tags: DEFAULT_TAGS,
  // a primeira regra que encaixa no código da sessão ganha
  roleRules: { REF: 'Aluno', OPC: 'Aluno', ATRAB: 'Aluno', SIMUMAD: 'Instrutor', '2O06': 'Instrutor' },
  typeMap: { '319': 'A319', '320': 'A320', '32A': 'A320', '321': 'A321', '32N': 'A320neo', '32Q': 'A321neo' },
  // código da escala → categoria (aceita prefixo com *, ex.: "YY*"). Editável nas definições.
  codeMap: { ISTOP: 'Outro' },
  yyIsRequest: false, // serviços YY… contam como "a pedido das escalas"?
  picSelf: true, anacRemarks: true, homeBases: 'LIS, OPO',
  rank: 'CPT', // posto: 'CPT' comandante | 'OPT' copiloto
  qual: '', // '' = automático; 'none' | 'TRI' | 'TRE'
  watchEnabled: true, watchAirports: 'FNC', watchMonths: 6, // aeroportos com qualificação/recência própria (ex.: Funchal)
  transitions: {}, transRev: '', // tempos de transição do ROV por escala (IATA=H:MM), lidos do PDF no dispositivo
  keepCrew: true, // guardar os nomes da tripulação que vêm no iCal (ranking «com quem mais voei»)
  backupNoCrew: false, // tirar os nomes da tripulação das cópias de segurança
  crewAsked: false, // já se perguntou ao piloto (1.ª importação de uma escala com nomes)
  restBed: '23:00', restWake: '07:00', restHomeAfter: 90, restHomeBefore: 90, restAwayAfter: 60, restAwayBefore: 60, // plano de descanso (js/rest.js); minutos
  _t: 0,
};
export const CATEGORIES = ['Serviço de voo', 'Simulador', 'Formação', 'Reunião de instrutores', 'Posicionamento', 'Assistência', 'Férias', 'Licença parental', 'Falta', 'Folga', 'Exame médico', 'Medicina no trabalho', 'Outro'];
export const ROLES = ['Aluno', 'Manning', 'Instrutor', 'Verificador'];
/** Qualificação de instrução: TRI (instrutor), TRE (examinador) ou nenhuma. Automático = TRI se houver RIF ou horas de instrutor. */
export function qual() {
  const q = S.settings.qual; if (q) return q;
  const rif = S.roster.acts.some((a) => a.code.toUpperCase() === 'RIF' || a.category === 'Reunião de instrutores');
  const instr = S.logbook.records.some((r) => r.instr > 0);
  return rif || instr ? 'TRI' : 'none';
}
export const isInstructor = () => qual() !== 'none';
/** Funções possíveis no simulador conforme a qualificação. */
export const roles = () => (qual() === 'TRE' ? ['Aluno', 'Manning', 'Instrutor', 'Verificador'] : qual() === 'TRI' ? ['Aluno', 'Manning', 'Instrutor'] : ['Aluno', 'Manning']);

const EMPTY = () => ({
  logbook: { pre: null, preFrom: null, records: [] },
  roster: { owner: null, acts: [], legs: [] },
  edits: {}, simRoles: {}, blockNames: {}, medicals: [], imports: [], dutyActual: {},
  pedidos: {}, // upgrades e jumpseats (js/pedidos.js): id → registo com t; apagados ficam {del, t}
  settings: structuredClone(DEFAULT_SETTINGS),
  meta: { lastBackup: '', demo: false },
});
export const S = EMPTY();
const KEYS = Object.keys(EMPTY());

export async function load() {
  for (const k of KEYS) { const v = await db.get(k); if (v != null) S[k] = v; }
  S.settings = { ...structuredClone(DEFAULT_SETTINGS), ...S.settings };
  sanitize(S);
  addPLIC();
  // quem já tinha escalas com nomes antes desta opção existir já as usava assim: não se pergunta
  if (!S.settings.crewAsked && hasCrewNames()) { S.settings.crewAsked = true; await db.set('settings', S.settings); }
  // o antigo valor por defeito (40) passa a 42; um valor escolhido pelo piloto mantém-se
  if (migrate()) await db.set('settings', S.settings);
  invalidate();
}
// valores por defeito antigos passam aos novos; um valor escolhido pelo piloto mantém-se
function migrate() {
  let ch = false; const st = S.settings;
  if (+st.leaveTotal === 40 && !st._leave42) { st.leaveTotal = 42; st._leave42 = true; ch = true; }
  if (+st.standbyLimit === 12 && !st._sb24) { st.standbyLimit = 24; st._sb24 = true; ch = true; }
  return ch;
}
// ---------- validação dos dados guardados ou vindos de uma cópia (podem ter sido manipulados) ----------
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const okRec = (r) => isObj(r) && (r.kind === 'FLT' || r.kind === 'FSTD') && /^\d{4}-\d\d-\d\d$/.test(r.date || '');
const okAct = (a) => isObj(a) && /^\d{4}-\d\d-\d\dT/.test(a.start || '') && typeof a.code === 'string';
/** Forma mínima de cada parte do estado; códigos de aeroporto só com letras e algarismos. */
/** PLIC = férias preferenciais (Bruno, 22/12): acrescenta uma vez às instalações que já tinham a tabela de códigos. */
function addPLIC() {
  const t = S.settings.leaveTypes; if (S.settings.plicAdded || !isObj(t)) return;
  if (!Object.keys(t).some((k) => k.toUpperCase() === 'PLIC')) t.PLIC = 'Preferenciais';
  S.settings.plicAdded = true;
}
export function sanitize(d) {
  if (!isObj(d.logbook) || !Array.isArray(d.logbook.records)) d.logbook = { pre: null, preFrom: null, records: [] };
  d.logbook.records = d.logbook.records.filter(okRec).map((r) => (r.kind === 'FLT' && (r.dep !== apt(r.dep) || r.arr !== apt(r.arr)) ? { ...r, dep: apt(r.dep), arr: apt(r.arr) } : r));
  if (!isObj(d.roster)) d.roster = { owner: null, acts: [], legs: [] };
  d.roster.acts = (Array.isArray(d.roster.acts) ? d.roster.acts : []).filter(okAct).map((a) => (a.origin && a.origin !== apt(a.origin) ? { ...a, origin: apt(a.origin) } : a));
  d.roster.legs = (Array.isArray(d.roster.legs) ? d.roster.legs : []).filter(isObj)
    .map((l) => (l.dep !== apt(l.dep) || l.arr !== apt(l.arr) || !Array.isArray(l.crew) ? { ...l, dep: apt(l.dep), arr: apt(l.arr), crew: Array.isArray(l.crew) ? l.crew : [] } : l));
  for (const k of ['edits', 'simRoles', 'blockNames', 'dutyActual', 'pedidos']) if (!isObj(d[k])) d[k] = {};
  for (const [k, v] of Object.entries(d.pedidos)) if (!isObj(v)) delete d.pedidos[k];
  for (const k of ['medicals', 'imports']) if (!Array.isArray(d[k])) d[k] = [];
  if (!isObj(d.meta)) d.meta = { lastBackup: '', demo: false };
  return d;
}
const hasCrewNames = () => S.roster.legs.some((l) => l.crew.some((c) => c.name));
export const crewNamesStored = hasCrewNames;
/** Liga/desliga guardar os nomes da tripulação. Desligar apaga os nomes já guardados neste dispositivo. */
export async function setKeepCrew(keep) {
  S.settings.keepCrew = !!keep; S.settings.crewAsked = true; S.settings._t = stamp();
  if (!keep) S.roster = { ...S.roster, legs: S.roster.legs.map((l) => ({ ...l, crew: l.crew.map(anonCrew) })) };
  await save('settings', 'roster');
}
export async function save(...keys) { for (const k of (keys.length ? keys : KEYS)) await db.set(k, S[k]); invalidate(); }
export async function wipe() { await db.clear(); Object.assign(S, EMPTY()); invalidate(); }
export const hasData = () => S.logbook.records.length > 0 || S.roster.acts.length > 0;
export const stamp = () => Date.now();
export const val = (x) => (x && typeof x === 'object' ? x.v : x);

// ---------- datas / horas ----------
export const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const ref = () => S.settings.refDate || todayISO();
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const addMonths = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);
export const hm = (m) => (m == null || m === '' ? '' : `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`);
export const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
export const dm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '');
export const minsBetween = (a, b) => Math.max(0, (new Date(b + ':00Z') - new Date(a + ':00Z')) / 60000);

export function periods() {
  const r = ref(), y = r.slice(0, 4);
  return [
    { id: 'plan', label: 'Planeado', from: r, to: '9999-12-31', planned: true },
    { id: '30d', label: '30 dias', from: addDays(r, -30) },
    { id: '90d', label: '90 dias', from: addDays(r, -90) },
    { id: '6m', label: '6 meses', from: addMonths(r, -6) },
    { id: 'ytd', label: 'Este ano', from: `${+y - 1}-12-31` },
    { id: '12m', label: '12 meses', from: addMonths(r, -12) },
    { id: '3a', label: '3 anos', from: addMonths(r, -36) },
    { id: 'all', label: 'Sempre', from: '0000-00-00' },
  ].map((p) => (p.planned ? p : { ...p, to: r }));
}
export const inP = (d, p) => d > p.from && d <= p.to;

// ---------- feriados nacionais (PT) ----------
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
}
const HCACHE = new Map();
/** Base do piloto para o feriado municipal: definição ou, em automático, o aeroporto de onde partem mais serviços. */
let baseGuess = null;
export function homeBase() {
  const b = S.settings.base; if (b) return b === 'none' ? '' : b;
  if (baseGuess != null) return baseGuess;
  const homes = (S.settings.homeBases || '').toUpperCase().split(/[\s,;]+/).filter(Boolean);
  const n = new Map(); const seen = new Set();
  for (const l of S.roster.legs) { if (seen.has(l.duty)) continue; seen.add(l.duty); if (homes.includes(l.dep)) n.set(l.dep, (n.get(l.dep) || 0) + 1); }
  baseGuess = [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  return baseGuess;
}
// feriado municipal do concelho do aeroporto da base (informativo): Porto → Maia, Lisboa → Lisboa
export const MUNICIPAL = {
  OPO: { name: 'Feriado municipal da Maia (base Porto)', date: (y) => { const d = new Date(Date.UTC(y, 6, 1)); const sun1 = 1 + ((7 - d.getUTCDay()) % 7); return `${y}-07-${String(sun1 + 8).padStart(2, '0')}`; } }, // segunda-feira a seguir ao 2.º domingo de julho
  LIS: { name: 'Santo António (municipal, base Lisboa)', date: (y) => `${y}-06-13` },
};
export function holidays(y) {
  const base = homeBase(); const ck = `${y}|${base}`;
  if (HCACHE.has(ck)) return HCACHE.get(ck);
  const e = easter(y), p = (m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  let hs = [[p(1, 1), 'Ano Novo'], [addDays(e, -2), 'Sexta-feira Santa'], [e, 'Páscoa'], [p(4, 25), 'Dia da Liberdade'], [p(5, 1), 'Dia do Trabalhador'],
    [addDays(e, 60), 'Corpo de Deus'], [p(6, 10), 'Dia de Portugal'], [p(8, 15), 'Assunção de Nossa Senhora'], [p(10, 5), 'Implantação da República'],
    [p(11, 1), 'Todos os Santos'], [p(12, 1), 'Restauração da Independência'], [p(12, 8), 'Imaculada Conceição'], [p(12, 25), 'Natal']];
  if (y >= 2013 && y <= 2015) hs = hs.filter(([, n]) => !['Corpo de Deus', 'Implantação da República', 'Todos os Santos', 'Restauração da Independência'].includes(n));
  // Acordo de Empresa: também a Terça-feira de Carnaval e o feriado municipal da base
  hs.push([addDays(e, -47), 'Carnaval (AE)']);
  if (MUNICIPAL[base]) hs.push([MUNICIPAL[base].date(y), MUNICIPAL[base].name]);
  const m = new Map(hs.sort()); HCACHE.set(ck, m); return m;
}
export const holidayName = (iso) => (iso ? holidays(+iso.slice(0, 4)).get(iso) || '' : '');

// fuso horário de cada aeroporto (dado pelo módulo do mapa) para estimar horas planeadas da escala
let tzOf = () => null;
export let posOf = () => null; // aeroporto → {la, lo}
export const setTzLookup = (f, pos) => { tzOf = f; if (pos) posOf = pos; invalidate(); };
export const tzOfAirport = (c) => tzOf(c);
export { localToUTC };
function localToUTC(date, time, tz) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  if (!tz) return guess;
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
    return guess - (shown - guess);
  } catch { return guess; }
}
/** Duração planeada (min) de uma perna da escala, com horas locais de partida e chegada. */
export function schedMins(l) {
  if (!l.dep_t || !l.arr_t) return 0;
  const a = localToUTC(l.date, l.dep_t, tzOf(l.dep)); let b = localToUTC(l.date, l.arr_t, tzOf(l.arr));
  let n = 0; while (b <= a && n++ < 2) b += 864e5;
  const m = Math.round((b - a) / 60000);
  return m > 0 && m < 20 * 60 ? m : 0;
}

export const regFmt = (r) => { r = (r || '').trim().toUpperCase(); return !r || r.includes('-') || r.length < 3 ? r : r.slice(0, 2) + '-' + r.slice(2); };
export function codeCategory(code, fallback) {
  const m = S.settings.codeMap || {}; const c = (code || '').toUpperCase();
  for (const [k, v] of Object.entries(m)) {
    const K = k.trim().toUpperCase(); if (!K || !v) continue;
    if (K.endsWith('*') ? c.startsWith(K.slice(0, -1)) : c === K) return v;
  }
  return fallback;
}

// ---------- dados derivados (em cache até mudar algo) ----------
let cache = null;
export const invalidate = () => { cache = null; baseGuess = null; HCACHE.clear(); };

export function derived() {
  if (cache && cache.ref === ref()) return cache;
  const R = ref(), st = S.settings;
  const recs = [...S.logbook.records].sort((a, b) => (a.date + (a.dep_t || '')).localeCompare(b.date + (b.dep_t || '')));
  const imported = recs.filter((r) => r.src !== 'manual');
  const lo = imported.length ? imported[0].date : '9999', hi = imported.length ? imported[imported.length - 1].date : '0000';
  // períodos cobertos pela caderneta: um por importação (pode haver buracos entre exportações)
  let cover = (S.imports || []).filter((x) => x.kind === 'Caderneta' && x.from && x.to).map((x) => [x.from, x.to]);
  if (imported.length && !cover.some(([a, b]) => imported[0].date >= a && imported[0].date <= b)) cover = [[lo, hi], ...cover];
  if (imported.length && !cover.some(([a, b]) => hi >= a && hi <= b)) cover = [[lo, hi], ...cover];
  const covered = (d) => cover.some(([a, b]) => d >= a && d <= b);

  const acts = S.roster.acts.map((a) => ({ ...a, category: codeCategory(a.code, a.category === 'Outro' ? baseCategory(a.code, '') : a.category), date: a.start.slice(0, 10) }))
    .map((a) => ({ ...a, done: a.date <= R, mins: (a.events || []).length ? a.events.reduce((s, e) => s + minsBetween(e.start, e.end), 0) : minsBetween(a.start, a.end) }));
  const offDays = new Map();
  for (const a of acts) if (a.category === 'Folga' || a.category === 'Férias') if (!offDays.has(a.date)) offDays.set(a.date, a.category);
  const legs = S.roster.legs;
  // a mesma perna na escala (horas locais planeadas) e na caderneta (UTC real): mesma origem/destino e horas próximas
  const tmin = (t) => { const m = /^(\d\d):(\d\d)/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : 0; };
  const gap = (l, r) => Math.abs(daysBetween(r.date, l.date) * 1440 + tmin(l.dep_t) - tmin(r.dep_t));
  const usedLegs = new Set();
  const legFor = (r) => {
    let best = null, bg = 6 * 60; // até 6 h de diferença (fuso + atrasos)
    for (const l of legs) if (!l.self_dhc && l.dep === r.dep && l.arr === r.arr && Math.abs(daysBetween(l.date, r.date)) <= 1) { const g = gap(l, r); if (g <= bg) { best = l; bg = g; } }
    if (best) usedLegs.add(best);
    return best;
  };
  const crewOf = (l) => (l ? {
    flightNo: l.flight, duty: l.duty, leg: l,
    pilots: l.crew.filter((c) => !c.dhc && c.name && ['CPT', 'OPT'].includes(c.role)).map((c) => c.name),
    chiefs: l.crew.filter((c) => !c.dhc && c.name && ['CCB', 'SCB'].includes(c.role)).map((c) => c.name),
  } : {});

  const items = [];
  for (const r of recs) {
    const key = recordKey(r);
    const base = { key, date: r.date, obs: r.dov_obs || '', edit: S.edits[key] || {}, holiday: holidayName(r.date), off: offDays.get(r.date) || '', manual: r.src === 'manual', raw: r };
    if (r.kind === 'FSTD') items.push({ ...base, kind: 'FSTD', fstdType: r.fstd_type, fstd: r.fstd });
    else items.push({ ...base, kind: 'FLT', dep: r.dep, arr: r.arr, depT: r.dep_t, arrT: r.arr_t, model: st.typeMap[r.type_code] || r.type_code,
      reg: regFmt(r.reg), total: r.total || 0, night: r.night || 0, ifr: r.ifr || 0, pic: r.pic || 0, cop: r.cop || 0, dual: r.dual || 0, instr: r.instr || 0,
      se: r.se || 0, me: r.me || 0, mp: r.mp || 0, toD: r.to_d || 0, toN: r.to_n || 0, ldgD: r.ldg_d || 0, ldgN: r.ldg_n || 0, ...crewOf(legFor(r)) });
  }
  const regModel = Object.fromEntries(items.filter((i) => i.kind === 'FLT').map((i) => [i.reg, i.model]));
  // voos da escala só fora do período coberto pela caderneta e só se já aconteceram (feito, não planeado)
  for (const l of legs) {
    if (l.self_dhc || !l.date || covered(l.date) || usedLegs.has(l)) continue; // a caderneta prevalece sobre a escala // futuros ficam como planeado (done = false)
    const key = `E|${l.date}|${l.flight}|${l.dep}`;
    items.push({ key, kind: 'ESC', sched: schedMins(l), date: l.date, dep: l.dep, arr: l.arr, depT: l.dep_t, arrT: l.arr_t, reg: regFmt(l.reg), model: regModel[regFmt(l.reg)] || '',
      obs: 'Da escala (horas locais planeadas, sem caderneta)', edit: S.edits[key] || {}, holiday: holidayName(l.date), off: offDays.get(l.date) || '', ...crewOf(l) });
  }
  items.sort((a, b) => (a.date + (a.depT || '')).localeCompare(b.date + (b.depT || '')));
  for (const i of items) {
    i.isFlight = i.kind !== 'FSTD';
    i.tags = i.edit.tags || [];
    i.remarks = i.edit.remarks || '';
    i.folga = i.edit.folga ?? i.off === 'Folga';
    i.ferias = i.edit.ferias ?? i.off === 'Férias';
    i.pedido = i.edit.pedido ?? (!!st.yyIsRequest && /^YY/i.test(i.duty || ''));
    i.done = i.date <= R;
    if (i.kind === 'ESC') {
      // sem caderneta: 1 descolagem + 1 aterragem estimadas (os dois pilotos aterram);
      // em voos reforçados (3+ pilotos) não se sabe quem estava aos comandos → não conta
      const pilots = 1 + (i.leg?.crew || []).filter((c) => !c.dhc && ['CPT', 'OPT'].includes(c.role)).length;
      i.augmented = pilots >= 3;
      i.estOps = i.augmented ? 0 : 1;
    }
  }
  // assistência activada = há um serviço no mesmo dia (ou que começa dentro da janela)
  const svc = ['Serviço de voo', 'Formação', 'Simulador', 'Posicionamento', 'Reunião de instrutores'];
  for (const a of acts) if (a.category === 'Assistência')
    a.activated = (acts.find((o) => o !== a && svc.includes(o.category) && (o.date === a.date || (o.start >= a.start && o.start <= a.end))) || {}).code || '';
  cache = { ref: R, items, acts, lo, hi };
  return cache;
}

// ---------- estatísticas de voo ----------
const sum = (arr, k) => arr.reduce((s, i) => s + (i[k] || 0), 0);
export function flightStats(p) {
  const { items } = derived();
  const f = items.filter((i) => i.isFlight && inP(i.date, p));
  // no planeado só há escala: usa as horas planeadas (estimadas) como tempo de voo
  const flt = p.planned ? f.map((i) => ({ ...i, total: i.sched || 0 })) : f.filter((i) => i.kind === 'FLT');
  const fstd = items.filter((i) => i.kind === 'FSTD' && inP(i.date, p));
  // voos só da escala (sem caderneta): usar a duração planeada, marcada como estimada
  const escF = p.planned ? [] : f.filter((i) => i.kind === 'ESC');
  const estOps = sum(escF, 'estOps');
  const estList = p.planned ? [] : f.filter((i) => i.kind === 'ESC' && i.sched > 0).map((i) => ({ ...i, total: i.sched, est: true }));
  const byTotal = [...flt.filter((i) => i.total > 0).map((i) => (p.planned ? { ...i, est: true } : i)), ...estList].sort((a, b) => a.total - b.total || a.date.localeCompare(b.date));
  const ops = new Map(), routes = new Map(), regs = new Map(), models = new Map();
  const bump = (m, k, i, extra) => { const o = m.get(k) || { n: 0, last: '', mins: 0, ...extra }; o.n++; o.mins += i.total || 0; if (i.date > o.last) o.last = i.date; m.set(k, o); return o; };
  for (const i of f) {
    bump(ops, i.dep, i, { dep: 0, arr: 0 }).dep++;
    bump(ops, i.arr, i, { dep: 0, arr: 0 }).arr++;
    const rk = [i.dep, i.arr].sort().join('-'); const ro = bump(routes, rk, i, { a: i.dep, b: i.arr, esc: 0 }); if (i.kind === 'ESC') ro.esc++;
    if (i.reg) { const o = bump(regs, i.reg, i, { model: i.model }); if (i.model) o.model = i.model; }
    if (i.model) bump(models, i.model, i);
  }
  return {
    flights: f.length, fromLogbook: flt.length, fromRoster: f.length - flt.length,
    total: sum(flt, 'total'), estTotal: sum(estList, 'total'), night: sum(flt, 'night'), ifr: sum(flt, 'ifr'), pic: sum(flt, 'pic'), cop: sum(flt, 'cop'), instr: sum(flt, 'instr'), dual: sum(flt, 'dual'),
    to: sum(flt, 'toD') + sum(flt, 'toN') + estOps, ldg: sum(flt, 'ldgD') + sum(flt, 'ldgN') + estOps, ldgN: sum(flt, 'ldgN'), estOps, augmented: escF.filter((i) => i.augmented).length,
    fstdN: fstd.length, fstdMins: sum(fstd, 'fstd'),
    longest: byTotal[byTotal.length - 1], shortest: byTotal[0],
    holidays: f.filter((i) => i.holiday), tagCount: countTags(items.filter((i) => inP(i.date, p))),
    flags: { folga: f.filter((i) => i.folga).length, ferias: f.filter((i) => i.ferias).length, pedido: f.filter((i) => i.pedido).length },
    ops, routes, regs, models, list: f,
  };
}
function countTags(list) {
  const m = new Map();
  for (const i of list) for (const t of i.tags) m.set(t, (m.get(t) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/** Recência FCL.060: 3 descolagens e 3 aterragens nos últimos 90 dias. */
// ---------- horas de serviço (duty) ----------
// iCal: início/fim de cada actividade = Sign-on e Sign-off (horas de Lisboa). Num serviço de vários dias (estadias) só há o Sign-on do
// primeiro dia e o Sign-off do último: os dias do meio são estimados pelos voos (Sign-on 1 h antes da 1.ª partida, Sign-off 30 min
// depois da última chegada, 0 se a última perna for posicionamento).
const DUTY_CATS = new Set(['Serviço de voo', 'Simulador', 'Formação', 'Reunião de instrutores', 'Posicionamento']);
const HOME_TZ = 'Europe/Lisbon';
const REPORT = 60, RELEASE = 30, REST_GAP = 8 * 60;
const lisUTC = (iso) => localToUTC(iso.slice(0, 10), iso.slice(11, 16), HOME_TZ);
export const lisMs = lisUTC;
export const lisLocal = (ms) => { // "YYYY-MM-DDTHH:MM" em Lisboa
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: HOME_TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
let dutyCache = null;
const CAT_RANK = ['Serviço de voo', 'Simulador', 'Formação', 'Reunião de instrutores', 'Posicionamento'];
const MERGE_GAP = 3 * 60; // serviços a menos de 3 h um do outro = o mesmo serviço; com um posicionamento pelo meio, até 6 h
export const dutyKey = (code, startISO) => `${code}|${startISO.slice(0, 10)}`;
export function duties() {
  const d = derived(); if (dutyCache && dutyCache.src === d) return dutyCache.list;
  const R = ref(); const raw = [];
  const push = (a, s, e, est, legs) => { const m = Math.round((e - s) / 6e4); if (m > 0 && m < 20 * 60) raw.push({ a, s, e, est, legs }); };
  for (const a of d.acts) {
    if (!DUTY_CATS.has(a.category)) continue;
    const s0 = lisUTC(a.start), e0 = lisUTC(a.end);
    const legs = a.flights.length ? S.roster.legs.filter((l) => a.flights.includes(l.flight) && l.date >= a.date && l.date <= a.end.slice(0, 10) && l.dep_t && l.arr_t)
      .map((l) => { const dep = localToUTC(l.date, l.dep_t, tzOf(l.dep)); let arr = localToUTC(l.date, l.arr_t, tzOf(l.arr)); let n = 0; while (arr <= dep && n++ < 2) arr += 864e5; return { ...l, depU: dep, arrU: arr }; })
      .sort((x, y) => x.depU - y.depU) : [];
    if (!legs.length) { if (e0 - s0 < 18 * 36e5) push(a, s0, e0, false, []); continue; }
    const groups = [[legs[0]]];
    for (const l of legs.slice(1)) { const g = groups[groups.length - 1]; if ((l.depU - g[g.length - 1].arrU) / 6e4 >= REST_GAP) groups.push([l]); else g.push(l); }
    groups.forEach((g, i) => {
      const last = g[g.length - 1];
      const s = i === 0 ? Math.min(s0, g[0].depU) : g[0].depU - REPORT * 6e4;
      const e = i === groups.length - 1 ? Math.max(e0, last.arrU) : last.arrU + (last.self_dhc ? 0 : RELEASE) * 6e4;
      // o PDF do planeamento traz o C/I e o C/O de cada dia da rotação: usam-se em vez da estimativa
      const part = (a.parts || []).map((x) => ({ s: lisUTC(x.start), e: lisUTC(x.end) })).find((x) => x.s <= g[0].depU && x.e >= last.arrU);
      if (part) push(a, part.s, part.e, false, g);
      else push(a, s, e, groups.length > 1 && (i > 0 || i < groups.length - 1), g);
    });
  }
  raw.sort((x, y) => x.s - y.s);
  const merged = [];
  for (const r of raw) {
    const p = merged[merged.length - 1];
    const posi = r.a.category === 'Posicionamento' || p?.parts.some((x) => x.category === 'Posicionamento');
    if (p && (r.s - p.e) / 6e4 < (posi ? 2 * MERGE_GAP : MERGE_GAP)) { p.e = Math.max(p.e, r.e); p.legs.push(...r.legs); p.parts.push(r.a); p.est = p.est || r.est; } else merged.push({ ...r, legs: [...r.legs], parts: [r.a] });
  }
  const out = merged.map((r) => {
    const codes = [...new Set(r.parts.map((a) => a.code))];
    const key = dutyKey(r.parts[0].code, lisLocal(r.s));
    const act = val(S.dutyActual?.[key]);
    let s = r.s, e = r.e; const actual = !!(act && act.ci && act.co);
    if (actual) { s = lisUTC(act.ci); e = lisUTC(act.co); if (e <= s) e += 864e5; }
    const legs = r.legs.sort((x, y) => x.depU - y.depU);
    const ops = legs.filter((l) => !l.self_dhc);
    const lastOp = ops[ops.length - 1];
    // FDP: da apresentação até aos calços do último sector a operar (o Sign-off da escala = calços + 30 min)
    const fdpEnd = !lastOp ? null : lastOp === legs[legs.length - 1] ? e - RELEASE * 6e4 : lastOp.arrU;
    const pilots = Math.max(0, ...ops.map((l) => 1 + (l.crew || []).filter((c) => !c.dhc && ['CPT', 'OPT'].includes(c.role)).length));
    const st = lisLocal(s);
    return { key, date: st.slice(0, 10), start: st, end: lisLocal(e), sMs: s, eMs: e, mins: Math.round((e - s) / 6e4), est: r.est && !actual, actual, code: codes.join(' + '),
      category: CAT_RANK.find((c) => r.parts.some((a) => a.category === c)) || r.parts[0].category, legs, sectors: ops.length, fdp: fdpEnd ? Math.round((fdpEnd - s) / 6e4) : 0, fdpEnd,
      augmented: pilots >= 3, done: st.slice(0, 10) <= R, plannedStart: lisLocal(r.s), plannedEnd: lisLocal(r.e) };
  });
  dutyCache = { src: d, list: out };
  return out;
}
/** Guarda as horas reais (Sign-on e Sign-off, hora de Lisboa) de um serviço; vazio apaga. */
export async function setDutyActual(key, ci, co) {
  S.dutyActual = { ...(S.dutyActual || {}), [key]: { v: ci && co ? { ci, co } : null, t: stamp() } };
  await save('dutyActual');
}
/** Duty num período (feito) ou no planeado. */
export function dutySummary(p) {
  const L = duties().filter((x) => (p.planned ? !x.done : x.done && inP(x.date, p)));
  const max = L.reduce((b, x) => (!b || x.mins > b.mins ? x : b), null);
  const tot = L.reduce((t, x) => t + x.mins, 0);
  return { n: L.length, mins: tot, est: L.filter((x) => x.est).length, avg: L.length ? Math.round(tot / L.length) : 0, max, days: new Set(L.map((x) => x.date)).size };
}
/** Duty por mês: [{ym, n, mins, max, est, planned}] do mais recente para o mais antigo. */
export function dutyMonths() {
  const m = new Map();
  for (const x of duties()) {
    const k = x.date.slice(0, 7); const o = m.get(k) || { ym: k, n: 0, mins: 0, max: 0, est: 0, planned: 0, list: [] };
    o.n++; o.mins += x.mins; o.max = Math.max(o.max, x.mins); if (x.est) o.est++; if (!x.done) o.planned++; o.list.push(x); m.set(k, o);
  }
  return [...m.values()].sort((a, b) => b.ym.localeCompare(a.ym));
}
/** Grupo de tipo para a recência: a família A320 (A319/A320/A321, ceo e neo) conta junta; o resto por modelo. */
export const typeGroup = (m) => { const x = String(m || '').toUpperCase().trim(); return /^A?3(1[89]|2[0-9A-Z])/.test(x) ? 'Família A320' : x || ''; };
/**
 * FCL.060(b)(1): 3 descolagens e 3 aterragens nos últimos 90 dias no mesmo tipo ou classe (ou num FFS desse tipo).
 * Só contam as da caderneta. Os voos só da escala dão uma estimativa (o PF não é conhecido), mostrada à parte e sem
 * contar para a validade. A caderneta não regista aterragens no simulador: as sessões FSTD aparecem só como informação.
 */
export function recency() {
  const R = ref(), from = addDays(R, -90);
  const all = derived().items.filter((i) => i.date <= R && (i.kind === 'FLT' || i.kind === 'ESC' || i.kind === 'FSTD'));
  const flt = all.filter((i) => i.kind === 'FLT');
  const main = typeGroup(flt.length ? flt[flt.length - 1].model : '') || 'Família A320';
  const grp = (i) => (i.kind === 'FLT' ? typeGroup(i.model) || main : i.kind === 'ESC' ? typeGroup(i.model) || main : main);
  const recent = addMonths(R, -12);
  const names = [...new Set([main, ...flt.filter((i) => i.date > recent).map(grp)])];
  return names.map((g) => {
    const its = all.filter((i) => grp(i) === g);
    const f = its.filter((i) => i.date > from);
    const ff = f.filter((i) => i.kind === 'FLT');
    const to = sum(ff, 'toD') + sum(ff, 'toN'), ldg = sum(ff, 'ldgD') + sum(ff, 'ldgN');
    // a recência caduca 90 dias depois da 3.ª descolagem / aterragem mais recente (a que vier primeiro)
    const third = (k1, k2) => { const ds = []; for (const i of [...its].reverse()) { if (i.kind !== 'FLT') continue; for (let k = 0; k < (i[k1] || 0) + (i[k2] || 0); k++) ds.push(i.date); if (ds.length >= 3) break; } return ds[2] || ''; };
    const tL = third('ldgD', 'ldgN'), tT = third('toD', 'toN');
    const until = tL && tT ? addDays(tL < tT ? tL : tT, 90) : '';
    const est = sum(f.filter((i) => i.kind === 'ESC'), 'estOps');
    const sim = f.filter((i) => i.kind === 'FSTD').length;
    return { group: g, to, ldg, toN: sum(ff, 'toN'), ldgN: sum(ff, 'ldgN'), est, sim, until, ok: to >= 3 && ldg >= 3 };
  });
}
/** Compatibilidade: a recência do tipo principal. */
export const recency90 = () => recency()[0];

// ---------- aeroportos vigiados (ex.: FNC nos últimos 6 meses) ----------
export function watchedAirports() {
  const R = ref(); const months = +S.settings.watchMonths || 6; const from = addMonths(R, -months);
  if (S.settings.watchEnabled === false) return [];
  const codes = (S.settings.watchAirports || '').toUpperCase().split(/[\s,;]+/).map(apt).filter(Boolean);
  const { items } = derived();
  return codes.map((c) => {
    const f = items.filter((i) => i.isFlight && i.date <= R && (i.dep === c || i.arr === c));
    const win = f.filter((i) => i.date > from);
    const arr = win.filter((i) => i.arr === c), dep = win.filter((i) => i.dep === c);
    const L = (i) => (i.kind === 'FLT' ? i.ldgD + i.ldgN : i.estOps || 0), T = (i) => (i.kind === 'FLT' ? i.toD + i.toN : i.estOps || 0);
    const ldg = arr.reduce((s, i) => s + L(i), 0), to = dep.reduce((s, i) => s + T(i), 0);
    const estL = arr.filter((i) => i.kind === 'ESC').reduce((s, i) => s + L(i), 0), estT = dep.filter((i) => i.kind === 'ESC').reduce((s, i) => s + T(i), 0);
    const lastLdg = [...f].reverse().find((i) => i.arr === c && L(i) > 0);
    const lastTo = [...f].reverse().find((i) => i.dep === c && T(i) > 0);
    const last = f[f.length - 1];
    const escArr = arr.filter((i) => i.kind === 'ESC').length, escDep = dep.filter((i) => i.kind === 'ESC').length;
    const lastOp = [lastLdg?.date, lastTo?.date].filter(Boolean).sort().pop() || last?.date || '';
    return { code: c, months, arrivals: arr.length, departures: dep.length, ldg, to, lastLdg: lastLdg?.date || '', lastTo: lastTo?.date || '',
      last: last?.date || '', until: lastOp ? addMonths(lastOp, months) : '', escOnly: win.filter((i) => i.kind === 'ESC').length, escArr, escDep, estL, estT,
      lastArr: [...f].reverse().find((i) => i.arr === c)?.date || '', lastDep: [...f].reverse().find((i) => i.dep === c)?.date || '' };
  });
}

// ---------- últimas vezes ----------
export function lastTimes() {
  const { items, acts } = derived(); const R = ref(); const y0 = R.slice(0, 4) + '-01-01';
  const sims = simSessions().sess.filter((s) => s.done);
  const it = (label, fn, det) => {
    const m = items.filter((i) => i.date <= R && fn(i)); const last = m[m.length - 1];
    return { label, date: last?.date || '', detail: last ? det?.(last) ?? describe(last) : '', year: m.filter((i) => i.date >= y0).length, all: m.length };
  };
  const ac = (label, fn, det) => {
    const m = acts.filter((a) => a.done && fn(a)); const last = m[m.length - 1];
    return { label, date: last?.date || '', detail: last ? det?.(last) ?? last.code : '', year: m.filter((a) => a.date >= y0).length, all: m.length };
  };
  const ss = (label, fn) => {
    const m = sims.filter(fn); const last = m[m.length - 1];
    return { label, date: last?.date || '', detail: last ? `${last.code}${last.role ? ' · ' + last.role : ''}` : '', year: m.filter((s) => s.date >= y0).length, all: m.length };
  };
  const tag = (t) => (i) => i.tags.includes(t);
  return [
    it('Voo', (i) => i.isFlight),
    it('Voo em feriado', (i) => i.isFlight && i.holiday, (i) => `${describe(i)} · ${i.holiday}`),
    it('Serviço em dia de folga', (i) => i.folga), it('Serviço em férias', (i) => i.ferias), it('A pedido das escalas', (i) => i.pedido),
    it('Simulador (caderneta)', (i) => i.kind === 'FSTD'),
    ...roles().map((r) => ss(`Simulador como ${r.toLowerCase()}`, (s) => s.role === r)),
    it('Refrescamento', (i) => /refresher/i.test(i.obs) || i.tags.some((t) => /REFRESC/i.test(t))),
    it('Proficiency check (OPC/PC)', (i) => /checking|\bOPC\b|\bPC\d/i.test(i.obs)),
    it('Line check', tag('LINE CHECK')), it('Go around', tag('GO AROUND')), it('LVO', tag('LVO')), it('MAYDAY', tag('MAYDAY')), it('PANPAN', tag('PANPAN')),
    ac('Exame médico (escala)', (a) => a.category === 'Exame médico'),
    ...(isInstructor() ? [ac('Reunião de instrutores (RIF)', (a) => a.category === 'Reunião de instrutores')] : []),
    ac('eLearning', (a) => /elearning/i.test(a.code)), ac('Ground training', (a) => /ground/i.test(a.code)),
    ac('Assistência', (a) => a.category === 'Assistência', (a) => a.code + (a.activated ? ` · activada (${a.activated})` : ' · não activada')),
    ac('Férias', (a) => a.category === 'Férias'),
  ];
}
export const describe = (i) => (i.kind === 'FSTD' ? `FSTD ${i.fstdType || ''} ${hm(i.fstd)}`.trim() : `${i.dep}–${i.arr}${i.reg ? ' · ' + i.reg : ''}${i.total ? ' · ' + hm(i.total) : ''}`);

// ---------- tripulação ----------
export function crewRanking(p) {
  const R = ref(); const groups = { Pilotos: new Map(), 'Chefes de cabine': new Map(), Cabine: new Map() };
  const g = { CPT: 'Pilotos', OPT: 'Pilotos', CCB: 'Chefes de cabine', SCB: 'Chefes de cabine', CAB: 'Cabine' };
  for (const l of S.roster.legs) {
    if (l.self_dhc || !l.date || (!p.planned && l.date > R) || !inP(l.date, p)) continue; // DHC não conta; planeado só no filtro Planeado
    for (const c of l.crew) {
      if (c.dhc || !g[c.role] || !(c.id || c.name)) continue; // sem nome (opção “não guardar nomes”)
      const m = groups[g[c.role]]; const o = m.get(c.id) || { name: c.name, role: c.role, n: 0, last: '' }; o.n++; if (l.date > o.last) o.last = l.date; m.set(c.id, o);
    }
  }
  return Object.fromEntries(Object.entries(groups).map(([k, m]) => [k, [...m.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last))]));
}

// ---------- férias ----------
export function leave(year) {
  const { acts } = derived(); const R = ref(); const y = String(year || R.slice(0, 4));
  const lv = acts.filter((a) => a.category === 'Férias');
  const inY = lv.filter((a) => a.date.startsWith(y));
  const codes = [...new Set(lv.map((a) => a.code))].sort();
  const byCode = codes.map((c) => ({ code: c, done: inY.filter((a) => a.code === c && a.done).length, planned: inY.filter((a) => a.code === c && !a.done).length }));
  const done = inY.filter((a) => a.done).length, planned = inY.length - done;
  const total = +S.settings.leaveTotal || 0;
  const blocks = [];
  const actDays = new Set(acts.map((a) => a.date));
  for (const a of lv) {
    const b = blocks[blocks.length - 1];
    const gap = b ? daysBetween(b.to, a.date) : 0;
    const hole = gap === 2 && !actDays.has(addDays(b.to, 1)); // dia sem nada em nenhuma escala
    if (b && b.code === a.code && (gap === 1 || hole)) { b.days += 1; b.to = a.date; b.planned = b.planned && !a.done; } else blocks.push({ code: a.code, from: a.date, to: a.date, days: 1, planned: !a.done });
  }
  const years = [...new Set(lv.map((a) => a.date.slice(0, 4)))].sort().reverse()
    .map((yy) => ({ year: yy, done: lv.filter((a) => a.date.startsWith(yy) && a.done).length, planned: lv.filter((a) => a.date.startsWith(yy) && !a.done).length }));
  const last = lv.filter((a) => a.done).pop();
  return { year: y, total, done, planned, remaining: total - done - planned, byCode, blocks: blocks.reverse(), years, last: last?.date || '' };
}

// ---------- assistências ----------
export function standbys(year) {
  const { acts } = derived(); const y = String(year || ref().slice(0, 4));
  const all = acts.filter((a) => a.category === 'Assistência');
  const done = all.filter((a) => a.done);
  const yr = done.filter((a) => a.date.startsWith(y));
  const act = yr.filter((a) => a.activated).length;
  const lim = +S.settings.standbyLimit || 0;
  return { year: y, limit: lim, done: yr.length, activated: act, pct: yr.length ? act / yr.length : null, remaining: lim - yr.length,
    planned: all.filter((a) => !a.done && a.date.startsWith(y)).length,
    allDone: done.length, allAct: done.filter((a) => a.activated).length, list: [...all].reverse() };
}

// ---------- licença parental e faltas ----------
export function absences(year) {
  const { acts } = derived(); const y = String(year || ref().slice(0, 4));
  return ['Licença parental', 'Falta'].map((cat) => {
    const l = acts.filter((a) => a.category === cat);
    return { cat, year: l.filter((a) => a.done && a.date.startsWith(y)).length, planned: l.filter((a) => !a.done).length, all: l.filter((a) => a.done).length,
      last: l.filter((a) => a.done).pop()?.date || '', list: [...l].reverse() };
  });
}

// ---------- exames médicos ----------
export function medicals() {
  const { acts } = derived();
  const fromRoster = acts.filter((a) => a.category === 'Exame médico').map((a) => ({ id: 'r|' + a.start, date: a.date, note: a.code, src: 'escala', done: a.done }));
  const manual = (S.medicals || []).map((m) => ({ ...m, src: 'manual', done: m.date <= ref() }));
  const list = [...fromRoster, ...manual].sort((a, b) => b.date.localeCompare(a.date));
  const last = list.find((m) => m.done);
  const next = (S.medicals || []).filter((m) => m.expiry).sort((a, b) => b.date.localeCompare(a.date))[0];
  const work = acts.filter((a) => a.category === 'Medicina no trabalho').reverse();
  return { list, last, expiry: next?.expiry || '', work, lastWork: work.find((a) => a.done) };
}

// ---------- formação (eLearning / ground / RIF) ----------
export const trainingDefs = () => TRAINING_ALL.filter(([l]) => isInstructor() || !l.startsWith('RIF'));
const TRAINING_ALL = [['eLearning', (a) => /elearning/i.test(a.code)], ['Ground training', (a) => /ground/i.test(a.code)], ['RIF (reunião de instrutores)', (a) => a.category === 'Reunião de instrutores']];
export function trainingHours(p) {
  const { acts } = derived();
  return trainingDefs().map(([label, fn]) => {
    const m = acts.filter((a) => (p.planned ? !a.done : a.done) && fn(a) && inP(a.date, p));
    return { label, mins: m.reduce((s, a) => s + a.mins, 0), n: m.length, last: m.length ? m[m.length - 1].date : '' };
  });
}

// ---------- simulador ----------
export function simSessions() {
  const { acts } = derived(); const rules = S.settings.roleRules || {};
  const sess = [];
  for (const a of acts.filter((x) => x.category === 'Simulador')) {
    for (const e of ((a.events || []).length ? a.events : [{ code: a.code, start: a.start, end: a.end }])) {
      const code = e.code.replace(/^SIMU\s+/, ''); const date = e.start.slice(0, 10); const key = `${date}|${code}`;
      const ok = roles();
      const rule = Object.entries(rules).find(([pat, r]) => pat && ok.includes(r) && code.toUpperCase().includes(pat.toUpperCase()));
      const set = val(S.simRoles[key]);
      sess.push({ key, date, code, mins: minsBetween(e.start, e.end), role: set || (rule ? rule[1] : ''), auto: !set && !!rule, done: a.done, start: e.start });
    }
  }
  const blocks = [];
  for (const s of sess) {
    const b = blocks[blocks.length - 1];
    if (b && daysBetween(b.to, s.date) <= 3) { b.to = s.date; b.sess.push(s); } else blocks.push({ from: s.date, to: s.date, sess: [s] });
  }
  const homes = (S.settings.homeBases || '').toUpperCase().split(/[\s,;]+/).filter(Boolean);
  const pos = acts.filter((a) => a.category === 'Posicionamento');
  for (const b of blocks) {
    b.codes = [...new Set(b.sess.map((s) => s.code))];
    b.mins = b.sess.reduce((t, s) => t + s.mins, 0);
    b.done = b.sess.every((s) => s.done);
    const p = pos.find((a) => { const d = daysBetween(b.to, a.date); return d >= 0 && d <= 1 && a.origin && !homes.includes(a.origin); });
    b.where = p ? p.origin : '';
    const j = b.codes.join(' ').toUpperCase();
    b.name = val(S.blockNames[b.from]) || (j.includes('SIMUMAD') ? 'Curso (SIMUMAD)' : j.includes('REF') ? 'Refrescamento' : j.includes('OPC') ? 'Recorrente (OPC/PC)' : '');
    b.roles = roles().map((r) => [r, b.sess.filter((s) => s.role === r).length]).filter(([, n]) => n);
  }
  return { sess, blocks: blocks.reverse() };
}
export function simSummary(p) {
  const s = simSessions().sess.filter((x) => (p.planned ? !x.done : x.done) && inP(x.date, p));
  const used = new Set(s.map((x) => x.role));
  return [...roles(), ...ROLES.filter((r) => !roles().includes(r) && used.has(r)), ''].map((r) => ({ role: r || 'Por classificar', n: s.filter((x) => x.role === r).length, mins: s.filter((x) => x.role === r).reduce((t, x) => t + x.mins, 0) }));
}

// ---------- planeado e feriados ----------
/** Contagem das actividades da escala num período (feito) ou do planeado (sem período). */
export function activitySummary(p) {
  const { acts } = derived(); const sel = p && !p.planned ? acts.filter((a) => a.done && inP(a.date, p)) : acts.filter((a) => !a.done);
  const c = (cat) => sel.filter((a) => a.category === cat).length;
  const sb = sel.filter((a) => a.category === 'Assistência');
  const duty = new Set(acts.filter((a) => a.category === 'Serviço de voo' || a.category === 'Simulador').map((a) => a.date));
  return { duties: c('Serviço de voo'), leave: c('Férias'), off: c('Folga'), standby: sb.length, standbyAct: sb.filter((a) => duty.has(a.date)).length,
    sim: c('Simulador'), training: c('Formação') + c('Reunião de instrutores'), medical: c('Exame médico') + c('Medicina no trabalho'),
    parental: c('Licença parental'), absence: c('Falta'), until: sel.length ? sel[sel.length - 1].date : '' };
}
export const plannedSummary = () => activitySummary(null);
export const isCaptain = () => (S.settings.rank || 'CPT') === 'CPT';
export function planned(withOff = false) {
  const { acts } = derived();
  return acts.filter((a) => !a.done && (withOff || a.category !== 'Folga')).map((a) => {
    const legs = S.roster.legs.filter((l) => a.flights.includes(l.flight) && l.date >= a.date && l.date <= a.end.slice(0, 10));
    return { ...a, hasLegs: legs.length > 0, detail: legs.map((l) => `${l.dep}–${l.arr}`).join(' · ') || (a.events || []).map((e) => e.code).filter((v, i, x) => x.indexOf(v) === i).join(', ') };
  });
}
export function holidayList() {
  const { items, acts } = derived(); const R = ref();
  const ys = new Set([...items.map((i) => i.date.slice(0, 4)), ...acts.map((a) => a.date.slice(0, 4))]);
  const out = [];
  for (const y of [...ys].sort().reverse()) {
    for (const [d, name] of [...holidays(+y).entries()].reverse()) {
      const fl = items.filter((i) => i.isFlight && i.date === d);
      const what = [...new Set(acts.filter((a) => a.date === d).map((a) => a.code))];
      if (!fl.length && !what.length) continue;
      out.push({ date: d, name, flights: fl, what, done: d <= R });
    }
  }
  return out;
}

// ---------- importação e cópias de segurança ----------
export async function importLogbook(parsed, file) {
  S.logbook = mergeLogbook(S.logbook, parsed);
  moveEdits(S.logbook);
  S.imports.unshift({ id: stamp(), at: new Date().toISOString(), file, kind: 'Caderneta', n: parsed.records.length,
    from: parsed.records[0]?.date || '', to: parsed.records[parsed.records.length - 1]?.date || '' });
  await save('logbook', 'imports', 'edits');
}
// o mesmo voo chegou com outra hora (PDF vs XLS): as notas, tags e ✓ passam para a chave nova
function moveEdits(lb) {
  const moved = lb.moved || {}; delete lb.moved;
  for (const [a, b] of Object.entries(moved)) if (S.edits[a] && !S.edits[b]) { S.edits[b] = { ...S.edits[a], t: stamp() }; delete S.edits[a]; }
}
export async function importRoster(parsed, file) {
  if (S.settings.keepCrew === false) parsed = { ...parsed, legs: parsed.legs.map((l) => ({ ...l, crew: l.crew.map(anonCrew) })) };
  S.roster = mergeRoster(S.roster, parsed, ref());
  const ds = parsed.acts.map((a) => a.start.slice(0, 10)).sort();
  S.imports.unshift({ id: stamp(), at: new Date().toISOString(), file, kind: 'Escala', n: parsed.acts.length, from: ds[0] || '', to: ds[ds.length - 1] || '' });
  await save('roster', 'imports');
}

export const BACKUP_APP = 'caderneta-voo';
export function backupObject(template) {
  const data = Object.fromEntries(KEYS.map((k) => [k, S[k]]));
  { const { oskSecret, oskId, ...st } = S.settings; data.settings = st; } // a chave do OpenSky não sai do dispositivo
  if (S.settings.backupNoCrew) data.roster = { ...S.roster, legs: S.roster.legs.map((l) => ({ ...l, crew: l.crew.map(anonCrew) })) };
  return { app: BACKUP_APP, version: 1, exported: new Date().toISOString(), data, template: template || null };
}
const newer = (a, b) => ((b?.t || 0) >= (a?.t || 0) ? b : a);
function mergeStamped(a = {}, b = {}) { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = k in o ? newer(o[k], v) : v; return o; }
const unionBy = (a = [], b = [], key) => { const m = new Map(a.map((x) => [key(x), x])); for (const x of b) if (!m.has(key(x)) || (x.t || 0) >= (m.get(key(x)).t || 0)) m.set(key(x), x); return [...m.values()]; };

/** Junta (ou substitui) o estado com uma cópia de segurança. Devolve um resumo. */
export async function restore(bk, mode = 'merge') {
  if (!bk || bk.app !== BACKUP_APP || !bk.data) throw new Error('Este ficheiro não é uma cópia de segurança da Caderneta.');
  const d = sanitize({ ...bk.data });
  if (S.settings.keepCrew === false && mode === 'merge') d.roster.legs = d.roster.legs.map((l) => ({ ...l, crew: l.crew.map(anonCrew) }));
  if (mode === 'replace') {
    const osk = { oskId: S.settings.oskId, oskSecret: S.settings.oskSecret }; Object.assign(S, EMPTY(), d); S.settings = { ...structuredClone(DEFAULT_SETTINGS), ...d.settings, ...osk }; addPLIC();
  } else {
    if (d.logbook) {
      const pre = S.logbook.pre, preFrom = S.logbook.preFrom;
      S.logbook = mergeLogbook(S.logbook, d.logbook);
      // pré-totais: os que começam mais cedo; se iguais, os da cópia
      if (d.logbook.pre && (!preFrom || (d.logbook.preFrom || '') <= preFrom)) { S.logbook.pre = d.logbook.pre; S.logbook.preFrom = d.logbook.preFrom; } else { S.logbook.pre = pre; S.logbook.preFrom = preFrom; }
      // registos manuais apagados não ressuscitam se a versão local for mais nova: simplificação — união
    }
    if (d.roster) S.roster = mergeRoster(S.roster, d.roster);
    S.edits = mergeStamped(S.edits, d.edits);
    moveEdits(S.logbook);
    S.simRoles = mergeStamped(S.simRoles, d.simRoles);
    S.blockNames = mergeStamped(S.blockNames, d.blockNames);
    S.dutyActual = mergeStamped(S.dutyActual, d.dutyActual);
    S.pedidos = mergeStamped(S.pedidos, d.pedidos);
    S.medicals = unionBy(S.medicals, d.medicals, (m) => m.id);
    S.imports = unionBy(S.imports, d.imports, (m) => m.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200);
    if ((d.settings?._t || 0) > (S.settings._t || 0)) { const osk = { oskId: S.settings.oskId, oskSecret: S.settings.oskSecret }; S.settings = { ...structuredClone(DEFAULT_SETTINGS), ...d.settings, ...osk }; addPLIC(); }
  }
  migrate();
  if (!S.settings.crewAsked && hasCrewNames()) S.settings.crewAsked = true;
  S.meta = { ...S.meta, demo: !!d.meta?.demo && mode === 'replace', lastBackup: [S.meta?.lastBackup || '', d.meta?.lastBackup || '', bk.exported || ''].sort().pop() };
  await save();
  return { records: S.logbook.records.length, acts: S.roster.acts.length, edits: Object.keys(S.edits).length };
}
