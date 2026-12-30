// Testes com dados SINTÉTICOS (node tests/run.mjs). Não usar ficheiros reais aqui.
import fs from 'fs';
import assert from 'assert/strict';
import * as P from '../js/parse.js';
import * as PDF from '../js/pdfparse.js';
import * as M from '../js/model.js';
import * as FTL from '../js/ftl.js';
import * as PLAN from '../js/planparse.js';
import * as TRANS from '../js/transparse.js';
import * as PED from '../js/pedidos.js';
import * as ADSB from '../js/adsb.js';
import * as REST from '../js/rest.js';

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

// estudo externo (v1.9.0): leitura tolerante e protecção contra texto manipulado
assert.equal(P.mins('10.02:30:00'), 14550, 'D.HH:MM:SS');
assert.equal(P.mins('1000:00'), 60000);
assert.equal(P.mins('1:75'), 0, 'minutos acima de 59 são inválidos');
assert.equal(P.apt('<img src=x onerror=1>'), 'IMGS');
assert.equal(P.apt(' lis '), 'LIS');
{
  // iCal com DTSTART;TZID na linha seguinte, matrícula com hífen e código de aeroporto manipulado
  const t = ics.replace('DTSTART:20250106T060000', 'DTSTART;TZID=Europe/Lisbon:\r\n 20250106T060000').replace('CSZZA - EXEMPLO', 'CS-ZZA - EXEMPLO')
    .replace('Origem:\tLIS - Lisboa', 'Origem:\tL<b>IS - Lisboa');
  const x = P.parseICS(t, 'x.ics');
  assert.equal(x.acts.length, 5);
  assert.equal(x.legs[0].reg, 'CS-ZZA');
  assert.ok(!/[<>]/.test(x.legs[0].dep), 'sem < > nos códigos');
  const anon = P.parseICS(ics, 'y.ics', { keepNames: false });
  assert.ok(anon.legs[0].crew.every((c) => !c.name && !c.id && c.role), 'sem nomes: fica a função');
}
{
  // cabeçalhos da escala XLS em maiúsculas e sem acentos
  const up = html.replace(/Actividade/g, 'ACTIVIDADE').replace(/Data Início/g, 'DATA INICIO');
  assert.equal(P.parseRosterHTML(up, 'u.xls').acts.length, 3);
}
{
  // caderneta antiga (23 colunas, sem coluna de data) → layout novo
  const row = Array(23).fill(''); row[1] = 'LIS'; row[2] = '02-11-2025 10:00'; row[3] = 'OPO'; row[4] = '02-11-2025 10:55';
  row[5] = '320'; row[6] = 'CSABC'; row[9] = '0:55'; row[10] = '0:55'; row[14] = '1';
  const old = [['Caderneta'], [], [], [], [], row];
  const r2 = P.parseLogbookRows(old);
  assert.equal(r2.records.length, 1);
  assert.deepEqual([r2.records[0].date, r2.records[0].dep, r2.records[0].dep_t, r2.records[0].arr, r2.records[0].arr_t, r2.records[0].total], ['2025-11-02', 'LIS', '10:00', 'OPO', '10:55', 55]);
}
{
  // o mesmo voo chega com a hora corrigida: a chave muda e é comunicada (as anotações seguem o voo)
  const b = { pre: null, records: [{ kind: 'FLT', date: '2026-11-02', dep: 'LIS', dep_t: '10:00', arr: 'OPO', arr_t: '11:00', total: 60 }] };
  const m = P.mergeLogbook(b, { records: [{ kind: 'FLT', date: '2026-11-02', dep: 'LIS', dep_t: '10:05', arr: 'OPO', arr_t: '11:00', total: 55, reg: 'CSX' }] });
  assert.deepEqual(m.moved, { 'F|2026-11-02|LIS|10:00|OPO': 'F|2026-11-02|LIS|10:05|OPO' });
}
// recência por tipo: família A320 junta; voos só da escala não contam para a validade
assert.equal(M.typeGroup('A321neo'), 'Família A320');
assert.equal(M.typeGroup('32N'), 'Família A320');
assert.equal(M.typeGroup('C152'), 'C152');
{
  const S0 = JSON.parse(JSON.stringify({ lb: M.S.logbook, ro: M.S.roster, st: M.S.settings }));
  M.S.settings.refDate = '2026-03-31';
  M.S.logbook = { pre: null, records: [
    { kind: 'FLT', date: '2026-03-01', dep: 'LIS', arr: 'OPO', dep_t: '10:00', type_code: '320', total: 55, to_d: 1, ldg_d: 1 },
    { kind: 'FLT', date: '2026-03-02', dep: 'OPO', arr: 'LIS', dep_t: '10:00', type_code: '32N', total: 55, to_d: 1, ldg_d: 1 },
    { kind: 'FLT', date: '2026-03-03', dep: 'LIS', arr: 'OPO', dep_t: '10:00', type_code: 'C152', total: 55, to_d: 1, ldg_d: 1, src: 'manual' },
  ] };
  M.S.roster = { owner: null, acts: [], legs: [] }; M.invalidate();
  const rc = M.recency();
  const a3 = rc.find((x) => x.group === 'Família A320');
  assert.equal(a3.ldg, 2); assert.equal(a3.ok, false);
  assert.equal(rc.find((x) => x.group === 'C152').ldg, 1);
  // cópia manipulada: registos sem forma válida caem, códigos saneados
  const d = M.sanitize({ logbook: { records: [{ kind: 'FLT', date: '2026-01-01', dep: '"><svg onload=1>', arr: 'OPO' }, { kind: 'X' }, null] }, roster: null });
  assert.equal(d.logbook.records.length, 1); assert.equal(d.logbook.records[0].dep, 'SVGO');
  assert.deepEqual(d.roster, { owner: null, acts: [], legs: [] });
  M.S.logbook = S0.lb; M.S.roster = S0.ro; M.S.settings = S0.st; M.invalidate();
}

