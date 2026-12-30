// Plano de descanso: sugere sono, sesta, luz e cafeína em função dos próximos serviços da escala.
// Regras gerais de fontes PÚBLICAS (ver SOURCES); nada aqui vem de documentos internos de uma companhia.
// Tudo calculado no dispositivo. É uma sugestão: não altera nem verifica limites de tempo de serviço (isso é o ftl.js).
import * as M from './model.js';
import { S } from './model.js';
import * as FTL from './ftl.js';

const H = 36e5, MIN = 6e4, DAY = 864e5, LIS = 'Europe/Lisbon';
export const DEFAULTS = { restBed: '23:00', restWake: '07:00', restHomeAfter: 90, restHomeBefore: 90, restAwayAfter: 60, restAwayBefore: 60 };
export const SHORT_STAY = 48; // h: abaixo disto fica-se na hora da base
const EAST = 60, WEST = 90;   // minutos por dia que o relógio interno acompanha (CDC)
const CAFFEINE = 6 * H, MIN_SLEEP = 90 * MIN;

export const SOURCES = [
  ['CDC Yellow Book, Jet Lag Disorder', 'https://cdc.gov/yellow-book/hcp/travel-air-sea/jet-lag-disorder.html'],
  ['Frontiers in Physiology 2019 (luz e relógio interno)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6684967'],
  ['Flight Safety Foundation, Controlled Rest', 'https://flightsafety.org/wp-content/uploads/2018/11/Controlled-Rest.pdf'],
  ['CAD 372, Hong Kong (gestão da fadiga)', 'https://www.cad.gov.hk/english/pdf/CAD372.pdf'],
  ['Sports Medicine 2019 (exercício ao fim do dia e sono)', 'https://pubmed.ncbi.nlm.nih.gov/30374942/'],
  ['SKYbrary, fadiga e sono', 'https://skybrary.aero/sites/default/files/bookshelf/33069.pdf'],
];
export const TIPS = [
  ['Estadias curtas (menos de 48 h)', 'Não vale a pena adaptar-se: manter o sono e as refeições na hora de Lisboa, tanto quanto possível.'],
  ['Estadias mais longas', 'Passar para a noite local. O relógio interno acompanha cerca de 1 h por dia para leste e 1 h 30 por dia para oeste, por isso leste custa mais.'],
  ['Luz', 'É o que mais acerta o relógio. Para oeste, procurar luz forte nas 3 h antes do ponto mais baixo do ritmo (cerca de 3 h antes da hora habitual de acordar) e evitá-la nas 3 h seguintes. Para leste, ao contrário.'],
  ['Sono', 'A maioria dos adultos precisa de 7 a 9 h. Quarto escuro (cortina ou máscara), 18 a 20 °C e sem ruído. Duas noites seguidas sem despertador para recuperar de uma dívida de sono.'],
  ['Sesta', 'Antes de um serviço que acaba tarde ou passa a noite, uma sesta reduz o tempo acordado. A janela da tarde (15h–17h) é a mais fácil. Durante o dia, só para manter o alerta, bastam 20 a 30 min. Depois de acordar, contar com 20 a 30 min até estar bem desperto.'],
  ['Refeições e exercício', 'As horas seguem o sono do plano: pequeno-almoço ao acordar, jantar cerca de 3 h antes de deitar. O exercício ajuda a manter o alerta; evitar o intenso na última hora antes de dormir.'],
  ['Cafeína', 'Demora cerca de 30 min a fazer efeito e dura horas: parar 6 h antes de dormir. Não substitui o sono.'],
  ['Álcool', 'Piora a qualidade do sono, mesmo quando ajuda a adormecer. Não serve como ajuda para dormir.'],
  ['Melatonina e medicamentos', 'A app não sugere doses. Falar antes com o médico aeronáutico (AME).'],
  ['Descanso controlado no cockpit', 'Só nos termos do OM-A. Não conta neste plano.'],
];

