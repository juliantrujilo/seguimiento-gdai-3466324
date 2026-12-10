/* Interfaz del seguimiento GDAI (una ficha). Lógica de datos en datos.js, guías en catalogo.js. */

const CAT = Datos.CAT;
const FICHA = CONFIG.FICHA;
const CLAVE_LOCAL = 'gdai_seguimiento_' + FICHA;   // los dos sitios comparten dominio: una clave por ficha
const CLAVE_EXCL = 'gdai_excluidos_v1';            // solo en el navegador del instructor
const GUIAS = Datos.guiasDe('todas');
const COMPETENCIAS = competenciasDe(GUIAS);
const FASES = Array.from(new Set(GUIAS.map(g => CAT.guias[g].fase)));

const E = { guia: 'todas', fase: 'todas', crudo: {}, f: Datos.armarFicha() };
const historial = [];
let modalActual = null;

const $ = id => document.getElementById(id);
const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pc = v => v === null ? '—' : v + '%';
const color = v => v === null ? 'var(--text-faint)' : v === 100 ? 'var(--good)' : v >= 75 ? 'var(--warn)' : 'var(--bad)';
const iconos = () => { if (window.lucide) window.lucide.createIcons(); };
const hayDatos = () => E.f.hayZ || E.f.hayS;
const iniciales = n => { const p = n.split(' ').filter(Boolean); return ((p[0] || '')[0] || '') + ((p.length > 2 ? p[2] : p[1] || '')[0] || ''); };
const guiasVista = () => Datos.guiasDe(E.guia);

function competenciasDe(guias) {
  const out = [];
  guias.forEach(g => CAT.guias[g].competencias.forEach(c => { if (!out.includes(c)) out.push(c); }));
  return out;
}
const guiasDeComp = (c, guias) => guias.filter(g => CAT.guias[g].competencias.includes(c));
const etiquetaGuias = gs => gs.length === 1 ? 'Guía ' + gs[0] : 'Guías ' + gs.slice(0, -1).join(', ') + ' y ' + gs[gs.length - 1];
const evCorta = e => { const p = Datos.partes(e); return `G${p.guia} AA${p.aa}-EV${String(p.ev).padStart(2, '0')}`; };
const aprobadosRap = r => E.f.aprendices.filter(a => a.rap[r] === 'APROBADO').length;
const porCalificar = r => E.f.aprendices.filter(a => Datos.estadoRap(E.f, a, r) === 'porCalificar');

/* ---------------- Carga y guardado ---------------- */
function recalcular() {
  E.f = Datos.armarFicha(E.crudo.zajuna, E.crudo.sofia);
  E.f.actualizado = E.crudo.actualizado || {};
}
function guardarLocal() { try { localStorage.setItem(CLAVE_LOCAL, JSON.stringify(E.crudo)); } catch (e) { /* sin espacio */ } }
function leerLocal() { try { E.crudo = JSON.parse(localStorage.getItem(CLAVE_LOCAL)) || {}; } catch (e) { E.crudo = {}; } }

async function sincronizar() {
  try {
    const d = await (await fetch(CONFIG.SCRIPT_URL)).json();
    if (!d || !d.fichas || !d.fichas[FICHA]) throw new Error('respuesta sin datos');
    E.crudo = d.fichas[FICHA]; guardarLocal(); recalcular(); pintar();
    return true;
  } catch (e) {
    $('avisoDatos').textContent = hayDatos()
      ? 'Sin conexión con la hoja de Google: se muestran los últimos datos guardados en este navegador.'
      : 'No se pudo leer la hoja de Google. Revisa la conexión y recarga la página.';
    return false;
  }
}

/* ---------------- Resumen ---------------- */
function pintarResumen() {
  const t = Datos.avanceGrupo(E.f, GUIAS);
  [['Zajuna', t.zajuna], ['Sofia', t.sofia]].forEach(([n, v]) => {
    $('ring' + n + 'Pct').textContent = pc(v);
    $('ring' + n).style.strokeDashoffset = 289 * (1 - (v || 0) / 100);
  });
  $('heroTitulo').textContent = `Estado de Avance en las ${COMPETENCIAS.length} Competencias`;

  const porComp = COMPETENCIAS.map(c => ({ c, v: Datos.avanceGrupo(E.f, GUIAS, c).zajuna })).filter(x => x.v !== null);
  const completas = porComp.filter(x => x.v === 100).length;
  const atraso = porComp.slice().sort((a, b) => a.v - b.v)[0];
  const tarjeta = (clase, icono, titulo, valor, col, pie) => `<div class="kpi-card ${clase}"><div class="kpi-icon-wrap"><i data-lucide="${icono}"></i></div><div class="kpi-header">${titulo}</div><div class="kpi-number num" style="color:${col};">${valor}</div><div class="kpi-footnote">${pie}</div></div>`;
  $('kpiRow').innerHTML =
    tarjeta('kpi-good', 'file-check-2', 'Evidencias Zajuna', pc(t.zajuna), 'var(--good)', E.f.hayZ ? `<b>${t.evA}/${t.evT}</b> entregables aprobados` : 'Falta cargar Zajuna') +
    tarjeta('kpi-warn', 'graduation-cap', 'Juicios SOFIA Plus', pc(t.sofia), 'var(--accent-primary)', E.f.hayS ? `<b>${t.rapA}/${t.rapT}</b> RAPs aprobados` : 'Falta cargar SOFIA') +
    tarjeta('', 'award', 'Competencias 100%', E.f.hayZ ? completas + '/' + porComp.length : '—', 'var(--text-main)', E.f.hayZ ? `Evidencias completas en los ${t.n} aprendices` : 'Falta cargar Zajuna') +
    tarjeta('kpi-bad', 'alert-triangle', 'Mayor atraso Zajuna', atraso ? atraso.v + '%' : '—', 'var(--bad)', atraso ? esc(CAT.competencias[atraso.c].corto) : 'Falta cargar Zajuna');
}