// PDF do planeamento (Individual duty plan) — páginas sintéticas: [linha, posição, texto]
{
  const L = [[800, 30, 'Individual duty plan'], [800, 170, 'for'], [800, 200, '0000'], [790, 30, 'Period:'], [790, 100, '30Jan27 -'], [790, 170, '02Feb27'],
    [700, 30, 'date'], [700, 430, 'date'],
    [680, 30, 'Sat30'], [680, 90, 'DFD'], [680, 190, 'OPO'], [680, 220, '1000'], [680, 250, '1000'], [672, 300, '[DTYCRD 0:00]'],
    [660, 30, 'Sun31'], [660, 80, 'C/I'], [660, 190, 'OPO'], [660, 220, '0500'],
    [652, 90, 'TP'], [652, 110, '1701'], [652, 190, 'OPO'], [652, 220, '0600'], [652, 250, '0800'], [652, 285, 'FNC'], [652, 310, 'A3XX'],
    [644, 90, 'TP'], [644, 110, '1702'], [644, 190, 'FNC'], [644, 220, '0845'], [644, 250, '1045'], [644, 285, 'OPO'], [644, 310, 'A3XX'],
    [636, 80, 'C/O'], [636, 250, '1115'], [636, 285, 'OPO'], [636, 350, '[FT'], [636, 390, '04:00]'],
    [680, 430, 'Mon01'], [680, 480, 'Briefing'], [680, 590, 'LIS'], [680, 620, '1130'], [672, 480, 'INST2TR2'],
    [664, 490, '2O06TRN2S'], [664, 590, 'LIS'], [664, 620, '1230'], [664, 650, '1630'], [664, 710, 'A3XX'], [656, 480, 'Debriefing'], [656, 650, '1730'], [656, 690, 'LIS'],
    [640, 430, 'Tue02'], [640, 490, 'DH/TP'], [640, 520, '1936'], [640, 590, 'LIS'], [640, 620, '2100'], [640, 650, '2200'], [640, 690, 'OPO'],
    [600, 430, 'Flight time'], [590, 430, 'DFD'], [590, 500, 'Day OFF']];
  const pages = [{ items: L.map(([y, x, str]) => ({ str, x, y, w: 10 })) }];
  assert.ok(PLAN.looksLikePlanPDF(pages));
  const r = PLAN.parsePlanPDF(pages, { toLocal: (iso) => iso });
  assert.deepEqual(r.range, { from: '2027-01-30', to: '2027-02-02' });
  assert.deepEqual(r.acts.map((a) => [a.start, a.end, a.category]), [
    ['2027-01-30T00:00', '2027-01-31T00:00', 'Folga'], ['2027-01-31T05:00', '2027-01-31T11:15', 'Serviço de voo'],
    ['2027-02-01T11:30', '2027-02-01T17:30', 'Simulador'], ['2027-02-02T21:00', '2027-02-02T22:00', 'Posicionamento']]);
  assert.deepEqual(r.acts[1].flights, ['TP1701', 'TP1702']);
  assert.equal(r.acts[2].events[0].code, '2O06TRN2S');
  assert.equal(r.legs.length, 2);
  // horas do PDF em UTC: em julho, 05:00Z = 06:00 em Lisboa
  const jul = PLAN.parsePlanPDF([{ items: pages[0].items.map((i) => ({ ...i, str: i.str.replace('30Jan27', '30Jul27').replace('02Feb27', '02Aug27') })) }],
    { toBase: (iso) => { const d = new Date(Date.parse(iso + ':00Z') + 36e5); return d.toISOString().slice(0, 16); } });
  assert.equal(jul.acts[1].start, '2027-07-31T06:00');
  // a tripulação do iCal mantém-se quando se importa o PDF do mesmo mês depois
  const withCrew = { owner: '1', acts: [], legs: [{ ...r.legs[0], crew: [{ id: '2', role: 'OPT', name: 'X', dhc: false }], reg: 'CSABC' }] };
  const m = P.mergeRoster(withCrew, r);
  assert.equal(m.legs.find((l) => l.flight === 'TP1701').crew.length, 1);
}

