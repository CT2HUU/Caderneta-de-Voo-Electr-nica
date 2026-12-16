// Caderneta ANAC: preenche o template da caderneta electrónica EASA FCL.050 (.xltx) carregado pelo piloto, sem tocar em
// fórmulas, formatação, protecção ou logótipo (edita só as células de entrada no XML).
// Só voos e sessões FSTD da caderneta do PortalDOV (ou manuais) vão para a ANAC; escala, RIF, exames,
// assistências, férias e folgas nunca entram.
/* global JSZip */
import { S, hm, regFmt, ref, dmy } from './model.js';
import { recordKey } from './parse.js';

export const ROWS = 50, PAGES = 50;
const FIRST = 10;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const serial = (iso) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5);
// hora vazia fica em branco (não 00:00)
const tfrac = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1] * 60 + +m[2]) / 1440 : null; };
const dur = (m) => (m ? m / 1440 : null);
export const TIME_FIELDS = ['se', 'me', 'mp', 'total', 'night', 'ifr', 'pic', 'cop', 'dual', 'instr', 'fstd'];
export const ALL_FIELDS = [...TIME_FIELDS, 'ldg_d', 'ldg_n'];
const zero = () => Object.fromEntries(ALL_FIELDS.map((k) => [k, 0]));

export function anacRecords() {
  const R = ref();
  return [...S.logbook.records].filter((r) => r.date <= R)
    .sort((a, b) => (a.date + (a.dep_t || '')).localeCompare(b.date + (b.dep_t || '')))
    .map((r) => {
      const e = S.edits[recordKey(r)] || {};
      const extra = S.settings.anacRemarks ? [(e.tags || []).join(', '), e.remarks] : [];
      return { ...r, pic_name: e.pic_name || r.pic_name, remarks: [r.dov_obs, ...extra].filter(Boolean).join(' | ') };
    });
}

/** Verificações antes de exportar (a caderneta electrónica mostra círculos verdes/vermelhos para isto). */
/** Períodos em falta: o total dos pré-totais de uma importação não bate com os anteriores + voos importados até lá. */
export function gaps() {
  const pres = S.logbook.pres || []; const out = [];
  for (let i = 1; i < pres.length; i++) {
    const a = pres[i - 1], b = pres[i];
    const between = S.logbook.records.filter((r) => r.kind === 'FLT' && r.date >= a.from && r.date < b.from);
    const missing = b.pre.total - (a.pre.total + between.reduce((s, r) => s + r.total, 0));
    if (Math.abs(missing) > 1) out.push({ last: between.length ? between[between.length - 1].date : a.from, to: b.from, missing });
  }
  return out;
}

export function checks() {
  const pre = S.logbook.pre; const out = [];
  if (!pre) out.push({ ok: false, msg: 'Sem pré-totais: importe a Caderneta do PortalDOV ou escreva-os à mão.' });
  else {
    const diff = pre.se + pre.me + pre.mp - pre.total;
    out.push(diff === 0 ? { ok: true, msg: 'Pré-totais: SE + ME + MP = Total.' }
      : { ok: false, msg: `Pré-totais: SE + ME + MP = ${hm(pre.se + pre.me + pre.mp)} mas Total = ${hm(pre.total)} (diferença ${diff > 0 ? '+' : '−'}${hm(Math.abs(diff))}). Pode corrigir em baixo.` });
    const fn = pre.pic + pre.cop + pre.dual + pre.instr;
    if (fn < pre.total) out.push({ ok: true, msg: `Funções (PIC + CoP + Duplo + Instr.) = ${hm(fn)} para ${hm(pre.total)} de total (normal se houver horas sem função atribuída).` });
  }
  for (const g of gaps()) {
    out.push({ ok: false, msg: `Falta um período da caderneta entre ${dmy(g.last)} e ${dmy(g.to)}: os pré-totais da importação que começa em ${dmy(g.to)} diferem em ${g.missing > 0 ? "+" : "−"}${hm(Math.abs(g.missing))} de voo da soma das importações anteriores. Importe a caderneta (PDF ou XLS) desse período.` });
  }
  const recs = anacRecords().filter((r) => r.kind === 'FLT');
  const bad = recs.filter((r) => r.se + r.me + r.mp !== r.total);
  if (bad.length) out.push({ ok: false, msg: `${bad.length} voo(s) em que SE + ME + MP ≠ Total.` });
  const over = recs.filter((r) => ['night', 'ifr', 'pic', 'cop', 'dual', 'instr'].some((k) => (r[k] || 0) > r.total) || (r.pic || 0) + (r.cop || 0) + (r.dual || 0) > r.total);
  if (over.length) out.push({ ok: false, msg: `${over.length} voo(s) com noite, IFR ou funções acima do tempo total (o primeiro: ${dmy(over[0].date)} ${over[0].dep}–${over[0].arr}).` });
  const noPic = recs.filter((r) => !r.pic && !r.pic_name);
  if (noPic.length) out.push({ ok: false, msg: `${noPic.length} voo(s) sem nome do comandante (AMC1 FCL.050 pede o nome do PIC). Abra o voo para o escrever (o primeiro: ${dmy(noPic[0].date)} ${noPic[0].dep}–${noPic[0].arr}).` });
  const noTime = recs.filter((r) => !r.dep_t || !r.arr_t);
  if (noTime.length) out.push({ ok: false, msg: `${noTime.length} voo(s) sem hora de partida ou de chegada.` });
  if (!S.settings.name) out.push({ ok: false, msg: 'Falta o nome (Definições).' });
  if (!S.settings.licence) out.push({ ok: false, msg: 'Falta o número da licença (Definições).' });
  return out;
}

