/* Interfaz de la versión en pruebas. El motor está en npl.js. */
(function () {
  "use strict";
  var N = window.FidelisNpl;
  var E = window.FidelisEngine;
  var Io = window.FidelisIo;
  var store = window.FidelisStore.memoria();

  var state = {
    view: "panel",
    uid: "",
    globals: N.defaults(),
    assets: N.ejemplo(),
    msg: "Se muestran DATOS DE EJEMPLO, ficticios.",
    filtroColor: "",
    filtroProv: "",
    sortKey: "id",
    sortDir: 1,
    confirmEjemplo: false
  };

  function load() {
    var saved = store.load();
    if (!saved || saved.app !== "fidelis-ops" || !Array.isArray(saved.assets)) return;
    state.globals = N.mergeGlobals(saved.globals);
    state.assets = saved.assets;
    state.msg = "Se han recuperado los datos guardados en este navegador.";
  }

  function persist() {
    try {
      store.save(Io.instantanea(state.globals, state.assets));
      state.msg = "Guardado en este navegador.";
    } catch (e) {
      state.msg = "No se ha podido guardar en este navegador.";
    }
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function euro(n) { return n == null || !isFinite(n) ? "—" : E.fmtEuro(n); }
  function pct(n) { return n == null || !isFinite(n) ? "—" : E.fmtPct(n * 100); }

  function results() { return N.cartera(state.assets, state.globals); }
  function byUid(uid) {
    var list = results();
    for (var i = 0; i < list.length; i++) if (list[i].uid === uid) return list[i];
    return null;
  }

  function download(name, data, type) {
    var blob = new Blob([data], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function areas() {
    return [
      { id: "npl", titulo: "NPL", texto: "Adquisición de deuda hipotecaria. Es el módulo abierto en esta versión." },
      { id: "subastas", titulo: "Subastas", texto: "Judiciales y administrativas. Próximamente: aún no hay análisis." },
      { id: "reo", titulo: "REO", texto: "Adquisición de inmuebles. Próximamente: aún no hay análisis." },
      { id: "ocupados", titulo: "Ocupados", texto: "Activos ocupados. Próximamente: aún no hay análisis." },
      { id: "alquiler", titulo: "Alquiler", texto: "Rentabilidad por alquiler. Próximamente: aún no hay análisis." },
      { id: "reforma", titulo: "Compra, reforma y venta", texto: "Próximamente: aún no hay análisis." }
    ];
  }

  function viewPanel() {
    var html = '<section class="card"><h2>Áreas de inversión</h2><p>Solo NPL está operativo. Las otras cinco áreas se mostrarán cuando existan; no hay acciones a medias.</p><div class="areas">';
    areas().forEach(function (a) {
      html += '<article class="area' + (a.id === "npl" ? " area-open" : "") + '"><h3>' + esc(a.titulo) + "</h3><p>" + esc(a.texto) + "</p>";
      if (a.id === "npl") html += '<a class="btn primary" href="#/npl">Abrir NPL</a>';
      else html += '<p class="soon">Próximamente</p>';
      html += "</article>";
    });
    html += '</div><p class="note">La versión anterior del analizador sigue en <a href="../fidelis-v1/">fidelis-v1</a>.</p></section>';
    return html;
  }

  function viewCartera() {
    var all = results();
    var provs = {};
    all.forEach(function (r) { if (r.asset.vals.provincia) provs[r.asset.vals.provincia] = true; });
    var rows = all.filter(function (r) {
      if (state.filtroColor && r.semaforo.color !== state.filtroColor) return false;
      if (state.filtroProv && r.asset.vals.provincia !== state.filtroProv) return false;
      return true;
    });
    rows.sort(function (a, b) {
      var fa = N.fila(a), fb = N.fila(b);
      var va = fa[state.sortKey], vb = fb[state.sortKey];
      if (typeof va === "string" || typeof vb === "string") return String(va || "").localeCompare(String(vb || ""), "es") * state.sortDir;
      va = va == null ? -Infinity : va;
      vb = vb == null ? -Infinity : vb;
      return (va - vb) * state.sortDir;
    });
    var html = '<p class="navline"><a href="#/">Panel</a> · <a href="#/npl/parametros">Gastos, honorarios y plazos</a></p>';
    html += '<section class="card"><h2>Cartera NPL</h2>';
    if (state.assets.some(function (a) { return a.ejemplo; })) html += '<p class="banner banner-warning">DATOS DE EJEMPLO (ficticios). No son operaciones reales.</p>';
    html += '<p id="save-msg">' + esc(state.msg) + "</p>";
    html += '<div class="btn-row">';
    html += '<button type="button" class="primary" id="btn-ejemplo">' + (state.confirmEjemplo ? "Confirmar: cargar ejemplo" : "Cargar datos de ejemplo") + "</button>";
    html += '<button type="button" id="btn-excel">Exportar Excel</button>';
    html += '<button type="button" id="btn-pdf">Exportar PDF</button>';
    html += '<button type="button" id="btn-json">Exportar copia JSON</button>';
    html += '<button type="button" id="btn-borrar">Borrar datos guardados</button>';
    html += "</div>";
    html += '<div class="grid-2"><label class="field"><span>Semáforo</span><select id="filtro-color"><option value="">Todos</option><option value="verde">Verde</option><option value="amarillo">Amarillo</option><option value="rojo">Rojo</option><option value="gris">Gris</option></select></label>';
    html += '<label class="field"><span>Provincia</span><select id="filtro-prov"><option value="">Todas</option>';
    Object.keys(provs).sort().forEach(function (p) { html += '<option value="' + esc(p) + '">' + esc(p) + "</option>"; });
    html += "</select></label></div>";
    html += '<p class="scroll-hint">Deslice la tabla hacia los lados.</p><div class="table-scroll"><table><thead><tr>';
    [["id", "Activo"], ["localizacion", "Localización"], ["deuda", "Deuda"], ["precioSolicitado", "Precio fondo"], ["oferta", "Recomendado"], ["maximo", "Máximo"], ["semaforo", "Semáforo"]].forEach(function (col) {
      html += '<th><button type="button" class="sort" data-sort="' + col[0] + '">' + esc(col[1]) + "</button></th>";
    });
    html += "</tr></thead><tbody>";
    rows.forEach(function (r) {
      var f = N.fila(r);
      html += "<tr><td><a href=\"#/npl/" + encodeURIComponent(r.uid) + "\">" + esc(f.id) + "</a>" + (r.ejemplo ? " · ejemplo" : "") + (r.duplicado ? " · duplicado" : "") + "</td>";
      html += "<td>" + esc(f.localizacion) + "</td><td class=\"num\">" + esc(euro(f.deuda)) + "</td><td class=\"num\">" + esc(euro(f.precioSolicitado)) + "</td><td class=\"num\">" + esc(euro(f.oferta)) + "</td><td class=\"num\">" + esc(euro(f.maximo)) + "</td>";
      html += '<td><span class="status status-' + esc(r.semaforo.color) + '">' + esc(r.semaforo.titulo) + "</span></td></tr>";
    });
    html += "</tbody></table></div>";
    html += "<h3>Incorporar cinta</h3><p>Excel, CSV o texto pegado. El PDF y las notas simples no se leen en esta versión: hace falta OCR y revisión jurídica.</p>";
    html += '<textarea id="paste" placeholder="ID;Municipio;Deuda reclamada;Valor de subasta;Fase procesal"></textarea>';
    html += '<div class="btn-row"><button type="button" class="primary" id="btn-pegar">Incorporar texto</button>';
    html += '<label class="btn">Excel o CSV<input id="file-tabla" type="file" accept=".xlsx,.xls,.csv,text/csv" hidden></label></div>';
    html += '<label class="btn">Importar copia JSON<input id="file-json" type="file" accept="application/json,.json" hidden></label>';
    html += "</section>";
    return html;
  }

  function viewFicha(r) {
    if (!r) return '<section class="card"><p>No está esa operación.</p><a href="#/npl">Volver</a></section>';
    var v = r.asset.vals || {};
    var html = '<p class="navline"><a href="#/">Panel</a> · <a href="#/npl">Cartera</a> · <a href="#/npl/parametros">Gastos y plazos</a></p>';
    html += '<section class="card"><h2>' + esc(v.id || r.uid) + "</h2>";
    if (r.ejemplo) html += '<p class="banner banner-warning">DATOS DE EJEMPLO (ficticios)</p>';
    html += '<p><span class="status status-' + esc(r.semaforo.color) + '">' + esc(r.semaforo.titulo) + "</span></p>";
    html += "<p>" + esc(r.semaforo.avisos.join(" ") || "Sin avisos adicionales.") + "</p>";
    if (r.semaforo.faltas.length) html += "<p><strong>Pendiente:</strong> " + esc(r.semaforo.faltas.join("; ")) + "</p>";
    html += '<div class="metrics">';
    html += metric("Oferta inicial", euro(r.inicial));
    html += metric("Precio recomendado", euro(r.recomendado));
    html += metric("Máximo admisible", euro(r.maximo));
    html += metric("Precio del fondo", euro(r.precioFondo));
    html += "</div>";
    if (r.noViable) html += '<p class="banner banner-warning">' + esc(r.noViableTexto) + "</p>";
    html += "<h3>Valoración</h3><p>Conservador " + esc(euro(r.valoracion.conservador)) + " · Razonable " + esc(euro(r.valoracion.razonable)) + " · Optimista " + esc(euro(r.valoracion.optimista)) + "</p>";
    html += "<p class=\"note\">" + esc(r.valoracion.fuente) + " " + esc(r.valoracion.fecha) + ". Confianza: " + esc(r.valoracion.confianza) + ". Tipo: " + esc(r.valoracion.tipo) + ".</p>";
    html += "<p class=\"note\">" + esc(r.orientativo.texto) + (r.orientativo.precio == null ? "" : " Importe orientativo " + euro(r.orientativo.precio) + ", que no fija la oferta.") + "</p>";
    html += '<div class="grid-2">';
    html += '<label class="field"><span>Precio solicitado por el fondo</span><input id="edit-precio" value="' + esc(v.precioPedido || "") + '"></label>';
    html += '<label class="field"><span>Régimen de adjudicación</span><select id="edit-norma">';
    N.NORMATIVAS.forEach(function (n) {
      html += '<option value="' + esc(n.key) + '"' + (r.asset.normativa === n.key ? " selected" : "") + ">" + esc(n.label) + "</option>";
    });
    html += "</select></label></div>";
    html += chart(r);
    html += "<h3>Escenarios</h3>";
    ["A", "B", "C", "D", "E", "F"].forEach(function (id) {
      var e = r.escenarios[id];
      html += "<article class=\"block\"><h3>" + esc(e.nombre) + "</h3>";
      if (!e.disponible) html += "<p>" + esc(e.motivo || "No calculado.") + "</p>";
      else {
        html += "<p>Ingreso " + esc(euro(e.ingreso)) + " (" + esc(e.ingresoTipo) + "). Desembolso " + esc(euro(e.desembolso)) + ". Beneficio antes de impuestos " + esc(euro(e.antes)) + ". Anualizada " + esc(pct(e.tir)) + ".</p>";
        html += "<p class=\"note\">" + esc(e.ingresoTexto || "") + "</p>";
        if (e.adjudicacionTexto) html += "<p class=\"note\">" + esc(e.adjudicacionTexto) + "</p>";
      }
      html += "</article>";
    });
    html += bloquePosesion(r);
    html += bloqueRiesgos(r);
    html += bloqueSimulacion(r);
    html += "<h3>Diez preguntas</h3>";
    r.preguntas.forEach(function (p) {
      html += "<article class=\"block\"><h3>" + p.n + ". " + esc(p.pregunta) + "</h3><p>" + esc(p.respuesta) + "</p></article>";
    });
    html += '<div class="btn-row"><button type="button" id="btn-pdf-ficha">PDF de la ficha</button></div>';
    html += "</section>";
    return html;
  }

  var CAMPOS = {
    costes: [
      ["abogado", "Abogado (€)"], ["procurador", "Procurador (€)"], ["notaria", "Notaría (€)"], ["registro", "Registro (€)"],
      ["impuestosPct", "ITP/AJD de la adquisición (%)"], ["ibiMes", "IBI (€/mes)"], ["comunidadMes", "Comunidad (€/mes)"],
      ["derramas", "Derramas (€)"], ["negociacion", "Negociación posesoria (€)"], ["posesion", "Recuperación de posesión (€)"],
      ["reforma", "Reforma (€)"], ["suministrosMes", "Suministros (€/mes)"], ["segurosMes", "Seguros (€/mes)"],
      ["mantenimientoMes", "Mantenimiento (€/mes)"], ["financiacionPct", "Financiación (% anual sobre el precio de la deuda)"],
      ["comercializacionPct", "Comercialización (% de la venta)"], ["imprevistosPct", "Imprevistos (% de los gastos)"],
      ["cesionGastos", "Gastos de la cesión de remate (€)"]
    ],
    honorarios: [
      ["fordiaFijo", "Fordia Capital, fijo (€)"], ["exonerisFijo", "Exoneris Consulting, fijo (€)"],
      ["fordiaPctDeuda", "Fordia Capital (% del precio de la deuda)"], ["exonerisPctDeuda", "Exoneris Consulting (% del precio de la deuda)"],
      ["fordiaPctVenta", "Fordia Capital (% de la venta)"], ["exonerisPctVenta", "Exoneris Consulting (% de la venta)"],
      ["impuestoSociedadesPct", "Impuesto sobre el beneficio (%)"]
    ],
    plazos: [
      ["demanda", "Demanda presentada"], ["admitida", "Demanda admitida"], ["requerimiento", "Requerimiento"],
      ["oposicion", "Oposición"], ["resolucion", "Resolución de la oposición"], ["certificacion", "Certificación de cargas"],
      ["solicitud", "Solicitud de subasta"], ["acordada", "Subasta acordada"], ["publicada", "Subasta publicada"],
      ["finalizada", "Subasta finalizada"], ["decreto", "Decreto de adjudicación"], ["cesion", "Cesión de remate"],
      ["posesion", "Entrega de posesión"], ["acuerdo", "Acuerdo con el deudor"], ["dacion", "Dación"],
      ["cobro", "Cobro tras la subasta"], ["venta", "Venta del inmueble"], ["reforma", "Reforma"], ["cesionMeses", "Formalizar la cesión"]
    ],
    estres: [
      ["mesesRetraso", "Retraso procesal añadido (meses)"],
      ["gastosExtraPct", "Incremento de gastos (%)"]
    ],
    objetivos: [
      ["capitalDisponible", "Capital disponible (€)"], ["beneficioMin", "Beneficio mínimo (€)"],
      ["roiMin", "Rentabilidad neta mínima (%)"], ["tirMin", "Rentabilidad anualizada mínima (%)"],
      ["plazoMax", "Plazo máximo (meses)"]
    ]
  };

  function camposGrupo(grupo, nota) {
    var html = '<section class="card" id="grupo-' + grupo + '"><h2>' + esc({
      costes: "Gastos de la operación",
      honorarios: "Honorarios Fordia y Exoneris",
      plazos: "Plazos estimados",
      estres: "Retraso e incremento de gastos",
      objetivos: "Objetivos del inversor"
    }[grupo]) + "</h2><p class=\"note\">" + esc(nota) + "</p><div class=\"grid-2\">";
    CAMPOS[grupo].forEach(function (par) {
      var val = state.globals[grupo][par[0]] || "";
      html += '<label class="field"><span>' + esc(par[1]) + '</span><input id="g-' + grupo + "-" + par[0] + '" data-g="' + grupo + '" data-k="' + par[0] + '" inputmode="decimal" value="' + esc(val) + '"></label>';
    });
    html += "</div></section>";
    return html;
  }

  function viewParams() {
    var html = '<p class="navline"><a href="#/">Panel</a> · <a href="#/npl">Cartera</a></p>';
    html += '<p id="save-msg">' + esc(state.msg) + "</p>";
    html += camposGrupo("costes", "Importes de ejemplo, editables. No son tarifas. Si el ITP/AJD se deja vacío, el impuesto de adquisición queda pendiente y la operación no puede quedar en verde.");
    html += camposGrupo("honorarios", "Sin importe obligatorio. Vacío significa que no se aplica. El impuesto sobre el beneficio, si se informa, calcula el resultado después de impuestos.");
    html += camposGrupo("plazos", "Estimación interna para la simulación. No son plazos legales del juzgado.");
    html += camposGrupo("estres", "Se suma a la rebaja del precio de venta en la ficha. Cero significa que no hay retraso ni gastos extra.");
    html += camposGrupo("objetivos", "El precio máximo es el más alto que aún cumple estos objetivos. Vacío en capital disponible significa que no hay tope de capital.");
    html += '<section class="card"><button type="button" id="btn-reset-param">Restablecer parámetros de ejemplo</button></section>';
    return html;
  }

  function bloquePosesion(r) {
    var p = Object.assign({ situacion: "desconocida", comprobado: false, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "", administrador: "", conservacion: "", fotosNota: "", valorVisita: "", observaciones: "" }, r.asset.posesion || {});
    var html = '<h3 id="posesion">Situación posesoria</h3><p class="note">Lo escrito aquí no es una visita mientras no se marque como comprobado. En esta fase no se suben fotografías.</p><div class="grid-2">';
    html += '<label class="field"><span>Situación</span><select id="pos-situacion" data-pos="situacion">';
    N.POSESIONES.forEach(function (op) {
      html += '<option value="' + esc(op.key) + '"' + (p.situacion === op.key ? " selected" : "") + ">" + esc(op.label) + "</option>";
    });
    html += '</select></label>';
    html += '<label class="switch"><input id="pos-comprobado" type="checkbox" data-pos="comprobado"' + (p.comprobado ? " checked" : "") + '><span>Comprobado presencialmente o con documento</span></label>';
    [["contacto", "Contacto con el propietario"], ["negociaciones", "Negociaciones"], ["preacuerdos", "Preacuerdos"], ["vecinos", "Información de vecinos"], ["administrador", "Administrador de fincas"], ["conservacion", "Estado de conservación"], ["fotosNota", "Nota sobre fotografías (sin archivo)"], ["valorVisita", "Valoración presencial (€)"], ["observaciones", "Observaciones del técnico"]].forEach(function (par) {
      html += '<label class="field"><span>' + esc(par[1]) + '</span><input id="pos-' + par[0] + '" data-pos="' + par[0] + '" value="' + esc(p[par[0]] || "") + '"></label>';
    });
    html += '</div><label class="field"><span>¿Las cargas informadas subsisten tras la adjudicación?</span><select id="cargas-subsisten" data-cargas="1">';
    [["pendiente", "Pendiente de verificar"], ["si", "Sí, hay que pagarlas"], ["no", "No subsisten"]].forEach(function (op) {
      html += '<option value="' + op[0] + '"' + ((r.asset.cargasSubsisten || "pendiente") === op[0] ? " selected" : "") + ">" + esc(op[1]) + "</option>";
    });
    html += "</select></label>";
    return html;
  }

  function bloqueRiesgos(r) {
    var html = '<h3 id="riesgos">Riesgos jurídicos y procesales</h3><p class="note">Cada riesgo explica su efecto y el documento que haría falta para descartarlo. No se da ninguno por descartado si nadie lo ha marcado.</p>';
    r.riesgos.forEach(function (riesgo) {
      html += '<details class="risk"><summary>' + esc(riesgo.label) + "</summary>";
      html += '<label class="field"><span>Estado</span><select data-riesgo="' + esc(riesgo.id) + '">';
      [["no_consta", "Sin revisar"], ["descartado", "Descartado"], ["posible", "Posible"], ["acreditado", "Acreditado"]].forEach(function (op) {
        html += '<option value="' + op[0] + '"' + (riesgo.estado === op[0] ? " selected" : "") + ">" + esc(op[1]) + "</option>";
      });
      html += "</select></label>";
      html += "<p>" + esc(riesgo.explicacion) + "</p><p><strong>Impacto:</strong> " + esc(riesgo.impacto) + "</p><p><strong>Para descartarlo:</strong> " + esc(riesgo.documentos) + "</p></details>";
    });
    return html;
  }

  function bloqueSimulacion(r) {
    var asset = r.asset;
    var precio = r.recomendado != null ? r.recomendado : r.precioFondo;
    var html = '<section id="simulacion"><h3>Simulación temporal y estrés</h3>';
    html += "<p class=\"note\">Horizontes del escenario de referencia. Si el plazo es más corto que la salida estimada, todavía no hay ingreso. La rebaja del precio es sobre el valor conservador.</p>";
    html += '<div class="grid-2">';
    html += '<label class="field"><span>Retraso añadido (meses)</span><input id="g-estres-mesesRetraso" data-g="estres" data-k="mesesRetraso" inputmode="decimal" value="' + esc(state.globals.estres.mesesRetraso || "") + '"></label>';
    html += '<label class="field"><span>Incremento de gastos (%)</span><input id="g-estres-gastosExtraPct" data-g="estres" data-k="gastosExtraPct" inputmode="decimal" value="' + esc(state.globals.estres.gastosExtraPct || "") + '"></label>';
    html += "</div>";
    if (precio == null) return html + "<p>Sin precio recomendado ni precio del fondo no se simula el beneficio.</p></section>";
    var hs = N.horizontes(asset, state.globals, precio);
    html += '<div class="table-scroll"><table><thead><tr><th>Horizonte</th><th class="num">Salida</th><th class="num">Capital</th><th class="num">Beneficio</th><th class="num">Anualizada</th></tr></thead><tbody>';
    hs.forEach(function (h) {
      var e = h.escenario;
      html += "<tr><td>" + h.meses + " meses</td><td>" + (!e.disponible ? "No calculable" : e.salidaRealizada ? "Realizada" : "Aún no") + "</td><td class=\"num\">" + esc(euro(e.desembolso)) + "</td><td class=\"num\">" + esc(euro(e.antes)) + "</td><td class=\"num\">" + esc(pct(e.tir)) + "</td></tr>";
    });
    html += "</tbody></table></div>";
    var est = N.estresVenta(asset, state.globals, precio);
    html += "<p class=\"note\">Rebaja del valor de venta, aplicando el retraso y el incremento de gastos de arriba.</p>";
    html += '<div class="table-scroll"><table><thead><tr><th>Precio de venta</th><th class="num">Ingreso</th><th class="num">Beneficio</th><th class="num">Meses</th></tr></thead><tbody>';
    est.forEach(function (row) {
      var etiqueta = row.factor === 1 ? "Sin rebaja" : "−" + Math.round((1 - row.factor) * 100) + " %";
      html += "<tr><td>" + etiqueta + "</td><td class=\"num\">" + esc(euro(row.escenario.ingreso)) + "</td><td class=\"num\">" + esc(euro(row.escenario.antes)) + "</td><td class=\"num\">" + esc(row.escenario.meses == null ? "—" : String(row.escenario.meses)) + "</td></tr>";
    });
    html += "</tbody></table></div></section>";
    return html;
  }

  function metric(label, value) {
    return '<article class="metric"><p class="metric-value">' + esc(value) + '</p><p class="metric-label">' + esc(label) + "</p></article>";
  }

  function chart(r) {
    var ids = ["A", "B", "C", "D", "E", "F"];
    var vals = ids.map(function (id) {
      var e = r.escenarios[id];
      return e && e.conPrecio && e.antes != null ? e.antes : null;
    });
    var max = 1;
    vals.forEach(function (n) { if (n != null && Math.abs(n) > max) max = Math.abs(n); });
    var html = '<svg class="chart" viewBox="0 0 360 140" role="img" aria-label="Beneficio antes de impuestos por escenario">';
    ids.forEach(function (id, i) {
      var n = vals[i];
      var h = n == null ? 0 : Math.abs(n) / max * 90;
      var y = n != null && n < 0 ? 100 : 100 - h;
      var color = n == null ? "#d9cdb8" : n < 0 ? "#8d2b2b" : "#1b2a4a";
      html += '<rect x="' + (16 + i * 58) + '" y="' + y + '" width="36" height="' + (h || 2) + '" fill="' + color + '"></rect>';
      html += '<text x="' + (34 + i * 58) + '" y="128" text-anchor="middle" font-size="12" fill="#1b2a4a">' + id + "</text>";
    });
    html += "</svg>";
    return html;
  }

  function render() {
    var root = document.getElementById("app");
    var html = "";
    var y = window.scrollY;
    if (state.view === "panel") html = viewPanel();
    else if (state.view === "cartera") html = viewCartera();
    else if (state.view === "params") html = viewParams();
    else html = viewFicha(byUid(state.uid));
    root.innerHTML = html;
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    var color = document.getElementById("filtro-color");
    var prov = document.getElementById("filtro-prov");
    if (color) color.value = state.filtroColor;
    if (prov) prov.value = state.filtroProv;
  }

  function route() {
    var h = location.hash || "#/";
    if (h === "#/npl/parametros") state.view = "params";
    else if (h.indexOf("#/npl/") === 0) {
      state.view = "ficha";
      state.uid = decodeURIComponent(h.slice(6));
    } else if (h === "#/npl") state.view = "cartera";
    else state.view = "panel";
    render();
  }

  function incorporar(pack, reemplazar) {
    if (!pack.assets.length) { state.msg = "No se ha leído ninguna fila."; render(); return; }
    state.assets = reemplazar ? pack.assets : state.assets.concat(pack.assets);
    persist();
    state.msg = "Incorporadas " + pack.assets.length + " filas (" + pack.formato + ").";
    render();
  }

  document.getElementById("app").addEventListener("click", function (e) {
    var t = e.target;
    if (t.id === "btn-ejemplo") {
      if (!state.confirmEjemplo) { state.confirmEjemplo = true; render(); return; }
      state.assets = N.ejemplo();
      state.confirmEjemplo = false;
      persist();
      state.msg = "Cargados los datos de ejemplo, ficticios.";
      render();
    }
    if (t.id === "btn-borrar") {
      store.clear();
      state.assets = N.ejemplo();
      state.globals = N.defaults();
      state.msg = "Datos guardados borrados. Vuelven a verse los datos de ejemplo.";
      render();
    }
    if (t.id === "btn-excel") download("fidelis-npl.xlsx", Io.excelBytes(results()), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    if (t.id === "btn-pdf") download("fidelis-npl.pdf", Io.pdfBytes(results()), "application/pdf");
    if (t.id === "btn-pdf-ficha") {
      var r = byUid(state.uid);
      if (r) download("ficha-" + (r.asset.vals.id || r.uid) + ".pdf", Io.pdfFicha(r), "application/pdf");
    }
    if (t.id === "btn-reset-param") {
      state.globals = N.defaults();
      persist();
      state.msg = "Parámetros restaurados a los valores de ejemplo.";
      render();
    }
    if (t.id === "btn-json") download("fidelis-npl.json", JSON.stringify(Io.instantanea(state.globals, state.assets), null, 2), "application/json");
    if (t.id === "btn-pegar") {
      var text = document.getElementById("paste").value;
      incorporar(Io.importarTexto(text), false);
    }
    var sort = t.getAttribute && t.getAttribute("data-sort");
    if (sort) {
      state.sortDir = state.sortKey === sort ? -state.sortDir : 1;
      state.sortKey = sort;
      render();
    }
  });

  document.getElementById("app").addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "filtro-color") { state.filtroColor = t.value; render(); }
    if (t.id === "filtro-prov") { state.filtroProv = t.value; render(); }
    if (t.id === "file-tabla") {
      var file = t.files && t.files[0];
      if (!file) return;
      var reader = new FileReader();
      var excel = /\.xlsx?$/i.test(file.name);
      reader.onload = function () {
        try {
          var pack = excel ? Io.leerExcel(reader.result) : Io.importarTexto(String(reader.result));
          incorporar(pack, false);
        } catch (err) {
          state.msg = "No se ha podido leer el archivo.";
          render();
        }
      };
      if (excel) reader.readAsArrayBuffer(file); else reader.readAsText(file);
    }
    if (t.id === "file-json") {
      var jf = t.files && t.files[0];
      if (!jf) return;
      var jr = new FileReader();
      jr.onload = function () {
        try {
          var back = Io.leerInstantanea(JSON.parse(String(jr.result)));
          state.globals = back.globals;
          state.assets = back.assets;
          persist();
          state.msg = "Copia JSON importada.";
        } catch (err) {
          state.msg = "El JSON no es una copia de Fidelis.";
        }
        render();
      };
      jr.readAsText(jf);
    }
    if (t.getAttribute("data-g")) {
      var grupo = t.getAttribute("data-g");
      var clave = t.getAttribute("data-k");
      if (state.globals[grupo]) state.globals[grupo][clave] = t.value;
      persist();
      if (state.view === "ficha") render();
      else {
        var aviso = document.getElementById("save-msg");
        if (aviso) aviso.textContent = state.msg;
      }
      return;
    }
    if (t.getAttribute("data-pos") || t.getAttribute("data-riesgo") || t.getAttribute("data-cargas")) {
      var assetEdit = null;
      for (var j = 0; j < state.assets.length; j++) if (state.assets[j].uid === state.uid) assetEdit = state.assets[j];
      if (!assetEdit) return;
      assetEdit.posesion = assetEdit.posesion || {};
      if (t.getAttribute("data-pos")) {
        var campo = t.getAttribute("data-pos");
        assetEdit.posesion[campo] = t.type === "checkbox" ? t.checked : t.value;
      }
      if (t.getAttribute("data-riesgo")) assetEdit.riesgos[t.getAttribute("data-riesgo")] = t.value;
      if (t.getAttribute("data-cargas")) assetEdit.cargasSubsisten = t.value;
      persist();
      render();
      return;
    }
    if (t.id === "edit-precio" || t.id === "edit-norma") {
      var asset = null;
      for (var i = 0; i < state.assets.length; i++) if (state.assets[i].uid === state.uid) asset = state.assets[i];
      if (!asset) return;
      if (t.id === "edit-precio") {
        asset.vals.precioPedido = t.value;
        asset.provenance = asset.provenance || {};
        asset.provenance.precioPedido = "comprobado";
      }
      if (t.id === "edit-norma") {
        asset.normativa = t.value;
        asset.ejemplo = false;
      }
      persist();
      render();
    }
  });

  window.addEventListener("hashchange", route);
  load();
  if (!location.hash) location.hash = "#/";
  route();
})();
