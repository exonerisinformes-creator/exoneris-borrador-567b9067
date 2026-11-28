/* Fidelis – Club de Inversores. Interfaz del analizador. */
(function () {
  "use strict";
  var E = window.FidelisEngine;
  var STORAGE_KEY = "fidelis-analizador-v1";
  var FIELD_OK = {};
  E.FIELD_OPTIONS.forEach(function (o) { FIELD_OK[o.value] = true; });
  var HITO_OK = {};
  E.HITO_OPTIONS.forEach(function (o) { HITO_OK[o.value] = true; });
  var ESC_OK = { tercero: 1, adjudicacion: 1, acuerdo: 1, dacion: 1 };
  var ESTADO_OK = { estandar: 1, reformado: 1, aReformar: 1, ruina: 1 };
  var OCUP_OK = { libre: 1, conTitulo: 1, sinTitulo: 1 };
  var PLANTA_OK = { intermedia: 1, baja: 1, atico: 1, altaSinAscensor: 1 };

  var state = loadState();
  var saveTimer = 0;

  function loadState() {
    var s = fresh(E.EJEMPLO);
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return s;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return s;
      if (typeof d.texto === "string") s.texto = d.texto;
      s.mapOv = cleanMap(d.mapOv);
      s.ov = cleanOv(d.ov);
      s.params = E.mergeParams(d.params);
      if (typeof d.limitar === "boolean") s.limitar = d.limitar;
      if (d.modoTexto === "activo" || d.modoTexto === "cartera") s.modoTexto = d.modoTexto;
      if (d.provRef === "Alicante" || d.provRef === "Valencia" || d.provRef === "Murcia") s.provRef = d.provRef;
      if (typeof d.sel === "string") s.sel = d.sel;
      s.restored = true;
      s.saveMsg = "Se han recuperado los datos guardados en este navegador.";
    } catch (err) { /* se queda el ejemplo */ }
    return s;
  }

  function fresh(texto) {
    return {
      texto: texto,
      mapOv: {},
      ov: {},
      sel: "0",
      params: E.cloneParams(E.DEFAULT_PARAMS),
      limitar: true,
      modoTexto: "cartera",
      provRef: "Alicante",
      copiado: "",
      paramsOpen: false,
      confirmBorrar: false,
      saveMsg: "Lo pegado, el mapeo, los parámetros y los ajustes de cada activo se guardan en este navegador.",
      restored: false
    };
  }

  function cleanMap(m) {
    var out = {};
    if (!m || typeof m !== "object") return out;
    Object.keys(m).forEach(function (k) {
      if (FIELD_OK[m[k]]) out[k] = m[k];
    });
    return out;
  }

  function cleanOv(ov) {
    var out = {};
    if (!ov || typeof ov !== "object") return out;
    Object.keys(ov).forEach(function (k) {
      var o = ov[k];
      if (!o || typeof o !== "object") return;
      var c = {};
      if (HITO_OK[o.hito]) c.hito = o.hito;
      ["oposicion", "abusividad", "ocupacion", "edictos", "lento", "habitual", "usarComp"].forEach(function (b) {
        if (typeof o[b] === "boolean") c[b] = o[b];
      });
      if (ESC_OK[o.escenario]) c.escenario = o.escenario;
      if (ESTADO_OK[o.estado]) c.estado = o.estado;
      if (OCUP_OK[o.ocupVal]) c.ocupVal = o.ocupVal;
      if (PLANTA_OK[o.planta]) c.planta = o.planta;
      if (typeof o.refManual === "string") c.refManual = o.refManual;
      if (typeof o.comparables === "string") c.comparables = o.comparables;
      out[k] = c;
    });
    return out;
  }

  function persist() {
    var data = {
      v: 1,
      texto: state.texto,
      mapOv: state.mapOv,
      ov: state.ov,
      params: state.params,
      limitar: state.limitar,
      modoTexto: state.modoTexto,
      provRef: state.provRef,
      sel: state.sel
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      state.saveMsg = "Guardado en este navegador.";
      var live = document.getElementById("save-msg");
      if (live && !state.confirmBorrar) live.textContent = state.saveMsg;
    } catch (err) {
      state.saveMsg = "No se ha podido guardar en este navegador (almacenamiento lleno o bloqueado).";
    }
  }

  function scheduleSave() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 200);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function compute() {
    var parsed = E.parseInput(state.texto);
    var mapping = parsed.headers.map(function (h, j) {
      var saved = state.mapOv[j + ":" + h];
      return saved || E.autoField(h);
    });
    var activos = parsed.rows.map(function (row, i) {
      var vals = {};
      row.forEach(function (cell, j) {
        var f = mapping[j];
        var t = String(cell || "").trim();
        if (f && f !== "ignorar" && t !== "" && vals[f] === undefined) vals[f] = t;
      });
      return { key: String(i), id: vals.id || ("Activo " + (i + 1)), vals: vals };
    });
    var analisis = activos.map(function (a) {
      return E.analyze(a, state.ov[a.key] || {}, state.params);
    });
    var actual = null;
    for (var i = 0; i < analisis.length; i++) {
      if (analisis[i].a.key === state.sel) actual = analisis[i];
    }
    if (!actual && analisis.length) actual = analisis[0];
    var ofertas = analisis.map(function (x) { return E.ofertaDe(x, state.limitar); });
    var totDeuda = 0, totOferta = 0, totPedido = 0;
    analisis.forEach(function (x, i) {
      if (E.fin(x.deuda)) totDeuda += x.deuda;
      if (E.fin(ofertas[i])) totOferta += ofertas[i];
      if (E.fin(x.pedido)) totPedido += x.pedido;
    });
    return {
      parsed: parsed,
      mapping: mapping,
      activos: activos,
      analisis: analisis,
      actual: actual,
      ofertas: ofertas,
      totDeuda: totDeuda,
      totOferta: totOferta,
      totPedido: totPedido,
      esEjemplo: state.texto.indexOf("DATOS DE EJEMPLO") !== -1
    };
  }

  function status(tone, text) {
    return '<span class="status status-' + tone + '">' + esc(text) + "</span>";
  }

  function props(items) {
    return '<dl class="props">' + items.map(function (it) {
      return "<div><dt>" + esc(it.label) + "</dt><dd>" + it.html + "</dd></div>";
    }).join("") + "</dl>";
  }

  function cellHtml(c, alignEnd) {
    var cls = alignEnd ? "num" : "";
    if (c && typeof c === "object" && c.html) return '<td class="' + cls + '">' + c.html + "</td>";
    if (c && typeof c === "object" && Object.prototype.hasOwnProperty.call(c, "text")) {
      return '<td class="' + cls + (c.tone ? " tone-" + c.tone : "") + '">' + esc(c.text) + "</td>";
    }
    return '<td class="' + cls + '">' + esc(c) + "</td>";
  }

  function table(columns, rows, align, extraClass) {
    var head = columns.map(function (c, i) {
      return '<th class="' + (align[i] === "end" ? "num" : "") + '">' + esc(c) + "</th>";
    }).join("");
    var body = rows.map(function (r) {
      return "<tr>" + r.map(function (c, i) { return cellHtml(c, align[i] === "end"); }).join("") + "</tr>";
    }).join("");
    return '<p class="scroll-hint">Deslice la tabla hacia los lados para ver todas las columnas.</p><div class="table-scroll"><table class="' + (extraClass || "") + '"><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div>";
  }

  function selectBox(id, label, value, options, action, extra) {
    var opts = options.map(function (o) {
      var v = typeof o === "string" ? o : o.value;
      var lab = typeof o === "string" ? o : o.label;
      return '<option value="' + esc(v) + '"' + (v === value ? " selected" : "") + ">" + esc(lab) + "</option>";
    }).join("");
    return '<label class="field"><span>' + esc(label) + '</span><select id="' + id + '" data-action="' + action + '"' + (extra || "") + ">" + opts + "</select></label>";
  }

  function toggleBox(id, label, checked, action, key) {
    return '<label class="switch"><input id="' + id + '" type="checkbox" data-action="' + action + '"' +
      (key ? ' data-key="' + key + '"' : "") + (checked ? " checked" : "") + "><span>" + esc(label) + "</span></label>";
  }

  function metric(value, label, detail, warning) {
    return '<article class="metric' + (warning ? " warning" : "") + '"><p class="metric-value">' + esc(value) +
      '</p><p class="metric-label">' + esc(label) + '</p>' +
      (detail ? '<p class="metric-detail">' + esc(detail) + "</p>" : "") + "</article>";
  }

  function hitoDetectado(x) {
    if (x.hitoAuto === "desconocido") return "sin identificar";
    for (var i = 0; i < E.HITOS.length; i++) if (E.HITOS[i].key === x.hitoAuto) return E.HITOS[i].label;
    return "";
  }

  function escRows(x, of) {
    return Object.keys(E.ESC_LABEL).map(function (k) {
      var b = x.base[k];
      if (!b.disponible) return [E.ESC_LABEL[k], "—", "—", "—", "—", "—", "—", "Faltan datos"];
      var r = E.resEsc(b, of);
      return [
        k === x.escPrincipal ? E.ESC_LABEL[k] + " (principal)" : E.ESC_LABEL[k],
        E.fmtEuro(r.ingreso),
        E.fmtEuro(r.inversion),
        E.fmtEuro(r.beneficio),
        { text: E.fmtPct(r.roi * 100), tone: r.roi >= 0 ? undefined : "danger" },
        E.fmtMeses(r.meses),
        { text: E.fmtPct(r.tir * 100), tone: E.fin(r.tir) && r.tir >= x.tirObj ? "success" : r.tir < 0 ? "danger" : undefined },
        b.nota
      ];
    });
  }

  function paramTable(title, headers, rows) {
    var body = rows.map(function (row) {
      var id = "param-" + row.g + "-" + row.k;
      return "<tr><td>" + esc(row.label) + '</td><td><input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" data-action="param" data-group="' +
        row.g + '" data-param="' + row.k + '" value="' + esc(state.params[row.g][row.k]) + '"></td><td>' + esc(row.nota) + "</td></tr>";
    }).join("");
    return '<section class="block"><h3>' + esc(title) + '</h3><div class="table-scroll"><table class="param-table"><thead><tr>' +
      headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") +
      "</tr></thead><tbody>" + body + "</tbody></table></div></section>";
  }

  function view() {
    var m = compute();
    var parsed = m.parsed;
    var actual = m.actual;
    var of = actual ? E.ofertaDe(actual, state.limitar) : NaN;
    var sem = actual ? E.semaforo(actual, of) : null;
    var textoOferta = E.buildTextoOferta(m.analisis, m.ofertas, state.modoTexto, actual, m.totOferta, m.totDeuda);
    var contenido = !state.texto.trim()
      ? status("neutral", "Vacío")
      : m.esEjemplo ? status("warning", "DATOS DE EJEMPLO (ficticios)") : status("accent", "Datos pegados");

    var html = "";
    html += '<aside class="callout callout-warning"><p class="callout-lead">Herramienta orientativa.</p><p>Los resultados son estimaciones que deben validar los abogados de derecho hipotecario y el equipo de Fidelis antes de enviar ninguna oferta. Descuentos intermedios, ajustes de riesgo, costes y escenarios son propuestas editables, no datos de mercado. Esta herramienta no consulta webs en vivo: los €/m² son una tabla estática fechada (MIVAU, 2.º trimestre 2026) más campos manuales. El descuento por hito parte del criterio Fidelis (70&nbsp;% con la demanda presentada y 30&nbsp;% en la fecha de subasta); los tramos intermedios están en <a href="#parametros">Parámetros editables</a>.</p></aside>';

    html += '<nav class="toc" aria-label="Contenido">' +
      '<a href="#pegar">1. Pegar datos</a>' +
      '<a href="#mapeo">Mapeo de columnas</a>' +
      '<a href="#resumen">2. Resumen de cartera</a>' +
      '<a href="#activo">3. Análisis del activo</a>' +
      '<a href="#dacion">4. Dación y valoración</a>' +
      '<a href="#texto">5. Texto de oferta</a>' +
      '<a href="#parametros">6. Parámetros</a>' +
      '<a href="#ref">Tabla €/m²</a>' +
      '<a href="#fuentes">Fuentes y limitaciones</a></nav>';

    html += '<section class="card" id="pegar"><h2>1. Pegar datos del fondo</h2>';
    html += "<p>Acepta filas copiadas de Excel (tabuladores), CSV con punto y coma, barras o comas, fichas de texto «Campo: valor» (varios activos separados por una línea en blanco) y fichas verticales de dos columnas copiadas de Excel. Las líneas que empiezan por # se ignoran.</p>";
    if (m.esEjemplo) html += '<p class="banner banner-warning" id="banner-ejemplo">DATOS DE EJEMPLO (ficticios, solo para probar el analizador)</p>';
    html += '<label class="field" for="paste"><span class="note">Cinta o ficha</span></label>';
    html += '<textarea id="paste" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="Pegue aquí la cinta o la ficha del fondo.&#10;Ej.: ID;Municipio;Deuda total;Valor tasación;Fase procesal;Ocupación;m2&#10; o bien: Deuda reclamada: 165.000 €">' + esc(state.texto) + "</textarea>";
    html += '<div class="btn-row">';
    html += '<button type="button" id="btn-limpiar" data-action="limpiar">Limpiar</button>';
    html += '<button type="button" id="btn-ejemplo" class="primary" data-action="ejemplo">Cargar DATOS DE EJEMPLO</button>';
    html += '<button type="button" id="btn-mapeo" data-action="reset-map">Restablecer mapeo automático</button>';
    html += "</div>";
    html += props([
      { label: "Contenido", html: contenido },
      { label: "Formato detectado", html: '<span id="formato-detectado">' + esc(parsed.formato) + "</span>" },
      { label: "Columnas / campos", html: esc(String(parsed.headers.length)) },
      { label: "Activos leídos", html: '<span id="n-activos">' + esc(String(m.activos.length)) + "</span>" }
    ]);
    if (parsed.formato === "No reconocido") {
      html += '<aside class="callout callout-warning"><p>No se reconoce el formato. Use tabuladores, punto y coma, barras verticales, comas, o líneas «Campo: valor».</p></aside>';
    }
    html += '<p class="save-line" id="save-msg" aria-live="polite">' + esc(state.saveMsg) + "</p>";
    html += '<div class="actions"><button type="button" class="quiet" id="btn-borrar" data-action="borrar">' +
      (state.confirmBorrar ? "Confirmar borrado de lo guardado" : "Borrar datos guardados") + "</button></div>";

    html += '<div id="mapeo"></div>';
    if (parsed.headers.length) {
      html += '<section class="block"><h3>Mapeo de columnas</h3>';
      html += "<p class=\"note\">Asignación automática por sinónimos; corrija cualquier columna mal leída. Si dos columnas apuntan al mismo campo, se usa la primera celda con contenido.</p>";
      html += '<div class="grid-4">';
      parsed.headers.forEach(function (h, j) {
        html += selectBox("map-" + j, h || ("Columna " + (j + 1)), m.mapping[j], E.FIELD_OPTIONS, "map", ' data-col="' + j + '"');
      });
      html += "</div></section>";
    }
    html += "</section>";

    if (m.analisis.length) {
      html += '<section class="card" id="resumen"><h2>2. Resumen de cartera</h2>';
      html += "<p>" + (m.esEjemplo
        ? "Cartera de DATOS DE EJEMPLO: cifras ficticias para probar el panel."
        : "Cartera pegada: " + m.analisis.length + " activo" + (m.analisis.length === 1 ? "" : "s") + ".") + "</p>";
      html += '<div class="metrics">';
      html += metric(String(m.analisis.length), "Activos");
      html += metric(E.fmtEuro(m.totDeuda), "Deuda reclamada");
      html += metric(E.fmtEuro(m.totOferta), "Oferta total", E.fmtPct(m.totDeuda > 0 ? (m.totOferta / m.totDeuda) * 100 : NaN) + " de la deuda");
      html += metric(m.totPedido > 0 ? E.fmtEuro(m.totPedido) : "—", "Precio pedido", m.totPedido > 0 ? ("Diferencia " + E.fmtEuro(m.totOferta - m.totPedido)) : "Sin precio pedido");
      html += "</div>";
      html += table(
        ["Activo", "Municipio", "Hito", "Hasta subasta", "Deuda", "V. subasta", "V. mercado", "Oferta", "% deuda", "TIR principal", "Dación"],
        m.analisis.map(function (x, i) {
          var o = m.ofertas[i];
          var b = x.base[x.escPrincipal];
          var t = b.disponible && E.fin(o) ? E.resEsc(b, o).tir : NaN;
          var s = E.semaforo(x, o);
          return [
            x.a.id,
            x.a.vals.municipio || "—",
            x.h ? x.h.label : { text: "Sin identificar", tone: "warning" },
            x.noCredito ? "—" : (E.fmtMeses(x.mesesSin) + " / " + E.fmtMeses(x.mesesCon)),
            E.fmtEuro(x.deuda),
            E.fmtEuro(x.tas),
            E.fmtEuro(x.vMercado),
            E.fmtEuro(o),
            E.fmtPct(E.fin(x.deuda) && x.deuda > 0 ? (o / x.deuda) * 100 : NaN),
            { text: E.fmtPct(t * 100), tone: E.fin(t) && t >= x.tirObj ? "success" : t < 0 ? "danger" : undefined },
            { html: status(s.tone, s.label) }
          ];
        }),
        ["start", "start", "start", "end", "end", "end", "end", "end", "end", "end", "start"]
      );
      html += "<p class=\"note\">«Hasta subasta» muestra sin oposición / con oposición. La TIR es la del escenario principal de cada activo con la oferta recomendada.</p>";
      html += "</section>";
    } else {
      html += '<div id="resumen"></div>';
    }

    if (actual) {
      html += '<section class="card" id="activo"><h2>3. Análisis del activo</h2>';
      html += '<div class="grid-3">';
      html += selectBox("sel-activo", "Activo a analizar", actual.a.key, m.analisis.map(function (x) {
        return { value: x.a.key, label: x.a.id + (x.a.vals.municipio ? " · " + x.a.vals.municipio : "") };
      }), "sel-activo");
      html += selectBox("sel-hito", "Hito (detectado: " + hitoDetectado(actual) + ")", actual.hito, E.HITO_OPTIONS, "hito");
      html += selectBox("sel-escenario", "Escenario principal (para la TIR objetivo)", actual.escPrincipal, Object.keys(E.ESC_LABEL).map(function (k) {
        return { value: k, label: E.ESC_LABEL[k] };
      }), "escenario");
      html += "</div>";
      html += '<div class="grid-4">';
      html += toggleBox("tog-oposicion", "Oposición (+" + state.params.riesgo.oposicion + " pp)", actual.oposicion, "toggle", "oposicion");
      html += toggleBox("tog-abusividad", "Abusividad (+" + state.params.riesgo.abusividad + " pp)", actual.abusividad, "toggle", "abusividad");
      html += toggleBox("tog-ocupacion", "Ocupación / vulnerabilidad (+" + state.params.riesgo.ocupacion + " pp)", actual.ocupacion, "toggle", "ocupacion");
      html += toggleBox("tog-edictos", "Edictos (+" + state.params.riesgo.edictos + " pp, +" + state.params.mesesExtra.edictos + " meses)", actual.edictos, "toggle", "edictos");
      html += toggleBox("tog-lento", "Juzgado lento (+" + state.params.riesgo.lento + " pp, +" + state.params.mesesExtra.lento + " meses)", actual.lento, "toggle", "lento");
      html += toggleBox("tog-habitual", "Vivienda habitual" + (actual.habitualSupuesto ? " (supuesta)" : ""), actual.habitual, "toggle", "habitual");
      html += toggleBox("tog-limitar", "Limitar la oferta a la TIR objetivo", state.limitar, "limitar");
      html += "</div>";

      if (actual.noCredito) {
        html += '<aside class="callout callout-info"><p>' + (actual.hito === "adjudicado"
          ? "Activo adjudicado (REO): ya no es una compra de crédito; valórelo como inmueble en el módulo de dación y valoración."
          : "No se ha podido identificar la fase. Elija el hito en el selector para calcular plazos, descuento y oferta.") + "</p></aside>";
      } else {
        var pctDeuda = E.fmtPct(E.fin(actual.deuda) && actual.deuda > 0 ? (of / actual.deuda) * 100 : NaN);
        html += '<div class="metrics" id="metricas-activo">';
        html += '<article class="metric"><p class="metric-value" id="metric-oferta">' + esc(E.fmtEuro(of)) + "</p><p class=\"metric-label\">Oferta recomendada</p><p class=\"metric-detail\">" + esc(pctDeuda + " de la deuda") + "</p></article>";
        html += metric(E.fmtPct(actual.dto), "Descuento aplicado", "Base " + E.fmtPct(actual.baseDto) + " + " + actual.adjPp.toLocaleString("es-ES") + " pp de ajustes");
        html += metric(E.fmtEuro(actual.Pmax), "Precio máx. para TIR " + state.params.hip.tirObj + " %", E.ESC_LABEL[actual.escPrincipal], E.fin(actual.Pmax) && E.fin(actual.Pdesc) && actual.Pdesc > actual.Pmax);
        html += metric(E.fmtMeses(actual.restante), "Hasta subasta (estimación)", E.fmtMeses(actual.mesesSin) + " sin oposición / " + E.fmtMeses(actual.mesesCon) + " con");
        html += "</div>";
      }

      html += '<section class="block"><h3>Derecho de cobro</h3>';
      var rdlHtml;
      if (actual.rdl) {
        rdlHtml = status("warning", "Adjudicación " + E.fmtEuro(actual.adj) + " < 70 % del valor de mercado (" + E.fmtEuro(0.7 * actual.vMercado) + "): revisar restricción hasta 31/12/2030");
      } else if (actual.esVivienda) {
        rdlHtml = esc("Sin alerta con los datos actuales (verificar valor de mercado).");
      } else {
        rdlHtml = esc("No aplica: no es vivienda.");
      }
      html += props([
        { label: "Fase pegada", html: esc(actual.faseTxt || "—") },
        { label: "Deuda reclamada", html: esc(E.fmtEuro(actual.deuda) + " (" + actual.deudaFuente + ")") },
        { label: "Tope de cobro en subasta", html: esc(E.fmtEuro(actual.deuda) + ": el acreedor nunca cobra más de lo reclamado; el sobrante va a acreedores posteriores o al deudor.") },
        { label: "Valor de subasta (tasación)", html: esc(E.fmtEuro(actual.tas)) },
        { label: "Adjudicación al acreedor (" + (actual.habitual ? "vivienda habitual: 70 %, o 60 % si cubre la deuda" : "no habitual: 50 %, o 40 % si cubre la deuda") + ")", html: esc(E.fmtEuro(actual.adj)) },
        { label: "Consignación por exceso sobre la deuda", html: esc(E.fmtEuro(actual.consign)) },
        { label: "Deuda pendiente tras adjudicación", html: esc(E.fmtEuro(actual.remanente) + (actual.habitual ? " (art. 579 LEC: posibles quitas del 65 %/80 % en vivienda habitual)" : "")) },
        { label: "Cargas previas a deducir", html: esc(E.fmtEuro(actual.cargas)) },
        { label: "RDL 29/2026 (art. 1)", html: rdlHtml }
      ]);
      html += "<p class=\"note\">Porcentajes de adjudicación según arts. 670 y 671 LEC. El cálculo no incluye intereses posteriores ni costas del art. 575 LEC.</p></section>";

      if (!actual.noCredito) {
        html += '<section class="block"><h3>Resultado por escenario</h3>';
        html += table(
          ["Escenario", "Ingreso", "Inversión", "Beneficio", "Rentab.", "Plazo", "TIR", "Hipótesis"],
          escRows(actual, of),
          ["start", "end", "end", "end", "end", "end", "end", "start"]
        );
        html += "<p class=\"note\">Ajustes de riesgo activos: " + esc(actual.ajustes.length ? actual.ajustes.join(", ") + " pp" : "ninguno") + ". Inversión = oferta + costes editables (sección 6). TIR aproximada = (ingreso / inversión)^(12 / meses) − 1.</p></section>";
      }
      html += "</section>";

      html += '<section class="card" id="dacion"><h2>4. Dación en pago y valoración</h2>';
      html += '<div class="grid-2">';
      var refHtml = actual.ref
        ? (actual.ref.valor !== null ? esc(actual.ref.valor.toLocaleString("es-ES") + " €/m² · " + actual.ref.fuente) : esc(actual.ref.fuente))
        : esc("Municipio no encontrado en la tabla: introduzca €/m² o comparables");
      html += props([
        { label: "Municipio", html: esc((actual.a.vals.municipio || "—") + (actual.a.vals.provincia ? " (" + actual.a.vals.provincia + ")" : "")) },
        { label: "€/m² tabla MIVAU 2T 2026", html: refHtml },
        { label: "Base usada", html: esc(E.fin(actual.baseM2) ? (Math.round(actual.baseM2).toLocaleString("es-ES") + " €/m² · " + actual.baseFuente) : actual.baseFuente) },
        { label: "Superficie", html: esc(E.fin(actual.m2) ? (actual.m2.toLocaleString("es-ES") + " m²") : "Sin dato") },
        { label: "Ajuste total", html: esc(actual.ajusteVal.toLocaleString("es-ES") + " %") },
        { label: "Valor estimado (m² × €/m² × ajustes)", html: esc(E.fmtEuro(actual.valorEst)) },
        { label: "Valor de mercado usado", html: esc(E.fmtEuro(actual.vMercado) + " · " + actual.vFuente) },
        { label: "Valor de mercado / deuda", html: esc(E.fmtPct(E.fin(actual.vMercado) && actual.deuda > 0 ? (actual.vMercado / actual.deuda) * 100 : NaN)) },
        { label: "Semáforo dación", html: sem ? '<span id="semaforo">' + status(sem.tone, sem.label + " · " + sem.detalle) + "</span>" : "—" }
      ]);
      html += "<div>";
      html += '<label class="field"><span>€/m² manual (sustituye a la tabla)</span><input id="ref-manual" type="text" inputmode="decimal" autocomplete="off" placeholder="p. ej. 1.850" value="' + esc(actual.refManual) + '"></label>';
      html += toggleBox("tog-comp", "Usar comparables si hay", actual.usarComp, "toggle", "usarComp");
      html += selectBox("sel-estado", "Estado", actual.estado, [
        { value: "estandar", label: "Estándar (0 %)" },
        { value: "reformado", label: "Reformado (" + state.params.val.reformado + " %)" },
        { value: "aReformar", label: "A reformar (" + state.params.val.aReformar + " %)" },
        { value: "ruina", label: "Ruina (" + state.params.val.ruina + " %)" }
      ], "estado");
      html += selectBox("sel-ocup", "Ocupación", actual.ocupVal, [
        { value: "libre", label: "Libre (0 %)" },
        { value: "conTitulo", label: "Ocupado con título (" + state.params.val.conTitulo + " %)" },
        { value: "sinTitulo", label: "Ocupado sin título (" + state.params.val.sinTitulo + " %)" }
      ], "ocupval");
      html += selectBox("sel-planta", "Planta", actual.planta, [
        { value: "intermedia", label: "Intermedia / no aplica (0 %)" },
        { value: "baja", label: "Baja (" + state.params.val.baja + " %)" },
        { value: "atico", label: "Ático (" + state.params.val.atico + " %)" },
        { value: "altaSinAscensor", label: "Alta sin ascensor (" + state.params.val.altaSinAscensor + " %)" }
      ], "planta");
      html += "</div></div>";
      html += "<p>Comparables manuales (Idealista, Fotocasa, Notariado, Registradores…): una línea por testigo con «precio;m²» o solo «€/m²». Se usa la mediana.</p>";
      html += '<textarea id="comparables" class="small" spellcheck="false" placeholder="185.000;92&#10;210000;101&#10;1.950">' + esc(actual.comparables) + "</textarea>";
      html += "<p class=\"note\">" + (actual.comps.length
        ? esc("Comparables leídos: " + actual.comps.length + "; mediana " + Math.round(actual.compMed).toLocaleString("es-ES") + " €/m².")
        : "Sin comparables pegados: se usa el €/m² manual o la tabla MIVAU.") + " La tabla MIVAU es valor tasado medio de vivienda libre, no precio de cierre: confirme siempre con testigos reales y visita.</p>";
      html += "</section>";
    } else {
      html += '<div id="activo"></div><div id="dacion"></div>';
    }

    if (m.analisis.length) {
      html += '<section class="card" id="texto"><h2>5. Texto de oferta</h2>';
      html += '<div class="segmented" role="group" aria-label="Alcance del texto">';
      html += '<button type="button" data-action="modo" data-value="cartera" aria-pressed="' + (state.modoTexto === "cartera" ? "true" : "false") + '">Cartera completa</button>';
      html += '<button type="button" data-action="modo" data-value="activo" aria-pressed="' + (state.modoTexto === "activo" ? "true" : "false") + '">Activo seleccionado</button>';
      html += "</div>";
      html += '<pre class="offer" id="oferta-text">' + esc(textoOferta) + "</pre>";
      html += '<div class="actions"><button type="button" class="primary" id="btn-copiar" data-action="copiar">Copiar texto</button></div>';
      html += '<p id="copiado" aria-live="polite">' + esc(state.copiado || "Solo texto para pegar en un correo; esta página no envía nada. Revise cifras y condiciones con el equipo legal antes de usarlo.") + "</p>";
      html += "</section>";
    } else {
      html += '<div id="texto"></div>';
    }

    html += '<section class="card" id="parametros"><h2>';
    html += '<button type="button" class="section-toggle" id="btn-toggle-params" data-action="toggle-params" aria-expanded="' + (state.paramsOpen ? "true" : "false") + '">6. Parámetros editables ' + (state.paramsOpen ? "▾" : "▸") + "</button></h2>";
    if (state.paramsOpen) {
      html += "<p>Valores de partida: 70&nbsp;% y 30&nbsp;% son criterio Fidelis; intermedios, ajustes, costes, plazos y escenarios son PROPUESTAS o EJEMPLOS editables, no datos de mercado.</p>";
      html += '<div class="grid-2">';
      html += paramTable("Descuento por hito (% sobre deuda)", ["Hito", "%", "Origen"], E.DTO_LABELS.map(function (pair) {
        return { g: "dto", k: pair[0], label: pair[1], nota: pair[0] === "demanda" || pair[0] === "subasta" ? "Criterio Fidelis" : "Propuesta (interpolación por tiempo restante)" };
      }));
      html += paramTable("Ajustes de riesgo (puntos de descuento)", ["Riesgo", "pp / meses", "Origen"], [
        { g: "riesgo", k: "oposicion", label: "Oposición", nota: "Propuesta" },
        { g: "riesgo", k: "abusividad", label: "Abusividad", nota: "Propuesta" },
        { g: "riesgo", k: "ocupacion", label: "Ocupación / vulnerabilidad", nota: "Propuesta" },
        { g: "riesgo", k: "edictos", label: "Edictos", nota: "Propuesta" },
        { g: "riesgo", k: "lento", label: "Juzgado lento", nota: "Propuesta" },
        { g: "mesesExtra", k: "edictos", label: "Meses extra por edictos", nota: "Guía: +1 a 4 meses" },
        { g: "mesesExtra", k: "lento", label: "Meses extra por juzgado lento", nota: "Propuesta" },
        { g: "mesesExtra", k: "preparacion", label: "Meses de preparación (antes de demanda)", nota: "Propuesta" }
      ]);
      html += paramTable("Costes (EJEMPLO)", ["Concepto", "Valor", "Nota"], [
        { g: "costes", k: "abogado", label: "Abogado (€)", nota: "Ejemplo, editable" },
        { g: "costes", k: "procurador", label: "Procurador (€)", nota: "Ejemplo, editable" },
        { g: "costes", k: "cesion", label: "Cesión: notaría, registro, sucesión procesal (€)", nota: "Ejemplo, editable" },
        { g: "costes", k: "itpPct", label: "ITP/AJD sobre inmueble (%)", nota: "Consultar fiscalidad autonómica" },
        { g: "costes", k: "desocupacion", label: "Desocupación si ocupado (€)", nota: "Ejemplo, editable" },
        { g: "costes", k: "ventaPct", label: "Costes de venta (% del valor)", nota: "Ejemplo, editable" }
      ]);
      html += paramTable("Hipótesis de escenarios (EJEMPLO)", ["Hipótesis", "Valor", "Nota"], [
        { g: "hip", k: "pctTercero", label: "Remate de tercero (% valor subasta)", nota: "Hipótesis; aprobación directa ≥ 70 % (art. 670 LEC)" },
        { g: "hip", k: "mesesPost", label: "Meses de subasta a cobro / decreto", nota: "Hipótesis" },
        { g: "hip", k: "mesesVenta", label: "Meses para vender el inmueble", nota: "Hipótesis" },
        { g: "hip", k: "pctAcuerdo", label: "Acuerdo con deudor (% deuda)", nota: "Hipótesis" },
        { g: "hip", k: "mesesAcuerdo", label: "Meses hasta el acuerdo", nota: "Hipótesis" },
        { g: "hip", k: "mesesDacion", label: "Meses hasta la dación", nota: "Hipótesis" },
        { g: "hip", k: "tirObj", label: "TIR objetivo (%)", nota: "Criterio interno a fijar" }
      ]);
      html += paramTable("Ajustes de valoración (%)", ["Ajuste", "%", "Nota"], [
        { g: "val", k: "reformado", label: "Reformado", nota: "Propuesta sin base estadística" },
        { g: "val", k: "aReformar", label: "A reformar", nota: "Propuesta sin base estadística" },
        { g: "val", k: "ruina", label: "Ruina", nota: "Propuesta sin base estadística" },
        { g: "val", k: "conTitulo", label: "Ocupado con título", nota: "Propuesta sin base estadística" },
        { g: "val", k: "sinTitulo", label: "Ocupado sin título", nota: "Propuesta sin base estadística" },
        { g: "val", k: "baja", label: "Planta baja", nota: "Propuesta sin base estadística" },
        { g: "val", k: "atico", label: "Ático", nota: "Propuesta sin base estadística" },
        { g: "val", k: "altaSinAscensor", label: "Alta sin ascensor", nota: "Propuesta sin base estadística" }
      ]);
      html += "</div>";
      html += '<div class="actions"><button type="button" id="btn-params" data-action="reset-params">Restablecer parámetros</button></div>';
    } else {
      html += "<p class=\"note\">Pulse el título para editar descuentos, ajustes de riesgo, costes, hipótesis y valoración. El criterio Fidelis de partida es 70&nbsp;% (demanda) y 30&nbsp;% (subasta).</p>";
    }
    html += "</section>";

    html += '<section class="card" id="ref"><h2>Tabla €/m² de referencia</h2>';
    html += "<p class=\"note\">Valor tasado medio de vivienda libre, 2.º trimestre 2026, municipios de más de 25.000 habitantes. Sin dato = el MIVAU no lo publica en esta serie.</p>";
    html += '<div class="segmented" role="group" aria-label="Provincia de la tabla">';
    ["Alicante", "Valencia", "Murcia"].forEach(function (p) {
      html += '<button type="button" data-action="prov" data-value="' + p + '" aria-pressed="' + (state.provRef === p ? "true" : "false") + '">' + p + "</button>";
    });
    html += "</div>";
    var media = E.PROV_MEDIA[E.norm(state.provRef)];
    html += table(
      ["Municipio", "€/m² (2T 2026)"],
      E.REF.filter(function (r) { return r.p === state.provRef; }).map(function (r) {
        return [r.m, r.v !== null ? r.v.toLocaleString("es-ES") : { text: "Sin dato: introducir a mano", tone: "warning" }];
      }).concat([["Media provincial " + state.provRef, media.toLocaleString("es-ES")]]),
      ["start", "end"]
    );
    html += "<p class=\"note\">Fuente original: Ministerio de Vivienda y Agenda Urbana, Estadística de Valor Tasado de Vivienda (publicada el 17/09/2026); cifras tomadas del resumen de la AHE. La publicación del 3T 2026 está aplazada por el MIVAU, así que esta es la última serie disponible a 28/11/2026. Valores redondeados al euro.</p>";
    html += "</section>";

    html += '<section class="card" id="fuentes"><h2>Fuentes y limitaciones</h2><ul class="rows">';
    [
      ["Sin conexión en vivo", "Esta herramienta no consulta webs; los €/m² son estáticos y fechados. Actualícelos al publicarse nuevos trimestres o use comparables manuales."],
      ["Plazos", "Meses restantes tomados de la guía interna de fases (estimaciones basadas en plazos legales; el CGPJ no publica duración por fase ni por partido judicial)."],
      ["Lectura de datos", "El lector reconoce sinónimos habituales de cintas NPL; revise el mapeo. En CSV con comas, los decimales con coma deben ir entre comillas: mejor punto y coma o tabuladores."],
      ["Derecho de cobro simplificado", "No calcula intereses posteriores, costas del art. 575 LEC, mejora de postura del deudor ni la liquidación exacta del remanente; tampoco detecta cargas que no vengan en la cinta."],
      ["Validación", "Contenido orientativo: debe validarlo el equipo legal antes de enviar ninguna oferta al fondo o banco."]
    ].forEach(function (row) {
      html += "<li><strong>" + esc(row[0]) + "</strong>" + esc(row[1]) + "</li>";
    });
    html += '</ul><div class="links">';
    [
      ["Criterio de descuento y plazos", "En esta página", "#parametros"],
      ["Estadística de Valor Tasado de Vivienda", "MIVAU", "https://www.mivau.gob.es/el-ministerio/observatorios-y-estadisticas/estadisticas/valor-tasado-vivienda"],
      ["Precios de vivienda 2.º trimestre 2026 (municipios)", "AHE · fuente MIVAU", "https://www.ahe.es/estadisticas/indicadores-inmobiliarios/archivos/precios-2trim-2026.pdf"],
      ["Valor tasado de vivienda, Región de Murcia", "CARM · Econet", "https://econet.carm.es/documents/1220052/1236493/sec49.pdf"],
      ["Ley de Enjuiciamiento Civil (arts. 579, 670, 671, 695)", "BOE", "https://www.boe.es/buscar/act.php?id=BOE-A-2000-323"],
      ["Ley 5/2019, de contratos de crédito inmobiliario (art. 25 bis)", "BOE", "https://www.boe.es/buscar/act.php?id=BOE-A-2019-3814"]
    ].forEach(function (l) {
      var ext = l[2].charAt(0) !== "#";
      html += '<a class="link-card" href="' + esc(l[2]) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : "") + "><span>" + esc(l[1]) + "</span><strong>" + esc(l[0]) + "</strong></a>";
    });
    html += "</div></section>";
    return html;
  }

  function currentKey() {
    var m = compute();
    return m.actual ? m.actual.a.key : "0";
  }

  function setO(patch) {
    var key = currentKey();
    state.ov[key] = Object.assign({}, state.ov[key] || {}, patch);
    state.copiado = "";
    scheduleSave();
    render();
  }

  function render() {
    var root = document.getElementById("app");
    var active = document.activeElement;
    var focusId = active && root.contains(active) ? active.id : "";
    var isText = active && (active.tagName === "TEXTAREA" || (active.tagName === "INPUT" && (active.type === "text" || active.type === "")));
    var ss = null, se = null, st = null;
    if (focusId && isText) {
      ss = active.selectionStart;
      se = active.selectionEnd;
      st = active.scrollTop;
    }
    var winY = window.scrollY;
    root.innerHTML = view();
    if (focusId) {
      var el = document.getElementById(focusId);
      if (el) {
        try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
        if (ss != null && el.setSelectionRange) {
          try { el.setSelectionRange(ss, se); } catch (err2) { /* selects */ }
        }
        if (st != null) el.scrollTop = st;
      }
    }
    if (Math.abs(window.scrollY - winY) > 1) window.scrollTo(0, winY);
  }

  function onInput(e) {
    var t = e.target;
    if (t.id === "paste") {
      state.texto = t.value;
      state.ov = {};
      state.sel = "0";
      state.copiado = "";
      state.confirmBorrar = false;
      scheduleSave();
      render();
      return;
    }
    if (t.id === "comparables") { setO({ comparables: t.value }); return; }
    if (t.id === "ref-manual") { setO({ refManual: t.value }); return; }
    if (t.getAttribute("data-action") === "param") {
      var g = t.getAttribute("data-group");
      var k = t.getAttribute("data-param");
      state.params = Object.assign({}, state.params, (function () {
        var next = {};
        next[g] = Object.assign({}, state.params[g], (function () { var o = {}; o[k] = t.value; return o; })());
        return next;
      })());
      scheduleSave();
      render();
    }
  }

  function onChange(e) {
    var t = e.target;
    var action = t.getAttribute("data-action");
    if (action === "map") {
      var j = Number(t.getAttribute("data-col"));
      var headers = E.parseInput(state.texto).headers;
      var h = headers[j] || "";
      state.mapOv[j + ":" + h] = t.value;
      state.confirmBorrar = false;
      scheduleSave();
      render();
      return;
    }
    if (action === "sel-activo") { state.sel = t.value; render(); scheduleSave(); return; }
    if (action === "hito") { setO({ hito: t.value }); return; }
    if (action === "escenario") { setO({ escenario: t.value }); return; }
    if (action === "estado") { setO({ estado: t.value }); return; }
    if (action === "ocupval") { setO({ ocupVal: t.value }); return; }
    if (action === "planta") { setO({ planta: t.value }); return; }
    if (action === "toggle") {
      var patch = {};
      patch[t.getAttribute("data-key")] = t.checked;
      setO(patch);
      return;
    }
    if (action === "limitar") {
      state.limitar = t.checked;
      scheduleSave();
      render();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function onClick(e) {
    var btn = e.target.closest("[data-action]");
    if (!btn || btn.tagName === "SELECT" || btn.tagName === "INPUT" || btn.tagName === "TEXTAREA") return;
    var action = btn.getAttribute("data-action");
    if (action === "limpiar") {
      state.texto = "";
      state.mapOv = {};
      state.ov = {};
      state.sel = "0";
      state.copiado = "";
      state.confirmBorrar = false;
      scheduleSave();
      render();
      return;
    }
    if (action === "ejemplo") {
      state.texto = E.EJEMPLO;
      state.mapOv = {};
      state.ov = {};
      state.sel = "0";
      state.copiado = "";
      state.confirmBorrar = false;
      scheduleSave();
      render();
      return;
    }
    if (action === "reset-map") {
      state.mapOv = {};
      scheduleSave();
      render();
      return;
    }
    if (action === "borrar") {
      if (!state.confirmBorrar) {
        state.confirmBorrar = true;
        render();
        return;
      }
      var msg = "Se han borrado los datos guardados en este navegador.";
      state = fresh("");
      state.saveMsg = msg;
      try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
      persist();
      state.saveMsg = msg;
      render();
      return;
    }
    if (action === "toggle-params") {
      state.paramsOpen = !state.paramsOpen;
      render();
      return;
    }
    if (action === "reset-params") {
      state.params = E.cloneParams(E.DEFAULT_PARAMS);
      scheduleSave();
      render();
      return;
    }
    if (action === "modo") {
      state.modoTexto = btn.getAttribute("data-value");
      state.copiado = "";
      scheduleSave();
      render();
      return;
    }
    if (action === "prov") {
      state.provRef = btn.getAttribute("data-value");
      scheduleSave();
      render();
      return;
    }
    if (action === "copiar") {
      var m = compute();
      var texto = E.buildTextoOferta(m.analisis, m.ofertas, state.modoTexto, m.actual, m.totOferta, m.totDeuda);
      var done = function (ok) {
        state.copiado = ok
          ? "Texto copiado al portapapeles. No se ha enviado nada."
          : "El navegador no deja copiar desde aquí: seleccione el texto del recuadro.";
        render();
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(function () { done(true); }).catch(function () { done(fallbackCopy(texto)); });
      } else {
        done(fallbackCopy(texto));
      }
    }
  }

  document.getElementById("app").addEventListener("input", onInput);
  document.getElementById("app").addEventListener("change", onChange);
  document.getElementById("app").addEventListener("click", onClick);
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[href='#parametros']");
    if (!a) return;
    state.paramsOpen = true;
    render();
    var el = document.getElementById("parametros");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    e.preventDefault();
  });
  window.addEventListener("pagehide", persist);
  render();
})();
