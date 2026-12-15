// Testes com dados SINTÉTICOS (node tests/run.mjs). Não usar ficheiros reais aqui.
import fs from 'fs';
import assert from 'assert/strict';
import * as P from '../js/parse.js';
import * as PDF from '../js/pdfparse.js';
import * as M from '../js/model.js';
import * as FTL from '../js/ftl.js';

const ics = fs.readFileSync(new URL('./fixtures/escala_sintetica.ics', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('./fixtures/escala_sintetica.html', import.meta.url), 'utf8');

const a = P.parseICS(ics, 'a.ics');
assert.equal(a.owner, '1000.1');
assert.equal(a.acts.length, 5);
assert.deepEqual(a.acts.map((x) => x.category), ['Folga', 'Serviço de voo', 'Assistência', 'Férias', 'Formação']);
assert.equal(a.legs.length, 2);
assert.equal(a.legs[0].crew.length, 4, 'dono excluído da tripulação');
assert.ok(a.legs[0].crew.find((c) => c.dhc), 'DHC marcado');
assert.equal(a.acts[4].events.length, 2);

const h = P.parseRosterHTML(html, 'b.xls');
assert.equal(h.acts.length, 3);
assert.equal(h.acts[1].category, 'Serviço de voo');
assert.equal(h.acts[2].category, 'Férias');

// escalas sobrepostas: sem duplicados, fica o registo com mais informação (iCal)
let r = P.mergeRoster({ owner: null, acts: [], legs: [] }, h);
r = P.mergeRoster(r, a);
r = P.mergeRoster(r, h);
assert.equal(r.acts.length, 6);
assert.equal(r.acts.find((x) => x.code === '1FNC100P').flights.length, 2);

// caderneta (linhas como o SheetJS as devolve)
const row = (o) => { const v = Array(27).fill(''); for (const [k, x] of Object.entries(o)) v[k] = x; return v; };
const rows = [row({}), row({}), row({}), row({}), row({}),
  row({ 0: 'Pré-Totais: ', 1: '01-01-2010', 8: '10:00', 9: '0', 10: '990:00', 11: '1000:00', 15: '500', 16: '100', 17: '200:00', 18: '900:00', 19: '400:00', 20: '600:00', 24: '50:00' }),
  row({ 1: '06-01-2025', 2: 'LIS', 3: ' 06:00', 4: 'FNC', 5: '07:45', 6: '320', 7: 'CSZZA', 10: '01:45', 11: '01:45', 12: 'PILOTO DONO', 13: '1', 15: '1', 18: '01:45', 19: '01:45' }),
  row({ 0: 'Totais Semanais:', 1: '06-01-2025', 11: '01:45' }),
  row({ 1: '09-01-2025', 23: 'Simulador', 24: '04:00', 25: '2O12REF1S \nRefresher 1' })];
assert.ok(P.looksLikeLogbook(rows));
const lb = P.parseLogbookRows(rows);
assert.equal(lb.pre.total, 60000);
assert.equal(lb.records.length, 2);
assert.equal(lb.records[0].total, 105);
assert.equal(lb.records[1].kind, 'FSTD');
assert.equal(lb.records[1].dov_obs, '2O12REF1S - Refresher 1');
const m2 = P.mergeLogbook(P.mergeLogbook({ pre: null, records: [] }, lb), lb);
assert.equal(m2.records.length, 2, 'importar duas vezes não duplica');

assert.equal(P.category('SLEV', ''), 'Licença parental');
assert.equal(P.category('FALF', ''), 'Falta');
assert.equal(P.category('MDTO', ''), 'Medicina no trabalho');

// caderneta em PDF (folha dupla sintética com as posições do PortalDOV)
const it = (str, cx, y, w = 24) => ({ str, x: cx - w / 2, y, w });
const left = { items: [it('PARTIDA', 134, 519), it('DESCOLAGENS', 775, 519), it('TOTAL DA PÁGINA', 360, 104, 89),
  it('TRANSPORTE DAS PÁGINAS ANTERIORES', 300, 78, 207),
  it('100:00', 450, 74), it('0:00', 500, 74), it('900:00', 550, 74), it('1000:00', 600, 74), it('300', 755, 74), it('200', 795, 74),
  ...['01/02/2025', 'ZZZ', '10:00', 'YYY', '11:30', '320', 'CSZZA', '', '', '01:30', '01:30', 'PILOTO TESTE', '1', ''].map((s, i) => it(s, [50, 110, 160, 210, 260, 320, 390, 450, 500, 550, 600, 680, 755, 795][i], 465)),
  it('02/02/2025', 50, 447)] };
const right = { items: [it('ATERRAGENS', 52, 519),
  it('280', 31, 75), it('220', 70, 75), { str: '400:00 950:00', x: 93, y: 75, w: 76 }, it('500:00', 201, 75), it('400:00', 256, 75), it('0:00', 311, 75), it('100:00', 365, 75), it('50:00', 606, 75),
  it('1', 31, 465), it('00:20', 111, 465), it('01:10', 151, 465), it('01:30', 201, 465), it('01:30', 365, 465),
  it('02/02/25', 426, 447), it('2O06OPC1S', 516, 447), it('04:00', 606, 447), it('Teste obs', 700, 447)] };
assert.ok(PDF.looksLikeLogbookPDF([left, right]));
const pl = PDF.parseLogbookPDF([left, right]);
assert.equal(pl.pre.total, 60000); assert.equal(pl.pre.night, 24000); assert.equal(pl.pre.ifr, 57000); assert.equal(pl.pre.fstd, 3000); assert.equal(pl.pre.ldg_n, 220);
assert.equal(pl.records.length, 2);
assert.deepEqual([pl.records[0].dep, pl.records[0].arr, pl.records[0].dep_t, pl.records[0].reg, pl.records[0].total, pl.records[0].to_d, pl.records[0].ldg_d, pl.records[0].night, pl.records[0].ifr, pl.records[0].instr],
  ['ZZZ', 'YYY', '10:00', 'CSZZA', 90, 1, 1, 20, 70, 90]);
assert.deepEqual([pl.records[1].kind, pl.records[1].fstd_type, pl.records[1].fstd, pl.records[1].dov_obs], ['FSTD', '2O06OPC1S', 240, 'Teste obs']);
const m3 = P.mergeLogbook(m2, pl);
assert.equal(m3.pres.length, 2, 'guarda os pré-totais de cada importação');
assert.equal(m3.pres[1].from, '2025-02-01');

// o mesmo voo com 1 min de diferença (PDF vs XLS) não duplica e fica o registo mais completo
const f0 = pl.records[0];
const m4 = P.mergeLogbook({ pre: null, records: [f0] }, { pre: null, records: [{ ...f0, dep_t: '10:01', dov_obs: 'mais info' }] });
assert.equal(m4.records.length, 1); assert.equal(m4.records[0].dov_obs, 'mais info');
const m5 = P.mergeLogbook({ pre: null, records: [f0] }, { pre: null, records: [{ ...f0, dep_t: '15:00' }] });
assert.equal(m5.records.length, 2, 'mesma rota mais tarde no dia é outro voo');

// iCal realizado importado depois do planeado: substitui tripulação, trocas e cancelamentos nos dias do período
{
  const old = { owner: '1', range: { from: '2025-03-01', to: '2025-03-31' },
    acts: [{ start: '2025-03-10T08:00', end: '2025-03-10T18:00', code: '1ZZZ1P', category: 'Serviço de voo', info: 900 }, { start: '2025-03-12T08:00', end: '2025-03-12T18:00', code: '1YYY1P', category: 'Serviço de voo', info: 900 }],
    legs: [{ date: '2025-03-10', flight: 'TP1', dep: 'AAA', dep_t: '08:00', crew: [{ id: '2', role: 'OPT', name: 'A' }, { id: '3', role: 'CCB', name: 'B' }] },
      { date: '2025-03-12', flight: 'TP3', dep: 'AAA', dep_t: '08:00', crew: [] }] };
  const real = { owner: '1', range: { from: '2025-03-01', to: '2025-03-31' },
    acts: [{ start: '2025-03-10T08:00', end: '2025-03-10T18:00', code: '1ZZZ1P', category: 'Serviço de voo', info: 500 }, { start: '2025-03-12T08:00', end: '2025-03-12T18:00', code: 'DFD', category: 'Folga', info: 100 }],
    legs: [{ date: '2025-03-10', flight: 'TP1', dep: 'AAA', dep_t: '08:10', crew: [{ id: '4', role: 'OPT', name: 'C' }] }] };
  const mr = P.mergeRoster(P.mergeRoster({ owner: null, acts: [], legs: [] }, old), real, '2025-04-15');
  assert.deepEqual(mr.legs.map((l) => l.crew.map((c) => c.name).join()), ['C'], 'tripulação actualizada, voo cancelado removido');
  assert.deepEqual(mr.acts.map((a) => a.code), ['1ZZZ1P', 'DFD']);
  assert.equal(P.parseICS('BEGIN:VCALENDAR\nX-WR-CALNAME: Escala TAP 01-03-2025 a 31-03-2025\nEND:VCALENDAR').range.to, '2025-03-31');
}

// voo lançado à mão não é substituído por uma importação
{
  const man = { ...f0, src: 'manual', dov_obs: 'à mão' };
  const mm2 = P.mergeLogbook({ pre: null, records: [man] }, { pre: null, records: [{ ...f0, dep_t: '10:05', dov_obs: 'importado com mais campos', instr: 5 }] });
  assert.equal(mm2.records.length, 1); assert.equal(mm2.records[0].src, 'manual');
}

// limites FTL (OM-A 7.1C/7.1D/7.1E) e AE (cl. 35.ª e 43.ª)
assert.equal(FTL.omaMax(5 * 60, 2, 'A'), 720);
assert.equal(FTL.omaMax(10 * 60 + 58, 3, 'A'), 750);
assert.equal(FTL.omaMax(18 * 60, 1, 'A'), 660);
assert.equal(FTL.omaMax(3 * 60, 4, 'A'), 600);
assert.equal(FTL.omaMax(10 * 60, 3, 'X'), 630);
assert.equal(FTL.omaExt(7 * 60, 2), 840);
assert.equal(FTL.omaExt(15 * 60 + 40, 3), null);
assert.equal(FTL.aeMedium(5 * 60, 2), 630);
assert.equal(FTL.aeMedium(19 * 60, 3), 615);
assert.equal(FTL.aeMedium(9 * 60, 6), 705);
assert.equal(FTL.aeLong(6 * 60 + 56, 2, true), 675);
assert.equal(FTL.aeLong(8 * 60, 1, false), 660);
assert.equal(FTL.overlap(Date.parse('2026-01-10T01:00:00Z'), Date.parse('2026-01-10T07:00:00Z'), 'UTC', 120, 360), 240);
// feriados do AE: Carnaval e municipal da base (Maia: segunda-feira a seguir ao 2.º domingo de julho)
M.S.settings.base = 'OPO'; M.invalidate();
assert.equal(M.holidays(2027).get('2027-07-12'), M.MUNICIPAL.OPO.name);
assert.equal(M.holidays(2026).get('2026-02-17'), 'Carnaval (AE)');
M.S.settings.base = 'LIS'; M.invalidate();
assert.ok(M.holidays(2026).get('2026-06-13'));

// a versão publicada (version.json), a da app e a da cache do service worker têm de coincidir
{
  const v = JSON.parse(fs.readFileSync(new URL('../version.json', import.meta.url), 'utf8')).version;
  assert.ok(fs.readFileSync(new URL('../js/app.js', import.meta.url), 'utf8').includes(`const VERSION = '${v}';`), 'VERSION em app.js = version.json');
  assert.ok(fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8').includes(`caderneta-v${v}'`), 'cache do sw = version.json');
}

// privacidade: nenhum ficheiro do repositório pode ter dados de voo reais
console.log('ok — todos os testes passaram');
