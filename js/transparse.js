// Tabela "Tempos de transição" do ROV (AE PNT cl. 24.ª) em PDF: tempo de transição por escala.
// A tabela é da empresa e muda com regularidade: lê-se no dispositivo e fica nas Definições (nunca no repositório).
export const looksLikeTransPDF = (pages) => pages.some((p) => p.items.some((i) => /TEMPOS DE TRANSI[CÇ][AÃ]O/i.test(i.str)));

function lines(page) {
  const its = page.items.filter((i) => i.str && i.str.trim());
  const rows = [];
  for (const i of [...its].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const r = rows.find((x) => Math.abs(x.y - i.y) < 2.5);
    if (r) r.items.push(i); else rows.push({ y: i.y, items: [i] });
  }
  // pedaços colados (ex.: "4:" "4" "0") juntam-se sem espaço
  return rows.sort((a, b) => b.y - a.y).map((r) => { let out = '', end = -1e9; for (const i of r.items.sort((a, b) => a.x - b.x)) { out += (i.x - end > 1.5 ? ' ' : '') + i.str.trim(); end = i.x + (i.w || 0); } return out.trim().replace(/\s+/g, ' '); });
}

/** Devolve { rev, map: { IATA: 'H:MM' } } com o maior tempo de cada escala (há escalas com valores por dia/hora). */
export function parseTransPDF(pages) {
  const map = {}; let pending = null; let rev = '';
  for (const p of pages) for (const l of lines(p)) {
    const r = /REV(\d+)_?(\d\d[A-Z]{3}\d\d)/i.exec(l.replace(/\s/g, '')); if (r && !rev) rev = `REV ${r[1]} ${r[2].toUpperCase()}`;
    if (/C[óo]digo IATA|Tempo de transporte|→/i.test(l)) continue; // cabeçalho e transferências entre aeroportos
    const code = (/\s([A-Z]{3})\s/.exec(' ' + l + ' ') || [])[1];
    const t = (/(\d{1,2}):([0-5]\d)\s*$/.exec(l));
    const c = code || (t ? pending : null);
    if (c && t) {
      const v = +t[1] * 60 + +t[2];
      const old = map[c] ? +map[c].split(':')[0] * 60 + +map[c].split(':')[1] : -1;
      if (v > old) map[c] = `${t[1]}:${t[2]}`;
      pending = null;
    } else if (code) pending = code;
  }
  return { rev, map };
}