function rowValues(r) {
  const st = S.settings;
  if (r.kind === 'FSTD') {
    const v = { V: ['n', serial(r.date)], W: ['s', r.fstd_type], X: ['n', dur(r.fstd)] };
    if (r.remarks) v.Y = ['s', r.remarks];
    return v;
  }
  const v = {
    B: ['n', serial(r.date)], C: ['s', r.dep], D: ['n', tfrac(r.dep_t)], E: ['s', r.arr], F: ['n', tfrac(r.arr_t)],
    G: ['s', st.typeMap[r.type_code] || r.type_code], H: ['s', regFmt(r.reg)],
    I: ['n', dur(r.se)], J: ['n', dur(r.me)], K: ['n', dur(r.mp)], L: ['n', dur(r.total)],
    M: ['s', st.picSelf && r.pic ? 'SELF' : r.pic_name], N: ['n', r.ldg_d || null], O: ['n', r.ldg_n || null],
    P: ['n', dur(r.night)], Q: ['n', dur(r.ifr)], R: ['n', dur(r.pic)], S: ['n', dur(r.cop)], T: ['n', dur(r.dual)], U: ['n', dur(r.instr)],
  };
  if (r.remarks) v.Y = ['s', r.remarks];
  return v;
}

/** Escreve numa célula de entrada. Só aceita células sem fórmula (vazias, ou com um valor simples como H6). */
export function setCell(xml, ref, kind, val) {
  const re = new RegExp(`<c r="${ref}"((?: [a-z]+="[^"]*")*?)\\s*(?:/>|>(?:(?!</c>)[\\s\\S])*?</c>)`);
  const m = xml.match(re);
  if (!m) throw new Error(`Célula ${ref} não encontrada no template.`);
  if (/<f[ >]/.test(m[0])) throw new Error(`A célula ${ref} tem uma fórmula e não pode ser alterada.`);
  const s = (m[1].match(/ s="\d+"/) || [''])[0];
  const nw = kind === 's' ? `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(val)}</t></is></c>`
    : `<c r="${ref}"${s}><v>${typeof val === 'number' ? +val.toFixed(10) : val}</v></c>`;
  return xml.slice(0, m.index) + nw + xml.slice(m.index + m[0].length);
}

async function sheetMap(zip) {
  const wb = await zip.file('xl/workbook.xml').async('string');
  const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const rid = {};
  for (const m of rels.matchAll(/<Relationship [^>]*>/g)) {
    const id = m[0].match(/Id="(rId\d+)"/), t = m[0].match(/Target="\/?(?:xl\/)?([^"]+)"/);
    if (id && t) rid[id[1]] = 'xl/' + t[1];
  }
  const sheets = {}; for (const m of wb.matchAll(/<sheet name="([^"]+)" sheetId="\d+" r:id="(rId\d+)"/g)) sheets[m[1]] = rid[m[2]];
  return { wb, rels, sheets };
}

export async function validateTemplate(buf) {
  const zip = await JSZip.loadAsync(buf);
  if (!zip.file('xl/workbook.xml')) throw new Error('Não é um ficheiro Excel (.xltx/.xlsx).');
  const { sheets } = await sheetMap(zip);
  if (!sheets['General Data'] || !sheets['1']) throw new Error('Este ficheiro não parece o template da caderneta electrónica FCL.050 (faltam as folhas "General Data" e "1").');
  return Object.keys(sheets).filter((n) => /^\d+$/.test(n)).length;
}