const pm = (t, d) => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : pm(d, '00:00'); };
const num = (v, d) => (v == null || v === '' || !Number.isFinite(+v) || +v < 0 ? d : +v);
export function prefs() {
  const s = S.settings; const bed = pm(s.restBed, DEFAULTS.restBed), wake = pm(s.restWake, DEFAULTS.restWake);
  let len = (wake - bed + 1440) % 1440; if (len < 300 || len > 720) len = 480; // horas incoerentes: assume 8 h
  const o = { bed, len }; for (const k of ['restHomeAfter', 'restHomeBefore', 'restAwayAfter', 'restAwayBefore']) o[k] = num(s[k], DEFAULTS[k]) * MIN;
  return o;
}
const offOf = (code, ms) => FTL.offset((code && M.tzOfAirport(code)) || LIS, ms);

/** Noites habituais [s, e] (ms UTC) num relógio com a diferença `off` (min), que tocam [a, b]. */
function nights(a, b, off, P) {
  const out = [];
  for (let k = Math.floor((a + off * MIN) / DAY) - 2; ; k++) {
    // deitar depois da meia-noite pertence à noite do dia anterior
    const s = k * DAY + (P.bed < 720 ? P.bed + 1440 : P.bed) * MIN - off * MIN;
    if (s >= b) break;
    const e = s + P.len * MIN; if (e > a) out.push([s, e]);
  }
  return out;
}
const cut = (s, e, L) => { let r = [[s, e]]; for (const x of L) r = r.flatMap(([p, q]) => (x.e <= p || x.s >= q ? [[p, q]] : [[p, x.s], [x.e, q]].filter(([u, v]) => v > u))); return r; };

