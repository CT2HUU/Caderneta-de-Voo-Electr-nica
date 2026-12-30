// Interface da Caderneta de Voo (PWA). Tudo corre no dispositivo; nada é enviado para servidores.
import * as M from './model.js';
import { S, hm, dmy, dm } from './model.js';
import * as IO from './io.js';
import * as A from './anac.js';
import * as FTL from './ftl.js';
import * as db from './db.js';
import { loadGeo, drawMap, airport, tzOf } from './map.js';
import { demoState } from './demo.js';
import { recordKey, apt } from './parse.js';
import * as PED from './pedidos.js';
import * as ADSB from './adsb.js';
import * as REST from './rest.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const view = $('#view'), dlg = $('#dlg');
const UI = JSON.parse(localStorage.getItem('ui') || '{}'); // só preferências de interface (sem dados pessoais)
UI.period ||= '12m'; UI.esc ||= 'ferias'; UI.vf ||= 'all';
const saveUI = () => localStorage.setItem('ui', JSON.stringify(UI));
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const wd = (iso) => WD[new Date(iso + 'T12:00:00Z').getUTCDay()];
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const RED = ['MAYDAY', 'PANPAN', 'RTO', 'DIVERSION'], AMBER = ['GO AROUND', 'LVO'];
const tagHTML = (t) => `<span class="tag ${RED.includes(t) ? 'red' : AMBER.includes(t) ? 'amber' : ''}">${esc(t)}</span>`;