/** Gera um ou mais ficheiros .xlsx (cada um até 50 páginas × 50 linhas; o seguinte começa com os totais acumulados). */
export async function buildAnac(templateBuf) {
  const recs = anacRecords();
  const per = ROWS * PAGES;
  const out = [];
  const pre = { ...zero(), ...(S.logbook.pre || {}) };
  for (let b = 0; b * per < Math.max(recs.length, 1); b++) {
    const chunk = recs.slice(b * per, (b + 1) * per);
    const zip = await JSZip.loadAsync(templateBuf);
    const { wb, rels, sheets } = await sheetMap(zip);
    if (!sheets['General Data'] || !sheets['1']) throw new Error('Este ficheiro não parece o template da caderneta electrónica FCL.050.');
    let g = await zip.file(sheets['General Data']).async('string');
    g = setCell(g, 'H6', 'n', (+S.settings.logbookNo || 1) + b);
    if (S.settings.name) g = setCell(g, 'H7', 's', S.settings.name);
    if (S.settings.licence) g = setCell(g, 'H8', 's', S.settings.licence);
    if (S.settings.address) g = setCell(g, 'M7', 's', S.settings.address);
    const cols = { B: 'se', C: 'me', D: 'mp', E: 'total', I: 'night', J: 'ifr', K: 'pic', L: 'cop', M: 'dual', N: 'instr', Q: 'fstd' };
    for (const [c, k] of Object.entries(cols)) g = setCell(g, c + '13', 's', hm(pre[k] || 0)); // o template pede texto "h:mm"
    g = setCell(g, 'G13', 'n', pre.ldg_d || 0); g = setCell(g, 'H13', 'n', pre.ldg_n || 0);
    zip.file(sheets['General Data'], g);
    for (let p = 0; p * ROWS < chunk.length; p++) {
      const path = sheets[String(p + 1)]; if (!path) throw new Error(`O template não tem a folha ${p + 1}.`);
      let x = await zip.file(path).async('string');
      chunk.slice(p * ROWS, (p + 1) * ROWS).forEach((r, i) => {
        for (const [col, [k, v]] of Object.entries(rowValues(r))) if (v !== null && v !== '' && v !== undefined) x = setCell(x, `${col}${FIRST + i}`, k, v);
      });
      zip.file(path, x);
    }
    // obrigar o Excel a recalcular ao abrir; passar de template (.xltx) a livro (.xlsx)
    for (const path of Object.values(sheets)) {
      const x = await zip.file(path).async('string');
      zip.file(path, x.replace(/(<f[^>]*?(?:\/>|>[\s\S]*?<\/f>))<v>[\s\S]*?<\/v>/g, '$1'));
    }
    zip.remove('xl/calcChain.xml');
    let ct = await zip.file('[Content_Types].xml').async('string');
    ct = ct.replace('spreadsheetml.template.main+xml', 'spreadsheetml.sheet.main+xml').replace(/<Override PartName="\/xl\/calcChain.xml"[^>]*\/>/, '');
    zip.file('[Content_Types].xml', ct);
    zip.file('xl/_rels/workbook.xml.rels', rels.replace(/<Relationship [^>]*calcChain[^>]*\/>/, ''));
    zip.file('xl/workbook.xml', /<calcPr[^>]*\/>/.test(wb) ? wb.replace(/<calcPr[^>]*\/>/, '<calcPr calcId="191029" fullCalcOnLoad="1"/>') : wb.replace('</workbook>', '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'));
    const n = (+S.settings.logbookNo || 1) + b;
    out.push({ name: `Caderneta_FCL050_n${n}.xlsx`, pages: Math.ceil(chunk.length / ROWS), records: chunk.length,
      blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
    for (const r of chunk) for (const k of ALL_FIELDS) pre[k] = (pre[k] || 0) + (r[k] || 0);
  }
  return out;
}

/** Totais (pré, desta caderneta e finais). */
export function totals() {
  const recs = anacRecords(); const pre = { ...zero(), ...(S.logbook.pre || {}) };
  const now = zero(); for (const r of recs) for (const k of ALL_FIELDS) now[k] += r[k] || 0;
  const fin = Object.fromEntries(ALL_FIELDS.map((k) => [k, pre[k] + now[k]]));
  return { pre, now, fin, n: recs.length, pages: Math.ceil(recs.length / ROWS) };
}

const dmyy = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
/** Páginas HTML no formato FCL.050 para imprimir / guardar como PDF. */
export function printPages() {
  const recs = anacRecords(); const st = S.settings;
  const keys = ['se', 'me', 'mp', 'total', 'ldg_d', 'ldg_n', 'night', 'ifr', 'pic', 'cop', 'dual', 'instr', 'fstd'];
  const cell = (k, v) => (k.startsWith('ldg') ? (v || 0) : hm(v || 0));
  const sumP = (arr) => Object.fromEntries(keys.map((k) => [k, arr.reduce((s, r) => s + (r[k] || 0), 0)]));
  let prev = { ...zero(), ...(S.logbook.pre || {}) };
  const t = (v) => (v ? hm(v) : '');
  let html = `<section class="lbpage gd"><h1>EASA FCL.050 — Caderneta de voo n.º ${esc(st.logbookNo)}</h1>
    <table class="kv"><tr><th>Nome</th><td>${esc(st.name)}</td></tr><tr><th>Licença n.º</th><td>${esc(st.licence)}</td></tr><tr><th>Morada</th><td>${esc(st.address)}</td></tr></table>
    <h2>Totais antes desta caderneta</h2>
    <table><tr><th>SE</th><th>ME</th><th>MP</th><th>Total</th><th>Aterr. D</th><th>Aterr. N</th><th>Noite</th><th>IFR</th><th>PIC</th><th>CoP</th><th>Duplo</th><th>Instr.</th><th>FSTD</th></tr>
    <tr>${keys.map((k) => `<td>${cell(k, prev[k])}</td>`).join('')}</tr></table></section>`;
  for (let p = 0; p * ROWS < recs.length; p++) {
    const page = recs.slice(p * ROWS, (p + 1) * ROWS);
    const pt = sumP(page);
    const nt = Object.fromEntries(keys.map((k) => [k, (prev[k] || 0) + pt[k]]));
    const rows = page.map((r) => (r.kind === 'FSTD'
      ? `<tr>${'<td></td>'.repeat(20)}<td>${dmyy(r.date)}</td><td>${esc(r.fstd_type)}</td><td>${hm(r.fstd)}</td><td class="rm">${esc(r.remarks)}</td></tr>`
      : `<tr><td>${dmyy(r.date)}</td><td>${esc(r.dep)}</td><td>${esc(r.dep_t)}</td><td>${esc(r.arr)}</td><td>${esc(r.arr_t)}</td><td>${esc(st.typeMap[r.type_code] || r.type_code)}</td><td>${esc(regFmt(r.reg))}</td>`
        + `<td>${t(r.se)}</td><td>${t(r.me)}</td><td>${t(r.mp)}</td><td>${t(r.total)}</td><td>${st.picSelf && r.pic ? 'SELF' : esc(r.pic_name)}</td>`
        + `<td>${r.ldg_d || ''}</td><td>${r.ldg_n || ''}</td><td>${t(r.night)}</td><td>${t(r.ifr)}</td><td>${t(r.pic)}</td><td>${t(r.cop)}</td><td>${t(r.dual)}</td><td>${t(r.instr)}</td>`
        + `<td></td><td></td><td></td><td class="rm">${esc(r.remarks)}</td></tr>`)).join('');
    const trow = (label, o) => `<tr class="tt"><td colspan="7">${label}</td>${['se', 'me', 'mp', 'total'].map((k) => `<td>${cell(k, o[k])}</td>`).join('')}<td></td>`
      + `${['ldg_d', 'ldg_n', 'night', 'ifr', 'pic', 'cop', 'dual', 'instr'].map((k) => `<td>${cell(k, o[k])}</td>`).join('')}<td colspan="2"></td><td>${cell('fstd', o.fstd)}</td><td></td></tr>`;
    html += `<section class="lbpage"><header><b>${esc(st.name)}</b> · Licença ${esc(st.licence)} · Caderneta ${esc(st.logbookNo)} · Página ${p + 1}</header>
      <table><thead><tr><th rowspan="2">1 DATA</th><th colspan="2">2 PARTIDA</th><th colspan="2">3 CHEGADA</th><th colspan="2">4 AERONAVE</th><th colspan="2">5 SINGLE-PILOT</th><th rowspan="2">5 MP</th><th rowspan="2">6 TOTAL</th><th rowspan="2">7 NOME PIC</th><th colspan="2">8 ATERR.</th><th colspan="2">9 COND. OPER.</th><th colspan="4">10 FUNÇÃO</th><th colspan="3">11 FSTD</th><th rowspan="2">12 OBSERVAÇÕES</th></tr>
      <tr><th>Local</th><th>Hora</th><th>Local</th><th>Hora</th><th>Modelo</th><th>Matr.</th><th>SE</th><th>ME</th><th>D</th><th>N</th><th>Noite</th><th>IFR</th><th>PIC</th><th>CoP</th><th>Duplo</th><th>Instr.</th><th>Data</th><th>Tipo</th><th>Total</th></tr></thead>
      <tbody>${rows}${trow('TOTAL DESTA PÁGINA', pt)}${trow('TOTAL DAS PÁGINAS ANTERIORES', prev)}${trow('TOTAL', nt)}</tbody></table>
      <footer>Atesto por minha honra que os registos desta página são verdadeiros. Assinatura: ______________________</footer></section>`;
    prev = nt;
  }
  return recs.length ? html : '<p>Sem registos na caderneta.</p>';
}
