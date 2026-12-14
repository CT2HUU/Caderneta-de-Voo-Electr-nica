// Testes com dados SINTÉTICOS (node tests/run.mjs). Não usar ficheiros reais aqui.
import fs from 'fs';
import assert from 'assert/strict';
import * as P from '../js/parse.js';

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

// privacidade: nenhum ficheiro do repositório pode ter dados de voo reais
console.log('ok — todos os testes passaram');