function toast(msg, ms = 3200) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
/** Aviso com um botão (ex.: lembrete no calendário depois de guardar um pedido). */
function toastAction(msg, label, fn, ms = 8000) {
  const t = document.createElement('div'); t.className = 'toast act'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span> <button type="button">${esc(label)}</button>`; document.body.appendChild(t);
  t.querySelector('button').addEventListener('click', () => { t.remove(); fn(); });
  setTimeout(() => t.remove(), ms);
}
function applyTheme() {
  const t = S.settings.theme || 'system'; localStorage.setItem('theme', t);
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0c1320' : '#f4f6fa'));
  const ic = { light: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    dark: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    system: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>' };
  const b = document.getElementById('themebtn');
  if (b) b.innerHTML = `${ic[t]}${{ light: 'Claro', dark: 'Escuro', system: 'Sistema' }[t]}`;
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

const period = () => M.periods().find((p) => p.id === UI.period) || M.periods().find((x) => x.id === '12m');
const periodChips = () => `<div class="chips">${M.periods().map((p) => `<button class="chip ${p.id === UI.period ? 'on' : ''}" data-act="period" data-id="${p.id}">${p.label}</button>`).join('')}</div>`;
const card = (title, body, extra = '') => `<section class="card"><h2>${title}<span class="sp"></span>${extra}</h2>${body}</section>`;
const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
const expandable = (id, rows, n = 10) => {
  const open = UI['x_' + id];
  return `<ul class="list">${(open ? rows : rows.slice(0, n)).join('')}</ul>${rows.length > n ? `<button class="more" data-act="expand" data-id="${id}">${open ? 'Mostrar menos' : `Ver todos (${rows.length})`}</button>` : ''}`;
};

// ------------------------------------------------------------------ RESUMO
function viewResumo() {
  if (!M.hasData()) return emptyState();
  const p = period(); const st = M.flightStats(p); 
  if (p.planned) return viewPlaneado(p, st);
  const maxOps = Math.max(1, ...[...st.ops.values()].map((o) => o.n));
  const ap = [...st.ops.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).map(([c, o], i) => {
    const A = airport(c);
    return `<li class="row"><span class="n">${i + 1}</span><span><b>${esc(c)}</b> <small>${esc(A ? `${A.c} · ${A.n}` : '')} · ${esc(o.dep)} part. / ${esc(o.arr)} cheg. · última ${dm(o.last)}</small><div class="bar" style="width:${(100 * o.n / maxOps).toFixed(0)}%"></div></span><span class="v">${o.n}</span></li>`;
  });
  const regs = [...st.regs.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last.localeCompare(a[1].last)).map(([r, o], i) =>
    `<li class="row"><span class="n">${i + 1}</span><span><b>${esc(r)}</b> <small>${esc(o.model || '')} · última ${dmy(o.last)}</small></span><span class="v">${o.n}<small>${hm(o.mins)}</small></span></li>`);
  const models = [...st.models.entries()].sort((a, b) => b[1].n - a[1].n).map(([m, o]) =>
    `<li class="row"><span class="n"></span><span><b>${esc(m)}</b> <small>última ${dmy(o.last)}</small></span><span class="v">${o.n}<small>${hm(o.mins)}</small></span></li>`);
  const fl = (i) => (i ? `<b>${i.est ? '~' : ''}${hm(i.total)}</b> <span class="muted">${esc(i.dep)}–${esc(i.arr)} · ${dmy(i.date)}${i.reg ? ' · ' + esc(i.reg) : ''}${i.est ? ' · estimado pela escala' : ''}</span>` : '—');
  const tr = M.trainingHours(p); const sim = M.simSummary(p);
  const crew = M.crewRanking(p);
  const crewHTML = Object.entries(crew).map(([g, l]) => `<h3>${g}</h3>` + (l.length ? expandable('crew' + g, l.map((c, i) => `<li class="row"><span class="n">${i + 1}</span><span>${esc(c.name)} <small>${c.role} · último ${dmy(c.last)}</small></span><span class="v">${c.n}</span></li>`), 5) : '<p class="muted small">Sem dados da escala (iCal) neste período.</p>')).join('');
  const lt = M.lastTimes();
  return `${banner()}${restLink()}${PED.resumoCard()}${periodChips()}
  ${card(`${p.label} <span class="muted small">${p.id === 'all' ? '' : 'desde ' + dmy(M.addDays(p.from, 1))}</span>`, `<div class="kpis">
    ${kpi(st.flights, 'voos' + (st.fromRoster ? ` <small>(${st.fromRoster} só escala)</small>` : ''))}${st.total || !st.estTotal ? kpi(hm(st.total), 'horas de voo' + (st.estTotal ? ` <small>(+~${hm(st.estTotal)} escala)</small>` : '')) : kpi('~' + hm(st.estTotal), 'horas planeadas (escala)')}
    ${kpi(st.ldg, 'aterragens' + (st.ldgN ? ` (${st.ldgN} noite)` : '') + (st.estOps ? ` <small>· ${st.estOps} estimadas</small>` : ''))}${kpi(st.fstdN ? `${st.fstdN} <small>· ${hm(st.fstdMins)}</small>` : '0', 'sessões FSTD')}</div>
    <div class="kv" style="margin-top:12px"><span>Noite</span><span>${hm(st.night)}</span><span>IFR</span><span>${hm(st.ifr)}</span>${M.isCaptain() || st.pic ? `<span>PIC</span><span>${hm(st.pic)}</span>` : ''}
    ${M.isCaptain() ? '' : `<span>Co-piloto</span><span>${hm(st.cop)}</span>`}${M.isInstructor() || st.instr ? `<span>Instrutor</span><span>${hm(st.instr)}</span>` : ''}<span>Descolagens</span><span>${st.to}</span>
    <span>Voos em feriado</span><span>${st.holidays.length}</span><span>Em folga · em férias · a pedido</span><span>${st.flags.folga} · ${st.flags.ferias} · ${st.flags.pedido}</span></div>
    ${st.estOps || st.augmented ? `<p class="note">${st.estOps} voo(s) só da escala (em datas sem caderneta importada) contam 1 descolagem + 1 aterragem estimadas${st.augmented ? `; ${st.augmented} reforçado(s) com 3+ pilotos não contam` : ''}. Dia/noite só com a caderneta.</p>` : ''}`)}
  ${recencyCard()}
  ${watchHTML()}
  ${(() => { const as = M.activitySummary(p); return card('Escala no período', `<div class="kv"><span>Serviços de voo</span><span>${as.duties}</span><span>Dias de férias</span><span>${as.leave}</span><span>Folgas</span><span>${as.off}</span>
    <span>Assistências (activadas)</span><span>${as.standby} (${as.standbyAct})</span><span>Simulador</span><span>${as.sim}</span><span>Formação${M.isInstructor() ? ' / RIF' : ''}</span><span>${as.training}</span>
    <span>Exames médicos / medicina no trabalho</span><span>${as.medical}</span>${as.parental ? `<span>Licença parental</span><span>${as.parental}</span>` : ''}${as.absence ? `<span>Faltas</span><span>${as.absence}</span>` : ''}</div>
    <p class="note">Fonte: escalas importadas (dias com cada actividade).</p>`); })()}
  ${dutyCard(p)}
  ${ftlCard()}
  ${card('Voo mais longo e mais curto', `<div class="kv" style="grid-template-columns:auto 1fr"><span>Mais longo</span><span>${fl(st.longest)}</span><span>Mais curto</span><span>${fl(st.shortest)}</span></div>`)}
  ${card(`Aeroportos <span class="muted small">${st.ops.size}</span>`, ap.length ? expandable('ap', ap, 10) : '<p class="muted">Sem voos neste período.</p>')}
  ${card(`Aviões <span class="muted small">${st.regs.size} matrículas</span>`, (regs.length ? expandable('regs', regs, 8) : '<p class="muted">—</p>') + (models.length ? `<h3>Modelos</h3><ul class="list">${models.join('')}</ul>` : ''))}
  ${card('Tags', st.tagCount.length ? `<ul class="list">${st.tagCount.map(([t, n]) => `<li class="row"><span></span><span>${tagHTML(t)}</span><span class="v">${n}</span></li>`).join('')}</ul>` : '<p class="muted small">Nenhum voo com tags neste período. Abra um voo para lhe juntar LVO, GO AROUND, MAYDAY…</p>')}
  ${card('Simulador e formação', `<table class="t"><tr><th>Simulador</th><th>Sessões</th><th>Horas</th></tr>${sim.map((s) => `<tr><td>${s.role}</td><td>${s.n}</td><td>${hm(s.mins)}</td></tr>`).join('')}</table>
    <table class="t" style="margin-top:10px"><tr><th>Formação</th><th>Dias</th><th>Horas</th></tr>${tr.map((x) => `<tr><td>${x.label}</td><td>${x.n}</td><td>${hm(x.mins)}</td></tr>`).join('')}</table>`)}
  ${card('Com quem mais voei', S.settings.keepCrew === false ? '<p class="muted small">Os nomes da tripulação não estão a ser guardados (Mais › Nomes da tripulação).</p>' : crewHTML + '<p class="note">Fonte: escala iCal. Posicionamentos (DHC) não contam.</p>')}
  ${card('Últimas vezes', `<table class="t"><tr><th></th><th>Última</th><th>Ano</th><th>Total</th></tr>${lt.map((x) => `<tr><td>${x.label}${x.detail ? `<br><small class="muted">${esc(x.detail)}</small>` : ''}</td><td>${x.date ? dm(x.date) : '—'}</td><td>${x.year}</td><td>${x.all}</td></tr>`).join('')}</table>`)}`;
}

function recencyCard() {
  const rs = M.recency(); if (!rs.length) return '';
  const row = (r) => `<h3>${esc(r.group)}</h3><div class="kv"><span>Descolagens</span><span class="${r.to >= 3 ? 'ok' : 'bad'}">${r.to}${r.toN ? ` <small>(${r.toN} noite)</small>` : ''}</span><span>Aterragens</span><span class="${r.ldg >= 3 ? 'ok' : 'bad'}">${r.ldg}${r.ldgN ? ` <small>(${r.ldgN} noite)</small>` : ''}</span>
    <span>Válida até</span><span class="${r.ok ? '' : 'bad'}">${r.until ? dmy(r.until) : '—'}</span>${r.est ? `<span>Estimadas pela escala</span><span class="muted">~${r.est} <small>(não contam)</small></span>` : ''}${r.sim ? `<span>Sessões de simulador</span><span class="muted">${r.sim}</span>` : ''}</div>`;
  const est = rs.some((r) => r.est), sim = rs.some((r) => r.sim);
  return card('Recência (90 dias)', rs.map(row).join('') + `<p class="note">FCL.060(b): 3 descolagens e 3 aterragens nos últimos 90 dias no mesmo tipo ou classe (a família A320 conta junta), ou num FFS desse tipo. Contam só as registadas na caderneta.${est ? ' Os voos só da escala mostram uma estimativa (1 por voo, 0 se reforçado), mas não contam para a validade porque não se sabe quem foi PF: importe a caderneta desse período.' : ''}${sim ? ' A caderneta não regista descolagens e aterragens no simulador: se as fez num FFS, também contam.' : ''}</p>`);
}
function dutyCard(p) {
  const d = M.dutySummary(p);
  if (!d.n) return card('Horas de serviço (duty)', '<p class="muted small">Sem serviços neste período (precisa da escala em iCal).</p>');
  return card(`Horas de serviço (duty)${p.planned ? ' planeadas' : ''}`, `<div class="kpis">${kpi(hm(d.mins), 'duty total')}${kpi(d.n, 'serviços')}${kpi(hm(d.avg), 'média por serviço')}${kpi(d.max ? hm(d.max.mins) : '—', 'maior duty' + (d.max ? ` <small>${dmy(d.max.date)}</small>` : ''))}</div>
    <p class="note">Do Sign-on ao Sign-off, pela escala iCal (voo, simulador, formação, RIF, posicionamentos).${d.est ? ` ${d.est} serviço(s) de vários dias com estadia têm os dias estimados (Sign-on 1 h antes da 1.ª partida, Sign-off 30 min depois da última chegada).` : ''} <a href="#escala" data-act="esc" data-id="duty">Por dia e por mês ›</a></p>`);
}
const pctRow = (x) => { const pc = Math.round(100 * x.mins / x.limit); return `<tr><td>${x.label}</td><td>${x.est ? '~' : ''}${hm(Math.round(x.mins))}</td><td>${hm(x.limit)}</td><td class="${pc >= 100 ? 'bad' : pc >= 90 ? 'warn' : ''}">${pc}%</td></tr>`; };
const limTable = (rows) => `<table class="t"><tr><th></th><th>Feito</th><th>Limite</th><th>%</th></tr>${rows.map(pctRow).join('')}</table>`;
const disclaimer = () => `<p class="note disclaimer">⚠︎ ${FTL.DISCLAIMER}</p>`;
function ftlCard() {
  if (!M.duties().length && !M.derived().items.some((i) => i.isFlight)) return '';
  const L = FTL.limits(); const y = M.ref().slice(0, 4);
  const iss = FTL.issues(y); const rc = FTL.recovery(); const fo = FTL.folgas(y);
  const al = [];
  if (iss.fdp.length) al.push(`${plural(iss.fdp.length, 'serviço', 'serviços')} com FDP acima do máximo`);
  if (iss.rest.length) al.push(`${plural(iss.rest.length, 'repouso', 'repousos')} abaixo do mínimo`);
  if (rc.issues.length) al.push(`${plural(rc.issues.length, 'falha', 'falhas')} na recuperação semanal`);
  const fm = fo.months.filter((m) => !m.partial && (!m.okAE || !m.okOMA)).length; if (fm) al.push(`${plural(fm, 'mês', 'meses')} com folgas abaixo do mínimo`);
  return pendingCard() + card(`Limites de tempo <span class="muted small">a ${dmy(M.ref())}</span>`, `<h3>FTL (OM-A cap. 7)</h3>${limTable(L.oma)}<h3>Acordo de Empresa</h3>${limTable(L.ae)}
    ${al.length ? `<p class="small" style="margin-top:10px"><b>${y}:</b> ${al.join(' · ')}.</p>` : ''}
    <p class="note">Duty pela escala iCal, com as assistências a ${Math.round(L.sbPct.oma * 100)}% (OM-A) e ${Math.round(L.sbPct.ae * 100)}% (AE); block pela caderneta${[...L.oma, ...L.ae].some((x) => x.est) ? ' (~ inclui serviços estimados ou voos só da escala)' : ''}. O AE conta o simulador como voo (excepto como aluno em cursos de qualificação) e os exames médicos como trabalho. <a href="#escala" data-act="esc" data-id="ftl">Detalhe, FDP e repousos ›</a></p>${disclaimer()}`);
}
function pendingCard() {
  const d = FTL.pendingActual(); if (!d) return '';
  return `<section class="card ask"><h2>Fim do serviço de ${dmy(d.date)}?</h2><p class="small">${esc(d.code)} · pela escala ${d.start.slice(11)}–${d.end.slice(11)} (hora de Lisboa). Actualize as horas reais de apresentação e de fim para os limites ficarem certos.</p>
    <div class="btns"><button class="btn primary" data-act="dutyedit" data-id="${esc(d.key)}">Actualizar horas</button><button class="btn" data-act="dutyok" data-id="${esc(d.key)}">Foram as da escala</button></div></section>`;
}
function viewPlaneado(p, st) {
  const ps = M.plannedSummary(); const tr = M.trainingHours(p); const sim = M.simSummary(p);
  const maxOps = Math.max(1, ...[...st.ops.values()].map((o) => o.n));
  const ap = [...st.ops.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).map(([c, o], i) => {
    const A = airport(c);
    return `<li class="row"><span class="n">${i + 1}</span><span><b>${esc(c)}</b> <small>${esc(A ? `${A.c} · ${A.n}` : '')} · ${esc(o.dep)} part. / ${esc(o.arr)} cheg.</small><div class="bar" style="width:${(100 * o.n / maxOps).toFixed(0)}%"></div></span><span class="v">${o.n}</span></li>`;
  });
  const crew = M.crewRanking(p);
  return `${banner()}${restLink()}${periodChips()}
  ${card(`Planeado <span class="muted small">depois de ${dmy(M.ref())}${ps.until ? ' até ' + dmy(ps.until) : ''}</span>`, `<div class="kpis">${kpi(st.flights, 'voos planeados')}${kpi(hm(st.total), 'horas planeadas*')}${kpi(ps.duties, 'serviços de voo')}${kpi(st.holidays.length, 'voos em feriado')}</div>
    <div class="kv" style="margin-top:12px"><span>Dias de férias</span><span>${ps.leave}</span><span>Folgas</span><span>${ps.off}</span><span>Assistências</span><span>${ps.standby}</span>
    <span>Simulador</span><span>${ps.sim}</span><span>Formação / RIF</span><span>${ps.training}</span><span>Exames médicos / medicina no trabalho</span><span>${ps.medical}</span>${ps.parental ? `<span>Licença parental</span><span>${ps.parental}</span>` : ''}</div>
    <p class="note">* Estimadas a partir da escala (horas planeadas, convertidas dos fusos locais). O planeado nunca entra nas outras estatísticas nem na caderneta ANAC; quando a data passa, conta como feito.</p>`)}
  ${dutyCard(p)}
  ${card('Voo mais longo e mais curto (planeado)', `<div class="kv" style="grid-template-columns:auto 1fr"><span>Mais longo</span><span>${st.longest ? `<b>${hm(st.longest.total)}</b> <span class="muted">${esc(st.longest.dep)}–${esc(st.longest.arr)} · ${dmy(st.longest.date)}</span>` : '—'}</span><span>Mais curto</span><span>${st.shortest ? `<b>${hm(st.shortest.total)}</b> <span class="muted">${esc(st.shortest.dep)}–${esc(st.shortest.arr)} · ${dmy(st.shortest.date)}</span>` : '—'}</span></div>`)}
  ${card(`Destinos planeados <span class="muted small">${st.ops.size}</span>`, ap.length ? expandable('apP', ap, 10) : '<p class="muted">Sem voos planeados nas escalas importadas.</p>')}
  ${card('Simulador e formação planeados', `<table class="t"><tr><th>Simulador</th><th>Sessões</th><th>Horas</th></tr>${sim.map((s) => `<tr><td>${s.role}</td><td>${s.n}</td><td>${hm(s.mins)}</td></tr>`).join('')}</table>
    <table class="t" style="margin-top:10px"><tr><th>Formação</th><th>Dias</th><th>Horas</th></tr>${tr.map((x) => `<tr><td>${x.label}</td><td>${x.n}</td><td>${hm(x.mins)}</td></tr>`).join('')}</table>`)}
  ${card('Com quem vou voar', Object.entries(crew).map(([g, l]) => `<h3>${g}</h3>` + (l.length ? expandable('crewP' + g, l.map((c, i) => `<li class="row"><span class="n">${i + 1}</span><span>${esc(c.name)} <small>${c.role}</small></span><span class="v">${c.n}</span></li>`), 5) : '<p class="muted small">—</p>')).join(''))}
  <p class="pad"><a href="#escala" data-act="esc" data-id="plan">Ver a lista do planeado dia a dia ›</a></p>`;
}
function watchHTML() {
  return M.watchedAirports().map((w) => {
    const A = airport(w.code);
    return card(`${esc(w.code)} <span class="muted small">${esc(A?.c || '')} · últimos ${w.months} meses</span>`, `<div class="kpis">${kpi(w.ldg, 'aterragens' + (w.estL ? ` <small>(${w.estL} est.)</small>` : ''))}${kpi(w.to, 'descolagens' + (w.estT ? ` <small>(${w.estT} est.)</small>` : ''))}${kpi(w.arrivals, 'chegadas (voos)')}${kpi(w.departures, 'partidas (voos)')}</div>
      <div class="kv" style="margin-top:10px"><span>Última aterragem</span><span>${w.lastLdg ? dmy(w.lastLdg) : '—'}</span><span>Última descolagem</span><span>${w.lastTo ? dmy(w.lastTo) : '—'}</span>
      <span>Último voo de/para ${esc(w.code)}</span><span>${w.last ? dmy(w.last) : '—'}</span><span>${w.months} meses após a última operação</span><span class="${w.until && w.until < M.ref() ? 'bad' : 'ok'}">${w.until ? dmy(w.until) : '—'}</span></div>
      <p class="note">Da caderneta contam as aterragens/descolagens registadas. Voos só da escala contam 1 estimada cada (os dois pilotos aterram), excepto reforçados com 3+ pilotos. Aeroportos e meses editáveis em Mais › Definições.</p>`);
  }).join('');
}
function banner() {
  if (UPD.latest && UPD.latest !== VERSION) return `<div class="banner"><span>Há uma versão nova da app (${esc(UPD.latest)}).</span><button class="btn" data-act="doupdate">Actualizar</button></div>`;
  if (S.meta?.demo) return `<div class="banner"><span>Está a ver <b>dados de demonstração</b> (inventados).</span><button class="btn" data-act="cleardemo">Apagar</button></div>`;
  const lb = S.meta?.lastBackup; const days = lb ? M.daysBetween(lb.slice(0, 10), M.todayISO()) : null;
  if (M.hasData() && (days === null || days > 30)) return `<div class="banner"><span>${days === null ? 'Ainda não fez nenhuma cópia de segurança.' : `Última cópia de segurança há ${days} dias.`}</span><a class="btn" href="#mais">Fazer</a></div>`;
  return '';
}

function emptyState() {
  return `<section class="card empty"><h2>Bem-vindo à caderneta</h2>
  <p>Importe a <b>Caderneta de Voo</b> (XLS ou PDF) e as <b>Escalas</b> (iCal, XLS ou PDF do planeamento) exportadas do PortalDOV. Pode escolher vários ficheiros de uma vez; escalas que se sobrepõem não ficam duplicadas.</p>
  <div class="btns" style="justify-content:center"><button class="btn primary" data-act="import">Importar ficheiros</button><button class="btn" data-act="restore">Restaurar cópia</button></div>
  <p class="note">Os dados ficam guardados só neste dispositivo. Para ter o mesmo no PC e no telemóvel, exporte uma cópia de segurança num e importe-a no outro.</p>
  <button class="more" data-act="demo">Experimentar com dados de demonstração</button></section>`;
}

// ------------------------------------------------------------------ VOOS
function viewVoos() {
  if (!M.hasData()) return emptyState();
  const { items } = M.derived();
  const q = (UI.q || '').trim().toUpperCase();
  const F = { all: () => true, flt: (i) => i.isFlight, fstd: (i) => i.kind === 'FSTD', tags: (i) => i.tags.length || i.remarks, hol: (i) => i.holiday, flags: (i) => i.folga || i.ferias || i.pedido, esc: (i) => i.kind === 'ESC' };
  const plan = UI.vf === 'plan';
  const base = plan ? items.filter((i) => !i.done && i.isFlight) : items.filter((i) => i.done && (F[UI.vf] || F.all)(i));
  const list = base.filter((i) => !q || [i.dep, i.arr, i.reg, i.model, i.fstdType, i.obs, i.remarks, i.flightNo, i.date, dmy(i.date), ...(i.tags || []), ...(i.pilots || []), ...(i.chiefs || [])].join(' ').toUpperCase().includes(q));
  if (!plan) list.reverse();
  const lim = UI.vlim || 150;
  let html = `${banner()}<div class="search"><input type="search" id="q" placeholder="Procurar (aeroporto, matrícula, tag, nome…)" value="${esc(UI.q || '')}"><button class="btn" data-act="addflight" title="Lançar voo manualmente">+ Voo</button></div>
  <div class="seg">${[['plan', 'Planeado'], ['all', 'Todos'], ['flt', 'Voos'], ['fstd', 'Simulador'], ['tags', 'Com tags/obs.'], ['hol', 'Feriados'], ['flags', 'Folga/férias/pedido'], ['esc', 'Só escala']].map(([k, l]) => `<button class="chip ${UI.vf === k ? 'on' : ''}" data-act="vf" data-id="${k}">${l}</button>`).join('')}</div>`;
  if (plan) return html + restLink() + planList(q);
  let month = '';
  for (const i of list.slice(0, lim)) {
    const m = i.date.slice(0, 7);
    if (m !== month) {
      month = m; const ml = list.filter((x) => x.date.startsWith(m));
      const h = ml.reduce((s, x) => s + (x.total || 0), 0);
      html += `<div class="month"><span>${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}</span><span>${plural(ml.filter((x) => x.isFlight).length, 'voo', 'voos')} · ${hm(plan ? ml.reduce((t, x) => t + (x.sched || 0), 0) : h)}${plan ? ' prog.' : ''}</span></div>`;
    }
    const flags = [i.folga && 'folga', i.ferias && 'férias', i.pedido && 'a pedido', i.holiday && i.holiday].filter(Boolean);
    html += i.kind === 'FSTD'
      ? `<div class="flight" role="button" tabindex="0" data-act="open" data-key="${esc(i.key)}"><div class="d"><b>${i.date.slice(8)}</b><span>${wd(i.date)}</span></div><div><div class="r">Simulador <small>${esc(i.fstdType)}</small></div><div class="s">${i.tags.map(tagHTML).join('')}${esc(i.obs)}${flags.length ? ' · ' + flags.join(' · ') : ''}</div></div><div class="t">${hm(i.fstd)}<small>FSTD</small></div></div>`
      : `<div class="flight" role="button" tabindex="0" data-act="open" data-key="${esc(i.key)}"><div class="d"><b>${i.date.slice(8)}</b><span>${wd(i.date)}</span></div><div><div class="r">${esc(i.dep)} → ${esc(i.arr)} <small>${esc(i.flightNo || '')}</small>${!i.done ? '<span class="badge" style="color:var(--acc2);border-color:var(--acc2)">planeado</span>' : i.kind === 'ESC' ? '<span class="badge">escala</span>' : ''}${i.manual ? '<span class="badge">manual</span>' : ''}</div><div class="s">${i.tags.map(tagHTML).join('')}${esc([i.reg, i.model].filter(Boolean).join(' · '))}${flags.length ? ' · ' + esc(flags.join(' · ')) : ''}${i.remarks ? ' · ✎' : ''}</div></div><div class="t">${i.total ? hm(i.total) : i.sched && !i.done ? '~' + hm(i.sched) : '—'}<small>${i.depT || ''}${i.kind === 'ESC' ? ' LT' : i.depT ? 'Z' : ''}</small></div></div>`;
  }
  if (plan) html = html.replace('<div class="month">', '<p class="pad note">Voos da escala ainda por fazer (horas locais, duração planeada estimada). Não contam nas estatísticas nem na ANAC.</p><div class="month">');
  if (!list.length) html += `<p class="pad muted">${plan ? 'Sem voos planeados nas escalas importadas.' : 'Nada encontrado.'}</p>`;
  if (list.length > lim) html += `<button class="more" data-act="vmore">Mostrar mais (${list.length - lim})</button>`;
  return html;
}

// Voos › Planeado: tudo o que está para a frente (voos, simuladores, formação, exames, folgas…), agrupado por dia
function psvHTML(x) {
  const fi = x.fdpInfo; const t = (iso) => iso.slice(11, 16);
  const span = `${t(x.start)}–${x.end.slice(0, 10) !== x.date ? dm(x.end.slice(0, 10)) + ' ' : ''}${t(x.end)}`;
  const bad = fi && ['over', 'ext', 'ae'].includes(fi.status);
  const body = fi ? `PSV ${x.est ? '~' : ''}${hm(x.fdp)}${fi.limit != null && fi.status !== 'aug' ? ` de máx. ${hm(fi.limit)} <small>(margem ${hm(Math.max(0, fi.limit - x.fdp))}${fi.limit - x.fdp < 0 ? ' — excede ' + hm(x.fdp - fi.limit) : ''})</small>` : ''} · ${plural(x.sectors, 'sector', 'sectores')}`
    : `Serviço ${x.est ? '~' : ''}${hm(x.mins)}`;
  return `<div class="pr psv ${bad ? 'bad' : ''}" role="button" tabindex="0" data-act="dutyedit" data-id="${esc(x.key)}"><div><div class="r">${body}</div><div class="s">Sign-on–Sign-off ${span} (Lisboa)${x.early ? ' · early start' : ''}${x.late ? ' · late finish' : ''}${x.night ? ' · nocturno' : ''}</div></div><div class="t">${x.est ? '~' : ''}${hm(x.mins)}<small>duty</small></div></div>`;
}
function marginHTML(m) {
  return m < 0 ? `<b class="bad">Falta ${hm(-m)}</b>` : m < 60 ? `<b class="warn">Margem ${hm(m).padStart(5, '0')}</b>` : `Margem ${hm(m)}`;
}
function restHTML(x) {
  const r = x.rest, o = x.off; const where = x.atBase ? 'na base' : 'fora da base';
  const lines = [];
  if (x.c2cReq != null) {
    const go = x.fromMs + x.c2cReq * 60000, apGo = x.nextFlight ? x.ap : (x.atBase ? '' : x.ap);
    const parts = o ? [`repouso ${hm(o.req)} (${o.src})`, o.t1 && `transição ${hm(o.t1)} (cl. 24.ª n.º 4)`, o.round && `arredondamento ${hm(o.round)} até à hora seguinte (cl. 21.ª n.º 12)`, `${o.kind} ${hm(o.min)} (${plural(o.days, 'dia', 'dias')}, cl. 21.ª n.º 12)`, o.t2 && `transição ${hm(o.t2)} (cl. 24.ª n.º 5)`].filter(Boolean)
      : [`repouso ${hm(r.req)} (${r.src})`, `transição ${hm(x.trans.min)} (${x.trans.ref || x.trans.src})`];
    lines.push(`<div class="r">${x.nextFlight ? 'Pode sair de calços' : 'Pode apresentar-se'} a partir de ${esc(FTL.localStr(go, apGo))} · ${marginHTML(x.c2c - x.c2cReq)}</div>`);
    lines.push(`<div class="s">${x.prevFlight ? 'Calços' : 'Sign-off'} ${esc(FTL.localStr(x.fromMs, x.prevFlight ? x.ap : ''))} + ${esc(parts.join(" + "))} = ${hm(x.c2cReq)} · ${x.prevFlight && x.nextFlight ? 'calços a calços planeados' : 'intervalo planeado'} ${hm(x.c2c)}</div>`);
    if (o?.round) lines.push(`<div class="s warn">Arredondado à hora seguinte (+${hm(o.round)}): a ${esc(o.kind)} começa no início da hora seguinte ao fim do repouso e da transição, AE cl. 21.ª n.º 12.</div>`);
    if (!o) lines.push(`<div class="s">Repouso ${where} ${hm(r.gap)} (mín. ${hm(r.req)}: OM-A ${r.oma != null ? hm(r.oma) : '—'}, AE ${hm(r.ae)})${r.short ? ' · <b class="bad">falta ' + hm(r.req - r.gap) + '</b>' : ''}</div>`);
  } else if (r) {
    lines.push(`<div class="r">Repouso ${where} ${hm(r.gap)} <small>mín. ${hm(r.req)}</small> · ${marginHTML(r.gap - r.req)}</div>`);
    if (x.c2c != null) lines.push(`<div class="s">Calços a calços ${hm(x.c2c)}${x.trans?.src ? ' · ' + esc(x.trans.src) : ''}</div>`);
    lines.push(`<div class="s">OM-A ${r.oma != null ? hm(r.oma) : '—'}, AE ${hm(r.ae)}</div>`);
  } else return '';
  return `<div class="pr rest ${r?.short || x.c2cShort ? 'bad' : ''}"><div>${lines.join('')}</div><div class="t"></div></div>`;
}
function lhOffHTML(x) {
  const o = x.lhOff; const off = new Set(M.derived().acts.filter((a) => a.category === 'Folga').map((a) => a.date));
  let n = 0, d = M.addDays(o.to, 1); if (!off.has(d)) d = M.addDays(d, 1); while (off.has(d)) { n++; d = M.addDays(d, 1); }
  const bad = n < o.n;
  return `<div class="pr rest ${bad ? 'bad' : ''}"><div><div class="r">Folgas depois da rotação de longo-curso: mín. ${plural(o.n, 'dia', 'dias')} · planeadas ${n}${bad ? ' · <b class="bad">faltam ' + (o.n - n) + '</b>' : ''}</div><div class="s">AE cl. 38.ª: ${plural(o.days, 'dia', 'dias')} de rotação (a) + ${plural(o.crit, 'período crítico', 'períodos críticos')} (b) + ${o.lon} × 45° de longitude (c, ${o.lonDeg}°) = ${o.sum} ÷ 2 → ${o.n}${o.n === 2 && Math.ceil(o.sum / 2) < 2 ? ' (mínimo 2)' : ''}</div></div><div class="t"></div></div>`;
}
const CAT_ICON = { 'Simulador': '🎮', 'Formação': '📚', 'Reunião de instrutores': '👥', 'Posicionamento': '🚌', 'Assistência': '📟', 'Férias': '🌴', 'Folga': '🏠',
  'Exame médico': '🩺', 'Medicina no trabalho': '🩺', 'Licença parental': '👶', 'Falta': '—', 'Serviço de voo': '✈︎', 'Outro': '•' };
function planList(q) {
  const R = M.ref(); const { items } = M.derived();
  const rows = [];
  for (const i of items.filter((x) => !x.done && x.isFlight)) {
    rows.push({ date: i.date, sort: i.depT || '', html: `<div class="pr flight" role="button" tabindex="0" data-act="open" data-key="${esc(i.key)}"><div><div class="r">${esc(i.dep)} → ${esc(i.arr)} <small>${esc(i.flightNo || '')}</small></div><div class="s">${esc([i.reg, i.model].filter(Boolean).join(' · ')) || 'voo'}${i.holiday ? ' · ' + esc(i.holiday) : ''}</div></div><div class="t">${esc(i.depT || '')}<small>${i.sched ? '~' + hm(i.sched) : ''}</small></div></div>`,
      text: [i.dep, i.arr, i.flightNo, i.reg, i.model, i.date, dmy(i.date)].join(' ') });
  }
  for (const l of S.roster.legs.filter((x) => x.self_dhc && x.date > R)) {
    rows.push({ date: l.date, sort: l.dep_t || '', html: `<div class="pr"><div><div class="r">${esc(l.dep)} → ${esc(l.arr)} <small>${esc(l.flight || '')}</small></div><div class="s">posicionamento (DH)</div></div><div class="t">${esc(l.dep_t || '')}</div></div>`,
      text: [l.dep, l.arr, l.flight, 'DH posicionamento', l.date, dmy(l.date)].join(' ') });
  }
  for (const a of M.planned(true)) {
    if (['Serviço de voo', 'Posicionamento'].includes(a.category) && a.hasLegs) continue; // as pernas já estão na lista
    const off = ['Folga', 'Férias'].includes(a.category);
    const time = off ? '' : `${a.start.slice(11)}–${a.end.slice(0, 10) !== a.date ? dm(a.end.slice(0, 10)) + ' ' : ''}${a.end.slice(11)}`;
    rows.push({ date: a.date, sort: off ? '' : a.start.slice(11), html: `<div class="pr ${off ? 'off' : ''}"><div><div class="r">${CAT_ICON[a.category] || '•'} ${esc(a.category)}${/^(simulator|simulador)$/i.test(a.code) ? '' : ` <small>${esc(a.code)}</small>`}</div>${a.detail || time ? `<div class="s">${esc([a.detail, off ? '' : time].filter(Boolean).join(' · '))}</div>` : ''}</div><div class="t">${off ? '' : esc(a.start.slice(11))}</div></div>`,
      text: [a.category, a.code, a.detail, a.date, dmy(a.date)].join(' ') });
  }
  const list = rows.filter((r) => !q || r.text.toUpperCase().includes(q)).sort((a, b) => (a.date + a.sort).localeCompare(b.date + b.sort));
  if (!list.length) return `<p class="pad muted">${q ? 'Nada encontrado.' : 'Nada planeado nas escalas importadas.'}</p>`;
  // serviços planeados (PSV, repouso antes) por dia de início
  const DB = new Map(); for (const x of FTL.analyze().list) if (!x.done || x.date > R) { const k = x.legs[0]?.date || x.date; if (!DB.has(k)) DB.set(k, []); DB.get(k).push(x); } // fora da base, no dia local do 1.º voo
  for (const d of DB.keys()) if (!list.some((r) => r.date === d)) list.push({ date: d, sort: '', html: '', text: '' });
  list.sort((a, b) => (a.date + a.sort).localeCompare(b.date + b.sort));
  let html = '<p class="pad note">Tudo o que está na escala para a frente, com o PSV planeado de cada dia e o repouso entre serviços. Voos em hora local, actividades em hora de Lisboa, durações planeadas. O planeado não conta nas estatísticas nem na ANAC.</p>';
  let month = '';
  const days = [...new Set(list.map((r) => r.date))];
  for (const d of days) {
    const m = d.slice(0, 7);
    if (m !== month) {
      month = m; const ml = list.filter((x) => x.date.startsWith(m));
      html += `<div class="month"><span>${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}</span><span>${plural(new Set(ml.map((x) => x.date)).size, 'dia', 'dias')}</span></div>`;
    }
    const dr = list.filter((r) => r.date === d);
    const dd = (DB.get(d) || []);
    const restRow = dd.filter((x) => x.rest || x.off).map((x) => restHTML(x)).join('');
    const psvRow = dd.map((x) => psvHTML(x) + (x.lhOff ? lhOffHTML(x) : '')).join('');
    if (restRow) dr.unshift({ html: restRow }); if (psvRow) dr.push({ html: psvRow });
    html += `<div class="pday${d === M.addDays(R, 1) ? ' next' : ''}"><div class="d"><b>${d.slice(8)}</b><span>${wd(d)}</span></div><div class="prs">${dr.map((r) => r.html).join('')}</div></div>`;
  }
  return html;
}

function openFlight(key) {
  const i = M.derived().items.find((x) => x.key === key); if (!i) return;
  const e = { ...(S.edits[key] || {}) };
  const allTags = [...new Set([...S.settings.tags, ...i.tags])];
  const tri = (k, label, auto) => `<label class="check"><input type="checkbox" data-flag="${k}" ${i[k] ? 'checked' : ''}><span>${label}${auto ? ' <small>(automático: a escala mostra ' + auto + ' neste dia)</small>' : ''}</span></label>`;
  const d = (v, l) => (v || v === 0 ? `<div><b>${v}</b><span>${l}</span></div>` : '');
  const title = i.kind === 'FSTD' ? `Simulador · ${dmy(i.date)}` : `${i.dep} → ${i.arr} · ${dmy(i.date)}`;
  dlg.innerHTML = `<div class="dh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    ${i.kind === 'FSTD' ? `<div class="det">${d(esc(i.fstdType), 'tipo')}${d(hm(i.fstd), 'duração')}${d(wd(i.date), 'dia')}</div>`
    : `<div class="det">${d(i.depT && i.depT + (i.kind === 'ESC' ? ' LT' : 'Z'), 'partida')}${d(i.arrT && i.arrT + (i.kind === 'ESC' ? ' LT' : 'Z'), 'chegada')}${d(i.total ? hm(i.total) : '—', 'tempo total')}
      ${d(esc(i.reg), 'matrícula')}${d(esc(i.model), 'modelo')}${d(esc(i.flightNo), 'n.º voo')}
      ${i.kind === 'FLT' ? d(hm(i.night) || '0:00', 'noite') + d(hm(i.ifr), 'IFR') + (M.isCaptain() || i.pic ? d(hm(i.pic), 'PIC') : '') + d(`${i.toD + i.toN} / ${i.ldgD + i.ldgN}`, 'desc. / aterr.') + (i.instr ? d(hm(i.instr), 'instrutor') : '') + (i.cop ? d(hm(i.cop), 'co-piloto') : '') : ''}</div>`}
    ${i.holiday ? `<p class="note">🎉 Feriado: ${esc(i.holiday)}</p>` : ''}
    ${i.pilots?.length ? `<p class="small"><b>Pilotos:</b> ${esc(i.pilots.join(', '))}${i.chiefs?.length ? `<br><b>Chefe de cabine:</b> ${esc(i.chiefs.join(', '))}` : ''}${i.duty ? `<br><span class="muted">Serviço ${esc(i.duty)}</span>` : ''}</p>` : ''}
    ${i.obs ? `<p class="small muted">${esc(i.obs)}</p>` : ''}
    ${i.kind === 'FLT' && !i.manual && !i.pic ? `<label class="f">Nome do comandante (PIC) <small>para a caderneta ANAC</small><input id="picn" maxlength="60" value="${esc(i.edit.pic_name || i.raw.pic_name || '')}" placeholder="${esc(i.pilots?.length ? 'ex.: ' + i.pilots[0] : 'Obrigatório nos voos como copiloto')}"></label>` : ''}
    <label class="f">Observações<textarea id="rm" placeholder="Notas sobre este voo">${esc(i.remarks)}</textarea></label>
    <label class="f">Tags</label><div class="tagpick" id="tp">${allTags.map((t) => `<button type="button" class="${i.tags.includes(t) ? 'on' : ''}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}<button type="button" data-act="newtag">+ nova</button></div>
    <div style="margin-top:12px">${tri('folga', 'Feito em dia de folga', i.off === 'Folga' && 'folga')}${tri('ferias', 'Feito em férias', i.off === 'Férias' && 'férias')}${tri('pedido', 'A pedido das escalas')}</div>
    ${i.kind === 'ESC' ? '<p class="note">Este voo vem só da escala (horas locais planeadas). Não entra na caderneta ANAC; quando importar a Caderneta do PortalDOV deste período, é substituído.</p>' : ''}
    ${i.manual ? '<div class="btns"><button class="btn" data-act="editmanual">Editar dados do voo</button><button class="btn danger" data-act="delmanual">Apagar voo</button></div>' : ''}
  </div><div class="df"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="saveflight">Guardar</button></div>`;
  dlg.dataset.key = key;
  dlg.showModal();
  $('#tp', dlg).addEventListener('click', (ev) => { const b = ev.target.closest('[data-tag]'); if (b) b.classList.toggle('on'); });
  dlg._save = async () => {
    const tags = [...dlg.querySelectorAll('[data-tag].on')].map((b) => b.dataset.tag);
    const n = { ...e, remarks: $('#rm', dlg).value.trim(), tags, t: M.stamp() };
    const pn = $('#picn', dlg); if (pn) { const v = pn.value.trim(); if (v && v !== (i.raw.pic_name || '')) n.pic_name = v; else delete n.pic_name; }
    for (const k of ['folga', 'ferias', 'pedido']) {
      const v = dlg.querySelector(`[data-flag="${k}"]`).checked;
      if (v !== i[k] || k in e) n[k] = v;
    }
    S.edits[key] = n; await M.save('edits'); dlg.close(); render(); toast('Guardado');
  };
}

function manualForm(rec) {
  const r = rec || { kind: 'FLT', date: M.todayISO(), dep: '', arr: '', dep_t: '', arr_t: '', type_code: '', reg: '', total: 0, night: 0, ifr: 0, pic: 0, cop: 0, dual: 0, instr: 0, mp: 0, se: 0, me: 0, ldg_d: 1, ldg_n: 0, to_d: 1, to_n: 0, pic_name: S.settings.name || '' };
  const op = r.se ? 'se' : r.me ? 'me' : 'mp';
  const f = (id, label, v, type = 'text', extra = '') => `<label class="f">${label}<input id="m_${id}" type="${type}" value="${esc(v)}" ${extra}></label>`;
  const t = (id, label) => f(id, label, r[id] ? hm(r[id]) : '', 'text', 'inputmode="numeric" placeholder="h:mm"');
  const recs = S.logbook.records.filter((x) => x.kind === 'FLT');
  const dl = (id, vals) => `<datalist id="${id}">${[...new Set(vals.filter(Boolean))].sort().map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`;
  dlg.innerHTML = `<div class="dh"><h2>${rec ? 'Editar voo' : 'Lançar voo manualmente'}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    <p class="note">Para voos que não estão no PortalDOV (por exemplo voos de recreio). Entram na caderneta ANAC e nas estatísticas e as importações nunca os substituem.</p>
    <label class="f">Tipo<select id="m_kind"><option value="FLT" ${r.kind === 'FLT' ? 'selected' : ''}>Voo</option><option value="FSTD" ${r.kind === 'FSTD' ? 'selected' : ''}>Sessão de simulador (FSTD)</option></select></label>
    ${f('date', 'Data', r.date, 'date')}
    <div id="m_flt" ${r.kind === 'FSTD' ? 'hidden' : ''}><div class="grid2">${f('dep', 'De (IATA ou ICAO)', r.dep, 'text', 'maxlength="4" autocapitalize="characters"')}${f('arr', 'Para (IATA ou ICAO)', r.arr, 'text', 'maxlength="4" autocapitalize="characters"')}
    ${f('dep_t', 'Descolagem/partida (UTC)', r.dep_t, 'time')}${f('arr_t', 'Aterragem/chegada (UTC)', r.arr_t, 'time')}
    ${f('type_code', 'Modelo (ex.: C152, PA28, A320)', r.type_code, 'text', 'list="dl_type" autocapitalize="characters"')}${f('reg', 'Matrícula', r.reg, 'text', 'list="dl_reg" autocapitalize="characters"')}</div>
    ${dl('dl_type', recs.map((x) => x.type_code))}${dl('dl_reg', recs.map((x) => x.reg))}
    <label class="f">Operação<select id="m_op"><option value="mp" ${op === 'mp' ? 'selected' : ''}>Multipiloto</option><option value="se" ${op === 'se' ? 'selected' : ''}>Monopiloto, monomotor (SE)</option><option value="me" ${op === 'me' ? 'selected' : ''}>Monopiloto, multimotor (ME)</option></select></label>
    <div class="grid2">${t('total', 'Tempo total (vazio = pelas horas)')}${t('night', 'Noite')}${t('ifr', 'IFR')}${t('pic', 'PIC (comandante)')}${t('cop', 'Copiloto')}${t('dual', 'Duplo comando')}${t('instr', 'Instrutor')}</div>
    <div class="grid2">${f('to_d', 'Descolagens dia', r.to_d, 'number', 'min="0"')}${f('to_n', 'Descolagens noite', r.to_n, 'number', 'min="0"')}${f('ldg_d', 'Aterragens dia', r.ldg_d, 'number', 'min="0"')}${f('ldg_n', 'Aterragens noite', r.ldg_n, 'number', 'min="0"')}</div>
    ${f('pic_name', 'Nome do comandante', r.pic_name)}</div>
    <div id="m_sim" ${r.kind === 'FSTD' ? '' : 'hidden'}><div class="grid2">${f('fstd_type', 'Tipo FSTD', r.fstd_type || 'Simulador')}${t('fstd', 'Duração')}</div></div>
    ${f('dov_obs', 'Observações e averbamentos (vai para a ANAC)', r.dov_obs || '')}
    <p class="note">PIC vazio num voo monopiloto = igual ao tempo total. As tags, notas pessoais e ✓ (folga, férias…) juntam-se depois de guardar.</p></div>
    <div class="df"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="savemanual">Guardar</button></div>`;
  dlg.showModal();
  $('#m_kind', dlg).onchange = (e) => { $('#m_flt', dlg).hidden = e.target.value === 'FSTD'; $('#m_sim', dlg).hidden = e.target.value !== 'FSTD'; };
  dlg._saveManual = async () => {
    const g = (id) => $('#m_' + id, dlg).value.trim();
    const mm = (id) => { const v = g(id); if (!v) return 0; const m = v.match(/^(\d+)(?::([0-5]\d))?$/); return m ? +m[1] * 60 + +(m[2] || 0) : NaN; };
    const kind = g('kind'); const date = g('date');
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) return toast('Data inválida');
    let n;
    if (kind === 'FSTD') n = { kind, date, fstd_type: g('fstd_type'), fstd: mm('fstd'), dov_obs: g('dov_obs'), src: 'manual' };
    else {
      const dep_t = g('dep_t'), arr_t = g('arr_t');
      const tm = (x) => +x.slice(0, 2) * 60 + +x.slice(3, 5);
      const total = mm('total') || (dep_t && arr_t ? (tm(arr_t) - tm(dep_t) + 1440) % 1440 : 0);
      const o = g('op'); const single = o !== 'mp';
      n = { kind, date, dep: apt(g('dep')), arr: apt(g('arr')), dep_t, arr_t, type_code: g('type_code').toUpperCase(), reg: g('reg').toUpperCase(),
        total, night: mm('night'), ifr: mm('ifr'), pic: mm('pic') || (single && !mm('dual') ? total : 0), cop: mm('cop'), dual: mm('dual'), instr: mm('instr'),
        se: o === 'se' ? total : 0, me: o === 'me' ? total : 0, mp: o === 'mp' ? total : 0,
        to_d: +g('to_d') || 0, to_n: +g('to_n') || 0, ldg_d: +g('ldg_d') || 0, ldg_n: +g('ldg_n') || 0, pic_name: g('pic_name'), dov_obs: g('dov_obs'), src: 'manual' };
      if (!n.dep || !n.arr || !dep_t || !arr_t) return toast('Preencha origem, destino e horas');
      if (!total) return toast('Falta o tempo total');
      if (n.dep.length < 3 || n.arr.length < 3) return toast('Origem e destino: código IATA (3) ou ICAO (4)');
      if (Object.values(n).some((v) => Number.isNaN(v))) return toast('Tempos no formato h:mm (minutos de 00 a 59)');
      if (['night', 'ifr', 'pic', 'cop', 'dual', 'instr'].some((k) => n[k] > n.total)) return toast('Noite, IFR e funções não podem passar o tempo total');
      if (n.pic + n.cop + n.dual > n.total) return toast('PIC + copiloto + duplo comando passam o tempo total');
      if (['to_d', 'to_n', 'ldg_d', 'ldg_n'].some((k) => !/^\d*$/.test(g(k)) || n[k] < 0 || n[k] > 99)) return toast('Descolagens e aterragens: números inteiros de 0 a 99');
    }
    if (Object.values(n).some((v) => Number.isNaN(v))) return toast('Tempos no formato h:mm (minutos de 00 a 59)');
    const nk = recordKey(n);
    if (S.logbook.records.some((x) => x !== rec && recordKey(x) === nk)) return toast('Já existe um voo igual (mesma data, origem, hora e destino)');
    if (rec) {
      const ok = recordKey(rec);
      if (ok !== nk && S.edits[ok]) { S.edits[nk] = { ...S.edits[ok], t: Date.now() }; delete S.edits[ok]; await M.save('edits'); }
      S.logbook.records = S.logbook.records.filter((x) => x !== rec);
    }
    S.logbook.records.push(n);
    await M.save('logbook'); dlg.close(); render(); toast('Voo guardado');
    if (!rec) setTimeout(() => openFlight(nk), 200); // juntar tags e notas
  };
}

