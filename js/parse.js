// Leitura dos ficheiros do PortalDOV: Caderneta de Voo (XLS/XLSX) e Escala (iCal).
// Funções puras: recebem linhas/texto e devolvem objectos simples (testáveis em Node).

export const mins = (s) => {
  s = String(s ?? '').trim();
  if (!s || s === '0' || s === '0.0') return 0;
  // [D.]H:MM[:SS] (o ecrã do portal mostra durações longas como «10.02:30:00»); minutos de 00 a 59
  const m = s.match(/^(?:(\d+)\.)?(\d+):([0-5]\d)(?::[0-5]\d)?$/);
  return m ? (+(m[1] || 0)) * 1440 + (+m[2]) * 60 + (+m[3]) : 0;
};
/** Código de aeroporto (IATA/ICAO): só letras e algarismos, no máximo 4. Protege a interface de texto manipulado. */
export const apt = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const txt = (s, n = 200) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
const num = (v) => { const n = parseInt(parseFloat(v), 10); return Number.isFinite(n) ? n : 0; };
const isoFromDMY = (s) => { const m = String(s).trim().match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
// «HH:MM» ou «DD-MM-AAAA HH:MM» (caderneta antiga)
const hhmm = (s) => { const m = String(s ?? '').trim().match(/(?:^|\s)(\d{1,2}):([0-5]\d)/); return m && +m[1] < 24 ? m[1].padStart(2, '0') + ':' + m[2] : ''; };

// Caderneta ANTIGA do portal: 23 colunas, sem coluna de data (A rótulo, B partida, C «DD-MM-AAAA HH:MM», D chegada, E idem, F…V
// como G…W da nova, W observações). Converte para o layout da nova CV (27 colunas) antes de ler.
const OLDC = /^\s*(\d\d-\d\d-\d{4})\s+(\d{1,2}:\d\d)/;
function fromOldLayout(rows) {
  const isOld = rows.some((v) => OLDC.test(String(v?.[2] ?? '')) && /^[A-Z]{3,4}$/.test(String(v?.[1] ?? '').trim()));
  if (!isOld) return rows;
  return rows.map((v) => {
    if (!v || !v.length) return v;
    const n = Array(27).fill(''); n[0] = v[0] ?? '';
    const m = OLDC.exec(String(v[2] ?? ''));
    if (m) { n[1] = m[1]; n[2] = v[1]; n[3] = m[2]; n[4] = v[3]; n[5] = String(v[4] ?? '').replace(OLDC, '$2').trim(); }
    for (let c = 5; c <= 21; c++) n[c + 1] = v[c] ?? '';
    n[25] = v[22] ?? '';
    return n;
  });
}

/** Caderneta de Voo do PortalDOV (folha CadernetaVoo) a partir das linhas (array de arrays de texto). */
export function parseLogbookRows(rows) {
  rows = fromOldLayout(rows);
  let pre = null; const records = [];
  // os voos começam a seguir à linha dos Pré-Totais (se não houver, a seguir às 5 linhas de cabeçalho)
  const pi = rows.findIndex((x) => String(x?.[0] ?? '').trim().startsWith('Pré-Totais')), first = pi >= 0 ? pi + 1 : 5;
  rows.forEach((v, r) => {
    if (!v) return;
    v = v.map((x) => (typeof x === 'string' ? x.trim() : x));
    const label = String(v[0] ?? '');
    if (label.startsWith('Pré-Totais')) {
      pre = { se: mins(v[8]), me: mins(v[9]), mp: mins(v[10]), total: mins(v[11]), to_d: num(v[13]), to_n: num(v[14]),
        ldg_d: num(v[15]), ldg_n: num(v[16]), night: mins(v[17]), ifr: mins(v[18]), pic: mins(v[19]), cop: mins(v[20]),
        dual: mins(v[21]), instr: mins(v[22]), fstd: mins(v[24]) };
      return;
    }
    const date = isoFromDMY(v[1]);
    if (label || !date || r < first) return; // totais semanais/mensais/do período e cabeçalhos
    const obs = [String(v[25] ?? ''), String(v[26] ?? '')].join('\n').split('\n').map((x) => x.trim()).filter(Boolean).join(' - ');
    if (v[2]) {
      records.push({ kind: 'FLT', date, dep: apt(v[2]), dep_t: hhmm(v[3]), arr: apt(v[4]), arr_t: hhmm(v[5]),
        type_code: txt(v[6], 20), reg: txt(v[7], 12), se: mins(v[8]), me: mins(v[9]), mp: mins(v[10]), total: mins(v[11]),
        pic_name: txt(v[12], 60), to_d: num(v[13]), to_n: num(v[14]), ldg_d: num(v[15]), ldg_n: num(v[16]),
        night: mins(v[17]), ifr: mins(v[18]), pic: mins(v[19]), cop: mins(v[20]), dual: mins(v[21]), instr: mins(v[22]), dov_obs: obs });
    } else if (v[23] || v[24]) {
      records.push({ kind: 'FSTD', date, fstd_type: txt(v[23], 40), fstd: mins(v[24]), dov_obs: obs });
    }
  });
  return { pre, records };
}

export const recordKey = (r) => r.kind === 'FSTD'
  ? `S|${r.date}|${r.fstd_type}|${r.fstd}|${(r.dov_obs || '').slice(0, 12)}`
  : `F|${r.date}|${r.dep}|${r.dep_t}|${r.arr}`;

// ---------------- iCal da Escala ----------------
/** Tripulante sem nome nem número (fica a função e o DHC, que chegam para contar pilotos por voo). */
export const anonCrew = (c) => ({ id: '', name: '', role: c.role, dhc: c.dhc });
const unfold = (t) => t.replace(/\r?\n[ \t]/g, '');
const icsDate = (s) => { const m = s.match(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : ''; };
const dmyTime = (s) => { const m = s.match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}` : ''; };

export function category(code, desc) {
  const c = code.trim().toUpperCase(); const d = desc.toUpperCase();
  if (c.includes('UCSO') || d.includes('UCSO')) return 'Exame médico';
  if (c === 'SLEV') return 'Licença parental';
  if (c === 'FALF') return 'Falta';
  if (c === 'MDTO') return 'Medicina no trabalho';
  if (c.endsWith('LIC')) return 'Férias';
  if (['DFD', 'DF', 'FOLGA'].includes(c)) return 'Folga';
  if (/^H\d{3,4}$/.test(c)) return 'Assistência';
  if (desc.includes('VOO ') || /^\d[A-Z]{3}\d*P$/.test(c) || /^YY\d+$/.test(c)) return 'Serviço de voo';
  if (/^TP\d+$/.test(c)) return 'Posicionamento';
  if (c.includes('SIMU')) return 'Simulador';
  if (c === 'RIF') return 'Reunião de instrutores';
  if (c.includes('TRAINING') || c.includes('ELEARNING')) return 'Formação';
  return 'Outro';
}

/** Lê um iCal da escala: devolve dono, actividades (com sub-eventos) e pernas de voo com tripulação. */
export function parseICS(text, srcName = '', { keepNames = true } = {}) {
  const x = unfold(text);
  const ownerM = x.match(/Tripulante\s+([\d.]+)/); const owner = ownerM ? ownerM[1] : null;
  const acts = []; const legs = [];
  for (const ev of x.split('BEGIN:VEVENT').slice(1)) {
    const body = ev.split('END:VEVENT')[0];
    const g = (k) => { const m = body.match(new RegExp('^' + k + '[^:\\n]*:(.*)$', 'm')); return m ? m[1].trim() : ''; };
    const desc = g('DESCRIPTION').replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';');
    // DTSTART;TZID=…: com o valor na mesma linha ou na seguinte
    const dtv = (k) => { const m = body.match(new RegExp('^' + k + '\\b[\\s\\S]{0,80}?(\\d{8}T\\d{4})', 'm')); return m ? icsDate(m[1]) : ''; };
    const st = dtv('DTSTART'); if (!st) continue;
    const en = dtv('DTEND') || st; const code = g('SUMMARY');
    const events = [...desc.matchAll(/EVENTO:\s*(.+?)\s*\nInicio:\s*(\d\d\/\d\d\/\d{4} \d\d:\d\d)(?::\d\d)?\s*\nFim:\s*(\d\d\/\d\d\/\d{4} \d\d:\d\d)/g)]
      .map((m) => ({ code: m[1].trim(), start: dmyTime(m[2]), end: dmyTime(m[3]) }));
    const org = !desc.includes('VOO ') ? apt((desc.match(/Origem:\s*(\w{3})/) || [])[1]) : '';
    acts.push({ start: st, end: en, code, category: category(code, desc), flights: [...desc.matchAll(/VOO (\S+)/g)].map((m) => m[1]),
      events, origin: org, info: desc.length + 100 * (desc.match(/VOO /g) || []).length, src: srcName });
    const duty = (desc.match(/ACTIVIDADE:\s*(\S+)/) || [])[1] || '';
    for (const blk of desc.split(/\n(?=VOO )/).slice(1)) {
      const gg = (re) => { const m = blk.match(re); return m ? m[1].trim() : ''; };
      const depD = gg(/Saida:\s*(\d\d\/\d\d\/\d{4})/);
      const tm = blk.match(/Tripulacao:[ \t]*\n+([\s\S]*?)(?:\n[ \t]*\n|$)/);
      const crew = [];
      for (const line of tm ? tm[1].split('\n') : []) {
        const c = line.match(/^\s*([\d.]+)\s+(\w+)\s+(.+?)\s*(\(DHC\))?\s*$/);
        if (c) crew.push({ id: c[1], role: c[2], name: txt(c[3], 80), dhc: !!c[4] });
      }
      const me = crew.find((c) => c.id === owner);
      if (!me) continue; // ISTOP ou perna sem o dono da escala
      legs.push({ flight: gg(/^VOO\s+(\S+)/), date: depD ? isoFromDMY(depD) : '', dep: apt(gg(/Origem:[ \t]*(\w{3})/)),
        dep_t: gg(/Saida:\s*\S+\s*-\s*(\d\d:\d\d)/), arr: apt(gg(/Destino:[ \t]*(\w{3})/)), arr_t: gg(/Chegada:\s*\S+\s*-\s*(\d\d:\d\d)/),
        reg: gg(/Matricula:[ \t]*([\w-]*)/), duty, self_role: me.role, self_dhc: me.dhc,
        crew: crew.filter((c) => c.id !== owner).map((c) => (keepNames ? c : anonCrew(c))) });
    }
  }
  // período pedido na exportação ("Escala TAP 01-01-2026 a 31-01-2026"); sem ele, os dias interiores das actividades
  const rm = x.match(/X-WR-CALNAME:[^\n]*?(\d\d)-(\d\d)-(\d{4})\s+a\s+(\d\d)-(\d\d)-(\d{4})/);
  let range = rm ? { from: `${rm[3]}-${rm[2]}-${rm[1]}`, to: `${rm[6]}-${rm[5]}-${rm[4]}` } : null;
  if (!range && acts.length) {
    const ds = acts.map((a) => a.start.slice(0, 10)).sort(); const d1 = new Date(ds[0] + 'T12:00:00Z'); const d2 = new Date(ds[ds.length - 1] + 'T12:00:00Z');
    d1.setUTCDate(d1.getUTCDate() + 1); d2.setUTCDate(d2.getUTCDate() - 1);
    const f = d1.toISOString().slice(0, 10), t = d2.toISOString().slice(0, 10); if (f <= t) range = { from: f, to: t };
  }
  return { owner, acts, legs, range };
}

/** Junta actividades/pernas sem duplicados (fica o registo com mais informação). */
export function mergeRoster(base, add, today = '') {
  // iCal: nos dias do período exportado, a importação mais recente substitui tudo o que havia
  // (planeado → realizado: tripulação, horas, trocas e cancelamentos)
  const inR = add.range ? (d) => d >= add.range.from && d <= add.range.to : null;
  // o PDF do planeamento não traz tripulação nem matrícula: ficam as que já havia para a mesma perna
  const lk0 = (l) => `${l.date}|${l.flight}|${l.dep}`; const oldLegs = new Map(base.legs.map((l) => [lk0(l), l]));
  add = { ...add, legs: add.legs.map((l) => { const o = oldLegs.get(lk0(l)); return o && !l.crew.length && o.crew.length ? { ...l, crew: o.crew, reg: l.reg || o.reg, self_role: l.self_role || o.self_role } : l; }) };
  if (inR) {
    base = { ...base, acts: base.acts.filter((a) => !inR(a.start.slice(0, 10))), legs: base.legs.filter((l) => !inR(l.date)) };
  } else if (today) {
    // escala em XLS (sem tripulação): só substitui as actividades dos dias futuros que cobre
    const fut = new Set(add.acts.map((a) => a.start.slice(0, 10)).filter((d) => d > today));
    if (fut.size) base = { ...base, acts: base.acts.filter((a) => !fut.has(a.start.slice(0, 10))) };
  }
  const ak = (a) => a.start + '|' + a.code.toUpperCase();
  const am = new Map(base.acts.map((a) => [ak(a), a]));
  for (const a of add.acts) { const k = ak(a); if (!am.has(k) || a.info > am.get(k).info) am.set(k, a); }
  const lk = (l) => `${l.date}|${l.flight}|${l.dep}`;
  const lm = new Map(base.legs.map((l) => [lk(l), l]));
  for (const l of add.legs) { const k = lk(l); if (!lm.has(k) || l.crew.length > lm.get(k).crew.length) lm.set(k, l); }
  return {
    owner: add.owner || base.owner,
    acts: [...am.values()].sort((a, b) => a.start.localeCompare(b.start)),
    legs: [...lm.values()].sort((a, b) => (a.date + a.dep_t).localeCompare(b.date + b.dep_t)),
  };
}

/** Junta registos da caderneta: por chave, fica o mais completo (empate: o mais recente). */
export function mergeLogbook(base, imp) {
  const filled = (r) => Object.values(r).filter((v) => v !== '' && v !== 0 && v != null).length;
  const m = new Map(base.records.map((r) => [recordKey(r), r]));
  const tm = (t) => { const x = /^(\d\d):(\d\d)/.exec(t || ''); return x ? +x[1] * 60 + +x[2] : -999; };
  const moved = {}; // chave antiga → nova (o mesmo voo com a hora corrigida): as anotações do piloto seguem o voo
  // o mesmo voo vindo do PDF e do XLS: mesma data, origem e destino e partida a menos de 30 min
  const same = (r) => { if (r.kind !== 'FLT') return null; for (const [k, b] of m) if (b.kind === 'FLT' && b.date === r.date && b.dep === r.dep && b.arr === r.arr && Math.abs(tm(b.dep_t) - tm(r.dep_t)) <= 30) return k; return null; };
  for (const r of imp.records) {
    const k = m.has(recordKey(r)) ? recordKey(r) : same(r) || recordKey(r);
    if (m.get(k)?.src === 'manual' && r.src !== 'manual') continue; // voos lançados à mão nunca são substituídos por importações
    if (!m.has(k)) m.set(k, r);
    else if (filled(r) >= filled(m.get(k))) { m.delete(k); const nk = recordKey(r); m.set(nk, r); if (nk !== k) moved[k] = nk; }
  }
  const records = [...m.values()].sort((a, b) => (a.date + (a.dep_t || '')).localeCompare(b.date + (b.dep_t || '')));
  // pré-totais: os da exportação que começa mais cedo
  const from = imp.records.length ? imp.records.map((r) => r.date).sort()[0] : null;
  let pre = base.pre, preFrom = base.preFrom;
  if (imp.pre && from && (!preFrom || from <= preFrom)) { pre = imp.pre; preFrom = from; }
  // todos os pré-totais recebidos, para detectar períodos em falta entre importações
  const pres = (base.pres || (base.pre && base.preFrom ? [{ from: base.preFrom, pre: base.pre }] : [])).filter((x) => x.from !== from);
  if (imp.pre && from) pres.push({ from, pre: imp.pre });
  pres.sort((a, b) => a.from.localeCompare(b.from));
  return { pre, preFrom, pres, records, moved };
}

// ---------------- Escala exportada em "XLS" (na verdade uma tabela HTML) ----------------
const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).trim();
const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export function parseRosterHTML(text, srcName = '') {
  const acts = [];
  let hdr = null;
  for (const tr of text.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || []) {
    const cells = (tr.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || []).map(strip);
    const nc = cells.map(norm);
    if (nc.includes('actividade') && nc.includes('data inicio')) { hdr = Object.fromEntries(nc.map((c, i) => [c, i])); continue; }
    if (!hdr) continue;
    const g = (k) => cells[hdr[norm(k)]] ?? '';
    const d0 = isoFromDMY(g('Data Início')), code = txt(g('Actividade'), 30);
    if (!d0 || !code) continue;
    const t0 = hhmm(g('Sign On')) || '00:00';
    const d1 = isoFromDMY(g('Data Fim')) || d0, t1 = hhmm(g('Sign Off')) || t0;
    acts.push({ start: `${d0}T${t0}`, end: `${d1}T${t1}`, code, category: category(code, ''), flights: [], events: [], origin: '', info: 1, src: srcName });
  }
  return { owner: null, acts, legs: [] };
}

/** Caderneta antiga do portal (23 colunas, sem coluna de data)? */
export const isOldLogbook = (rows) => rows.some((v) => OLDC.test(String(v?.[2] ?? '')) && /^[A-Z]{3,4}$/.test(String(v?.[1] ?? '').trim()));
export const looksLikeLogbook = (rows) => isOldLogbook(rows) || rows.some((r) => String(r[0] ?? '').trim().startsWith('Pré-Totais')) ||
  rows.slice(0, 8).some((r) => r.some((c) => /^Tempo Total Voo/.test(String(c))));