/* ---------------- Competencias ---------------- */
function barra(tipo, c, v, aprobados, total) {
  const z = tipo === 'zajuna';
  const pie = v === null ? (z ? 'Sin evidencias cargadas' : 'Sin juicios cargados') : `${aprobados}/${total} ${z ? 'Entregables' : 'Juicios RAPs'}`;
  const cola = z ? 'Pendientes' : 'Por calificar: ' + Datos.raps(guiasVista(), c).reduce((s, r) => s + porCalificar(r).length, 0);
  return `<div class="bar-box ${tipo}-box" data-comp="${c}" data-tab="${z ? 'zajuna' : 'calificar'}">
    <div class="bar-box-header"><span class="bar-box-title"><i data-lucide="${z ? 'file-check-2' : 'graduation-cap'}"></i> ${z ? 'Evidencias Zajuna' : 'Juicios SOFIA Plus'}</span><span class="bar-box-value" style="color:${color(v)}">${pc(v)}</span></div>
    <div class="progress-track"><div class="progress-fill" style="width:${v || 0}%; background:${color(v)};"></div></div>
    <div class="bar-box-footer"><span>${pie}</span><span>${cola} <i data-lucide="chevron-right"></i></span></div>
  </div>`;
}
function pintarCompetencias() {
  const gs = guiasVista();
  const html = competenciasDe(gs).map(c => {
    const v = Datos.avanceGrupo(E.f, gs, c);
    return `<div class="comp-item-card" data-comp="${c}" data-tab="all">
      <div class="comp-item-top"><div><span class="comp-code-badge">${c}</span> <span class="comp-item-title">${esc(CAT.competencias[c].corto)}</span></div><span class="comp-guide-tag">${etiquetaGuias(guiasDeComp(c, gs))}</span></div>
      <div class="comp-dual-bars">${barra('zajuna', c, v.zajuna, v.evA, v.evT)}${barra('sofia', c, v.sofia, v.rapA, v.rapT)}</div>
    </div>`;
  }).join('');
  $('compListResumen').innerHTML = html;
  $('compListFull').innerHTML = html;
  document.querySelectorAll('[data-filtro-guia]').forEach(caja => {
    caja.innerHTML = ['todas'].concat(GUIAS).map(g => `<button class="chip-btn ${String(E.guia) === String(g) ? 'active' : ''}" data-guia="${g}">${g === 'todas' ? 'Todas' : 'Guía ' + g}</button>`).join('');
  });
}

/* ---------------- Por calificar ---------------- */
function pintarCalificar() {
  const gs = guiasVista();
  let juicios = 0, total = 0;
  const personas = new Set();
  GUIAS.forEach(g => Datos.raps([g]).forEach(r => { total += porCalificar(r).length; }));
  $('badgeCal').textContent = E.f.hayS && E.f.hayZ ? total : '—';

  const html = gs.map(g => CAT.guias[g].competencias.map(c => {
    const filas = Datos.raps([g], c).map(r => {
      const listos = porCalificar(r);
      if (!listos.length) return '';
      juicios += listos.length;
      listos.forEach(a => personas.add(a.nombre));
      const evs = Datos.evidencias(E.f, [g], c), propias = Datos.evidenciasDeRap(E.f, r);
      const requisito = propias.length === evs.length ? 'Las ' + evs.length + ' evidencias de la competencia en la guía' : propias.map(evCorta).join(', ');
      return `<div style="background:var(--bg-surface); border:1px solid var(--border); border-radius:var(--radius-md); padding:14px 16px; margin-top:12px;">
        <div class="caja-cab"><div style="flex:1; min-width:260px;"><span class="rap-code">RAP ${r.split('-')[1]}</span> <span style="font-size:13px; font-weight:600;">${esc(CAT.raps[r] || '')}</span><div style="font-size:11.5px; color:var(--text-faint); margin-top:3px;">Requisito cumplido: ${esc(requisito)}</div></div>
        <button class="chip-btn" data-copiar="${r}" style="font-size:12px; padding:4px 10px;">Copiar ${listos.length} ${listos.length === 1 ? 'nombre' : 'nombres'}</button></div>
        <div class="insignias">${listos.map(a => `<button class="chip-btn" data-apr="${esc(a.nombre)}" style="font-size:11.5px; padding:3px 10px;">${esc(a.nombre)}</button>`).join('')}</div>
      </div>`;
    }).join('');
    return filas ? `<div class="comp-item-card" style="cursor:default; margin-bottom:18px;"><div class="comp-item-top"><div><span class="comp-code-badge">${c}</span> <span class="comp-item-title">${esc(CAT.competencias[c].corto)}</span></div><span class="comp-guide-tag">Guía ${g}</span></div>${filas}</div>` : '';
  }).join('')).join('');

  const fecha = (E.f.actualizado || {}).sofia;
  $('resumenCal').textContent = !(E.f.hayS && E.f.hayZ) ? 'Se necesitan los reportes de Zajuna y de SOFIA Plus.'
    : `${juicios} juicios por registrar, de ${personas.size} aprendices con las evidencias completas para esos resultados. Según el reporte de SOFIA${fecha ? ' del ' + new Date(fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' }) : ''}.`;
  $('listaCal').innerHTML = html || '<div class="aviso-vacio">No hay juicios pendientes por registrar con este filtro.</div>';
}

/* ---------------- Novedades (solo instructor; pestaña privada de la hoja) ---------------- */
const NOVEDADES = ['Aplazo la formación', 'No volvió / posible deserción', 'Traslado no tramitado', 'Cancelación no tramitada', 'Otro'];
let claveNov = '';        // solo en memoria: se pide otra vez al recargar la página
const filtroNov = { tipo: 'todos', q: '' };

async function llamarNovedades(cambios) {
  const resp = await fetch(CONFIG.SCRIPT_URL, { method: 'POST', body: JSON.stringify({ clave: claveNov, ficha: FICHA, accion: 'novedades', cambios }) });
  const d = await resp.json();
  if (d.estado !== 'ok') throw new Error(d.mensaje || 'error desconocido');
  if (!d.novedades) throw new Error('El script de Google todavía es la versión anterior: falta pegar el código nuevo y publicar una nueva versión.');
  E.nov = {}; d.novedades.forEach(n => { E.nov[n.aprendiz] = n; });
}
function conNovedad() { return E.f.aprendices.filter(a => E.nov && E.nov[a.nombre]); }