// tempos de transição (AE cl. 24.ª): tabela sintética em PDF e regras na base
{
  const it = (y, x, str, w = 20) => ({ str, x, y, w });
  const pages = [{ items: [it(700, 200, 'TEMPOS DE TRANSICAO', 100), it(650, 50, 'Cidade'), it(650, 150, 'Código IATA'),
    it(630, 50, 'Exemplo'), it(630, 150, 'XAA'), it(630, 320, '30 minutos X 2', 60), it(630, 415, '3 horas', 30), it(630, 499, '4:', 7.5), it(630, 507, '0', 6), it(630, 513, '0', 6),
    it(616, 50, 'Exemplo (1)'), it(616, 150, 'XBB'), it(616, 499, '5:30'), it(602, 50, 'Exemplo (2)'), it(602, 150, 'XBB'), it(602, 499, '6:10'),
    it(588, 50, 'Exemplo'), it(588, 150, 'XBB'), it(588, 250, '→ Aeroporto XAA', 60), it(588, 499, '9:00'),
    it(40, 40, 'FO/CP_Nº', 45), it(40, 90, '1', 5), it(40, 106, '_REV', 25), it(40, 132, '7', 5), it(40, 143, '_', 5), it(40, 149, '01JAN27', 30)] }];
  assert.ok(TRANS.looksLikeTransPDF(pages));
  const t = TRANS.parseTransPDF(pages);
  assert.deepEqual(t.map, { XAA: '4:00', XBB: '6:10' }, 'pedaços juntos, maior valor, transferências ignoradas');
  assert.equal(t.rev, 'REV 7 01JAN27');
  M.S.settings.transitions = t.map;
  assert.equal(FTL.transition(true, true, true, 'OPO').min, 240);
  assert.equal(FTL.transition(true, false, true, 'OPO').min, 120);
  assert.equal(FTL.transition(true, true, false, 'XBB').min, 370);
  // cl. 41.ª: fora, 11 h + chegada 13:40 (c) + 3 h de fuso (e) = 17 h; 6 zonas → mínimo 24 h
  assert.equal(FTL.lhFormula(5, 2, 1).n, 4); assert.equal(FTL.lhFormula(1, 0, 0).n, 2); assert.equal(FTL.lhFormula(4, 2, 1).n, 4);
  // WhatsApp: números com e sem indicativo (sintéticos)
  assert.equal(PED.waNumber('+351 912 345 678'), '351912345678'); assert.equal(PED.waNumber('Colega · 912345678'), '351912345678');
  assert.equal(PED.waNumber('00447700900123'), '447700900123'); assert.equal(PED.waNumber('Colega'), '');
  // ADS-B (trajecto sintético): parado, táxi, descolagem, voo, aterragem, táxi, parado
  { const T = (m) => Date.UTC(2026, 11, 24, 6, m); const g = (m, gs) => [T(m), 41.24, -8.68, true, gs], a = (m) => [T(m), 41.3, -8.7, false, 250];
    const r = ADSB.analyse([g(0, 0), g(5, 0), g(10, 8), g(15, 15), g(20, 40), a(21), a(60), a(110), g(111, 120), g(115, 15), g(120, 5), g(125, 0), g(130, 0)], 'XXX', 'YYY');
    assert.equal(r.off.t, T(10)); assert.equal(r.to.t, T(21)); assert.equal(r.ld.t, T(111)); assert.equal(r.on.t, T(125)); }
  assert.equal(FTL.longRest({ atBase: false, tsv: 610, rep: 540, arr: 820, block: 520, zones: 5 }).min, 1020);
  assert.equal(FTL.longRest({ atBase: false, tsv: 500, rep: 600, arr: 900, block: 400, zones: 6 }).min, 1440);
  assert.equal(FTL.longRest({ atBase: true, tsv: 700, rep: 1200, arr: 600, block: 660, zones: 0 }).min, 720 + 180 + 180 + 180 + 720);
  assert.equal(FTL.transition(true, true, false, 'ZZZ').min, null);
  M.S.settings.transitions = {};
}