// ------------------------------------------------------------------ MAPA
async function viewMapa() {
  if (!M.hasData()) return `<section class="card empty"><h2>Mapa de rotas</h2><p>O mapa aparece aqui depois de importar os seus voos (ou experimente com os dados de demonstração).</p><div class="btns" style="justify-content:center"><button class="btn primary" data-act="import">Importar ficheiros</button><button class="btn" data-act="demo">Demonstração</button></div></section>`;
  await loadGeo();
  const p = period(); const st = M.flightStats(p);
  const routes = [...st.routes.values()].sort((a, b) => b.n - a.n);
  const countries = new Set([...st.ops.keys()].map((c) => airport(c)?.k).filter(Boolean));
  const maxR = Math.max(1, ...routes.map((r) => r.n));
  setTimeout(() => { const w = $('#mapwrap'); if (w) drawMap(w, routes, st.ops); });
  return `${periodChips()}<div class="kpis" style="margin:0 12px 12px">${kpi(st.flights, 'voos')}${kpi(st.ops.size, 'aeroportos')}${kpi(routes.length, 'rotas')}${kpi(countries.size, 'países')}</div>
  <div class="mapwrap" id="mapwrap"></div><div class="legend"><i></i>caderneta <i class="e"></i>só escala</div>
  ${card('Rotas mais voadas', routes.length ? expandable('routes', routes.map((r, i) => `<li class="row"><span class="n">${i + 1}</span><span><b>${esc(r.a)} ⇄ ${esc(r.b)}</b> <small>última ${dmy(r.last)} · ${hm(r.mins)}</small><div class="bar" style="width:${(100 * r.n / maxR).toFixed(0)}%"></div></span><span class="v">${r.n}</span></li>`), 10) : '<p class="muted">—</p>')}
  ${card('Países', `<p>${[...countries].sort().map(esc).join(' · ') || '—'}</p>`)}`;
}