/** Um período de descanso entre `prev` e `next`. `body` = diferença do relógio interno para UTC (min). */
export function restPeriod(prev, next, body, P = prefs()) {
  const home = next.atBase, lastArr = prev?.legs[prev.legs.length - 1]?.arr;
  const loc = home ? (next.legs[0]?.dep || '') : (next.legs[0]?.dep || lastArr || '');
  const from = prev ? prev.eMs : next.sMs - 36 * H;
  const five5 = 5 * MIN; // horas arredondadas a 5 min, sempre para dentro do período
  const a = Math.ceil((prev ? from + (home ? P.restHomeAfter : P.restAwayAfter) : from) / five5) * five5, b = Math.floor((next.sMs - (home ? P.restHomeBefore : P.restAwayBefore)) / five5) * five5;
  const off = offOf(loc, next.sMs), stay = (next.sMs - from) / H;
  const diff = off - body, adapt = home || stay >= SHORT_STAY;
  const target = adapt ? off : body;
  const mode = home ? 'home' : Math.abs(diff) < 60 ? 'same' : adapt ? 'local' : 'base';
  const sleeps = [];
  if (b - a >= 45 * MIN) {
    for (const [ps, pe] of nights(a, b, target, P)) {
      let s = Math.max(ps, a), e = s > ps ? Math.min(s + P.len * MIN, pe + 3 * H) : pe;
      if (e > b) { e = b; s = Math.max(a, Math.min(s, Math.max(e - P.len * MIN, ps - 2 * H))); }
      if (sleeps.length) s = Math.max(s, sleeps[sleeps.length - 1].e + 4 * H);
      if (e - s >= MIN_SLEEP) sleeps.push({ type: 'sleep', s, e, ps, early: s < ps - 5 * MIN, late: s > ps + 5 * MIN });
    }
    // a noite antes da última adianta-se até 1 h quando a última tem de começar mais cedo
    const L = sleeps[sleeps.length - 1], K = sleeps[sleeps.length - 2];
    if (L?.early && K && !K.late) { const sh = Math.min(60 * MIN, L.ps - L.s, K.s - a); if (sh > 0) { K.s -= sh; K.e -= sh; K.early = true; } }
    // serviço que passou a noite: dormir à chegada, sem estragar a noite seguinte
    if (prev) {
      const lost = nights(prev.sMs, prev.eMs, body, P).reduce((n, [s, e]) => n + Math.max(0, Math.min(e, prev.eMs) - Math.max(s, prev.sMs)), 0);
      const first = sleeps[0];
      if (lost >= 3 * H && (!first || first.s - a > 5 * H)) {
        const e = first ? Math.min(a + 3 * H, first.s - 7 * H) : Math.min(a + 6 * H, b);
        if (e - a >= 45 * MIN) sleeps.unshift({ type: 'recovery', s: a, e });
      }
    }
  }
  // sesta antes de um serviço que passa a noite ou que acaba com muitas horas acordado
  const last = sleeps[sleeps.length - 1]; let nap = null;
  const night = nights(next.sMs, next.eMs, adapt ? off : body, P).reduce((n, [s, e]) => n + Math.max(0, Math.min(e, next.eMs) - Math.max(s, next.sMs)), 0);
  if (last && (night >= 2 * H || next.eMs - last.e > 16 * H)) {
    const len = (night >= 4 * H ? 120 : 90) * MIN;
    let five = Math.floor((b + target * MIN) / DAY) * DAY + 17 * H - target * MIN; // 17h do relógio seguido
    if (five > b - len) five -= DAY;
    const s = five >= last.e + 4 * H ? five : b - len;
    if (s >= last.e + 4 * H) { nap = { type: 'nap', s, e: s + len }; sleeps.push(nap); }
  }
  // luz: só quando há adaptação a fazer (3 h ou mais)
  const light = []; const rate = diff > 0 ? EAST : WEST, dir = Math.sign(diff);
  const bodyAt = (t) => body + dir * Math.min(Math.abs(diff), Math.max(0, rate * (t - from) / DAY));
  if (adapt && Math.abs(diff) >= 180) {
    const wakeMin = (P.bed + P.len) % 1440;
    for (let k = 0; k < 4; k++) {
      const t0 = a + k * DAY; const B = bodyAt(t0); if (Math.abs(off - B) < 120) break;
      const day = Math.floor((t0 + B * MIN) / DAY); let c = day * DAY + (wakeMin - 180 - B) * MIN; c = Math.round(c / (15 * MIN)) * 15 * MIN; if (c + 3 * H < t0) c += DAY;
      const w = dir > 0 ? [['dark', c - 3 * H, c], ['light', c, c + 3 * H]] : [['light', c - 3 * H, c], ['dark', c, c + 3 * H]];
      for (const [type, s, e] of w) for (const [x, y] of cut(Math.max(s, a), Math.min(e, b), sleeps)) if (y - x >= 45 * MIN) light.push({ type, s: x, e: y });
    }
  }
  for (const x of sleeps) if (x.type === 'sleep') x.coffee = x.s - CAFFEINE;
  const got = sleeps.reduce((n, x) => n + Math.max(0, x.e - Math.max(x.s, next.sMs - DAY)), 0) / MIN;
  const lastUp = sleeps.length ? sleeps[sleeps.length - 1].e : null;
  return { prev, next, loc, home, off, body, diff, stay: prev ? stay : null, mode, target, sleeps, nap, sleep24: Math.round(got), short: got < 360,
    awake: lastUp ? Math.round((next.eMs - lastUp) / MIN) : null, acc: next.fdpInfo?.acc || null,
    items: [...sleeps, ...light].sort((x, y) => x.s - y.s || x.e - y.e),
    bodyAfter: adapt ? Math.round(bodyAt(next.sMs)) : body };
}

/** Agora: a hora actual, ou o início do dia de referência se o piloto escolheu outro. */
export const nowMs = () => (S.settings.refDate ? M.lisMs(S.settings.refDate + 'T00:00') : Date.now());