// pedidos de upgrade e jumpseat (dados inventados)
{
  // texto como o OCR o devolve de um print do email (com lixo à volta)
  const o = PED.parseShot('17:02 Oa @\nAMADEUS CMDR UPGRADE AUTHORIZED\n-- TP9999/05-03-2027 07:20 XAA - XBB\nPortal DOV 1/3\nPara Vocé :\nAMADEUS CMDR UPGRADE AUTHORIZED FOR:\nMARIA EXEMPLO | ABC123\nRequest submitted by: 1000.1 - CPT PILOTO DONO\nResponder');
  assert.deepEqual([o.fn, o.date, o.std, o.dep, o.arr, o.name, o.pnr], ['TP9999', '2027-03-05', '07:20', 'XAA', 'XBB', 'MARIA EXEMPLO', 'ABC123']);
  assert.equal(PED.parseShot('UPGRADE AUTHORIZED -- TP74/09-12-2026 19:35 XCC - XDD FOR: JOAO TESTE I ZZ9ZZ9 Request submitted by: 1.0 - CPT X').pnr, 'ZZ9ZZ9', '| lido como I');
  assert.equal(PED.normReg('cstvl'), 'CS-TVL'); assert.equal(PED.normReg('ttr'), 'CS-TTR');
  assert.deepEqual([PED.jsOf('CS-TTR').ck, PED.jsOf('CS-TTR').cb], [1, 0]); assert.equal(PED.jsOf('CS-TXM').cb, 3); assert.equal(PED.jsOf('CS-TJG'), null);
  assert.equal(PED.normFn('TP0074'), 'TP74');
  // a ordem de aprovação decide quem fica dentro dos jumpseats
  const v = { key: 'k', reg: 'CS-TTR', regOk: '' };
  const rs = [{ id: 'a', type: 'JSK', status: 'ok', pax: 1, ord: 2 }, { id: 'b', type: 'JSK', status: 'ok', pax: 1, ord: 1 }, { id: 'c', type: 'JSK', status: 'pend', pax: 1, ord: 0 }];
  const al = PED.alloc(v, rs);
  assert.equal(al.inMap.get('b').fits, true); assert.equal(al.inMap.get('a').fits, false); assert.equal(al.inMap.has('c'), false);
  assert.ok(al.info.JSK.over);
  assert.equal(PED.alloc({ ...v, regOk: 'CS-TVL' }, rs).inMap.get('a').fits, true, 'matrícula do dia com 2 lugares');
  // partida na hora local do aeroporto (Açores: -1 h que Lisboa)
  assert.equal(new Date(PED.depMs({ date: '2027-01-10', std: '12:15', dep: 'PDL' })).toISOString(), '2027-01-10T13:15:00.000Z');
  // voos vêm da escala (sem posicionamentos); a cópia da app antiga entra nos voos certos
  const saveRoster = M.S.roster, savePed = M.S.pedidos;
  M.S.roster = { owner: '1000.1', acts: [], legs: [
    { flight: 'TP9999', date: '2027-03-05', dep: 'XAA', dep_t: '07:20', arr: 'XBB', arr_t: '09:00', reg: 'CSTVL', self_dhc: false, crew: [] },
    { flight: 'TP9998', date: '2027-03-05', dep: 'XBB', dep_t: '10:00', arr: 'XAA', arr_t: '11:00', reg: '', self_dhc: true, crew: [] }] };
  M.S.pedidos = {};
  assert.deepEqual(PED.flights().map((f) => [f.key, f.reg]), [['2027-03-05|TP9999', 'CS-TVL']]);
  const { recs, msg } = PED.convertOld({ app: 'upgrades-jumpseats', items: [
    { id: 'TP9999_2027-03-05', kind: 'voo', fn: 'TP9999', date: '2027-03-05', from: 'XAA', to: 'XBB', regOk: 'CS-TTR' },
    { id: 'x1', kind: 'rx', flight: 'TP9999_2027-03-05', type: 'JSK', status: 'ok', name: 'TESTE UM', pax: 1 },
    { id: 'x2', kind: 'tx', fn: 'TP0100', date: '2027-03-06', from: 'XBB', to: 'XCC', type: 'UPG', status: 'sent' }] });
  for (const { id, ...d } of recs) M.S.pedidos[id] = { ...d, t: 1 };
  assert.match(msg, /1 pedidos nos teus voos e 1 pedidos a colegas/);
  assert.equal(PED.flights()[0].regOk, 'CS-TTR');
  assert.equal(Object.values(M.S.pedidos).find((r) => r.kind === 'rx').key, '2027-03-05|TP9999');
  assert.equal(Object.values(M.S.pedidos).find((r) => r.kind === 'tx').fn, 'TP100');
  M.S.roster = saveRoster; M.S.pedidos = savePed;
}

