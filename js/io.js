// Reconhece e lê os ficheiros que o piloto escolhe (tudo no browser).
/* global XLSX */
import { parseLogbookRows, parseICS, parseRosterHTML, looksLikeLogbook, isOldLogbook } from './parse.js';
import * as M from './model.js';
import { validateTemplate } from './anac.js';
import { pdfPages, parseLogbookPDF, looksLikeLogbookPDF } from './pdfparse.js';
import * as db from './db.js';
import { looksLikePlanPDF, parsePlanPDF } from './planparse.js';
import { looksLikeTransPDF, parseTransPDF } from './transparse.js';
import { loadGeo, tzOf } from './map.js';

// "AAAA-MM-DDTHH:MM" UTC (o PDF do planeamento vem sempre em UTC) → hora local do aeroporto / de Lisboa (as pernas guardam-se em hora local, como no iCal)
const fmtTz = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const utcToLocal = (iso, ap) => { const tz = ap === 'LIS' ? 'Europe/Lisbon' : tzOf(ap); if (!tz) return iso; try { return fmtTz(Date.parse(iso + ':00Z'), tz); } catch { return iso; } };
const utcToLis = (iso) => utcToLocal(iso, 'LIS');

/** Carrega uma biblioteca de lib/ só quando é precisa (o arranque fica mais leve). */
const loading = {};
export const loadScript = (src, g) => (globalThis[g] ? Promise.resolve(globalThis[g]) : (loading[g] ||= new Promise((ok, ko) => {
  const s = document.createElement('script'); s.src = src; s.onload = () => ok(globalThis[g]); s.onerror = () => { delete loading[g]; ko(new Error('Não consegui carregar ' + src + ' (sem rede?)')); };
  document.head.appendChild(s);
})));
export const loadXLSX = () => loadScript('lib/xlsx.full.min.js', 'XLSX');
export const loadJSZip = () => loadScript('lib/jszip.min.js', 'JSZip');