/** Plano para os próximos `days` dias: um período de descanso por cada serviço futuro. */
export function plan(now = nowMs(), days = 14) {
  const L = FTL.analyze().list.filter((d) => d.eMs > now - 14 * DAY && d.sMs < now + days * DAY);
  const out = []; let prev = null, body = null; const P = prefs();
  for (const d of L) {
    if (body == null) body = FTL.offset(LIS, d.sMs);
    const r = restPeriod(prev, d, body, P); body = r.bodyAfter;
    if (d.sMs > now) out.push(r);
    prev = d;
  }
  return out;
}
const MEAL = 45 * MIN, near = (x, L, g) => L.some((o) => x.s < o.e + g && x.e > o.s - g);
/** Acções com hora marcada de um período: deitar, acordar, sesta, refeições, exercício, último café, luz e Sign-on. */
export function actions(r) {
  const out = [], put = (kind, at, end = null) => out.push({ kind, at, end });
  const main = r.sleeps.filter((x) => x.type !== 'nap'), start = r.prev ? r.prev.eMs : r.next.sMs - 36 * H;
  for (const x of r.items) {
    if (x.type === 'nap' || x.type === 'recovery') { put('nap', x.s, x.e); put('napwake', x.e); }
    else if (x.type === 'sleep') { put('bed', x.s, x.e); put('wake', x.e); }
    else put(x.type, x.s, x.e);
    if (x.coffee && x.coffee > start && !near({ s: x.coffee, e: x.coffee }, r.sleeps, 0)) put('coffee', x.coffee);
  }
  // cada período acordado, do acordar (ou do fim do serviço) até deitar (ou ao Sign-on)
  const from = [{ t: start, up: false }, ...main.map((x) => ({ t: x.e, up: true, rec: x.type === 'recovery' }))];
  from.forEach((f, i) => {
    const bed = main[i]?.s ?? null, lim = bed ?? r.next.sMs, busy = [...r.sleeps];
    if (lim - f.t < 45 * MIN) return;
    const meal = (kind, s) => { const x = { s, e: s + MEAL }; if (s >= f.t + 15 * MIN && x.e <= lim - 30 * MIN && !near(x, busy, 15 * MIN)) { busy.push(x); put(kind, s, x.e); } };
    if (f.up && !f.rec) { meal('breakfast', f.t + 30 * MIN); meal('lunch', f.t + 5.5 * H); } else if (f.rec) meal('lunch', f.t + 1 * H);
    if (bed) meal('dinner', bed - 3 * H); else if (lim - f.t > 14 * H) meal('dinner', f.t + 13 * H);
    if (!f.up) return;
    // exercício: um por dia, longe do Sign-on (3 h), de deitar (3 h) e das refeições
    for (const h of [9.5, 8.5, 7.5, 3, 2]) { const x = { s: f.t + h * H, e: f.t + (h + 0.75) * H }; if (x.e <= lim - 3 * H && !near(x, busy, 30 * MIN)) { put('sport', x.s, x.e); break; } }
  });
  put('signon', r.next.sMs, r.next.eMs);
  const rank = { napwake: 0, wake: 0, signon: 3 };
  return out.sort((x, y) => x.at - y.at || (rank[x.kind] ?? 1) - (rank[y.kind] ?? 1));
}
/** 'agora', '32min', '2h05min', '3 dias'. */
export function countdown(ms) {
  const m = Math.ceil(ms / MIN); if (m <= 0) return 'agora';
  return m >= 2880 ? `${Math.floor(m / 1440)} dias` : m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}min` : `${m}min`;
}
/** Numa folga longa só interessam a chegada e as duas últimas noites: o resto é "horário habitual". */
export function visible(r, now = nowMs()) {
  const keepTo = (r.prev ? r.prev.eMs : r.next.sMs - 36 * H) + 36 * H, keepFrom = r.next.sMs - 60 * H;
  const live = r.items.filter((x) => x.e > now);
  const show = live.filter((x) => x.s < keepTo || x.s >= keepFrom || x.type === 'light' || x.type === 'dark');
  return { items: show, hidden: live.length - show.length };
}