// plano de descanso (serviços inventados; janeiro: Lisboa = UTC, EWR = UTC-5, NRT = UTC+9)
{
  M.setTzLookup((c) => ({ EWR: 'America/New_York', NRT: 'Asia/Tokyo' })[c] || 'Europe/Lisbon');
  const U = (s) => Date.parse(s + ':00Z'), T = (ms) => new Date(ms).toISOString().slice(5, 16), P = REST.prefs();
  const D = (s, e, dep, arr, atBase) => ({ sMs: U(s), eMs: U(e), legs: [{ dep, arr }], atBase });
  const of = (r, t) => r.items.filter((x) => x.type === t).map((x) => `${T(x.s)}/${T(x.e)}`);
  // apresentação às 05:00 em casa: acordar às 03:30, deitar até 2 h mais cedo; a noite anterior adianta 1 h
  let r = REST.restPeriod(D('2027-01-10T10:00', '2027-01-10T18:00', 'LIS', 'LIS', true), D('2027-01-12T05:00', '2027-01-12T11:00', 'LIS', 'LIS', true), 0, P);
  assert.deepEqual(of(r, 'sleep'), ['01-10T22:00/01-11T06:00', '01-11T21:00/01-12T03:30']);
  assert.equal(r.nap, null); assert.equal(r.short, false); assert.equal(T(r.sleeps[1].coffee), '01-11T15:00');
  // EWR 24 h: sono na hora de Lisboa e sesta antes do voo nocturno; o relógio interno não muda
  const out = D('2027-01-10T10:00', '2027-01-10T20:00', 'LIS', 'EWR', true), back = D('2027-01-11T22:30', '2027-01-12T06:30', 'EWR', 'LIS', false);
  r = REST.restPeriod(out, back, 0, P);
  assert.equal(r.mode, 'base'); assert.deepEqual(of(r, 'sleep'), ['01-10T23:00/01-11T07:00']); assert.deepEqual(of(r, 'nap'), ['01-11T17:00/01-11T19:00']);
  assert.equal(of(r, 'light').length, 0); assert.equal(r.bodyAfter, 0);
  // acções na estadia: por ordem, sem refeições nem exercício durante o sono, e o Sign-on no fim
  let ac = REST.actions(r);
  assert.deepEqual(ac.map((x) => `${x.kind} ${T(x.at).slice(6)}`), ['bed 23:00', 'wake 07:00', 'breakfast 07:30', 'lunch 12:30', 'sport 15:30', 'nap 17:00', 'napwake 19:00', 'dinner 20:00', 'signon 22:30']);
  assert.deepEqual([REST.countdown(152 * 6e4), REST.countdown(632 * 6e4), REST.countdown(59e3), REST.countdown(0), REST.countdown(50 * 36e5)], ['2h32min', '10h32min', '1min', 'agora', '2 dias']);
  // regresso de um voo nocturno: sono curto de manhã e noite normal
  r = REST.restPeriod(back, D('2027-01-14T10:00', '2027-01-14T18:00', 'LIS', 'LIS', true), 0, P);
  assert.deepEqual(of(r, 'recovery'), ['01-12T08:00/01-12T11:00']); assert.equal(of(r, 'sleep')[0], '01-12T23:00/01-13T07:00');
  // 72 h em EWR: noite local, luz antes e escuro depois do mínimo do ritmo; relógio atrasa 1 h 30 por dia
  r = REST.restPeriod(out, D('2027-01-13T20:00', '2027-01-14T04:00', 'EWR', 'LIS', false), 0, P);
  assert.equal(r.mode, 'local'); assert.equal(of(r, 'sleep')[0], '01-11T04:00/01-11T12:00'); assert.equal(of(r, 'light')[0], '01-11T01:00/01-11T04:00'); assert.equal(r.bodyAfter, -270);
  // para leste a ordem inverte-se
  r = REST.restPeriod(D('2027-01-10T00:00', '2027-01-10T14:00', 'LIS', 'NRT', true), D('2027-01-14T14:00', '2027-01-15T04:00', 'NRT', 'LIS', false), 0, P);
  assert.equal(r.bodyAfter, 240); assert.ok(r.items.some((x) => x.type === 'light' && T(x.s) === '01-11T04:00'), 'luz depois do mínimo');
  // sem espaço para dormir: não inventa sono; nada se sobrepõe nem sai do período
  r = REST.restPeriod(D('2027-01-10T10:00', '2027-01-10T18:00', 'LIS', 'LIS', true), D('2027-01-10T20:00', '2027-01-10T22:00', 'LIS', 'LIS', true), 0, P);
  assert.equal(r.items.length, 0); assert.equal(r.short, true);
  for (let g = 3; g < 100; g++) for (const [ap, home] of [['EWR', false], ['NRT', false], ['LIS', true]]) {
    const p = D('2027-01-10T08:00', '2027-01-10T17:00', 'LIS', ap, true), n = { sMs: p.eMs + g * 36e5, eMs: p.eMs + (g + 9) * 36e5, legs: [{ dep: ap, arr: 'LIS' }], atBase: home };
    const q = REST.restPeriod(p, n, 0, P);
    for (const x of q.items) assert.ok(x.s >= p.eMs && x.e <= n.sMs && x.e > x.s, `${ap} ${g}`);
    for (const x of REST.actions(q)) { assert.ok(x.at >= p.eMs && x.at <= n.sMs, `acção ${x.kind} ${ap} ${g}`); if (['breakfast', 'lunch', 'dinner', 'sport'].includes(x.kind)) assert.ok(q.sleeps.every((z) => x.end <= z.s || x.at >= z.e), `${x.kind} a dormir ${ap} ${g}`); }
    q.sleeps.forEach((x, i) => assert.ok(!i || x.s >= q.sleeps[i - 1].e, `sobreposição ${ap} ${g}`));
  }
}

// privacidade: nenhum ficheiro do repositório pode ter dados de voo reais
console.log('ok — todos os testes passaram');