// ------------------------------------------------------------------ ESCALA
const ESC_TABS = [['ferias', 'Férias'], ['desc', 'Descanso'], ['folgas', 'Folgas'], ['assist', 'Assistências'], ['duty', 'Duty'], ['ftl', 'Limites'], ['sim', 'Simulador'], ['med', 'Médicos'], ['form', 'Formação'], ['plan', 'Planeado'], ['fer', 'Feriados'], ['calc', 'Calculadora']];
function viewEscala() {
  if (!M.hasData()) return emptyState();
  const tabs = `<div class="seg" style="padding-top:8px">${ESC_TABS.map(([k, l]) => `<button class="chip ${UI.esc === k ? 'on' : ''}" data-act="esc" data-id="${k}">${l}</button>`).join('')}</div>`;
  const noRoster = !S.roster.acts.length ? '<div class="banner"><span>Ainda não importou nenhuma escala (iCal ou XLS do PortalDOV).</span><button class="btn" data-act="import">Importar</button></div>' : '';
  const f = { desc: escDescanso, calc: escCalc, ferias: escFerias, folgas: escFolgas, ftl: escFtl, assist: escAssist, sim: escSim, med: escMed, form: escForm, duty: escDuty, plan: escPlan, fer: escFer }[UI.esc] || escFerias;
  return banner() + tabs + noRoster + f();
}
function yearSel(cur) {
  const ys = [...new Set(M.derived().acts.map((a) => a.date.slice(0, 4)).concat([M.ref().slice(0, 4)]))].sort().reverse();
  return `<select data-act="year" class="chip" aria-label="Ano">${ys.map((y) => `<option ${y === cur ? 'selected' : ''}>${y}</option>`).join('')}</select>`;
}
function escFerias() {
  const L = M.leave(UI.year);
  return card(`Férias ${L.year}`, `<div class="kpis">${kpi(L.total, 'direito (dias)')}${kpi(L.done, 'gozados')}${kpi(L.planned, 'planeados')}${kpi(`<em class="${L.remaining < 0 ? 'bad' : ''}">${L.remaining}</em>`, 'por marcar')}</div>
    ${L.byCode.length ? `<table class="t" style="margin-top:10px"><tr><th>Código</th><th>Gozados</th><th>Planeados</th></tr>${L.byCode.map((c) => `<tr><td>${esc(c.code)}</td><td>${c.done}</td><td>${c.planned}</td></tr>`).join('')}</table>` : ''}
    <p class="note">Último dia de férias: ${L.last ? dmy(L.last) : '—'}. Direito anual editável em Mais › Definições (por defeito 42 dias).</p>`, yearSel(L.year))
    + (() => { const T = FTL.leaveAE(L.year); return card(`Férias pelo Acordo de Empresa ${L.year}`, `<table class="t"><tr><th>Tipo</th><th>Gozados</th><th>Planeados</th><th>Direito</th></tr>${T.types.map((t) => `<tr><td>${esc(t.type)}</td><td>${t.done}</td><td>${t.planned}</td><td class="small">${T.ent[t.type] || ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">—</td></tr>'}</table>
      ${T.pref ? `<p class="small">Preferenciais no triénio ${T.triennium}: ${T.pref} de 21 dias.</p>` : ''}
      ${['Preferenciais', 'Escolares'].map((t) => { const x = T.last[t]; const f = (b) => `${dmy(b.from)}${b.to !== b.from ? ' – ' + dmy(b.to) : ''}`;
        return `<p class="small"><b>Últimas ${t.toLowerCase()} (${t === 'Preferenciais' ? 'PLIC' : 'SLIC'}):</b> ${x.done ? f(x.done) : 'nenhuma nas escalas importadas'}${x.next ? ` · <b>planeadas:</b> ${f(x.next)}` : ''}</p>`; }).join('')}
      <h3>Regras dos períodos</h3>${T.rules.map((r) => `<div class="status ${r.ok ? '' : 'no'}"><i></i><span>${esc(r.msg)}</span></div>`).join('')}
      <h3>Períodos e pontuação</h3><ul class="list">${T.periods.map((p) => `<li class="row"><span></span><span><b>${dmy(p.from)}${p.to !== p.from ? ' – ' + dmy(p.to) : ''}</b> <small>${esc(p.types.join(', '))}${p.planned ? ' · planeado' : ''}${p.variable ? ' · variáveis não pontuam' : ''}</small><br><small>${p.quinz.map((q) => `${q.days} d na ${q.label} (${q.pts > 0 ? '+' : ''}${q.pts})`).join(' · ')}</small></span><span class="v">${plural(p.days, 'dia', 'dias')}</span></li>`).join('') || '<li class="muted small">—</li>'}</ul>
      <p class="note">AE cl. 45.ª–47.ª: 42 dias no ano civil, em até 4 períodos (o maior com pelo menos 14 dias, o menor com pelo menos 7). Pontos por quinzena: +4 julho, agosto, 1.ª de setembro e 2.ª de dezembro; +2 maio, junho, 2.ª de abril e 2.ª de setembro; −2 novembro, março, 1.ª de abril e 2.ª de fevereiro; −4 janeiro, outubro, 1.ª de fevereiro e 1.ª de dezembro. O tipo de cada código (ex.: SLIC = escolares, RLIC = remanescentes) muda-se em Definições.</p>`); })()
    + card('Histórico', L.blocks.length ? expandable('lv', L.blocks.map((b) => `<li class="row"><span></span><span><b>${dmy(b.from)}${b.to !== b.from ? ' – ' + dmy(b.to) : ''}</b> <small>${esc(b.code)}${b.planned ? ' · planeado' : ''}</small></span><span class="v">${plural(b.days, 'dia', 'dias')}</span></li>`), 12) : '<p class="muted">Sem férias nas escalas importadas.</p>')
    + (() => { const ab = M.absences(UI.year); return ab.some((x) => x.all || x.planned) ? card(`Licença parental e faltas ${L.year}`, `<table class="t"><tr><th></th><th>Este ano</th><th>Planeado</th><th>Sempre</th><th>Último</th></tr>${ab.map((x) => `<tr><td>${x.cat}</td><td>${x.year}</td><td>${x.planned}</td><td>${x.all}</td><td>${x.last ? dm(x.last) : '—'}</td></tr>`).join('')}</table><p class="note">Licença parental = SLEV; falta = FALF (dias na escala).</p>`) : ''; })()
        + (L.years.length ? card('Por ano', `<table class="t"><tr><th>Ano</th><th>Gozados</th><th>Planeados</th></tr>${L.years.map((y) => `<tr><td>${y.year}</td><td>${y.done}</td><td>${y.planned}</td></tr>`).join('')}</table>`) : '');
}
function dutyRow(x) {
  const t = (iso) => iso.slice(11, 16);
  const fi = x.fdpInfo; const st = fi?.status;
  const fdp = fi ? `<br><small class="${['over', 'ext', 'ae'].includes(st) ? 'bad' : 'muted'}">FDP ${hm(x.fdp)}${fi.limit != null && st !== 'aug' ? ` / máx. ${hm(fi.limit)}` : ''} · ${plural(x.sectors, 'sector', 'sectores')}${st !== 'ok' ? ' · ' + FTL.STATUS_TEXT[st] : ''}</small>` : '';
  const rest = (x.rest ? `<br><small class="${x.rest.short ? 'bad' : 'muted'}">Repouso antes ${hm(x.rest.gap)} (mín. ${hm(x.rest.req)})</small>` : '') + (x.c2cShort ? `<br><small class="bad">Calços a calços ${hm(x.c2c)} (mín. ${hm(x.c2cReq)})</small>` : '');
  const fl = [x.early && 'early start', x.late && 'late finish', x.night && 'nocturno', x.lnd && 'LND'].filter(Boolean);
  const other = x.flags.filter((f) => !['fdp', 'rest'].includes(f)).map((f) => FTL.FLAG_TEXT[f]);
  return `<li class="row tap" role="button" tabindex="0" data-act="dutyedit" data-id="${esc(x.key)}"><span class="n">${wd(x.date)}</span><span><b>${dm(x.date)}</b> ${esc(x.code)} <small>${esc(x.category)} · ${t(x.start)}–${x.end.slice(0, 10) !== x.date ? dm(x.end.slice(0, 10)) + ' ' : ''}${t(x.end)}${x.actual ? ' · <b class="ok">horas reais</b>' : x.est ? ' · estimado' : x.done ? ' · escala' : ' · planeado'}${fl.length ? ' · ' + fl.join(', ') : ''}</small>${fdp}${rest}${other.length ? `<br><small class="bad">${other.join(' · ')}</small>` : ''}</span><span class="v">${x.est ? '~' : ''}${hm(x.mins)}</span></li>`;
}
function escDuty() {
  const ms = M.dutyMonths();
  if (!ms.length) return card('Duty', '<p class="muted">Importe a escala em iCal para calcular as horas de serviço.</p>');
  const mon = (ym) => new Date(ym + '-15T12:00:00Z').toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });
  const A2 = new Map(FTL.analyze().list.map((x) => [x.key, x]));
  const R = M.ref().slice(0, 7);
  return pendingCard() + card('Duty por mês', `<table class="t"><tr><th>Mês</th><th>Serviços</th><th>Duty</th><th>Maior</th></tr>${ms.map((m) => `<tr><td>${mon(m.ym)}${m.planned === m.n ? ' <small class="muted">planeado</small>' : m.planned ? ' <small class="muted">em parte planeado</small>' : ''}</td><td>${m.n}</td><td>${m.est ? '~' : ''}${hm(m.mins)}</td><td>${hm(m.max)}</td></tr>`).join('')}</table>
    <p class="note">Horas de Lisboa, do Sign-on ao Sign-off. ~ = inclui dias de estadia estimados. Serviços a menos de 3 h um do outro (6 h se um deles for um posicionamento) contam como um só. Toque num serviço para pôr as horas reais.</p>`)
    + ms.map((m) => `<details class="card" ${m.ym === R ? 'open' : ''}><summary><b>${mon(m.ym)}</b> <span class="muted small">${m.n} serviços · ${m.est ? '~' : ''}${hm(m.mins)}</span></summary>
      <ul class="list">${m.list.map((x) => dutyRow(A2.get(x.key) || { ...x, flags: [] })).join('')}</ul></details>`).join('') + `<div class="pad">${disclaimer()}</div>`;
}
function escFtl() {
  const y = UI.year || M.ref().slice(0, 4);
  const L = FTL.limits(); const iss = FTL.issues(y); const rc = FTL.recovery(); const ds = FTL.disruptive(y);
  const h = (ms) => (ms ? M.lisLocal(ms).replace('T', ' ').replace(/^(\d{4})-(\d\d)-(\d\d)/, '$3/$2') : '—');
  const lst = (arr, id, n = 8) => (arr.length ? expandable(id, arr.map(dutyRow), n) : '<p class="muted small">Nenhum.</p>');
  const recIss = rc.issues.filter((i) => M.lisLocal(i.from).startsWith(y));
  const mon = rc.months.filter((m) => m.ym.startsWith(y));
  return pendingCard() + card(`Limites acumulados <span class="muted small">a ${dmy(M.ref())}</span>`, `<h3>FTL (OM-A cap. 7)</h3>${limTable(L.oma)}<h3>Acordo de Empresa (RUPT cl. 30.ª e 31.ª)</h3>${limTable(L.ae)}
      <p class="note">OM-A: duty 55 h/7 dias (tripulação técnica), 110 h/14 dias, 190 h/28 dias; block 95 h/28 dias, 900 h/52 semanas, 1000 h/12 meses. AE: voo + simulador 90 h/28 dias, 270 h/trimestre civil, 850 h/52 semanas; trabalho 48 h/7 dias, 180 h/28 dias, 480 h/trimestre, 1800 h/52 semanas. Assistências: ${S.settings.standbyWhere === 'tap' ? 'nas instalações/aeroporto (OM-A 100%, AE 50%)' : 'em casa (25%)'} — mude em Definições.</p>`, yearSel(y))
    + card('Recuperação semanal (OM-A)', `<div class="kv"><span>Última (36 h, 2 noites)</span><span>${rc.last ? `${h(rc.last.s)} → ${h(rc.last.e)} <small>(${Math.round(rc.last.h)} h)</small>` : '—'}</span>
      <span>Próxima até</span><span class="${rc.deadline && rc.deadline < Date.now() && rc.sinceFree < 36 ? 'bad' : ''}">${rc.deadline ? h(rc.deadline) : '—'}</span><span>Falhas em ${y}</span><span class="${recIss.length ? 'bad' : 'ok'}">${recIss.length}</span>
      <span>Meses com 2 períodos de 2 dias locais</span><span>${mon.length ? `${mon.filter((m) => m.n >= 2).length} de ${mon.length}` : '—'}</span></div>
      ${recIss.length ? `<ul class="list">${recIss.map((i) => `<li class="row"><span></span><span>${i.kind === 'gap' ? `<b>${Math.round(i.h)} h</b> sem recuperação <small>${h(i.from)} → ${h(i.to)} (máx. 168 h)</small>` : `<b>${Math.round(i.h)} h</b> de recuperação <small>${h(i.from)} → ${h(i.to)}; eram precisas 60 h (${i.dis} serviços disruptivos antes)</small>`}</span><span></span></li>`).join('')}</ul>` : ''}
      ${mon.some((m) => m.n < 2) ? `<p class="small">Meses com menos de 2: ${mon.filter((m) => m.n < 2).map((m) => m.ym.slice(5) + '/' + m.ym.slice(2, 4)).join(', ')}</p>` : ''}
      <p class="note">Mínimo de 36 h com 2 noites locais (8 h entre as 22h e as 8h), no máximo 168 h entre recuperações; 60 h depois de 4 ou mais serviços nocturnos, early start ou late finish. Duas vezes por mês com 2 dias locais. Folgas, férias e dias sem nada contam como livres; assistências não.</p>`)
    + card(`Serviços disruptivos e nocturnos ${y}`, `<div class="kpis">${kpi(ds.early.length, 'early start <small>(05:00–05:59)</small>')}${kpi(ds.late.length, 'late finish <small>(23:00–01:59)</small>')}${kpi(ds.night.length, 'nocturnos <small>(23:00–06:29)</small>')}${kpi(ds.lnd.length, 'LND <small>(&gt;10 h, 02–05h)</small>')}</div>
      <h3>Acima dos limites do AE (cl. 22.ª)</h3>${lst(ds.nightIssues, 'ftlN', 5)}<p class="note">Hora de Lisboa. AE: no máximo 2 períodos nocturnos seguidos (só um no período crítico 02:00–05:59) e 3 em 7 dias.</p>`)
    + card(`FDP acima do máximo ${y} <span class="muted small">${iss.fdp.length}</span>`, `${lst(iss.fdp, 'ftlF')}<p class="note">FDP = apresentação até aos calços do último sector a operar. Máximo = o mais restritivo entre o OM-A (tabela 7.1C; 7.1D se a aclimatização for desconhecida) e o AE (cl. 35.ª no médio-curso, cl. 43.ª no longo-curso). Extensões de 1 h (7.1E) este ano: ${iss.ext.length}${iss.ext3.length ? ` · <b class="bad">${iss.ext3.length} acima de 2 em 7 dias</b>` : ''}.</p>`)
    + card(`Repouso abaixo do mínimo ${y} <span class="muted small">${iss.rest.length}</span>`, `${lst(iss.rest, 'ftlR')}<p class="note">OM-A: na base o maior entre 12 h e o serviço anterior; fora 10 h (14 h com 4 h ou mais de fuso). AE cl. 34.ª: 12 h na base antes de voo, 9 h antes de solo, 11 h fora; +2 h se o serviço anterior tocou 02:00–05:59; longo-curso com os factores da cl. 41.ª. Conta sempre o maior.</p>`)
    + `<div class="pad">${disclaimer()}<p class="note">As horas são as da escala (planeadas) enquanto não actualizar as horas reais no fim de cada serviço (Escala › Duty, ou o aviso no Resumo).</p></div>`;
}
function escFolgas() {
  const y = UI.year || M.ref().slice(0, 4); const F = FTL.folgas(y); const W = FTL.workOnOff(y);
  const mon = (ym) => new Date(ym + '-15T12:00:00Z').toLocaleDateString('pt-PT', { month: 'short' });
  const ws = F.weeksSince;
  return card(`Folgas ${y}`, `<div class="kpis">${kpi(`${F.year_n}<small>/${F.minYearAE}</small>`, 'folgas / mín. AE')}${kpi(`<em class="${F.w12 < 24 ? 'bad' : ''}">${F.w12}</em><small>/24</small>`, 'dias livres em 12 semanas')}${kpi(F.overGaps.length, `intervalos &gt; ${F.maxGap} dias`)}${kpi(ws == null ? '—' : `<em class="${ws > 6 ? 'bad' : ''}">${ws.toFixed(1)}</em>`, 'semanas sem sáb.+dom.')}</div>
      <table class="t" style="margin-top:10px"><tr><th>Mês</th><th>Folgas</th><th>Mín. AE</th><th>Férias</th><th>OM-A ≥7</th></tr>${F.months.map((m) => `<tr><td>${mon(m.ym)}${m.partial ? ' <small class="muted">até hoje</small>' : ''}</td><td class="${!m.partial && !m.okAE ? 'bad' : ''}">${m.n}</td><td>${m.minAE}</td><td>${m.lv || ''}</td><td class="${!m.partial && !m.okOMA ? 'bad' : ''}">${m.free}</td></tr>`).join('')}</table>
      ${F.months.some((m) => !m.partial && m.need72) ? `<p class="small bad">Meses com 10 folgas ou menos sem 2 períodos de 72 h nem um de 96 h: ${F.months.filter((m) => !m.partial && m.need72).map((m) => mon(m.ym)).join(', ')}.</p>` : ''}
      <p class="note">AE cl. 21.ª: 111 folgas por ano e 10 por mês (menos 2 por cada 7 dias de férias ou ausência), no máximo ${F.maxGap} dias entre períodos de folga${S.settings.folgaAlt ? ' (regime alternativo)' : ''}, sábado e domingo seguidos de 6 em 6 semanas (férias e faltas suspendem a contagem). OM-A: 7 dias livres por mês (aqui folgas + férias), 24 em 12 semanas, 96 por ano.</p>`, yearSel(y))
    + card('Fins-de-semana e intervalos', `<div class="kv"><span>Último sábado + domingo</span><span>${F.lastWeekend ? dmy(M.addDays(F.lastWeekend, -1)) + ' – ' + dmy(F.lastWeekend) : '—'}</span><span>Fins-de-semana em ${y}</span><span>${F.weekends.length}</span>
      ${F.birthday ? `<span>Aniversário (${dm(F.birthday.date)})</span><span class="${F.birthday.folga ? 'ok' : ''}">${F.birthday.folga ? 'de folga' : esc(F.birthday.what || '—')}</span>` : ''}</div>
      ${F.overGaps.length ? `<h3>Mais de ${F.maxGap} dias entre folgas</h3><ul class="list">${F.overGaps.filter((g) => g.from.startsWith(y) || g.to.startsWith(y)).map((g) => `<li class="row"><span></span><span>${dmy(g.from)} – ${dmy(g.to)}${g.empty ? ` <small>${plural(g.empty, 'dia', 'dias')} sem nada na escala</small>` : ''}</span><span class="v bad">${g.days}</span></li>`).join('')}</ul><p class="note">Excepções do AE: rotações de 5 ou mais dias sem passar pela base, nomeações a partir de assistência e irregularidades.</p>` : ''}
      ${F.birthday ? '' : '<p class="note">Ponha o dia de aniversário em Definições para ver a folga de aniversário (cl. 21.ª n.º 11).</p>'}`)
    + card(`Trabalho em folga ou férias ${y}`, `<div class="kpis">${kpi(`${W.folgaDays}<small>/8</small>`, 'dias de folga pagos')}${kpi(`<em class="${W.feriasDays > 4 ? 'bad' : ''}">${W.feriasDays}</em><small>/4</small>`, 'dias de férias cedidos')}${kpi(W.invites.length, 'convites aceites')}</div>
      <table class="t" style="margin-top:10px"><tr><th>Trimestre</th>${W.quarters.map((q) => `<th>${q.q}.º</th>`).join('')}</tr><tr><td>Convites (máx. 2)</td>${W.quarters.map((q) => `<td class="${q.n > 2 ? 'bad' : ''}">${q.n}</td>`).join('')}</tr></table>
      ${W.list.length ? `<ul class="list">${W.list.map((d) => `<li class="row"><span class="n">${wd(d.date)}</span><span>${dmy(d.date)} <small>${[d.folga && 'folga', d.ferias && 'férias', d.pedido && 'a pedido'].filter(Boolean).join(' · ')}</small></span><span></span></li>`).join('')}</ul>` : ''}
      <p class="note">RRRGS cl. 13.ª-B: no máximo 2 convites aceites por trimestre, 8 dias de folga pagos por ano e 4 dias de férias cedidos por ano. Conta pelos ✓ “Em folga”, “Em férias” e “A pedido” de cada voo (todos os dias do serviço).</p>`);
}
function escAssist() {
  const s = M.standbys(UI.year);
  return card(`Assistências ${s.year}`, `<div class="kpis">${kpi(`${s.done}<small>/${s.limit}</small>`, 'feitas / limite')}${kpi(s.remaining, 'restantes')}${kpi(s.activated, 'activadas')}${kpi(s.pct == null ? '—' : Math.round(s.pct * 100) + '%', 'activadas (%)')}</div>
    ${(() => { const sm = FTL.standbyMonths(s.year); return sm.months.length ? `<table class="t" style="margin-top:10px"><tr><th>Mês</th>${sm.months.map((m) => `<th>${m.ym.slice(5)}</th>`).join('')}</tr><tr><td>Assistências (máx. ${sm.limit})</td>${sm.months.map((m) => `<td class="${m.over ? 'bad' : ''}">${m.n}</td>`).join('')}</tr></table>` : ''; })()}
    <p class="note">Activada = houve um serviço no mesmo dia. Desde sempre: ${s.allAct} de ${s.allDone} activadas.${s.planned ? ` ${s.planned} planeada(s) ainda este ano.` : ''} AE cl. 19.ª: no máximo 24 por ano civil (assistências + reservas) e 6 por mês (até 2 reservas e 2 no aeroporto). Contam para os limites a ${S.settings.standbyWhere === 'tap' ? '50% (AE) e 100% (OM-A), nas instalações' : '25%, em casa'}. Limites editáveis em Definições.</p>`, yearSel(s.year))
    + card('Lista', s.list.length ? expandable('sb', s.list.map((a) => `<li class="row"><span></span><span><b>${dmy(a.date)}</b> <small>${esc(a.code)} · ${a.start.slice(11)}–${a.end.slice(11)}${a.done ? '' : ' · planeada'}</small></span><span class="v ${a.activated ? 'ok' : 'muted'}">${a.done ? (a.activated ? 'activada' : 'não') : ''}<small>${esc(a.activated || '')}</small></span></li>`), 15) : '<p class="muted">Sem assistências.</p>');
}
function escSim() {
  const { blocks } = M.simSessions(); const p = period(); const sum = M.simSummary(p);
  const roleSel = (s) => `<select data-act="role" data-key="${esc(s.key)}" class="chip" aria-label="Função no simulador">${['', ...new Set([...M.roles(), s.role].filter(Boolean))].map((r) => `<option value="${r}" ${s.role === r ? 'selected' : ''}>${r || '— função —'}</option>`).join('')}</select>`;
  return periodChips() + card(`Simulador · ${p.label}`, `<table class="t"><tr><th>Função</th><th>Sessões</th><th>Horas</th></tr>${sum.map((s) => `<tr><td>${s.role}</td><td>${s.n}</td><td>${hm(s.mins)}</td></tr>`).join('')}</table>
    <p class="note">A escala não diz a sua função: escolha em cada sessão (${M.roles().join(', ')}). As funções disponíveis dependem da qualificação (TRI/TRE) em Definições; regras automáticas também lá.</p>`)
    + (blocks.length ? blocks.map((b, bi) => card(`${dmy(b.from)}${b.to !== b.from ? ' – ' + dmy(b.to) : ''}${b.done ? '' : ' <span class="badge">planeado</span>'}`,
      `<label class="f">Nome do bloco / curso<input data-act="blockname" data-id="${b.from}" value="${esc(b.name)}" placeholder="ex.: Type Rating OPT"></label>
      <p class="small muted">${plural(b.sess.length, 'sessão', 'sessões')} · ${hm(b.mins)}${b.where ? ' · ' + esc(b.where) : ''} · ${esc(b.codes.join(', '))}</p>
      <ul class="list">${b.sess.map((s) => `<li class="row"><span></span><span>${dm(s.date)} <small>${esc(s.code)} · ${hm(s.mins)}${s.auto ? ' · regra' : ''}</small></span><span>${roleSel(s)}</span></li>`).join('')}</ul>`)).join('')
      : card('Blocos de simulador', '<p class="muted">Sem sessões de simulador nas escalas.</p>'));
}
function escMed() {
  const m = M.medicals();
  return card('Exames médicos', `<div class="kv"><span>Último</span><span>${m.last ? dmy(m.last.date) : '—'}</span><span>Há</span><span>${m.last ? plural(M.daysBetween(m.last.date, M.ref()), 'dia', 'dias') : '—'}</span>
    <span>Validade (manual)</span><span class="${m.expiry && m.expiry < M.ref() ? 'bad' : ''}">${m.expiry ? dmy(m.expiry) : '—'}</span></div>
    <ul class="list" style="margin-top:8px">${m.list.map((x) => `<li class="row"><span></span><span><b>${dmy(x.date)}</b> <small>${esc(x.note || '')} · ${x.src}${x.expiry ? ' · válido até ' + dmy(x.expiry) : ''}</small></span><span>${x.src === 'manual' ? `<button class="x" data-act="delmed" data-id="${esc(x.id)}" title="Apagar">×</button>` : ''}</span></li>`).join('') || '<li class="muted small">Exames UCSO aparecem aqui quando estiverem na escala.</li>'}</ul>
    <h3>Medicina no trabalho (MDTO)</h3><div class="kv"><span>Última</span><span>${m.lastWork ? dmy(m.lastWork.date) : '—'}</span><span>Planeada</span><span>${m.work.filter((a) => !a.done).map((a) => dm(a.date)).join(', ') || '—'}</span></div>
        <h3>Juntar exame</h3><div class="grid2"><label class="f">Data<input type="date" id="md"></label><label class="f">Válido até<input type="date" id="mx"></label></div>
    <label class="f">Nota<input id="mn" placeholder="ex.: Classe 1, revalidação"></label><button class="btn block" data-act="addmed">Juntar</button>`);
}
function escForm() {
  const ps = M.periods(); const rows = M.trainingDefs().map(([l]) => l);
  const data = ps.map((p) => M.trainingHours(p));
  return card('Formação (horas feitas)', `<div class="scroll-x"><table class="t"><tr><th></th>${ps.map((p) => `<th>${p.label}</th>`).join('')}</tr>
    ${rows.map((l, k) => `<tr><td>${l}</td>${data.map((d) => `<td>${hm(d[k].mins)}</td>`).join('')}</tr>`).join('')}</table></div>
    <p class="note">Horas calculadas pelos eventos da escala (eLearning, Ground Training${M.isInstructor() ? ', RIF' : ''}). O planeado não conta.</p>`)
    + card('Últimas', `<div class="kv">${data[ps.findIndex((p) => p.id === 'all')].map((d) => `<span>${d.label}</span><span>${d.last ? dmy(d.last) : '—'}</span>`).join('')}</div>`);
}
// ------------------------------------------------------------------ plano de descanso
const RACT = {
  bed: ['Deitar', 'sleep'], wake: ['Acordar', 'sleep'], nap: ['Sesta', 'nap'], napwake: ['Acordar da sesta', 'nap'], breakfast: ['Pequeno-almoço', 'meal'], lunch: ['Almoço', 'meal'], dinner: ['Jantar', 'meal'],
  sport: ['Exercício', 'sport'], coffee: ['Último café', 'meal'], light: ['Procurar luz forte', 'light'], dark: ['Evitar luz forte', 'dark'], signon: ['Sign-on', 'duty'],
};
/** Hora no sítio onde se está (a que o telemóvel mostra lá), com o dia em palavras. */
const rTime = (ms, code) => FTL.localStr(ms, code).slice(6);
function rDay(ms, code, now) {
  const x = FTL.localStr(ms, code).slice(0, 5), at = (n) => FTL.localStr(now + n * 864e5, code).slice(0, 5);
  return x === at(0) ? 'hoje' : x === at(1) ? 'amanhã' : x;
}
const rIn = (ms, now) => (S.settings.refDate ? '' : `<span class="cd" data-at="${ms}">${REST.countdown(ms - now)}</span>`);
function restNow(r, now) {
  const all = REST.actions(r).filter((x) => x.at > now), bed = all.find((x) => x.kind === 'bed'), wake = all.find((x) => x.kind === 'wake');
  const sleeping = REST.actions(r).find((x) => ['bed', 'nap'].includes(x.kind) && x.at <= now && x.end > now);
  const inDuty = r.prev && r.prev.sMs <= now && r.prev.eMs > now;
  const big = (l, x) => (x ? `<div class="kpi"><span>${l}</span><b>${rTime(x.at, r.loc)}</b><span>${rDay(x.at, r.loc, now)}</span>${S.settings.refDate ? '' : `<span class="in">faltam ${rIn(x.at, now)}</span>`}</div>` : '');
  const tiles = [['Deitar', bed], ['Acordar', wake]].sort((x, y) => (x[1]?.at ?? Infinity) - (y[1]?.at ?? Infinity)).map(([l, x]) => big(l, x)).join('');
  // tudo até ao fim das próximas 24 h; o Sign-on entra sempre
  const list = all.filter((x) => x.at < now + 24 * 36e5 || x.kind === 'signon'); let day = '';
  const rows = list.map((x) => {
    const d = rDay(x.at, r.loc, now), h = d !== day ? `<li class="restday">${d}</li>` : ''; day = d;
    const note = x.kind === 'coffee' ? 'depois desta hora, já não' : x.kind === 'signon' ? esc(restLegs(r)) : ['light', 'dark'].includes(x.kind) ? `até às ${rTime(x.end, r.loc)}` : '';
    return `${h}<li class="ract ${RACT[x.kind][1]}"><i></i><b class="t">${rTime(x.at, r.loc)}</b><span>${RACT[x.kind][0]}${note ? `<small>${note}</small>` : ''}</span><span class="v">${rIn(x.at, now)}</span></li>`;
  }).join('');
  // a hora do telemóvel só é a do plano quando já se está lá
  const phone = -new Date(now).getTimezoneOffset(), there = FTL.offset(M.tzOfAirport(r.loc) || 'Europe/Lisbon', now);
  const where = phone === there ? 'Horas do telemóvel (hora local).' : `Horas locais de ${esc(r.loc || 'Lisboa')}: são as que o telemóvel mostra quando lá estiver.`;
  return card('Próximas acções', `${sleeping ? `<p class="small"><b>Agora: ${sleeping.kind === 'nap' ? 'sesta' : 'dormir'}</b> até às ${rTime(sleeping.end, r.loc)}</p>` : inDuty ? `<p class="small"><b>Agora: em serviço</b> até às ${rTime(r.prev.eMs, r.loc)}</p>` : ''}
    ${tiles ? `<div class="kpis restbig">${tiles}</div>` : ''}<p class="note">${where}</p><ul class="list">${rows}</ul>${restWarn(r)}`);
}
/** Atalho para o plano, no Resumo e em Voos › Planeado. */
function restLink() {
  if (!M.hasData()) return '';
  const now = REST.nowMs(), r = REST.plan(now)[0]; if (!r) return '';
  const x = REST.actions(r).find((a) => a.at > now && ['bed', 'wake'].includes(a.kind));
  return `<section class="card"><a class="restlink" href="#escala" data-act="esc" data-id="desc"><span><b>Plano de descanso</b><small>${x ? `${RACT[x.kind][0]} ${rDay(x.at, r.loc, now)} às ${rTime(x.at, r.loc)}${S.settings.refDate ? '' : ` · faltam ${rIn(x.at, now)}`}` : `Próximo Sign-on ${rDay(r.next.sMs, r.loc, now)} às ${rTime(r.next.sMs, r.loc)}`}</small></span><em>Ver ›</em></a></section>`;
}
const restLegs = (r) => r.next.legs.map((l) => l.dep).concat(r.next.legs.slice(-1).map((l) => l.arr)).join('–') || r.next.code;
const restWarn = (r) => (r.short ? '<p class="small warn">Cabem menos de 6 h de sono nas 24 h antes do Sign-on. Proteger este descanso e, se não estiver apto, reportar fadiga.</p>' : '')
  + (r.awake > 960 ? `<p class="small warn">No fim do serviço estará acordado há ${REST.countdown(r.awake * 6e4)}.</p>` : '');
function restLater(r, now) {
  const d = r.next, v = REST.visible(r, now), nm = { sleep: 'Dormir', recovery: 'Sesta à chegada', nap: 'Sesta', light: 'Procurar luz forte', dark: 'Evitar luz forte' };
  const cls = { recovery: 'nap' };
  return `<details class="restlater"><summary><b>${wd(d.date)} ${dm(d.date).slice(0, 5)} · ${esc(restLegs(r))}</b><small>Sign-on ${rTime(d.sMs, r.loc)}${d.est ? ' (estimado)' : ''} · ${hm(r.sleep24) || '0:00'} de sono nas 24 h antes</small></summary>
    ${r.mode === 'base' ? '<p class="small">Estadia curta: manter o ritmo de casa. As horas já estão na hora local.</p>' : r.mode === 'local' ? '<p class="small">Estadia de 48 h ou mais: passar para a noite local.</p>' : ''}
    <ul class="list">${v.items.map((x) => `<li class="ract ${cls[x.type] || x.type}"><i></i><b class="t">${FTL.localStr(x.s, r.loc).slice(0, 5)}</b><span>${nm[x.type]}</span><span class="v">${rTime(x.s, r.loc)}–${rTime(x.e, r.loc)}</span></li>`).join('')}</ul>${v.hidden ? '<p class="note">Nos dias livres pelo meio: horário habitual.</p>' : ''}${restWarn(r)}</details>`;
}
function escDescanso() {
  const st = S.settings, D = REST.DEFAULTS, now = REST.nowMs(); const pl = REST.plan(now);
  const f = (k, l, type) => `<label class="f">${l}<input data-set="${k}" type="${type}" ${type === 'number' ? 'min="0" max="360" inputmode="numeric"' : ''} value="${esc(st[k] || D[k])}"></label>`;
  const fold = (t, b) => `<section class="card"><details><summary><b>${t}</b></summary>${b}</details></section>`;
  return (pl.length ? restNow(pl[0], now) + (pl.length > 1 ? card('Serviços seguintes', pl.slice(1).map((r) => restLater(r, now)).join('')) : '') : card('Descanso', '<p class="muted">Sem serviços planeados nos próximos 14 dias. Importe a escala para ver o plano.</p>'))
    + fold('O meu sono', `<div class="grid2">${f('restBed', 'Hora habitual de deitar', 'time')}${f('restWake', 'Hora habitual de acordar', 'time')}
      ${f('restHomeAfter', 'Em casa: do Sign-off à cama (min)', 'number')}${f('restHomeBefore', 'Em casa: de acordar ao Sign-on (min)', 'number')}
      ${f('restAwayAfter', 'Fora: do Sign-off à cama (min)', 'number')}${f('restAwayBefore', 'Fora: de acordar ao Sign-on (min)', 'number')}</div>
      <p class="note">O plano muda com estes valores. As assistências não entram no plano.</p>`)
    + fold('Recomendações', `${REST.TIPS.map(([t, x]) => `<h3>${esc(t)}</h3><p class="small">${esc(x)}</p>`).join('')}<h3>Fontes</h3><p class="small">${REST.SOURCES.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('<br>')}</p>`)
    + '<div class="pad"><p class="note disclaimer">⚠︎ Sugestão geral, feita a partir da escala e de fontes públicas. Não é aconselhamento médico e não substitui o OM-A nem o dever de não voar com fadiga.</p></div>';
}
/** Actualiza as contagens sem redesenhar; quando uma acção passa (ou se volta à app), redesenha. */
function tickRest() {
  const L = [...view.querySelectorAll('.cd[data-at]')]; if (!L.length || document.hidden) return;
  const now = Date.now(); if (L.some((e) => +e.dataset.at <= now) && !view.contains(document.activeElement?.closest?.('input'))) return rerender();
  for (const e of L) e.textContent = REST.countdown(+e.dataset.at - now);
}
setInterval(tickRest, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && view.querySelector('.cd[data-at]')) rerender(); });
// ------------------------------------------------------------------ calculadora de PSV e repouso (AE PNT e OM-A cap. 7)
function escCalc() {
  const C = UI.calc || {}; const v = (k, d) => esc(C[k] ?? d);
  const sel = (k, opts, d) => `<select data-calc="${k}">${opts.map(([a, b]) => `<option value="${a}" ${(C[k] ?? d) === a ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  return `<div class="pad"><p class="note disclaimer"><b>Em desenvolvimento.</b> A calculadora ainda está em desenvolvimento e não dispensa a consulta dos manuais e regulamentos aplicáveis (OM-A, ROV e Acordo de Empresa).</p></div>`
    + card('PSV máximo', `<div class="grid2"><label class="f">Apresentação (hora local)<input type="time" data-calc="rep" value="${v('rep', '06:00')}"></label><label class="f">Sectores (aterragens)<input type="number" min="1" max="10" data-calc="sec" value="${v('sec', 2)}" inputmode="numeric"></label>
      <label class="f">Operação${sel('op', [['m', 'Médio-curso'], ['l', 'Longo-curso']], 'm')}</label><label class="f">Onde começa${sel('wh', [['b', 'Na base'], ['f', 'Fora da base']], 'b')}</label>
      <label class="f">Aclimatização (OM-A 7.1A)${sel('acc', [['A', 'Aclimatizado'], ['X', 'Desconhecida (7.1D)']], 'A')}</label><label class="f">Hora de Lisboa da apresentação <small>(se diferente)</small><input type="time" data-calc="lis" value="${v('lis', '')}"></label></div>
      <div id="calc1" class="calcout"></div>`)
    + card('Repouso mínimo e próximo serviço', `<div class="grid2"><label class="f">Serviço anterior${sel('pt', [['v', 'Voo'], ['s', 'Simulador'], ['t', 'Serviço de terra']], 'v')}</label><label class="f">Serviço seguinte${sel('nt', [['v', 'Voo'], ['s', 'Simulador'], ['t', 'Serviço de terra']], 'v')}</label>
<label class="f">Voo anterior${sel('lo', [['m', 'Médio-curso'], ['l', 'Longo-curso']], 'm')}</label></div>
      <div id="lhf" class="grid2" ${(C.lo || 'm') === 'l' ? '' : 'hidden'}><label class="f">Apresentação, hora local de partida<input type="time" data-calc="rl" value="${v('rl', '')}"></label><label class="f">Chegada a calços, hora local<input type="time" data-calc="al" value="${v('al', '')}"></label>
      <label class="f">Maior block ininterrupto <small>(H:MM)</small><input data-calc="bk" inputmode="numeric" placeholder="ex.: 8:40" value="${v('bk', '')}"></label><label class="f">Diferença horária partida–chegada <small>(horas)</small><input type="number" step="0.5" min="0" max="14" inputmode="decimal" data-calc="zd" value="${v('zd', '0')}"></label></div><label class="f">Sign-on do anterior (Lisboa)<input type="datetime-local" data-calc="ps" value="${v('ps', '')}"></label><label class="f">Calços do último voo, ou fim do serviço (Lisboa)<input type="datetime-local" data-calc="pe" value="${v('pe', '')}"></label>
      <div class="grid2"><label class="f">Repouso${sel('rw', [['b', 'Na base'], ['f', 'Fora da base']], 'b')}</label><label class="f">Diferença horária para a base${sel('tz', [['0', 'Menos de 4 h'], ['4', '4 h ou mais']], '0')}</label>
      <label class="f">Escala do repouso, se fora <small>(IATA)</small><input data-calc="ap" maxlength="4" autocapitalize="characters" value="${v('ap', '')}" placeholder="ex.: FNC"></label></div>
      <label class="f">Dias de folga ou férias pelo meio <small>(na base; 0 se não houver)</small><input type="number" inputmode="numeric" min="0" max="30" data-calc="fd" value="${v('fd', '0')}"></label>
      <label class="f">Próximo voo planeado: saída de calços (opcional, Lisboa)<input type="datetime-local" data-calc="nx" value="${v('nx', '')}"></label>
      <label class="check"><input type="checkbox" data-calc="ins" ${C.ins ?? M.isInstructor() ? 'checked' : ''}><span>Sou instrutor (AE cl. 34.ª c) e d))</span></label>
      <div id="calc2" class="calcout"></div>`)
    + card('Folgas depois de uma rotação de longo-curso', `<div class="grid2"><label class="f">Dias da rotação <small>(a)</small><input type="number" min="1" max="20" inputmode="numeric" data-calc="ld" value="${v('ld', '')}"></label>
      <label class="f">Períodos críticos 02h–06h <small>(b)</small><input type="number" min="0" max="20" inputmode="numeric" data-calc="lc" value="${v('lc', '')}"></label>
      <label class="f">Longitude <small>(c): graus, ou base e destino, ex.: OPO-EWR</small><input data-calc="lg" autocapitalize="characters" maxlength="40" placeholder="65 ou OPO-EWR" value="${v('lg', '')}"></label></div>
      <div id="calc3" class="calcout"></div><p class="note">AE cl. 38.ª: soma dos dias de ocupação da rotação, dos períodos críticos do ritmo circadiano tocados pelos serviços de voo (hora da base até 3 fusos; acima disso, hora da base nas primeiras 48 h e depois hora local, cl. 6.ª n.º 21) e dos conjuntos inteiros de 45° de longitude entre a base e o ponto mais afastado; a dividir por 2, arredondado para cima, no mínimo 2 dias. No Planeado a app faz esta conta sozinha no fim de cada rotação de longo-curso.</p>`)
    + `<div class="pad"><p class="note">Médio-curso: OM-A tabela 7.1C (7.1D se a aclimatização for desconhecida) e 7.1E (extensão de 1 h); AE cl. 35.ª pela hora de Lisboa, com o máximo de 6 h quando a apresentação fora da base é entre as 22h e as 6h (n.º 3). Longo-curso: AE cl. 43.ª pela hora local. Repouso: OM-A antes de um PSV, o maior entre 12 h na base (10 h fora) e o serviço anterior, 14 h fora com 4 h ou mais de diferença; AE cl. 34.ª, igual ao trabalho anterior se maior, com mínimo de 12 h na base antes de voo, 9 h antes de solo depois de voo, 12 h para instrutores de voo para simulador, 9 h entre solo e simulador e 11 h fora, +2 h se o anterior tocou 02:00–05:59 de Lisboa. O fim de um voo é a chegada a calços + 30 min. Calços a calços (AE cl. 24.ª): repouso mínimo + tempo de transição (na base 4 h entre voos e 2 h entre voo e solo; fora, o da tabela do ROV, que se importa em PDF e se edita em Definições). Depois de um voo de longo-curso, o AE soma ao mínimo (12 h na base, 11 h fora, ou o serviço anterior se maior) os factores da cl. 41.ª: +3 h se o serviço de voo passa 10:15, +3 h com apresentação entre as 18h e as 8h, +3 h com chegada entre as 22h e as 14h (horas locais), +12 h com block ininterrupto acima de 10 h e as horas de fuso acima de 2; com 3 ou mais zonas, no mínimo 14 h (+30 min por zona acima de 3) e 24 h com 6 ou mais.</p>${disclaimer()}</div>`;
}
const pmin = (t) => { const m = /^(\d\d):(\d\d)/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const fmtDT = (ms) => { const d = new Date(ms); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
function calcRun() {
  const C = UI.calc || {}; const o1 = $('#calc1'), o2 = $('#calc2'), o3 = $('#calc3'); if (!o1 || !o2) return;
  if (o3) {
    const ld = Math.floor(+C.ld || 0), lc = Math.max(0, Math.floor(+C.lc || 0));
    // longitude: graus, ou códigos (o 1.º é a base; conta o ponto mais afastado)
    const raw = String(C.lg || '').trim().toUpperCase(); let lg = 0, lgNote = '';
    if (/^\d+([.,]\d+)?$/.test(raw)) lg = Math.min(180, +raw.replace(',', '.'));
    else if (raw) {
      const codes = raw.split(/[^A-Z0-9]+/).map(apt).filter(Boolean); const P = codes.map((c) => [c, M.posOf(c)]);
      const miss = P.filter(([, p]) => !p).map(([c]) => c);
      if (miss.length || codes.length < 2) lgNote = miss.length ? `Aeroporto desconhecido: ${miss.join(', ')}` : 'Indique a base e o destino, ex.: OPO-EWR';
      else { const b = P[0][1]; for (const [c, p] of P.slice(1)) { let x = Math.abs(p.lo - b.lo); if (x > 180) x = 360 - x; if (x > lg) { lg = x; lgNote = `${codes[0]} ${b.lo.toFixed(1)}° → ${c} ${p.lo.toFixed(1)}°: ${Math.round(x)}°`; } } }
    }
    if (!ld) o3.innerHTML = `<p class="muted small">Indique os dias da rotação.${lgNote ? ' ' + esc(lgNote) : ''}</p>`;
    else { const r = FTL.lhFormula(ld, lc, Math.floor(lg / 45)); o3.innerHTML = `<div class="kv">${lgNote ? `<span>Longitude</span><span>${esc(lgNote)}</span>` : ''}<span>Soma</span><span>${ld} + ${lc} + ${r.lon} = ${r.sum}</span><span><b>Folgas seguidas</b></span><span><b>${plural(r.n, 'dia', 'dias')}</b>${Math.ceil(r.sum / 2) < 2 ? ' <small>(mínimo 2)</small>' : ''}</span></div>`; }
  }
  // PSV máximo
  const rep = pmin(C.rep ?? '06:00'), sec = Math.max(1, +(C.sec ?? 2) || 1), lis = pmin(C.lis) ?? rep, op = C.op || 'm', away = (C.wh || 'b') === 'f', acc = C.acc || 'A';
  if (rep == null) o1.innerHTML = '';
  else {
    const oma = FTL.omaMax(rep, sec, acc); const ext = acc === 'X' ? null : FTL.omaExt(rep, sec);
    let ae = op === 'm' ? FTL.aeMedium(lis, sec) : FTL.aeLong(rep, sec, acc === 'A');
    const ae6 = op === 'm' && away && (rep >= 22 * 60 || rep < 6 * 60); if (ae6) ae = Math.min(ae, 360);
    const lim = [oma, ae].filter((x) => x != null); const max = lim.length ? Math.min(...lim) : null;
    const end = (m) => { const t = (rep + m) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}${rep + m >= 1440 ? ' (+1)' : ''}`; };
    o1.innerHTML = `<div class="kv"><span>OM-A</span><span>${oma != null ? hm(oma) : 'não permitido'}${ext ? ` <small>(com extensão ${hm(ext)})</small>` : ''}</span><span>AE</span><span>${ae != null ? hm(ae) : 'não permitido'}${ae6 ? ' <small>(cl. 35.ª n.º 3)</small>' : ''}</span>
      <span><b>Máximo</b></span><span><b>${max != null ? hm(max) : '—'}</b></span>${max != null ? `<span>Últimos calços</span><span>${end(max)}</span><span>Fim do serviço</span><span>${end(max + 30)}</span>` : ''}</div>`;
  }
  // repouso
  const ps = C.ps ? Date.parse(C.ps + ':00Z') : null, pe0 = C.pe ? Date.parse(C.pe + ':00Z') : null;
  if (!pe0) { o2.innerHTML = '<p class="muted small">Indique pelo menos o fim do serviço anterior.</p>'; return; }
  const pt = C.pt || 'v', nt = C.nt || 'v', base = (C.rw || 'b') === 'b', ins = C.ins ?? M.isInstructor();
  const pe = pe0 + (pt === 'v' ? 30 : 0) * 6e4;
  const prevMins = ps && ps < pe ? Math.round((pe - ps) / 6e4) : 0;
  let oma = null; if (nt === 'v') { oma = Math.max(base ? 720 : 600, prevMins); if (!base && C.tz === '4') oma = Math.max(oma, 840); }
  const lh = pt === 'v' && C.lo === 'l'; const lhf = $('#lhf'); if (lhf) lhf.hidden = C.lo !== 'l';
  let aeMin = !base ? 660 : nt === 'v' ? 720 : pt === 'v' && ins && nt === 's' ? 720 : 540;
  let ae = Math.max(aeMin, prevMins), lr = null;
  const crit = ps && (pt === 'v' || pt === 's') && FTL.overlap(M.lisMs(C.ps), M.lisMs(new Date(pe).toISOString().slice(0, 16)), 'Europe/Lisbon', 120, 360) > 0;
  if (lh) { const bk = /^(\d{1,2}):([0-5]\d)$/.exec((C.bk || '').trim()); lr = FTL.longRest({ atBase: base, tsv: prevMins, rep: pmin(C.rl), arr: pmin(C.al), block: bk ? +bk[1] * 60 + +bk[2] : 0, zones: Math.max(0, +C.zd || 0) }); ae = lr.min; }
  else if (crit) ae += 120;
  const fd = base ? Math.max(0, Math.min(30, Math.floor(+C.fd || 0))) : 0;
  if (fd) { oma = null; ae = Math.max(720, prevMins) + (crit ? 120 : 0); }
  const req = Math.max(oma || 0, ae); const next = pe + req * 6e4;
  // folga: começa no início da hora seguinte ao fim do repouso e da transição (cl. 21.ª n.º 12); horas de Lisboa inteiras
  const fEnd = pe0 + (req + (pt === 'v' ? 120 : 0)) * 6e4, rnd = fd ? Math.round((Math.ceil(fEnd / 36e5) * 36e5 - fEnd) / 6e4) : 0;
  const tr = fd ? { min: (pt === 'v' ? 120 : 0) + rnd + fd * 1440 + (nt === 'v' ? 120 : 0), src: `${pt === 'v' ? '2:00 + ' : ''}${rnd ? hm(rnd) + ' de arredondamento à hora seguinte (cl. 21.ª n.º 12) + ' : ''}${fd * 24}:00 de folga${nt === 'v' ? ' + 2:00' : ''} (cl. 24.ª n.º 4 e 5)` }
    : FTL.transition(pt === 'v', nt === 'v', base, apt(C.ap || ''));
  const c2cReq = tr.min != null ? req + tr.min : null; const nextC = c2cReq != null ? pe0 + c2cReq * 6e4 : null;
  let nx = '';
  if (C.nx) {
    const n = Date.parse(C.nx + ':00Z'); const c2c = Math.round((n - pe0) / 6e4);
    nx = `<span>Calços a calços até ao próximo</span><span>${hm(Math.max(0, c2c))}${c2cReq != null ? ' · ' + marginHTML(c2c - c2cReq) : ''}</span>`;
  }
  o2.innerHTML = `<div class="kv"><span>Fim do serviço</span><span>${fmtDT(pe)}${pt === 'v' ? ' <small>(calços + 30)</small>' : ''}</span>${prevMins ? `<span>Serviço anterior</span><span>${hm(prevMins)}</span>` : ''}
    <span>OM-A</span><span>${oma != null ? hm(oma) : '— <small>(só antes de PSV)</small>'}</span><span>AE</span><span>${hm(ae)}${lr ? ` <small>(${esc(lr.src)})</small>` : crit ? ' <small>(+2 h, cl. 34.ª n.º 2)</small>' : ''}</span>
    <span><b>Repouso mínimo</b></span><span><b>${hm(req)}</b></span><span>Próximo Sign-on a partir de</span><span>${fmtDT(next)}</span>
    <span>${fd ? 'Transição + folga' : 'Tempo de transição'}</span><span>${tr.min != null ? hm(tr.min) : '—'} <small>${esc(tr.src || (base ? '' : 'indique a escala'))}</small></span>
    ${c2cReq != null ? `<span><b>Calços a calços mínimo</b></span><span><b>${hm(c2cReq)}</b></span><span>${nt === 'v' ? 'Próximo voo (saída de calços)' : 'Próximo serviço'} a partir de</span><span>${fmtDT(nextC)}</span>` : ''}${nx}</div>`;
}

function escPlan() {
  const pl = M.planned();
  return card(`Planeado <span class="muted small">depois de ${dmy(M.ref())}</span>`, pl.length ? `<ul class="list">${pl.map((a) => `<li class="row"><span class="n">${wd(a.date)}</span><span><b>${dm(a.date)}</b> ${esc(a.code)} <small>${esc(a.category)}${a.detail ? ' · ' + esc(a.detail) : ''}</small></span><span class="v small">${a.start.slice(11)}</span></li>`).join('')}</ul>` : '<p class="muted">Nada planeado nas escalas importadas.</p>')
    + '<p class="pad note">O planeado nunca conta nas estatísticas. Quando a data passa, passa a contar como feito.</p>';
}
function escFer() {
  const L = M.holidayList(); const y = M.ref().slice(0, 4);
  const n = L.filter((h) => h.done && h.flights.length).length;
  return card('Feriados', `<p class="small">Voei em <b>${plural(n, 'feriado', 'feriados')}</b> (desde que há dados) — ${L.filter((h) => h.done && h.flights.length && h.date.startsWith(y)).length} este ano.</p>
    <ul class="list">${L.map((h) => `<li class="row"><span class="n">${wd(h.date)}</span><span><b>${dmy(h.date)}</b> ${esc(h.name)}<small>${h.flights.map((f) => `${esc(f.dep)}–${esc(f.arr)}`).join(' · ') || esc(h.what.join(', '))}${h.done ? '' : ' · planeado'}</small></span><span class="v">${h.flights.length ? '✈︎ ' + h.flights.length : ''}</span></li>`).join('') || '<li class="muted">—</li>'}</ul>
    <p class="note">Feriados nacionais, a Terça-feira de Carnaval e o feriado municipal da base (${M.homeBase() === 'OPO' ? 'Porto: o do concelho do aeroporto, Maia, na segunda-feira a seguir ao 2.º domingo de julho' : M.homeBase() === 'LIS' ? 'Lisboa: Santo António, 13 de junho' : 'escolha a base em Definições'}), que o Acordo de Empresa também considera. Só informativo: desde maio de 2024 os feriados já não majoram os plafonds.</p>`);
}

function dutyForm(key) {
  const x = FTL.analyze().list.find((d) => d.key === key); if (!x) return;
  const fi = x.fdpInfo;
  dlg.dataset.key = key;
  dlg.innerHTML = `<div class="dh"><h2>Serviço ${dmy(x.date)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    <p class="small"><b>${esc(x.code)}</b> · ${esc(x.category)}${x.legs.length ? '<br>' + x.legs.map((l) => `${esc(l.dep)}–${esc(l.arr)}${l.self_dhc ? ' (DH)' : ''}`).join(' · ') : ''}</p>
    <p class="small muted">Pela escala: ${x.plannedStart.replace('T', ' ').slice(5)} – ${x.plannedEnd.replace('T', ' ').slice(5)} (hora de Lisboa)</p>
    <label class="f">Apresentação (Sign-on) real<input type="datetime-local" id="dci" value="${x.start}"></label><label class="f">Fim (Sign-off) real<input type="datetime-local" id="dco" value="${x.end}"></label>
    <p class="note">Hora de Lisboa. O fim é a saída de serviço (calços do último voo + 30 min, ou no fim do posicionamento).</p>
    ${fi ? `<div class="kv"><span>FDP</span><span>${hm(x.fdp)}</span><span>Máximo</span><span>${fi.limit != null ? hm(fi.limit) : '—'} <small>OM-A ${fi.oma != null ? hm(fi.oma) : '—'}${fi.ae != null ? ' · AE ' + hm(fi.ae) : ''}${fi.ext != null ? ' · c/ extensão ' + hm(fi.ext) : ''}</small></span>
      <span>Aclimatização</span><span>${{ A: 'aclimatizado', B: 'hora de referência da partida', D: 'aclimatizado à hora local', X: 'desconhecida (7.1D)' }[fi.acc]}</span><span>Estado</span><span class="${['over', 'ext', 'ae'].includes(fi.status) ? 'bad' : 'ok'}">${FTL.STATUS_TEXT[fi.status]}</span></div>` : ''}
    ${x.rest ? `<div class="kv"><span>Repouso antes</span><span class="${x.rest.short ? 'bad' : ''}">${hm(x.rest.gap)} <small>(mín. ${hm(x.rest.req)}: OM-A ${x.rest.oma != null ? hm(x.rest.oma) : '—'}, AE ${hm(x.rest.ae)})</small></span></div>` : ''}
    ${disclaimer()}</div>
    <div class="df">${x.actual ? '<button class="btn" data-act="cleardutyact">Voltar à escala</button>' : ''}<button class="btn primary" data-act="savedutyact">Guardar horas reais</button></div>`;
  dlg.showModal();
}

// ------------------------------------------------------------------ MAIS
async function viewMais() {
  const tpl = await db.get('template'); const st = S.settings; const tot = A.totals(); const ck = A.checks();
  const lb = S.meta?.lastBackup;
  const pre = S.logbook.pre || {};
  const preF = [['se', 'SE'], ['me', 'ME'], ['mp', 'MP'], ['total', 'Total'], ['night', 'Noite'], ['ifr', 'IFR'], ['pic', 'PIC'], ['cop', 'Co-piloto'], ['dual', 'Duplo'], ['instr', 'Instrutor'], ['fstd', 'FSTD']];
  const codeMap = Object.entries(st.codeMap || {}).map(([k, v]) => `${k}=${v}`).join('\n');
  const roleRules = Object.entries(st.roleRules || {}).map(([k, v]) => `${k}=${v}`).join('\n');
  const typeMap = Object.entries(st.typeMap || {}).map(([k, v]) => `${k}=${v}`).join('\n');
  return `${card('Tema', `<div class="themes">${[['light', 'Claro'], ['dark', 'Escuro'], ['system', 'Sistema']].map(([k, l]) => `<button class="${st.theme === k ? 'on' : ''}" data-act="theme" data-id="${k}">${l}</button>`).join('')}</div><p class="note">Também pode trocar no botão do canto superior direito.</p>`)}
  ${card('Ajuda', `<p><a href="https://github.com/CT2HUU/Caderneta-de-Voo-Electr-nica/blob/claude/project-thread-iaxq80/docs/GUIA.md" target="_blank" rel="noopener">Guia de utilização e procedimento</a>: que ficheiros importar, o que fazer todos os meses e o que faz cada ecrã.</p>${disclaimer()}`)}
  ${card('Importar ficheiros', `<p class="small">Caderneta de Voo (XLS ou PDF), Escalas (iCal, XLS ou PDF do planeamento), template da caderneta electrónica (.xltx) ou uma cópia de segurança (.json). Pode escolher vários.</p>
    <button class="btn primary block" data-act="import">Escolher ficheiros</button>
    <button class="btn block" data-act="paste" style="margin-top:8px">Colar escala (iCal) copiada</button><p class="note">No iPhone/iPad: partilhe o .ics com o atalho “Copiar para a Caderneta” (ver o guia) e toque aqui.</p>
    <button class="btn block" data-act="addflight" style="margin-top:8px">Lançar voo manualmente</button><p class="note">Para voos fora do PortalDOV (ex.: voos de recreio). Também em Voos › + Voo.</p>
    ${S.imports.length ? `<h3>Histórico de importações</h3>${expandable('imp', S.imports.map((x) => `<li class="row"><span></span><span>${esc(x.kind)} <small>${esc(x.file)} · ${dmy(x.from)}–${dmy(x.to)}</small></span><span class="v small">${dm(x.at.slice(0, 10))}</span></li>`), 5)}` : ''}`)}
  ${card('Caderneta ANAC (EASA FCL.050)', `<div class="kv"><span>Registos (voos + FSTD)</span><span>${tot.n}</span><span>Páginas</span><span>${tot.pages} de 50</span>
      <span>Total antes</span><span>${hm(tot.pre.total)}</span><span>Nesta caderneta</span><span>${hm(tot.now.total)}</span><span>Total</span><span>${hm(tot.fin.total)}</span></div>
    <h3>Verificações</h3>${ck.map((c) => `<div class="status ${c.ok ? '' : 'no'}"><i></i><span>${esc(c.msg)}</span></div>`).join('')}
    <h3>Template da caderneta electrónica</h3><p class="small">${tpl ? `Carregado: <b>${esc(tpl.name)}</b> (${dmy(tpl.at.slice(0, 10))}).` : 'Ainda não carregou o template (ficheiro “Logbook FCL50 Template.xltx”). Só é preciso uma vez por dispositivo; também pode ir dentro da cópia de segurança.'}</p>
    <div class="btns"><button class="btn" data-act="import">${tpl ? 'Trocar template' : 'Carregar template'}</button>
    <button class="btn primary" data-act="anacxlsx" ${tpl && tot.n ? '' : 'disabled'}>Gerar Excel ANAC</button><button class="btn" data-act="print" ${tot.n ? '' : 'disabled'}>Ver / PDF</button></div>
    <p class="note">Só voos e sessões de simulador vão para a ANAC (escala, RIF, exames, assistências, férias e folgas não). Para a ANAC, segundo as instruções da caderneta electrónica: abrir o Excel, exportar as páginas para PDF e assinar com a Chave Móvel Digital. “Ver / PDF” abre uma versão para imprimir/guardar em PDF directamente do telemóvel.</p>
    <details><summary class="small" style="margin-top:10px;cursor:pointer">Corrigir totais antes desta caderneta</summary>
      <div class="grid2">${preF.map(([k, l]) => `<label class="f">${l}<input data-pre="${k}" value="${hm(pre[k] || 0)}" inputmode="numeric"></label>`).join('')}
      <label class="f">Aterragens dia<input data-pre="ldg_d" value="${pre.ldg_d || 0}" inputmode="numeric"></label><label class="f">Aterragens noite<input data-pre="ldg_n" value="${pre.ldg_n || 0}" inputmode="numeric"></label></div>
      <button class="btn block" data-act="savepre">Guardar totais</button></details>`)}
  ${card('Cópia de segurança e sincronização', `<p class="small">A cópia (.json) tem tudo: voos, escalas, observações, tags, ✓, funções no simulador e definições. Para ter o PC e o telemóvel iguais: exportar num, importar no outro (as alterações mais recentes ganham).</p>
    <label class="check"><input type="checkbox" id="bktpl" ${UI.bktpl ? 'checked' : ''}><span>Incluir o template da caderneta electrónica <small>(+0,6 MB)</small></span></label>
    <div class="btns"><button class="btn primary" data-act="backup">Partilhar / exportar cópia</button><button class="btn" data-act="restore">Importar cópia</button></div>
    <p class="note"><b>Entre dispositivos:</b> no telemóvel, “Partilhar” abre o menu de partilha: AirDrop (iPhone, iPad, Mac), Quick Share ou Bluetooth (Android). No Android a cópia segue como .txt, com o mesmo conteúdo. No outro dispositivo: guarda o ficheiro recebido, abre a app, toca em “Importar cópia”, escolhe o ficheiro e depois “Juntar”.</p>
    <p class="note">Última cópia exportada: ${lb ? dmy(lb.slice(0, 10)) : 'nunca'}. Guarde-a num sítio privado (iCloud, Google Drive, e-mail para si). Não a ponha no GitHub.</p>`)}
  ${ADSB.card()}
  ${card('Exportar estatísticas', `<p class="small">Excel com todos os voos (com observações, tags e ✓), escala e estatísticas por período.</p><button class="btn block" data-act="statsxlsx">Exportar Excel</button>`)}
  ${card('Definições', `<h3>Piloto</h3><label class="f">Nome<input data-set="name" value="${esc(st.name)}"></label><label class="f">N.º da licença<input data-set="licence" value="${esc(st.licence)}" placeholder="PT.FCL.…"></label>
    <label class="f">Morada (General Data)<input data-set="address" value="${esc(st.address)}"></label><label class="f">N.º da caderneta digital<input data-set="logbookNo" type="number" min="1" value="${esc(st.logbookNo)}"></label>
    <h3>Posto</h3><label class="f">Sou…<select data-set="rank">${[['CPT', 'Comandante'], ['OPT', 'Copiloto']].map(([k, l]) => `<option value="${k}" ${(st.rank || 'CPT') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="note">O comandante não vê as horas de copiloto nas estatísticas; o copiloto não vê PIC (a menos que tenha horas PIC). A caderneta ANAC tem sempre todas as colunas.</p>
    <h3>Qualificação de instrução</h3><label class="f">Sou…<select data-set="qual">${[['', `Automático (agora: ${M.qual() === 'none' ? 'sem qualificação' : M.qual()})`], ['none', 'Piloto de linha (sem TRI/TRE)'], ['TRI', 'TRI — instrutor'], ['TRE', 'TRE — examinador']].map(([k, l]) => `<option value="${k}" ${(st.qual || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="note">Sem TRI/TRE: no simulador só há Aluno ou Manning e não aparecem reuniões de instrutores (RIF). TRI junta Instrutor; TRE junta Instrutor e Verificador.</p>
        <h3>Escala</h3><div class="grid2"><label class="f">Férias por ano (dias)<input data-set="leaveTotal" type="number" min="0" value="${esc(st.leaveTotal)}"></label><label class="f">Limite de assistências/ano<input data-set="standbyLimit" type="number" min="0" value="${esc(st.standbyLimit)}"></label>
    <label class="f">Limite de assistências/mês<input data-set="standbyMonth" type="number" min="0" value="${esc(st.standbyMonth ?? 6)}"></label><label class="f">Assistências feitas…<select data-set="standbyWhere">${[['home', 'Em casa (25%)'], ['tap', 'Nas instalações / aeroporto']].map(([k, l]) => `<option value="${k}" ${(st.standbyWhere || 'home') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f">Base (feriado municipal)<select data-set="base">${[['', `Automático (agora: ${({ OPO: 'Porto', LIS: 'Lisboa' })[M.homeBase()] || '—'})`], ['OPO', 'Porto (Maia)'], ['LIS', 'Lisboa'], ['none', 'Nenhum']].map(([k, l]) => `<option value="${k}" ${(st.base || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="f">Aniversário (dd-mm)<input data-set="birthday" value="${esc(st.birthday || '')}" placeholder="ex.: 24-06" inputmode="numeric"></label></div>
    <label class="check"><input type="checkbox" data-set="folgaAlt" ${st.folgaAlt ? 'checked' : ''}><span>Regime alternativo de folgas (narrow body) <small>(até 11 dias entre folgas, AE cl. 21.ª n.º 6)</small></span></label>
    <label class="f">Códigos de férias → tipo do AE <small>(CÓDIGO=Tipo; tipos: ${FTL.LEAVE_TYPES.join(', ')})</small><textarea data-map="leaveTypes" rows="3">${esc(Object.entries(st.leaveTypes || {}).map(([k, v]) => `${k}=${v}`).join('\n'))}</textarea></label>
    <label class="check"><input type="checkbox" data-set="watchEnabled" ${st.watchEnabled !== false ? 'checked' : ''}><span>Sou qualificado no Funchal <small>(mostra o cartão de aterragens/descolagens nos aeroportos abaixo)</small></span></label>
    <div class="grid2"><label class="f">Aeroportos a vigiar (ex.: FNC)<input data-set="watchAirports" value="${esc(st.watchAirports)}"></label><label class="f">Janela (meses)<input data-set="watchMonths" type="number" min="1" value="${esc(st.watchMonths)}"></label></div>
    <label class="f">Tempos de transição fora da base <small>(AE cl. 24.ª; IATA=H:MM, um por linha${st.transRev ? ' · ' + esc(st.transRev) : ''}). Importe o PDF “Tempos de transição” do ROV para os preencher; ficam só neste dispositivo. Na base: 4 h entre voos, 2 h entre voo e solo.</small><textarea data-map="transitions" rows="4" placeholder="ex.: FNC=4:00">${esc(Object.entries(st.transitions || {}).map(([k, v]) => `${k}=${v}`).join('\n'))}</textarea></label>
    <label class="f">Bases (para saber onde foi o simulador)<input data-set="homeBases" value="${esc(st.homeBases)}"></label>
    <label class="f">Códigos da escala → categoria <small>(um por linha, CÓDIGO=Categoria; * no fim = prefixo. Categorias: ${M.CATEGORIES.join(', ')})</small><textarea data-map="codeMap" rows="4">${esc(codeMap)}</textarea></label>
    <label class="check"><input type="checkbox" data-set="yyIsRequest" ${st.yyIsRequest ? 'checked' : ''}><span>Serviços YY… são “a pedido das escalas” <small>(por confirmar)</small></span></label>
    <label class="f">Função no simulador por código <small>(PADRÃO=Aluno/Instrutor/Verificador)</small><textarea data-map="roleRules" rows="3">${esc(roleRules)}</textarea></label>
    <h3>Caderneta</h3><label class="f">Tags (separadas por vírgula)<textarea data-set="tags" rows="3">${esc(st.tags.join(', '))}</textarea></label>
    <label class="f">Modelos PortalDOV → ANAC <small>(código=modelo)</small><textarea data-map="typeMap" rows="4">${esc(typeMap)}</textarea></label>
    <label class="check"><input type="checkbox" data-set="picSelf" ${st.picSelf ? 'checked' : ''}><span>Escrever “SELF” no nome do PIC quando sou PIC</span></label>
    <label class="check"><input type="checkbox" data-set="anacRemarks" ${st.anacRemarks ? 'checked' : ''}><span>Pôr tags e observações nas Remarks da ANAC</span></label>
    <h3>Data de referência</h3><label class="f">Por defeito é hoje. Mude para ver as estatísticas noutra data.<input data-set="refDate" type="date" value="${esc(st.refDate)}"></label>`)}
  ${card('Nomes da tripulação', `<p class="small">O iCal da escala traz, por voo, o nome e o número de cada colega. A app usa-os em “Com quem mais voei” e na lista de pilotos de cada voo. São dados de terceiros: pode não os guardar.</p>
    <label class="check"><input type="checkbox" data-act="keepcrew" ${st.keepCrew !== false ? 'checked' : ''}><span>Guardar os nomes da tripulação <small>(desligar apaga os já guardados; fica só a função, para contar os pilotos de cada voo)</small></span></label>
    <label class="check"><input type="checkbox" data-set="backupNoCrew" ${st.backupNoCrew ? 'checked' : ''}><span>Tirar os nomes das cópias de segurança <small>(no dispositivo ficam)</small></span></label>`)}
  ${card('Privacidade', `<p class="small">Esta app é só código: não tem servidor nem contas. Os seus voos, escalas e nomes de tripulantes ficam no armazenamento deste browser (IndexedDB) e só saem se exportar um ficheiro. Apagar os dados do site no browser apaga tudo — por isso faça cópias.</p>
    <button class="btn danger block" data-act="wipe">Apagar todos os dados deste dispositivo</button>`)}
  <div class="pad" style="text-align:center"><p class="muted small">Caderneta de Voo · versão ${VERSION}${UPD.latest && UPD.latest !== VERSION ? ` · <b class="warn">há a versão ${esc(UPD.latest)}</b>` : ''}</p>
    <button class="btn" data-act="checkupdate">${UPD.latest && UPD.latest !== VERSION ? 'Actualizar agora' : 'Procurar actualização'}</button>
    <p class="note">Actualizar só troca o código da app. Os seus voos, escalas e definições ficam no dispositivo.</p></div>`;
}
const VERSION = '1.20.1';
// ---------- actualizações: version.json no servidor diz qual é a última versão publicada
const UPD = { latest: '' };
async function latestVersion() {
  try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) UPD.latest = String((await r.json()).version || ''); } catch { /* sem rede */ }
  return UPD.latest;
}
/** Força a versão nova: apaga só a cache do código (Cache Storage) e o service worker; o IndexedDB (dados) não é tocado. */
async function forceUpdate() {
  toast('A actualizar…', 4000);
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) for (const k of await caches.keys()) if (k.startsWith('caderneta-')) await caches.delete(k);
    // volta a pedir os ficheiros ao servidor, por cima da cache HTTP do browser
    const files = ['./', 'index.html', 'css/app.css', ...['app', 'model', 'ftl', 'parse', 'anac', 'io', 'db', 'map', 'demo', 'pdfparse'].map((f) => `js/${f}.js`), 'sw.js', 'manifest.webmanifest'];
    await Promise.all(files.map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
  } catch (e) { console.error(e); }
  location.replace(location.pathname + '?v=' + Date.now() + location.hash);
}

async function exportStats() {
  await IO.loadXLSX();
  const { items, acts } = M.derived(); const ps = M.periods();
  const voos = [['Data', 'Fonte', 'De', 'Partida', 'Para', 'Chegada', 'Modelo', 'Matrícula', 'Total', 'Noite', 'IFR', 'PIC', 'Instrutor', 'Desc.', 'Aterr.', 'FSTD tipo', 'FSTD', 'Obs. PortalDOV', 'Observações', 'Tags', 'N.º voo', 'Pilotos', 'Chefe de cabine', 'Em folga', 'Em férias', 'A pedido', 'Feriado']];
  for (const i of items.filter((x) => x.done)) voos.push([i.date, i.kind === 'FLT' ? 'Caderneta' : i.kind === 'ESC' ? 'Escala' : 'FSTD', i.dep || '', i.depT || '', i.arr || '', i.arrT || '', i.model || '', i.reg || '', hm(i.total), hm(i.night), hm(i.ifr), hm(i.pic), hm(i.instr),
    (i.toD || 0) + (i.toN || 0), (i.ldgD || 0) + (i.ldgN || 0), i.fstdType || '', hm(i.fstd), i.obs, i.remarks, i.tags.join(', '), i.flightNo || '', (i.pilots || []).join(', '), (i.chiefs || []).join(', '), i.folga ? '✓' : '', i.ferias ? '✓' : '', i.pedido ? '✓' : '', i.holiday]);
  const stats = [['', ...ps.map((p) => p.label)]];
  const S2 = ps.map((p) => M.flightStats(p));
  const row = (l, f) => stats.push([l, ...S2.map(f)]);
  row('Voos', (s) => s.flights); row('Horas de voo', (s) => hm(s.total)); row('Noite', (s) => hm(s.night)); row('IFR', (s) => hm(s.ifr)); row('PIC', (s) => hm(s.pic)); row('Instrutor', (s) => hm(s.instr));
  row('Aterragens', (s) => s.ldg); row('Sessões FSTD', (s) => s.fstdN); row('Horas FSTD', (s) => hm(s.fstdMins)); row('Aeroportos', (s) => s.ops.size); row('Matrículas', (s) => s.regs.size);
  row('Voo mais longo', (s) => (s.longest ? `${hm(s.longest.total)} ${s.longest.dep}-${s.longest.arr} ${dmy(s.longest.date)}` : ''));
  row('Voo mais curto', (s) => (s.shortest ? `${hm(s.shortest.total)} ${s.shortest.dep}-${s.shortest.arr} ${dmy(s.shortest.date)}` : ''));
  row('Voos em feriado', (s) => s.holidays.length);
  const esca = [['Data', 'Início', 'Fim', 'Código', 'Categoria', 'Voos', 'Assistência activada por', 'Horas (eventos)', 'Estado']];
  for (const a of acts) esca.push([a.date, a.start.replace('T', ' '), a.end.replace('T', ' '), a.code, a.category, a.flights.join(' '), a.activated || '', hm(a.mins), a.done ? 'Feito' : 'Planeado']);
  const dut = [['Data', 'Código', 'Categoria', 'Sign-on (Lisboa)', 'Sign-off (Lisboa)', 'Duty', 'Horas', 'Estado', 'Sectores', 'FDP', 'FDP máx.', 'Situação FDP', 'Repouso antes', 'Repouso mín.', 'Early', 'Late', 'Nocturno', 'Avisos']];
  for (const x of FTL.analyze().list) dut.push([x.date, x.code, x.category, x.start.replace('T', ' '), x.end.replace('T', ' '), hm(x.mins), x.actual ? 'reais' : x.est ? 'estimadas' : 'escala', x.done ? 'Feito' : 'Planeado',
    x.sectors || '', x.fdpInfo ? hm(x.fdp) : '', x.fdpInfo?.limit != null ? hm(x.fdpInfo.limit) : '', x.fdpInfo ? FTL.STATUS_TEXT[x.fdpInfo.status] : '', x.rest ? hm(x.rest.gap) : '', x.rest ? hm(x.rest.req) : '',
    x.early ? 'sim' : '', x.late ? 'sim' : '', x.night ? 'sim' : '', x.flags.map((f) => FTL.FLAG_TEXT[f]).join('; ')]);
  dut.push([]); dut.push([FTL.DISCLAIMER]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(stats), 'Estatísticas');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(voos), 'Voos');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(esca), 'Escala');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dut), 'Duty');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  await IO.shareOrDownload(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `caderneta-estatisticas-${M.todayISO()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

// ------------------------------------------------------------------ router e eventos
const VIEWS = { resumo: [viewResumo, 'Resumo'], voos: [viewVoos, 'Voos'], mapa: [viewMapa, 'Mapa de rotas'], escala: [viewEscala, 'Escala'], pedidos: [PED.view, 'Upgrades e jumpseats'], mais: [viewMais, 'Mais'] };
let rendering = 0;
async function render() {
  const tab = (location.hash.slice(1) || 'resumo').split('/')[0];
  const [fn, title] = VIEWS[tab] || VIEWS.resumo;
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  $('#title').textContent = title;
  $('#refdate').textContent = S.settings.refDate ? `ref. ${dmy(S.settings.refDate)}` : '';
  const my = ++rendering; const y = scrollY;
  try {
    const html = await fn();
    if (my !== rendering) return;
    view.innerHTML = html;
    if (html.includes('id="calc1"')) calcRun();
    if (render.keepScroll) scrollTo(0, y);
    view.querySelectorAll('.chips .chip.on, .seg .chip.on').forEach((c) => c.parentElement.scrollLeft = c.offsetLeft - c.parentElement.clientWidth / 2 + c.clientWidth / 2);
  } catch (e) { console.error(e); view.innerHTML = `<div class="card"><h2>Erro</h2><p>${esc(e.message)}</p></div>`; }
  render.keepScroll = false;
}
const rerender = () => { render.keepScroll = true; render(); };
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); document.body.classList.remove('printing'); scrollTo(0, 0); render(); });

async function handleFiles(files) {
  const msgs = []; let bk = null;
  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
  for (const f of sorted) {
    try { const r = await IO.importFile(f); if (r && r.backup?.app === 'upgrades-jumpseats') msgs.push('✓ ' + await PED.importOld(r.backup)); else if (r && r.backup) bk = r.backup; else msgs.push('✓ ' + r); } catch (e) { console.error(e); msgs.push('✗ ' + e.message); }
  }
  if (bk) return askRestore(bk, msgs);
  if (S.meta?.demo && msgs.some((m) => m.startsWith('✓') && !m.includes('Template'))) { /* importou dados reais por cima da demonstração */ }
  if (!S.settings.crewAsked && M.crewNamesStored()) { render(); return askCrew(msgs); }
  showResult('Importação', msgs);
  render();
}
// 1.ª escala com nomes neste dispositivo: perguntar se os guarda (dados de terceiros)
function askCrew(msgs) {
  dlg.innerHTML = `<div class="dh"><h2>Importação</h2></div><div class="db">${msgs.map((m) => `<p class="small">${esc(m)}</p>`).join('')}
    <h3>Nomes da tripulação</h3><p class="small">A escala traz o nome e o número de cada colega em cada voo. A app usa-os em “Com quem mais voei” e na lista de pilotos do voo. São dados de terceiros e ficam só neste dispositivo. Quer guardá-los?</p>
    <label class="check"><input type="checkbox" id="crewbk"><span>Tirar os nomes das cópias de segurança</span></label>
    <p class="note">Pode mudar depois em Mais › Nomes da tripulação.</p></div>
    <div class="df"><button class="btn" data-act="crewchoice" data-id="drop">Não guardar</button><button class="btn primary" data-act="crewchoice" data-id="keep">Guardar nomes</button></div>`;
  dlg.showModal();
}
// Importar a partir da área de transferência (o Safari do iOS não deixa as PWA receber ficheiros pelo menu Partilhar)
async function pasteImport() {
  let txt = '';
  try { txt = await navigator.clipboard.readText(); } catch { /* sem permissão: colar à mão */ }
  if (txt && txt.trim()) return importText(txt);
  dlg.innerHTML = `<div class="dh"><h2>Colar escala</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    <p class="small">Toque na caixa, mantenha o dedo e escolha <b>Colar</b>.</p><textarea id="pastebox" rows="8" style="width:100%" placeholder="BEGIN:VCALENDAR…"></textarea></div>
    <div class="df"><button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="pastego">Importar</button></div>`;
  dlg.showModal();
}
function importText(txt) {
  const t = (txt || '').trim();
  if (!t) return showResult('Colar', ['✗ A área de transferência está vazia. Use primeiro o atalho “Copiar para a Caderneta”.']);
  const name = t.startsWith('BEGIN:VCALENDAR') ? 'escala-colada.ics' : t.startsWith('{') ? 'copia-colada.json' : /^<(html|!doctype|table)/i.test(t) ? 'escala-colada.xls' : '';
  if (!name) return showResult('Colar', ['✗ O texto colado não é uma escala iCal (devia começar por BEGIN:VCALENDAR) nem uma cópia de segurança.']);
  return handleFiles([new File([t], name, { type: 'text/plain' })]);
}
function showResult(title, msgs) {
  dlg.innerHTML = `<div class="dh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">${msgs.map((m) => `<p class="small">${esc(m)}</p>`).join('')}</div><div class="df"><button class="btn primary" data-act="close">OK</button></div>`;
  dlg.showModal();
}
function askRestore(bk, msgs = []) {
  if (bk.app !== M.BACKUP_APP) return showResult('Importação', [...msgs, '✗ Este JSON não é uma cópia de segurança da Caderneta.']);
  const d = bk.data || {};
  dlg.innerHTML = `<div class="dh"><h2>Importar cópia de segurança</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div><div class="db">
    ${msgs.map((m) => `<p class="small">${esc(m)}</p>`).join('')}
    <p>Cópia de ${dmy((bk.exported || '').slice(0, 10))}: ${d.logbook?.records?.length || 0} registos da caderneta, ${d.roster?.acts?.length || 0} actividades da escala, ${Object.keys(d.edits || {}).length} voos anotados${bk.template ? ', template da caderneta electrónica' : ''}.</p>
    <p class="small"><b>Juntar</b> (recomendado): mantém o que tem neste dispositivo e acrescenta o da cópia; nas anotações ganha a mais recente.<br><b>Substituir</b>: apaga o que está aqui e fica igual à cópia.</p>
  </div><div class="df"><button class="btn" data-act="restoremode" data-id="replace">Substituir</button><button class="btn primary" data-act="restoremode" data-id="merge">Juntar</button></div>`;
  dlg._bk = bk; dlg.showModal();
}

document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (t.tagName === 'SELECT' || (t.tagName === 'INPUT' && a !== 'none')) return;
  switch (a) {
    case 'period': UI.period = id; saveUI(); rerender(); break;
    case 'expand': UI['x_' + id] = !UI['x_' + id]; saveUI(); rerender(); break;
    case 'esc': UI.esc = id; saveUI(); if (location.hash !== '#escala') location.hash = '#escala'; else rerender(); break;
    case 'vf': UI.vf = id; UI.vlim = 150; saveUI(); rerender(); break;
    case 'vmore': UI.vlim = (UI.vlim || 150) + 300; rerender(); break;
    case 'open': openFlight(t.dataset.key); break;
    case 'close': dlg.close(); break;
    case 'saveflight': dlg._save?.(); break;
    case 'newtag': {
      const v = (prompt('Nova tag (ex.: WINDSHEAR):') || '').trim().toUpperCase(); if (!v) break;
      if (!S.settings.tags.includes(v)) { S.settings.tags = [...S.settings.tags, v]; S.settings._t = M.stamp(); await M.save('settings'); }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'on'; b.dataset.tag = v; b.textContent = v; t.before(b); break;
    }
    case 'addflight': manualForm(); break;
    case 'editmanual': { const i = M.derived().items.find((x) => x.key === dlg.dataset.key); if (i) manualForm(i.raw); break; }
    case 'delmanual': {
      const i = M.derived().items.find((x) => x.key === dlg.dataset.key);
      if (i && confirm('Apagar este voo?')) { S.logbook.records = S.logbook.records.filter((x) => x !== i.raw); await M.save('logbook'); dlg.close(); rerender(); }
      break;
    }
    case 'savemanual': dlg._saveManual?.(); break;
    case 'import': $('#file').click(); break;
    case 'paste': pasteImport(); break;
    case 'pastego': { const v = $('#pastebox', dlg).value; dlg.close(); importText(v); break; }
    case 'restore': $('#file').click(); break;
    case 'restoremode': {
      if (id === 'replace' && !confirm('Substituir tudo o que está neste dispositivo pela cópia?')) break;
      try { const r = await IO.restoreBackup(dlg._bk, id); dlg.close(); applyTheme(); render(); toast(`Cópia importada: ${r.records} registos, ${r.acts} actividades.`); } catch (e) { toast(e.message, 5000); }
      break;
    }
    case 'demo': await M.restore({ app: M.BACKUP_APP, data: demoState() }, 'replace'); render(); toast('Dados de demonstração carregados'); break;
    case 'cleardemo': if (confirm('Apagar os dados de demonstração?')) { const tpl = await db.get('template'); const th = S.settings.theme; await M.wipe(); if (tpl) await db.set('template', tpl); S.settings.theme = th; await M.save('settings'); render(); } break;
    case 'wipe': if (confirm('Apagar TODOS os dados deste dispositivo? Esta acção não se pode desfazer.') && confirm('Tem uma cópia de segurança? Confirmar apagar tudo.')) { await M.wipe(); applyTheme(); render(); toast('Dados apagados'); } break;
    case 'cycletheme': {
      const order = ['system', 'light', 'dark']; const nx = order[(order.indexOf(S.settings.theme || 'system') + 1) % 3];
      S.settings.theme = nx; S.settings._t = M.stamp(); await M.save('settings'); applyTheme(); if (location.hash === '#mais') rerender();
      toast(`Tema: ${{ light: 'claro', dark: 'escuro', system: 'igual ao sistema' }[nx]}`, 1500); break;
    }
    case 'theme': S.settings.theme = id; S.settings._t = M.stamp(); await M.save('settings'); applyTheme(); rerender(); break;
    case 'backup': {
      const { blob, name } = await IO.makeBackup(UI.bktpl);
      const how = await IO.shareBackup(blob, name);
      if (how !== 'cancelado') { S.meta = { ...S.meta, lastBackup: new Date().toISOString() }; await M.save('meta'); rerender(); toast('Cópia ' + how); }
      break;
    }
    case 'anacxlsx': {
      const tpl = await db.get('template'); if (!tpl) break;
      await IO.loadJSZip();
      t.disabled = true; t.textContent = 'A gerar…';
      try {
        const files = await A.buildAnac(tpl.buf);
        for (const f of files) await IO.shareOrDownload(f.blob, f.name, f.blob.type);
        toast(files.length > 1 ? `${files.length} cadernetas geradas (mais de 50 páginas).` : `${files[0].name}: ${files[0].pages} página(s).`, 4500);
      } catch (e) { console.error(e); toast('Erro: ' + e.message, 6000); }
      rerender(); break;
    }
    case 'print': {
      const root = $('#print-root');
      root.innerHTML = `<div class="print-bar"><button class="btn" data-act="endprint">← Voltar</button><button class="btn primary" data-act="doprint">Imprimir / Guardar PDF</button></div>` + A.printPages();
      document.body.classList.add('printing'); scrollTo(0, 0); break;
    }
    case 'doprint': window.print(); break;
    case 'endprint': document.body.classList.remove('printing'); $('#print-root').innerHTML = ''; break;
    case 'savepre': {
      const pre = { ...(S.logbook.pre || {}) }; let bad = false;
      dlg; document.querySelectorAll('[data-pre]').forEach((i) => {
        const k = i.dataset.pre, v = i.value.trim();
        if (k.startsWith('ldg')) pre[k] = parseInt(v, 10) || 0;
        else { const m = v.match(/^(\d+):(\d{1,2})$/) || v.match(/^(\d+)$/); if (!m) bad = true; else pre[k] = +m[1] * 60 + +(m[2] || 0); }
      });
      if (bad) { toast('Use o formato h:mm (ex.: 10404:36)'); break; }
      for (const k of ['to_d', 'to_n']) pre[k] ??= 0;
      S.logbook.pre = pre; await M.save('logbook'); rerender(); toast('Totais guardados'); break;
    }
    case 'addmed': {
      const d = $('#md').value; if (!d) { toast('Escolha a data'); break; }
      S.medicals = [...(S.medicals || []), { id: 'm' + M.stamp(), date: d, expiry: $('#mx').value, note: $('#mn').value.trim(), t: M.stamp() }];
      await M.save('medicals'); rerender(); break;
    }
    case 'delmed': if (confirm('Apagar este registo?')) { S.medicals = S.medicals.filter((m) => m.id !== id); await M.save('medicals'); rerender(); } break;
    case 'statsxlsx': exportStats(); break;
    case 'crewchoice': {
      S.settings.backupNoCrew = !!$('#crewbk', dlg)?.checked;
      await M.setKeepCrew(id === 'keep'); dlg.close(); rerender();
      toast(id === 'keep' ? 'Nomes guardados' : 'Nomes da tripulação apagados'); break;
    }
    case 'checkupdate': {
      if (UPD.latest && UPD.latest !== VERSION) { forceUpdate(); break; }
      t.disabled = true; t.textContent = 'A verificar…';
      const v = await latestVersion();
      if (!v) { toast('Sem ligação: não foi possível verificar.'); rerender(); break; }
      if (v === VERSION) { toast(`Tem a última versão (${VERSION}).`); rerender(); break; }
      if (confirm(`Há a versão ${v} (tem a ${VERSION}). Actualizar agora? Os dados ficam no dispositivo.`)) forceUpdate(); else rerender();
      break;
    }
    case 'doupdate': forceUpdate(); break;
    case 'dutyedit': dutyForm(id); break;
    case 'dutyok': await M.setDutyActual(id, '', ''); rerender(); toast('Ficam as horas da escala'); break;
    case 'savedutyact': {
      const ci = $('#dci', dlg).value, co = $('#dco', dlg).value;
      if (!ci || !co || co <= ci) { toast('Indique o início e o fim (o fim depois do início)'); break; }
      await M.setDutyActual(dlg.dataset.key, ci, co); dlg.close(); rerender(); toast('Horas reais guardadas'); break;
    }
    case 'cleardutyact': await M.setDutyActual(dlg.dataset.key, '', ''); dlg.close(); rerender(); toast('Voltou às horas da escala'); break;
    default:
  }
});

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.id === 'file') { const fs = [...t.files]; t.value = ''; if (fs.length) handleFiles(fs); return; }
  if (t.id === 'bktpl') { UI.bktpl = t.checked; saveUI(); return; }
  if (t.dataset.act === 'keepcrew') {
    if (!t.checked && !confirm('Deixar de guardar os nomes da tripulação? Os nomes já guardados neste dispositivo são apagados (“Com quem mais voei” fica vazio).')) { t.checked = true; return; }
    await M.setKeepCrew(t.checked); toast(t.checked ? 'Os nomes vão ser guardados nas próximas importações' : 'Nomes apagados', 2500); return;
  }
  if (t.dataset.act === 'year') { UI.year = t.value; rerender(); return; }
  if (t.dataset.act === 'role') { S.simRoles[t.dataset.key] = { v: t.value, t: M.stamp() }; await M.save('simRoles'); rerender(); return; }
  if (t.dataset.act === 'blockname') { S.blockNames[t.dataset.id] = { v: t.value.trim(), t: M.stamp() }; await M.save('blockNames'); toast('Nome guardado'); return; }
  if (t.dataset.set) {
    const k = t.dataset.set; let v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.type === 'number') v = +v || 0;
    if (k === 'tags') v = [...new Set(v.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))];
    S.settings[k] = v; S.settings._t = M.stamp(); await M.save('settings'); toast('Definição guardada', 1500);
    if (['refDate', 'tags', 'watchAirports', 'watchMonths', 'watchEnabled', 'qual', 'base'].includes(k) || k.startsWith('rest')) { M.invalidate(); rerender(); }
    return;
  }
  if (t.dataset.map) {
    const o = {}; for (const line of t.value.split('\n')) { const [a, ...b] = line.split('='); if (a.trim() && b.join('=').trim()) o[a.trim().toUpperCase()] = b.join('=').trim(); }
    S.settings[t.dataset.map] = o; S.settings._t = M.stamp(); await M.save('settings'); toast('Definição guardada', 1500);
    if (t.dataset.map === 'transitions') M.invalidate();
  }
});
document.addEventListener('input', (ev) => {
  const c = ev.target.dataset?.calc;
  if (c) { UI.calc = { ...(UI.calc || {}), [c]: ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value }; saveUI(); calcRun(); return; }
  if (ev.target.id === 'q') {
    UI.q = ev.target.value; clearTimeout(window._qt);
    window._qt = setTimeout(async () => { const pos = ev.target.selectionStart; await render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }, 250);
  }
});
// teclado: Enter/Espaço activam as linhas clicáveis (voos, serviços)
document.addEventListener('keydown', (ev) => {
  const t = ev.target.closest?.('[data-act][role="button"]');
  if (t && t === ev.target && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); t.click(); }
});
// arrastar ficheiros para a janela (PC)
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files); });

// Dentro de uma moldura (ex.: pré-visualização de um link noutra app) a barra fixa de baixo pode ficar fora do ecrã:
// nesse caso põe os separadores no topo e oferece abrir em ecrã inteiro.
function embedCheck() {
  let framed = false; try { framed = window.self !== window.top; } catch { framed = true; }
  const short = () => innerHeight > screen.height * 1.3;
  if (framed || short()) {
    document.body.classList.add('embedded');
    $('header.top').after($('#tabs'));
    if (!$('#openfull')) $('#tabs').insertAdjacentHTML('afterend', `<a id="openfull" class="banner" href="${location.href.split('#')[0]}" target="_blank" rel="noopener"><span>A app está dentro de outra janela. <b>Toque aqui para abrir em ecrã inteiro</b> (e depois Partilhar › Adicionar ao ecrã principal).</span></a>`);
  }
}
(async function init() {
  embedCheck();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  await M.load(); applyTheme(); PED.init({ rerender, toast, toastAction, dlg }); ADSB.init(toast); render();
  loadGeo().then(() => { M.setTzLookup(tzOf, airport); rerender(); }).catch(() => {}); // nomes dos aeroportos no Resumo
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  if (location.search.includes('v=')) history.replaceState(null, '', location.pathname + location.hash);
  latestVersion().then((v) => { if (v && v !== VERSION) rerender(); });
})();
window.__app = { M, S, render }; // para testes
export { recordKey };
