// Caderneta de Voo do PortalDOV em PDF (folhas duplas: página da esquerda = colunas 1–7, da direita = 8–12).
// Recebe o texto de cada página com posições (x, y em pontos, origem em baixo à esquerda) e devolve
// { pre, records } no mesmo formato que a Caderneta em XLS (reaproveita parseLogbookRows).
import { parseLogbookRows } from './parse.js';

// Centro de cada coluna (pontos, página A4 deitada) → índice da coluna equivalente no XLS do PortalDOV.
const LEFT = [[50, 1], [110, 2], [160, 3], [210, 4], [260, 5], [320, 6], [390, 7], [450, 8], [500, 9], [550, 10], [600, 11], [680, 12], [755, 13], [795, 14]];
const RIGHT = [[31, 15], [70, 16], [111, 17], [151, 18], [201, 19], [256, 20], [311, 21], [365, 22], [426, -1], [516, 23], [606, 24], [700, 25]];
const DATE = /^\d\d\/\d\d\/\d{4}$/;

/** Divide itens com várias palavras numéricas ("2657:53 7546:54") repartindo a largura. */
function split(items) {
  const out = [];
  for (const it of items) {
    const s = it.str.trim(); if (!s) continue;
    const parts = s.split(/\s+/);
    if (parts.length > 1 && parts.every((p) => /^[\d:]+$/.test(p))) {
      const tot = parts.reduce((a, p) => a + p.length, 0) + parts.length - 1; let off = 0;
      for (const p of parts) { const w = (it.w * p.length) / tot; out.push({ str: p, x: it.x + (it.w * off) / tot, y: it.y, w }); off += p.length + 1; }
    } else out.push({ ...it, str: s });
  }
  return out;
}
const nearest = (cols, cx) => cols.reduce((b, c) => (Math.abs(c[0] - cx) < Math.abs(b[0] - cx) ? c : b))[1];
const isLeft = (items) => items.some((i) => /^PARTIDA$/.test(i.str)) && items.some((i) => /^DESCOLAGENS$/.test(i.str));
const isRight = (items) => items.some((i) => /^ATERRAGENS$/.test(i.str));
const yOf = (items, re) => items.find((i) => re.test(i.str))?.y;

/** Põe os itens de uma linha (y ± tol) nas colunas da tabela. */
function place(v, items, y, cols, tol = 4) {
  for (const it of items) {
    if (Math.abs(it.y - y) > tol) continue;
    const c = nearest(cols, it.x + it.w / 2); if (c < 0) continue;
    v[c] = v[c] ? (c === 25 ? v[c] + ' ' + it.str : v[c]) : it.str;
  }
}

export function looksLikeLogbookPDF(pages) {
  return pages.some((p) => isLeft(split(p.items))) && pages.some((p) => isRight(split(p.items)));
}

export function parseLogbookPDF(pages) {
  const rows = [[], [], [], [], []]; // parseLogbookRows ignora as primeiras 5 linhas (cabeçalhos no XLS)
  let pre = null;
  for (let i = 0; i < pages.length; i++) {
    const L = split(pages[i].items);
    if (!isLeft(L)) continue;
    const R = i + 1 < pages.length && isRight(split(pages[i + 1].items)) ? split(pages[i + 1].items) : [];
    const yHead = yOf(L, /^PARTIDA$/) ?? 999; const yTot = yOf(L, /^TOTAL DA PÁGINA$/) ?? 0;
    const dates = L.filter((it) => DATE.test(it.str) && it.x < 80 && it.y < yHead && it.y > yTot).sort((a, b) => b.y - a.y);
    for (const d of dates) {
      const v = Array(27).fill('');
      place(v, L, d.y, LEFT); place(v, R, d.y, RIGHT);
      rows.push(v);
    }
    if (!pre) { // pré-totais = "Transporte das páginas anteriores" da primeira folha
      const yT = yOf(L, /^TRANSPORTE DAS PÁGINAS ANTERIORES$/);
      if (yT != null) {
        const v = Array(27).fill(''); v[0] = 'Pré-Totais';
        place(v, L, yT - 4, LEFT, 3);
        if (R.length) {
          const yR = R.filter((it) => /^[\d:]+$/.test(it.str) && it.y < yT + 2 && it.y > yT - 12).map((it) => it.y)[0];
          if (yR != null) place(v, R, yR, RIGHT, 2);
        }
        pre = v;
      }
    }
  }
  if (pre) rows.splice(5, 0, pre);
  return parseLogbookRows(rows);
}

/** Lê o PDF com o pdf.js (carregado só quando é preciso) e devolve as páginas com posições. */
export async function pdfPages(buf) {
  const pdfjs = await loadPdfJs();
  // isEvalSupported:false fecha o CVE-2024-4367 (PDF com fonte manipulada a correr código)
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, enableXfa: false }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    pages.push({ items: tc.items.map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width })) });
  }
  return pages;
}

let loading = null;
function loadPdfJs() {
  if (globalThis.pdfjsLib) return Promise.resolve(globalThis.pdfjsLib);
  loading ||= new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'lib/pdf.min.js';
    s.onload = () => { globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js'; ok(globalThis.pdfjsLib); };
    s.onerror = () => ko(new Error('Não consegui carregar o leitor de PDF (precisa de internet na primeira vez).'));
    document.head.appendChild(s);
  });
  return loading;
}