function pintarNovedades() {
  const cont = $('contNov');
  if (!E.nov) {
    $('badgeNov').textContent = '🔒';
    cont.innerHTML = `<form class="bloqueo" id="formNov"><i data-lucide="lock" style="width:34px;height:34px;color:var(--accent-primary);"></i>
      <h3 style="margin-top:10px;">Sección protegida</h3>
      <p style="font-size:13px; color:var(--text-muted); margin-top:6px;">Escriba la clave de administrador para ver y registrar las novedades de la ficha ${FICHA}.</p>
      <input type="password" id="claveNov" class="search-input" placeholder="Clave de administrador" autocomplete="off" required>
      <div id="avisoNov" style="min-height:18px; font-size:12.5px; font-weight:700; color:var(--bad); margin-bottom:10px;"></div>
      <button type="submit" class="chip-btn active" style="padding:9px 22px;"><i data-lucide="key-round"></i> Desbloquear</button></form>`;
    return iconos();
  }
  const total = E.f.aprendices.length, con = conNovedad().length;
  $('badgeNov').textContent = con;
  cont.innerHTML = `<div id="resumenNov" style="margin-bottom:14px; font-size:14px;"></div>
    <div class="filter-pills" id="filtrosNov" style="margin-bottom:14px;"></div>
    <div class="roster-controls" style="margin-bottom:14px;"><div class="search-input-wrap"><i data-lucide="search" class="search-icon"></i><input type="text" id="buscarNov" class="search-input" placeholder="Buscar aprendiz por nombre..." value="${esc(filtroNov.q)}"></div></div>
    <div class="table-card"><div class="table-responsive"><table class="roster-table"><thead><tr><th style="width:50px;">#</th><th>Aprendiz</th><th style="width:90px; text-align:center;">Zajuna</th><th style="width:215px;">Novedad</th><th>Observación</th><th style="width:100px;"></th></tr></thead><tbody id="cuerpoNov"></tbody></table></div></div>`;
  pintarResumenNov(); pintarFilasNov(); iconos();
}
function pintarResumenNov() {
  const total = E.f.aprendices.length, con = conNovedad(), porTipo = t => con.filter(a => E.nov[a.nombre].novedad === t).length;
  const fuera = Object.keys(E.nov).length - con.length;
  $('resumenNov').innerHTML = `<b>${con.length}</b> de <b>${total}</b> aprendices (${Datos.pct(con.length, total) || 0}%) tienen alguna novedad.` + (fuera ? ` <span style="color:var(--text-faint)">Hay ${fuera} novedad(es) de aprendices que ya no están en el seguimiento.</span>` : '');
  const chip = (id, texto, n) => `<button class="chip-btn ${filtroNov.tipo === id ? 'active' : ''}" data-fnov="${esc(id)}">${esc(texto)} (${n})</button>`;
  $('filtrosNov').innerHTML = chip('todos', 'Todos', total) + chip('con', 'Con novedad', con.length) + chip('sin', 'Sin novedad', total - con.length) + NOVEDADES.map(t => chip(t, t, porTipo(t))).join('');
  $('badgeNov').textContent = con.length;
}
function pintarFilasNov() {
  const q = Datos.norm(filtroNov.q);
  const filas = E.f.aprendices.map((a, i) => ({ a, i })).filter(({ a }) => {
    const n = E.nov[a.nombre];
    if (q && !Datos.norm(a.nombre).includes(q)) return false;
    return filtroNov.tipo === 'todos' || (filtroNov.tipo === 'con' ? !!n : filtroNov.tipo === 'sin' ? !n : !!n && n.novedad === filtroNov.tipo);
  }).map(({ a, i }) => {
    const n = E.nov[a.nombre], z = Datos.avanceAprendiz(E.f, a, GUIAS).zajuna;
    return `<tr class="${n ? 'fila-nov' : ''}" data-nom="${esc(a.nombre)}"><td class="num col-nowrap" style="color:var(--text-faint); font-weight:700;">${i + 1}</td>
      <td><div class="learner-profile-cell"><div class="avatar-circle">${esc(iniciales(a.nombre))}</div><span class="learner-name-text">${esc(a.nombre)}</span></div></td>
      <td class="num col-nowrap" style="font-weight:700; text-align:center; color:${color(z)};">${pc(z)}</td>
      <td><select class="sel-nov" aria-label="Novedad de ${esc(a.nombre)}"><option value="">Sin novedad</option>${NOVEDADES.map(t => `<option ${n && n.novedad === t ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
      <td><input class="obs-nov" maxlength="200" placeholder="${n ? 'Observación' : ''}" value="${esc(n ? n.observacion : '')}" ${n ? '' : 'disabled'} aria-label="Observación de ${esc(a.nombre)}"></td>
      <td><span class="est-nov"></span></td></tr>`;
  }).join('');
  $('cuerpoNov').innerHTML = filas || '<tr><td colspan="6" style="text-align:center; color:var(--text-faint);">Ningún aprendiz coincide con el filtro.</td></tr>';
}
async function guardarNovedad(fila) {
  const nombre = fila.dataset.nom, sel = fila.querySelector('.sel-nov'), obs = fila.querySelector('.obs-nov'), est = fila.querySelector('.est-nov');
  const decirNov = (t, c) => { est.textContent = t; est.className = 'est-nov ' + (c || ''); };
  obs.disabled = !sel.value;
  if (!sel.value) obs.value = '';
  if (sel.value === 'Otro' && obs.value.trim().length < 3) { decirNov('Escriba qué ocurrió', 'mal'); return obs.focus(); }
  decirNov('Guardando…');
  try {
    await llamarNovedades([{ aprendiz: nombre, novedad: sel.value, observacion: obs.value.trim() }]);
    fila.classList.toggle('fila-nov', !!E.nov[nombre]);
    decirNov('✓ Guardado', 'ok'); pintarResumenNov(); iconos();
  } catch (e) { decirNov('✕ ' + e.message, 'mal'); }
}

/* ---------------- Fases ---------------- */
function cifra(titulo, v, a, b) {
  return `<div style="text-align:right;"><div style="font-size:11px; font-weight:700; color:var(--text-faint); text-transform:uppercase; letter-spacing:.05em;">${titulo}</div><div class="num" style="font-size:20px; font-weight:800; color:${color(v)};">${pc(v)} ${v === null ? '' : `<span style="font-size:12px; color:var(--text-muted);">(${a}/${b})</span>`}</div></div>`;
}
function pintarFases() {
  $('phaseFilter').innerHTML = ['todas'].concat(FASES).map((f, i) => `<button class="chip-btn ${E.fase === f ? 'active' : ''}" data-fase="${f}">${f === 'todas' ? 'Todas las Fases' : 'Fase ' + i + ': ' + f}</button>`).join('');
  const n = E.f.aprendices.length;
  $('phasesContainer').innerHTML = FASES.map((fase, i) => {
    if (E.fase !== 'todas' && E.fase !== fase) return '';
    const gs = GUIAS.filter(g => CAT.guias[g].fase === fase), t = Datos.avanceGrupo(E.f, gs);
    const bloques = competenciasDe(gs).map(c => {
      const v = Datos.avanceGrupo(E.f, gs, c), rs = Datos.raps(gs, c);
      const filas = rs.map(r => {
        const ok = aprobadosRap(r), p = E.f.hayS ? Datos.pct(ok, n) : null;
        const listos = porCalificar(r).length, sinEv = n - ok - listos;
        const chip = (clase, icono, texto) => `<span class="status-badge ${clase}" style="font-size:11px; padding:2px 8px;"><i data-lucide="${icono}"></i> ${texto}</span>`;
        const estado = p === null ? '' : p === 100 ? chip('complete', 'check-circle-2', '100% Al Día')
          : (listos ? chip('info', 'clipboard-check', listos + ' por calificar') : '') + (sinEv ? chip('attention', 'clock', sinEv + ' sin completar') : '');
        return `<div style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-card); padding:10px 14px; border-radius:var(--radius-sm); border:1px solid var(--border); font-size:13px; gap:12px; flex-wrap:wrap;">
          <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:240px;"><span class="rap-code">RAP ${r.split('-')[1]}</span><span style="font-weight:500;">${esc(CAT.raps[r] || '')}</span></div>
          <div style="display:flex; align-items:center; gap:12px;"><span class="num" style="font-weight:700; color:${color(p)};">${p === null ? 'Sin juicios cargados' : `${ok}/${n} Aprobados (${p}%)`}</span>${estado}</div>
        </div>`;
      }).join('');
      return `<div style="background:var(--bg-surface); border:1px solid var(--border); border-radius:var(--radius-lg); padding:20px;">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
          <div style="display:flex; align-items:center; gap:12px;"><span class="comp-code-badge">${c}</span><div><div style="font-weight:700; font-size:15px;">${esc(CAT.competencias[c].corto)}</div><div style="font-size:12px; color:var(--text-muted); margin-top:2px;">${etiquetaGuias(guiasDeComp(c, gs))} · ${rs.length} RAP(s) en esta fase</div></div></div>
          <div style="display:flex; align-items:center; gap:16px;">
            <div class="num" style="font-size:12.5px; font-weight:700;">Zajuna: <span style="color:${color(v.zajuna)};">${pc(v.zajuna)}</span></div>
            <div class="num" style="font-size:12.5px; font-weight:700;">SOFIA: <span style="color:${color(v.sofia)};">${pc(v.sofia)}</span></div>
            <button class="chip-btn" data-comp="${c}" data-tab="all" style="font-size:12px; padding:4px 10px;"><i data-lucide="eye"></i> Detalle</button>
          </div>
        </div>
        <div style="display:grid; gap:8px; margin-top:14px; padding-top:14px; border-top:1px dashed var(--border);">${filas}</div>
      </div>`;
    }).join('');
    return `<div style="background:var(--bg-card); border:1px solid var(--border); border-radius:var(--radius-xl); padding:28px; margin-bottom:36px; box-shadow:var(--shadow-md);">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:16px; padding-bottom:20px; border-bottom:1px solid var(--border); margin-bottom:24px;">
        <div style="display:flex; align-items:center; gap:10px;"><span class="hero-tag" style="margin:0;"><i data-lucide="layers"></i> ${etiquetaGuias(gs)}</span><h2 style="font-size:22px; font-weight:800;">Fase ${i + 1}: ${esc(fase)}</h2></div>
        <div style="display:flex; gap:20px;">${cifra('Evidencias Zajuna', t.zajuna, t.evA, t.evT)}${cifra('Juicios SOFIA Plus', t.sofia, t.rapA, t.rapT)}</div>
      </div>
      <div style="display:grid; gap:20px;">${bloques}</div>
    </div>`;
  }).join('');
}

/* ---------------- Aprendices ---------------- */
// El estado se decide con las evidencias (lo que depende del aprendiz); SOFIA solo cuenta para «Al día»
function estadoAprendiz(v) {
  if ((v.zajuna === null || v.zajuna === 100) && (v.sofia === null || v.sofia === 100)) return '<span class="status-badge complete"><i data-lucide="check-circle-2"></i> 100% Al Día</span>';
  if (v.zajuna === 100) return '<span class="status-badge info"><i data-lucide="clipboard-check"></i> Por calificar</span>';
  if (v.zajuna !== null && v.zajuna < 50) return '<span class="status-badge blocked"><i data-lucide="alert-circle"></i> Requiere Atención</span>';
  return '<span class="status-badge attention"><i data-lucide="clock"></i> En Progreso</span>';
}
function pintarAprendices() {
  const q = Datos.norm($('searchInput').value);
  const filas = E.f.aprendices.filter(a => !q || Datos.norm(a.nombre).includes(q)).map((a, i) => {
    const v = Datos.avanceAprendiz(E.f, a, GUIAS);
    return `<tr data-apr="${esc(a.nombre)}">
      <td class="num col-nowrap" style="color:var(--text-faint); font-weight:700;">${i + 1}</td>
      <td><div class="learner-profile-cell"><div class="avatar-circle">${esc(iniciales(a.nombre))}</div><span class="learner-name-text">${esc(a.nombre)}</span></div></td>
      <td class="num col-nowrap" style="font-weight:700; text-align:center; color:${color(v.zajuna)};">${pc(v.zajuna)}</td>
      <td class="num col-nowrap" style="font-weight:700; text-align:center; color:${color(v.sofia)};">${pc(v.sofia)}</td>
      <td class="col-nowrap">${estadoAprendiz(v)}</td>
    </tr>`;
  }).join('');
  document.querySelector('#rosterTable tbody').innerHTML = filas || `<tr><td colspan="5" style="text-align:center; color:var(--text-faint);">${hayDatos() ? 'Ningún aprendiz coincide con la búsqueda.' : 'Aún no hay datos cargados.'}</td></tr>`;
  $('totalApr').textContent = hayDatos() ? `(${E.f.aprendices.length})` : '';
  iconos();
}

/* ---------------- Ventanas de detalle ---------------- */
const insignia = (clase, icono, texto, titulo) => `<span class="status-badge ${clase}" title="${esc(titulo || texto)}"><i data-lucide="${icono}"></i> ${esc(texto)}</span>`;
function insigniaEv(a, e) {
  const nombre = evCorta(e) + ' · ' + Datos.nombreEvidencia(E.f, e);
  if (a.ev[e] === 'A') return insignia('complete', 'check-circle-2', nombre + ': Aprobada', e);
  if (a.ev[e] === 'D') return insignia('blocked', 'alert-circle', nombre + ': Corregir y reenviar', e);
  return insignia('attention', 'clock', nombre + ': Por entregar o en revisión', e);
}
function insigniaRap(a, r) {
  const n = 'RAP ' + r.split('-')[1], estado = Datos.estadoRap(E.f, a, r);
  if (estado === 'calificado') return insignia('complete', 'check-circle-2', n + ': Aprobado', CAT.raps[r]);
  if (estado === 'porCalificar') return insignia('info', 'clipboard-check', n + ': En espera de calificación', CAT.raps[r]);
  if (a.rap[r] === 'NO APROBADO') return insignia('blocked', 'alert-circle', n + ': No aprobado', CAT.raps[r]);
  return insignia('attention', 'clock', n + ': Completa tus evidencias', CAT.raps[r]);
}
function cajaAprendiz(a, cifraTxt, v, insignias) {
  return `<div class="caja" data-apr="${esc(a.nombre)}"><div class="caja-cab">
    <div style="display:flex; align-items:center; gap:10px;"><div class="avatar-circle" style="width:30px; height:30px; font-size:11px;">${esc(iniciales(a.nombre))}</div><b>${esc(a.nombre)}</b></div>
    <span class="num" style="font-weight:700; color:${color(v)}">${cifraTxt}</span></div><div class="insignias">${insignias}</div></div>`;
}
const todoBien = texto => `<div style="color:var(--good); font-size:13.5px; font-weight:600; padding:14px; background:var(--good-soft); border-radius:12px; border:1px solid var(--good);">${texto}</div>`;

function vistaCompetencia({ c, tab }) {
  const gs = guiasDeComp(c, guiasVista()).length ? guiasDeComp(c, guiasVista()) : guiasDeComp(c, GUIAS);
  const v = Datos.avanceGrupo(E.f, gs, c), evs = Datos.evidencias(E.f, gs, c), rs = Datos.raps(gs, c), n = E.f.aprendices.length;
  const lista = E.f.aprendices.map(a => ({ a, v: Datos.avanceAprendiz(E.f, a, gs, c) }));
  const penZ = E.f.hayZ ? lista.filter(x => x.v.evA < x.v.evT) : [];
  const penS = E.f.aprendices.map(a => ({ a, listos: rs.filter(r => Datos.estadoRap(E.f, a, r) === 'porCalificar') })).filter(x => x.listos.length);
  const caja = (t, icono, titulo, valor, a, b, pen) => `<div class="modal-stat-box" data-mtab="${t}" style="cursor:pointer;"><div class="lbl"><i data-lucide="${icono}"></i> ${titulo}</div><div class="val num" style="color:${color(valor)}">${pc(valor)} ${valor === null ? '' : `(${a}/${b})`}</div><div style="font-size:11.5px; color:var(--text-faint); margin-top:4px;">${pen}</div></div>`;
  const pestana = (t, texto) => `<button class="modal-tab-btn ${tab === t ? 'active' : ''}" data-mtab="${t}">${texto}</button>`;
  const panel = (t, html) => `<div class="modal-tab-content" id="mTab-${t}" style="display:${tab === t ? 'block' : 'none'};">${html}</div>`;

  const raps = rs.map(r => {
    const ok = aprobadosRap(r);
    return `<div class="rap-detail-row"><span class="rap-code">${r.split('-')[1]}</span><span class="rap-name-text">${esc(CAT.raps[r] || '')}</span><span class="num" style="font-weight:700; color:${color(E.f.hayS ? Datos.pct(ok, n) : null)}">${E.f.hayS ? ok + '/' + n + ' Aprobados' : 'Sin juicios'}</span></div>`;
  }).join('');
  const evidencias = evs.map(e => {
    const k = E.f.hayZ ? Datos.conteoEvidencia(E.f, e) : null;
    return `<div class="rap-detail-row"><span class="rap-code">${evCorta(e)}</span><span class="rap-name-text">${esc(Datos.nombreEvidencia(E.f, e))}</span><span class="num" style="font-weight:700; color:${color(k ? Datos.pct(k.A, n) : null)}">${k ? k.A + '/' + n + ' Aprobadas' : 'Sin datos'}</span></div>`;
  }).join('');
  const zajuna = !E.f.hayZ ? '<p>Aún no hay datos de Zajuna.</p>' : !penZ.length ? todoBien('¡Excelente! Todo el grupo completó las evidencias de esta competencia.')
    : penZ.map(x => cajaAprendiz(x.a, `${x.v.evA} / ${x.v.evT} Evidencias`, x.v.zajuna, evs.filter(e => x.a.ev[e] !== 'A').map(e => insigniaEv(x.a, e)).join(''))).join('');
  const calificar = !E.f.hayS ? '<p>Aún no hay datos de SOFIA Plus.</p>' : !penS.length ? '<p>No hay aprendices con las evidencias completas esperando calificación.</p>'
    : penS.map(x => cajaAprendiz(x.a, `${x.listos.length} RAP por calificar`, null, x.listos.map(r => insigniaRap(x.a, r)).join(''))).join('');

  return {
    titulo: CAT.competencias[c].corto,
    sub: `Código: ${c} · ${etiquetaGuias(gs)}`,
    html: `<div class="stat-cards-grid">${caja('zajuna', 'file-check-2', 'Zajuna (Evidencias)', v.zajuna, v.evA, v.evT, penZ.length + ' aprendices sin completar')}${caja('calificar', 'graduation-cap', 'SOFIA Plus (Juicios)', v.sofia, v.rapA, v.rapT, penS.length + ' aprendices por calificar')}</div>
      <div class="modal-tabs">${pestana('all', 'Resultados y evidencias')}${pestana('calificar', `Por calificar (${penS.length})`)}${pestana('zajuna', `Faltan evidencias (${penZ.length})`)}</div>
      ${panel('all', `<div class="modal-sub-title">Resultados de Aprendizaje (RAPs)</div>${raps}<div class="modal-sub-title" style="margin-top:24px;">Evidencias en Zajuna</div>${evidencias || '<p>Sin evidencias en el reporte cargado.</p>'}`)}
      ${panel('calificar', calificar)}${panel('zajuna', zajuna)}`
  };
}

function vistaAprendiz({ nombre }) {
  const a = E.f.aprendices.find(x => x.nombre === nombre);
  if (!a) return { titulo: nombre, sub: '', html: '<p>Sin datos.</p>' };
  const v = Datos.avanceAprendiz(E.f, a, GUIAS);
  const bloque = (c, tab, texto, p, insignias) => `<div class="caja" data-comp="${c}" data-tab="${tab}"><div class="caja-cab"><div><span class="rap-code">${c}</span> <b style="margin-left:6px;">${esc(CAT.competencias[c].corto)}</b></div><span class="num" style="font-weight:700; font-size:13px; color:${color(p)}">${texto}</span></div><div class="insignias">${insignias}</div></div>`;
  let html = `<div class="stat-cards-grid">
    <div class="modal-stat-box"><div class="lbl"><i data-lucide="file-check-2"></i> Zajuna (Evidencias)</div><div class="val num" style="color:${color(v.zajuna)}">${pc(v.zajuna)} ${v.zajuna === null ? '' : `(${v.evA}/${v.evT})`}</div></div>
    <div class="modal-stat-box"><div class="lbl"><i data-lucide="graduation-cap"></i> SOFIA Plus (Juicios)</div><div class="val num" style="color:${color(v.sofia)}">${pc(v.sofia)} ${v.sofia === null ? '' : `(${v.rapA}/${v.rapT})`}</div></div>
  </div>`;
  if (E.f.hayZ) {
    // Primero lo que falta: es lo que el aprendiz viene a buscar
    const faltan = Datos.evidencias(E.f, GUIAS).filter(e => a.ev[e] !== 'A');
    html += `<div class="modal-sub-title"><i data-lucide="list-todo"></i> Lo que falta (${faltan.length})</div>`;
    html += faltan.length ? `<div class="insignias" style="margin-bottom:26px;">${faltan.map(e => insigniaEv(a, e)).join('')}</div>` : todoBien('¡Felicitaciones! No hay evidencias pendientes.');
    html += `<div class="modal-sub-title" style="margin-top:24px;"><i data-lucide="list-checks"></i> Evidencias por competencia</div>`;
    COMPETENCIAS.forEach(c => {
      const evs = Datos.evidencias(E.f, GUIAS, c);
      if (!evs.length) return;
      const vc = Datos.avanceAprendiz(E.f, a, GUIAS, c);
      html += bloque(c, 'zajuna', `${vc.evA}/${vc.evT} Evidencias`, vc.zajuna, evs.map(e => insigniaEv(a, e)).join(''));
    });
  }
  if (E.f.hayS) {
    html += `<div class="modal-sub-title" style="margin-top:28px;"><i data-lucide="graduation-cap"></i> Juicios en SOFIA Plus</div>`;
    COMPETENCIAS.forEach(c => {
      const vc = Datos.avanceAprendiz(E.f, a, GUIAS, c);
      html += bloque(c, 'calificar', `${vc.rapA}/${vc.rapT} Juicios`, vc.sofia, Datos.raps(GUIAS, c).map(r => insigniaRap(a, r)).join(''));
    });
  }
  return { titulo: a.nombre, sub: `Expediente del aprendiz · GDAI Ficha ${FICHA}`, html };
}

function pintarModal() {
  const m = modalActual.tipo === 'comp' ? vistaCompetencia(modalActual) : vistaAprendiz(modalActual);
  $('modalName').textContent = m.titulo;
  $('modalDoc').textContent = m.sub;
  $('modalBody').innerHTML = m.html;
  $('modalBackBtn').style.display = historial.length ? 'inline-flex' : 'none';
  $('modalOverlay').classList.add('open');
  $('modalBody').scrollTop = 0;
  iconos();
}
function abrir(estado) {
  if (modalActual) historial.push(modalActual); else historial.length = 0;
  modalActual = estado; pintarModal();
}
function cerrar() { modalActual = null; historial.length = 0; $('modalOverlay').classList.remove('open'); }

/* ---------------- Actualizar datos (solo instructor) ---------------- */
// Versiones anteriores guardaban el listado en este navegador: se sube a la hoja una vez y se borra de aquí
function leerLegacy() {
  try {
    const d = (JSON.parse(localStorage.getItem(CLAVE_EXCL)) || {})[FICHA];
    return d && (d.documentos.length || d.nombres.length) ? { documentos: new Set(d.documentos), nombres: new Set(d.nombres) } : null;
  } catch (e) { return null; }
}
function borrarLegacy() {
  try { const todo = JSON.parse(localStorage.getItem(CLAVE_EXCL)) || {}; delete todo[FICHA]; localStorage.setItem(CLAVE_EXCL, JSON.stringify(todo)); } catch (e) { /* nada que borrar */ }
}
// Suma el lote al listado de la hoja (pestaña privada) y devuelve el listado completo. Requiere la clave.
async function exclusionesDeLaHoja(clave, lote) {
  const resp = await fetch(CONFIG.SCRIPT_URL, { method: 'POST', body: JSON.stringify({ clave, ficha: FICHA, accion: 'exclusiones', lote: { documentos: Array.from(lote.documentos), nombres: Array.from(lote.nombres) } }) });
  const d = await resp.json();
  if (d.estado !== 'ok') throw new Error('La hoja de Google rechazó la solicitud: ' + (d.mensaje || 'error desconocido'));
  if (!d.excl) throw new Error('El script de Google todavía es la versión anterior: falta pegar el código nuevo y publicar una nueva versión.');
  return { documentos: new Set(d.excl.documentos), nombres: new Set(d.excl.nombres) };
}
function mostrarExcl() {
  $('stDeser').textContent = 'Se guardan en la hoja de Google (privada), no en este navegador. Los archivos nuevos se suman a los ya guardados; no hace falta subir Zajuna ni SOFIA otra vez.';
}
async function leerHoja(archivo) {
  try {
    const wb = XLSX.read(new Uint8Array(await archivo.arrayBuffer()), { type: 'array' });
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
  } catch (e) { throw new Error('El archivo ' + archivo.name + ' no es una hoja de cálculo válida.'); }
}
function decir(html, tipo) {
  const a = $('cargaAviso');
  a.style.display = 'block';
  a.style.background = tipo === 'mal' ? 'var(--bad-soft)' : tipo === 'ok' ? 'var(--good-soft)' : 'var(--accent-soft)';
  a.style.color = tipo === 'mal' ? 'var(--bad)' : tipo === 'ok' ? 'var(--good)' : 'var(--text-main)';
  a.innerHTML = html;
}
async function procesarCarga() {
  const aZ = $('fZajuna').files[0], aS = $('fSofia').files[0], archivosD = Array.from($('fDeser').files), clave = $('fClave').value;
  if (!aZ && !aS && !archivosD.length) return decir('Seleccione al menos un reporte, o uno o varios archivos de deserción.', 'mal');
  if (!clave) return decir('Escriba la clave de administrador.', 'mal');
  $('btnProcesar').disabled = true; decir('Procesando…', 'info');
  try {
    const previo = E.crudo, avisos = [];
    const antes = new Set(E.f.aprendices.map(a => Datos.claveNombre(a.nombre)));
    let deArchivos = Datos.vacio();
    for (const arch of archivosD) {
      if (/Ficha_\d+/i.test(arch.name) && !arch.name.includes(FICHA)) throw new Error('«' + arch.name + '» es de otra ficha. Este sitio es de la ' + FICHA + '.');
      const lista = Datos.parsearDesercion(await arch.text());
      if (!lista.documentos.size) throw new Error('No encontré aprendices en «' + arch.name + '». Debe ser una tabla con número y nombre de cada aprendiz, como Ficha_' + FICHA + '_desercion.md.');
      deArchivos = Datos.unirDesercion(deArchivos, lista);
    }
    const legacy = leerLegacy();
    decir('Consultando el listado de deserción en la hoja de Google…', 'info');
    const excl = await exclusionesDeLaHoja(clave, legacy ? Datos.unirDesercion(deArchivos, legacy) : deArchivos);
    if (legacy) borrarLegacy();
    // Subir reportes completos sin listado devolvería a quienes ya se habían retirado: se pide confirmar con un segundo clic
    if (!excl.documentos.size && !excl.nombres.size && (aZ || aS) && !E.sinLista) {
      E.sinLista = true;
      decir('La hoja de Google no tiene ningún listado de deserción de esta ficha: los aprendices retirados volverían a aparecer. Agregue el archivo de deserción, o pulse «Procesar y Actualizar» otra vez si esta ficha no tiene deserciones.', 'mal');
      $('btnProcesar').disabled = false; return;
    }

    let sofia = null, zajuna = null, porDoc = null, nombres = {};
    if (aS) {
      const filas = await leerHoja(aS);
      const cabecera = filas.slice(0, 12).map(r => r.join(' ')).join(' ');
      if (/Ficha de Caracterizaci/i.test(cabecera) && !cabecera.includes(FICHA)) throw new Error('El reporte de SOFIA no corresponde a la ficha ' + FICHA + '.');
      const r = Datos.limpiarSofia(filas, excl);
      sofia = r.matriz; porDoc = r.porDocumento; nombres = r.nombres; avisos.push(...r.avisos);
      if (r.excluidos) avisos.push(r.excluidos + ' aprendices en deserción excluidos de SOFIA.');
    } else if (previo.sofia) previo.sofia.slice(1).forEach(f => { nombres[f[0]] = f[1]; });
    if (aZ) {
      const r = Datos.limpiarZajuna(await leerHoja(aZ), porDoc, nombres, excl);
      // El reporte de Zajuna no dice la ficha: se comprueba que los nombres coincidan con los ya cargados
      const conocidos = new Set(Object.keys(nombres).map(Datos.norm));
      if (conocidos.size) {
        const coinciden = r.matriz.slice(1).filter(f => conocidos.has(Datos.norm(f[0]))).length;
        if (coinciden < (r.matriz.length - 1) / 2) throw new Error('La mayoría de los nombres de ese reporte de Zajuna no están en la ficha ' + FICHA + '. Revise que sea el archivo correcto.');
      }
      zajuna = r.matriz; avisos.push(...r.avisos);
      if (r.excluidos) avisos.push(r.excluidos + ' aprendices en deserción excluidos de Zajuna.');
    }

    const ahora = new Date().toISOString();
    const nuevo = {
      zajuna: zajuna || Datos.quitarExcluidos(previo.zajuna, excl) || null,
      sofia: sofia || Datos.quitarExcluidos(previo.sofia, excl) || null,
      actualizado: Object.assign({}, previo.actualizado, zajuna ? { zajuna: ahora } : {}, sofia ? { sofia: ahora } : {})
    };
    // De un reporte ya guardado solo se reenvía lo que la limpieza de deserciones realmente cambió
    const cambiada = (vieja, limpia) => vieja && limpia && limpia.length !== vieja.length ? limpia : null;
    const envioZ = zajuna || cambiada(previo.zajuna, nuevo.zajuna), envioS = sofia || cambiada(previo.sofia, nuevo.sofia);
    if (envioZ || envioS) {
      decir('Guardando en la hoja de Google…', 'info');
      const resp = await fetch(CONFIG.SCRIPT_URL, { method: 'POST', body: JSON.stringify({ clave, ficha: FICHA, zajuna: envioZ, sofia: envioS, soloLimpieza: !zajuna && !sofia }) });
      const d = await resp.json();
      if (d.estado !== 'ok') throw new Error('La hoja de Google rechazó la carga: ' + (d.mensaje || 'error desconocido'));
    }
    E.crudo = nuevo; guardarLocal(); recalcular(); pintar();
    if (archivosD.length) {
      const retirados = [...deArchivos.nombres].filter(n => antes.has(n)).length, otros = deArchivos.nombres.size - retirados;
      avisos.unshift((retirados === 1 ? '1 aprendiz retirado' : retirados + ' aprendices retirados') + ' del seguimiento' + (otros ? '; ' + otros + (otros === 1 ? ' del listado no estaba' : ' del listado no estaban') + ' en el dashboard (ya estaba fuera o el nombre no coincide).' : '.'));
      $('fDeser').value = ''; $('stDeser').textContent = ''; mostrarExcl();
    }
    avisos.push('Listado de deserción guardado en la hoja de Google: ' + excl.nombres.size + ' aprendices en total.');
    decir(`Listo: ${E.f.aprendices.length} aprendices activos. Guardado en la hoja de Google.<br>• ` + avisos.map(esc).join('<br>• '), 'ok');
  } catch (e) { decir(esc(e.message), 'mal'); }
  E.sinLista = false;
  $('btnProcesar').disabled = false;
}

/* ---------------- Pintado y eventos ---------------- */
function pintar() {
  $('avisoDatos').textContent = hayDatos() ? '' : 'Aún no hay datos cargados para esta ficha.';
  $('badgeComp').textContent = COMPETENCIAS.length;
  $('badgeFases').textContent = FASES.length + ' Fases';
  $('badgeApr').textContent = hayDatos() ? E.f.aprendices.length : '—';
  const a = E.f.actualizado || {}, ultima = [a.zajuna, a.sofia].filter(Boolean).sort().pop();
  $('corte').textContent = ultima ? new Date(ultima).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : 'sin datos';
  pintarResumen(); pintarCalificar(); pintarCompetencias(); pintarFases(); pintarAprendices(); pintarNovedades();
  if (modalActual) pintarModal();
  iconos();
}
function verVista(v) {
  document.querySelectorAll('.nav-button').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  $('sidebar').classList.remove('open');
  window.scrollTo(0, 0);
}

document.addEventListener('click', ev => {
  if (ev.target === $('modalOverlay')) return cerrar();
  if (ev.target === $('cargaOverlay')) return $('cargaOverlay').classList.remove('open');
  const t = ev.target.closest('[data-view],[data-guia],[data-fase],[data-mtab],[data-copiar],[data-comp],[data-apr],[data-elegir],[data-fnov],#modalClose,#modalBackBtn,#mobileMenuBtn,#btnActualizar,#cargaClose,#btnProcesar,#btnSincronizar');
  if (!t) return;
  const d = t.dataset;
  if (t.id === 'modalClose') return cerrar();
  if (t.id === 'modalBackBtn') { modalActual = historial.pop(); return pintarModal(); }
  if (t.id === 'mobileMenuBtn') return $('sidebar').classList.toggle('open');
  if (t.id === 'btnActualizar') return $('cargaOverlay').classList.add('open');
  if (t.id === 'cargaClose') return $('cargaOverlay').classList.remove('open');
  if (t.id === 'btnProcesar') return procesarCarga();
  if (t.id === 'btnSincronizar') return sincronizar().then(ok => decir(ok ? 'Datos sincronizados con la hoja de Google.' : 'No se pudo conectar con la hoja de Google.', ok ? 'ok' : 'mal'));
  if (d.elegir) return $(d.elegir).click();
  if (d.fnov) { filtroNov.tipo = d.fnov; pintarResumenNov(); pintarFilasNov(); return iconos(); }
  if (d.view) return verVista(d.view);
  if (d.guia) { E.guia = d.guia; pintarCalificar(); pintarCompetencias(); return iconos(); }
  if (d.copiar) {
    const nombres = porCalificar(d.copiar).map(a => a.nombre).join('\n');
    const avisar = texto => { t.textContent = texto; };
    return navigator.clipboard.writeText(nombres).then(() => avisar('¡Copiado!'), () => avisar('No se pudo copiar'));
  }
  if (d.fase) { E.fase = d.fase; pintarFases(); return iconos(); }
  if (d.mtab) {
    if (modalActual) modalActual.tab = d.mtab;
    document.querySelectorAll('.modal-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.mtab === d.mtab));
    return document.querySelectorAll('.modal-tab-content').forEach(p => { p.style.display = p.id === 'mTab-' + d.mtab ? 'block' : 'none'; });
  }
  if (d.apr) return abrir({ tipo: 'apr', nombre: d.apr });
  if (d.comp) return abrir({ tipo: 'comp', c: d.comp, tab: d.tab || 'all' });
});
document.addEventListener('input', ev => { if (ev.target.id === 'searchInput') pintarAprendices(); });
document.addEventListener('change', ev => {
  const estado = ev.target.dataset.estado;
  if (estado && ev.target.files[0]) {
    const n = ev.target.files.length;
    $(estado).textContent = n > 1 ? '✓ ' + n + ' archivos listos' : '✓ Archivo listo: ' + ev.target.files[0].name;
    if (ev.target.id === 'fDeser') E.sinLista = false;
  }
});
['dragover', 'drop'].forEach(tipo => document.addEventListener(tipo, ev => {
  const caja = ev.target.closest && ev.target.closest('.upload-dropzone-box');
  if (!caja) return;
  ev.preventDefault();
  if (tipo !== 'drop') return;
  const entrada = caja.querySelector('input[type=file]');
  entrada.files = ev.dataTransfer.files;
  entrada.dispatchEvent(new Event('change', { bubbles: true }));
}));
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { cerrar(); $('cargaOverlay').classList.remove('open'); } });

document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'formNov') return;
  ev.preventDefault();
  claveNov = $('claveNov').value;
  const aviso = $('avisoNov'); aviso.style.color = 'var(--text-muted)'; aviso.textContent = 'Verificando…';
  try { await llamarNovedades([]); pintarNovedades(); }
  catch (e) { claveNov = ''; aviso.style.color = 'var(--bad)'; aviso.textContent = e.message; }
});
document.addEventListener('change', ev => {
  const fila = ev.target.closest && ev.target.closest('tr[data-nom]');
  if (fila && ev.target.closest('#cuerpoNov')) guardarNovedad(fila);
});
document.addEventListener('input', ev => {
  if (ev.target.id !== 'buscarNov') return;
  filtroNov.q = ev.target.value; pintarFilasNov(); iconos();
});

document.title = `Seguimiento GDAI ${FICHA} — Dashboard`;
document.querySelectorAll('[data-ficha]').forEach(el => { el.textContent = FICHA; });
$('hubLink').href = CONFIG.HUB_URL;
leerLocal(); recalcular(); mostrarExcl(); pintar(); sincronizar();