const ext = (n) => (n.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
const textOf = (buf) => new TextDecoder('utf-8').decode(buf);

/** Importa um ficheiro e devolve uma frase com o resultado. */
export async function importFile(file) {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf.slice(0, 16));
  const head = textOf(buf.slice(0, 64)).trimStart();
  const e = ext(file.name);

  if (head.startsWith('BEGIN:VCALENDAR') || e === 'ics') {
    const r = parseICS(textOf(buf), file.name);
    if (!r.acts.length) throw new Error(`${file.name}: não encontrei actividades neste iCal.`);
    await M.importRoster(r, file.name);
    return `Escala (iCal): ${r.acts.length} actividades, ${r.legs.length} voos com tripulação.`;
  }
  if (/^(\ufeff)?<(html|!doctype|table|meta|head|\?xml)/i.test(head)) {
    const r = parseRosterHTML(textOf(buf), file.name);
    if (!r.acts.length) throw new Error(`${file.name}: não reconheci a tabela da escala.`);
    await M.importRoster(r, file.name);
    return `Escala (XLS): ${r.acts.length} actividades. (O iCal traz também a tripulação.)`;
  }
  if (head.startsWith('{') || e === 'json') {
    const bk = JSON.parse(textOf(buf));
    // credentials.json do OpenSky (API client): fica só neste dispositivo, nunca na cópia de segurança
    if (bk && typeof bk.clientId === 'string' && typeof bk.clientSecret === 'string' && !bk.data) {
      M.S.settings.oskId = bk.clientId.trim(); M.S.settings.oskSecret = bk.clientSecret.trim(); await M.save('settings');
      return 'Credenciais do OpenSky guardadas só neste dispositivo (não vão na cópia de segurança). Já podes apagar o ficheiro.';
    }
    return { backup: bk };
  }
  if (head.startsWith('%PDF') || e === 'pdf') {
    const pages = await pdfPages(buf);
    if (looksLikeTransPDF(pages)) {
      const t = parseTransPDF(pages); const n = Object.keys(t.map).length;
      if (!n) throw new Error(`${file.name}: não consegui ler a tabela de tempos de transição.`);
      M.S.settings.transitions = t.map; M.S.settings.transRev = t.rev || file.name; M.S.settings._t = M.stamp(); await M.save('settings');
      return `Tempos de transição${t.rev ? ' (' + t.rev + ')' : ''}: ${n} escalas. Ficam só neste dispositivo (Mais › Definições).`;
    }
    if (looksLikePlanPDF(pages)) {
      await loadGeo().catch(() => {});
      const homes = (M.S.settings.homeBases || 'LIS, OPO').toUpperCase().split(/[\s,;]+/).filter(Boolean);
      const r = parsePlanPDF(pages, { toLocal: utcToLocal, toBase: utcToLis, homes, srcName: file.name });
      if (!r.acts.length) throw new Error(`${file.name}: não encontrei actividades neste planeamento.`);
      await M.importRoster(r, file.name);
      return `Escala (PDF do planeamento, ${M.dmy(r.range.from)} a ${M.dmy(r.range.to)}): ${r.acts.length} actividades, ${r.legs.length} voos. O PDF não traz a tripulação nem a matrícula: se importar depois o iCal do mesmo mês, fica com elas.`;
    }
    if (!looksLikeLogbookPDF(pages)) throw new Error(`${file.name}: só sei ler o PDF da Caderneta de Voo, o do Planeamento do PortalDOV e a tabela de tempos de transição do ROV.`);
    const r = parseLogbookPDF(pages);
    if (!r.records.length) throw new Error(`${file.name}: caderneta sem voos.`);
    await M.importLogbook(r, file.name);
    const f = r.records.filter((x) => x.kind === 'FLT');
    return `Caderneta (PDF): ${f.length} voos e ${r.records.length - f.length} sessões FSTD (${M.dmy(r.records[0].date)} a ${M.dmy(r.records[r.records.length - 1].date)}).`;
  }
  const isZip = b[0] === 0x50 && b[1] === 0x4b, isOle = b[0] === 0xd0 && b[1] === 0xcf;
  if (isZip || isOle) {
    if (isZip) await loadJSZip();
    if (isZip && (e === 'xltx' || (await isApplaTemplate(buf)))) {
      const pages = await validateTemplate(buf);
      await db.set('template', { name: file.name, buf, at: new Date().toISOString() });
      return `Template da caderneta electrónica guardado (${pages} páginas).`;
    }
    await loadXLSX();
    const wb = XLSX.read(buf, { type: 'array' });
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
      if (looksLikeLogbook(rows)) {
        const r = parseLogbookRows(rows);
        if (!r.records.length) throw new Error(`${file.name}: caderneta sem voos.${isOldLogbook(rows) ? ' Parece a caderneta antiga do portal: exporte antes pela nova CV (Caderneta de Voo).' : ''}`);
        await M.importLogbook(r, file.name);
        const f = r.records.filter((x) => x.kind === 'FLT');
        return `Caderneta: ${f.length} voos e ${r.records.length - f.length} sessões FSTD (${M.dmy(r.records[0].date)} a ${M.dmy(r.records[r.records.length - 1].date)}).`;
      }
    }
    throw new Error(`${file.name}: não reconheci este Excel (esperava a Caderneta de Voo do PortalDOV ou o template da caderneta electrónica).`);
  }
  throw new Error(`${file.name}: formato não reconhecido.`);
}

async function isApplaTemplate(buf) {
  try { await validateTemplate(buf); return true; } catch { return false; }
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Partilha (telemóvel) ou descarrega. */
export async function shareOrDownload(blob, name, type) {
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return 'partilhado'; } catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
  }
  download(blob, name); return 'descarregado';
}

/** Cópia de segurança pelo menu de partilha (AirDrop, Quick Share, Bluetooth…). O Chrome em Android não partilha .json:
 *  nesse caso vai como .txt (o conteúdo é o mesmo e a importação reconhece-o). Sem partilha, descarrega. */
export async function shareBackup(blob, name) {
  if (navigator.canShare) {
    for (const [n, t] of [[name, 'application/json'], [name.replace(/\.json$/, '.txt'), 'text/plain']]) {
      const file = new File([blob], n, { type: t });
      if (navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: n }); return 'partilhada'; } catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
        break;
      }
    }
  }
  download(blob, name); return 'descarregada';
}

const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

export async function makeBackup(withTemplate) {
  let tpl = null;
  if (withTemplate) { const t = await db.get('template'); if (t) tpl = { name: t.name, at: t.at, b64: b64(t.buf) }; }
  const obj = M.backupObject(tpl);
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
  const name = `caderneta-backup-${M.todayISO()}.json`;
  return { blob, name };
}
export async function restoreBackup(bk, mode) {
  const res = await M.restore(bk, mode);
  if (bk.template?.b64) await db.set('template', { name: bk.template.name, at: bk.template.at, buf: unb64(bk.template.b64) });
  return res;
}
