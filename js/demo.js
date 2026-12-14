// Dados de demonstração SINTÉTICOS (inventados): nomes, matrículas e voos não correspondem a ninguém.
import { addDays, todayISO } from './model.js';

const ROUTES = [['LIS', 'OPO', 55], ['LIS', 'FNC', 105], ['LIS', 'LHR', 150], ['LIS', 'CDG', 140], ['LIS', 'FCO', 170], ['OPO', 'GVA', 135],
  ['LIS', 'EWR', 430], ['LIS', 'BCN', 110], ['OPO', 'LGW', 125], ['LIS', 'MAD', 70], ['LIS', 'PDL', 140], ['LIS', 'ORY', 140], ['LIS', 'BOS', 410]];
const REGS = [['CSZZA', '320'], ['CSZZB', '320'], ['CSZZC', '32N'], ['CSZZD', '321'], ['CSZZE', '32Q'], ['CSZZF', '319']];
const PILOTS = ['ANA EXEMPLO', 'RUI FICTICIO', 'JOAO TESTE', 'MARTA DEMO', 'PEDRO MODELO'];
const CHIEFS = ['SOFIA AMOSTRA', 'TIAGO SIMULADO', 'CLARA PROVA'];
const CABIN = ['LUIS FALSO', 'RITA IMAGINARIA', 'NUNO INVENTADO', 'VERA FICCAO', 'HUGO EXEMPLAR', 'IRIS DEMONSTRA'];

function rng(seed) { return () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const t = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function demoState() {
  const r = rng(42); const today = todayISO();
  const start = addDays(today, -500);
  const records = [], acts = [], legs = [];
  let d = start;
  const crew = () => [
    { id: '9000.1', role: 'OPT', name: pick(r, PILOTS), dhc: false },
    { id: '9100.' + Math.floor(r() * 3), role: 'CCB', name: pick(r, CHIEFS), dhc: false },
    { id: '9200.' + Math.floor(r() * 6), role: 'CAB', name: pick(r, CABIN), dhc: false },
    { id: '9300.' + Math.floor(r() * 6), role: 'CAB', name: pick(r, CABIN), dhc: false },
  ].map((c) => ({ ...c, id: c.role === 'OPT' ? '9000.' + PILOTS.indexOf(c.name) : c.id }));
  const logEnd = addDays(today, -10);
  let leaveLeft = 0, n = 0;
  while (d <= addDays(today, 40)) {
    const x = r(); n++;
    if (leaveLeft > 0) { acts.push(act(d, 'LIC', 'Férias')); leaveLeft--; d = addDays(d, 1); continue; }
    if (x < 0.03) { leaveLeft = 9; continue; }
    if (x < 0.40) { acts.push(act(d, 'DFD', 'Folga')); d = addDays(d, 1); continue; }
    if (x < 0.43) { const a = act(d, 'H616', 'Assistência', '06:00', '18:00'); acts.push(a); d = addDays(d, 1); continue; }
    if (x < 0.46) {
      const code = n % 3 ? 'SIMU SIMUMAD' : 'Simulator';
      const ev = [{ code: n % 3 ? 'SIMUMAD' : '2O12REF1S', start: d + 'T08:00', end: d + 'T12:00' }];
      acts.push({ ...act(d, code, 'Simulador', '07:30', '12:30'), events: ev });
      if (d <= logEnd && !(n % 3)) records.push({ kind: 'FSTD', date: d, fstd_type: 'Simulador', fstd: 240, dov_obs: '2O12REF1S - Synthetic Training Device - Refresher 1' });
      d = addDays(d, 1); continue;
    }
    if (x < 0.48) { acts.push({ ...act(d, 'eLearning', 'Formação', '08:00', '16:00'), events: [{ code: '9O06LMS3E', start: d + 'T08:00', end: d + 'T12:00' }, { code: '9O06LMS3E', start: d + 'T13:00', end: d + 'T16:00' }] }); d = addDays(d, 1); continue; }
    if (x < 0.485) { acts.push(act(d, 'RIF', 'Reunião de instrutores', '09:00', '13:00')); d = addDays(d, 1); continue; }
    if (x < 0.49) { acts.push(act(d, 'UCSO', 'Exame médico', '09:00', '11:00')); d = addDays(d, 1); continue; }
    // serviço de voo: ida e volta
    const [a, b, mins] = pick(r, ROUTES); const [reg, type] = pick(r, REGS);
    const dep = 360 + Math.floor(r() * 600); const blk = mins + Math.floor(r() * 20) - 10;
    const duty = `1${b}${100 + n}P`;
    const fl = [`TP${1000 + n * 2}`, `TP${1001 + n * 2}`];
    const cr = crew();
    acts.push({ ...act(d, duty, 'Serviço de voo', t(dep - 60), t(Math.min(1439, dep + 2 * blk + 90))), flights: fl, info: 500 });
    for (const [k, [o, de]] of [[0, [a, b]], [1, [b, a]]]) {
      const s = dep + k * (blk + 50);
      legs.push({ flight: fl[k], date: d, dep: o, dep_t: t(s + 60), arr: de, arr_t: t(s + 60 + blk), reg, duty, self_role: 'CPT', self_dhc: false, crew: cr });
      if (d <= logEnd) {
        const night = s > 1080 || s < 360 ? Math.round(blk * 0.6) : 0;
        records.push({ kind: 'FLT', date: d, dep: o, dep_t: t(s), arr: de, arr_t: t(s + blk), type_code: type, reg, se: 0, me: 0, mp: blk, total: blk,
          pic_name: 'PILOTO DEMO', to_d: night ? 0 : 1, to_n: night ? 1 : 0, ldg_d: night ? 0 : 1, ldg_n: night ? 1 : 0, night, ifr: blk, pic: blk, cop: 0, dual: 0,
          instr: n % 11 === 0 ? blk : 0, dov_obs: '' });
      }
    }
    d = addDays(d, 1);
  }
  function act(day, code, category, a = '00:00', b = '23:59') {
    return { start: `${day}T${a}`, end: `${day}T${b}`, code, category, flights: [], events: [], origin: '', info: 10, src: 'demo' };
  }
  const pre = { se: 6000, me: 1200, mp: 480000, total: 487200, to_d: 2400, to_n: 900, ldg_d: 2400, ldg_n: 900, night: 150000, ifr: 470000, pic: 200000, cop: 280000, dual: 7000, instr: 300, fstd: 30000 };
  const flights = records.filter((x) => x.kind === 'FLT');
  const edits = {};
  const tg = [['LVO'], ['GO AROUND'], ['LVO', 'AUTOLAND'], ['LINE CHECK'], ['PANPAN']];
  flights.filter((_, i) => i % 17 === 3).forEach((f, i) => { edits[`F|${f.date}|${f.dep}|${f.dep_t}|${f.arr}`] = { tags: tg[i % tg.length], remarks: i % 2 ? 'Exemplo de observação.' : '', t: 1 }; });
  return {
    logbook: { pre, preFrom: records[0]?.date || null, records },
    roster: { owner: null, acts, legs },
    edits, simRoles: {}, blockNames: {}, medicals: [], imports: [],
    settings: { name: 'PILOTO DEMO', licence: 'PT.FCL.00000', logbookNo: 1, qual: 'TRI' },
    meta: { lastBackup: '', demo: true },
  };
}
