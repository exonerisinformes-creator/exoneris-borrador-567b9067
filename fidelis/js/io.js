/* Importación de cinta y exportación. El PDF registral no se interpreta aquí. */
(function (root, factory) {
  var E = root.FidelisEngine;
  var N = root.FidelisNpl;
  var Pdf = root.FidelisPdf;
  if (typeof require === "function") {
    if (!E) E = require("../engine.js");
    if (!N) N = require("./npl.js");
    if (!Pdf) Pdf = require("./pdf.js");
  }
  var api = factory(E, N, Pdf);
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FidelisIo = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (E, N, Pdf) {
  "use strict";

  var EXTRA = [
    ["derechoCobro", /derecho de cobro|credito exigible/],
    ["valorSubasta", /valor de subasta|valor subasta|tipo subasta/],
    ["responsabilidadHip", /responsabilidad hipotecaria/],
    ["cargasPosteriores", /cargas posteriores|posteriores/],
    ["interesesDemora", /demora/],
    ["ob", /outstanding|^ob$|\bob\b/]
  ];

  function mapHeader(h) {
    var n = E.norm(h || "");
    for (var i = 0; i < EXTRA.length; i++) if (EXTRA[i][1].test(n)) return EXTRA[i][0];
    return E.autoField(h || "");
  }

  function posesionDesdeTexto(texto) {
    var n = E.norm(texto || "");
    var p = { situacion: "desconocida", comprobado: false, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "", administrador: "", conservacion: "", fotosNota: "", valorVisita: "", observaciones: "" };
    if (!n) return p;
    if (/vacio|vacia|libre|desocupad/.test(n)) p.situacion = "vacio";
    else if (/inquilin|arrend|contrato/.test(n)) p.situacion = "inquilino";
    else if (/sin titulo|okupa|precario/.test(n)) p.situacion = "sin_titulo";
    else if (/propietario|deudor|ocupad/.test(n)) p.situacion = "propietario";
    if (p.situacion !== "desconocida") p.observaciones = "Leído de la cinta. No es una visita.";
    return p;
  }

  function assetsDesdeMatriz(headers, rows, mapping) {
    return rows.map(function (row) {
      var vals = {};
      var provenance = {};
      row.forEach(function (cell, j) {
        var f = mapping[j];
        var t = String(cell == null ? "" : cell).trim();
        if (!f || f === "ignorar" || !t || vals[f] != null) return;
        vals[f] = t;
        provenance[f] = "cinta";
      });
      var det = N.detectarEstado(vals.fase || "");
      var a = N.assetVacio({
        origen: "cinta",
        vals: vals,
        provenance: provenance,
        estadoProcesal: det || "auto",
        estadoOrigen: det ? "estimacion" : "pendiente",
        posesion: posesionDesdeTexto(vals.ocupacion || "")
      });
      if (/oposicion/.test(E.norm(vals.fase || ""))) a.riesgos.oposicion = "posible";
      return a;
    });
  }

  function importarTexto(texto) {
    var parsed = E.parseInput(texto);
    var mapping = parsed.headers.map(mapHeader);
    return { formato: parsed.formato, headers: parsed.headers, rows: parsed.rows, mapping: mapping, assets: assetsDesdeMatriz(parsed.headers, parsed.rows, mapping) };
  }

  function importarMatriz(matrix) {
    if (!matrix || !matrix.length) return { formato: "vacío", headers: [], rows: [], mapping: [], assets: [] };
    var headers = matrix[0].map(function (h, i) { return String(h == null ? "" : h).trim() || ("Columna " + (i + 1)); });
    var rows = matrix.slice(1).filter(function (r) { return (r || []).some(function (c) { return String(c == null ? "" : c).trim() !== ""; }); })
      .map(function (r) { return headers.map(function (_, i) { return r[i] == null ? "" : String(r[i]); }); });
    var mapping = headers.map(mapHeader);
    return { formato: "Excel", headers: headers, rows: rows, mapping: mapping, assets: assetsDesdeMatriz(headers, rows, mapping) };
  }

  function leerExcel(buffer) {
    if (typeof XLSX === "undefined") throw new Error("El lector de Excel no está cargado.");
    var wb = XLSX.read(buffer, { type: "array" });
    var sheet = wb.Sheets[wb.SheetNames[0]];
    var matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" });
    return importarMatriz(matrix);
  }

  function filasExport(results) {
    return results.map(function (r) {
      var f = N.fila(r);
      return {
        "Identificador": f.id,
        "Localización": f.localizacion,
        "Deuda reclamada": f.deuda == null ? "" : Math.round(f.deuda),
        "Derecho de cobro": f.derecho == null ? "" : Math.round(f.derecho),
        "Precio solicitado": f.precioSolicitado == null ? "" : Math.round(f.precioSolicitado),
        "Valor conservador": f.valorConservador == null ? "" : Math.round(f.valorConservador),
        "Estado procesal": f.estado,
        "Situación posesoria": f.posesion,
        "Oferta recomendada": f.oferta == null ? "" : Math.round(f.oferta),
        "Precio máximo": f.maximo == null ? "" : Math.round(f.maximo),
        "Capital necesario": f.capital == null ? "" : Math.round(f.capital),
        "Beneficio antes de impuestos": f.beneficio == null ? "" : Math.round(f.beneficio),
        "Rentabilidad total": f.roi == null ? "" : Math.round(f.roi * 1000) / 10,
        "Rentabilidad anualizada": f.tir == null ? "" : Math.round(f.tir * 1000) / 10,
        "Semáforo": f.semaforo,
        "Escenario de referencia": f.escenario,
        "Documentación pendiente": f.documentacion,
        "Duplicado": f.duplicado,
        "Ejemplo": f.ejemplo
      };
    });
  }

  function excelBytes(results) {
    if (typeof XLSX === "undefined") throw new Error("El escritor de Excel no está cargado.");
    var wb = XLSX.utils.book_new();
    var ws = XLSX.utils.json_to_sheet(filasExport(results));
    XLSX.utils.book_append_sheet(wb, ws, "NPL");
    return XLSX.write(wb, { bookType: "xlsx", type: "array" });
  }

  function lineasInforme(results) {
    var lines = ["Cartera NPL. Los vacíos no son ceros: faltan datos.", ""];
    results.forEach(function (r) {
      var f = N.fila(r);
      lines.push(f.id + " · " + f.localizacion + (f.ejemplo ? " · DATOS DE EJEMPLO" : ""));
      lines.push("Deuda: " + (f.deuda == null ? "pendiente" : Math.round(f.deuda)) + " EUR. Derecho de cobro: " + (f.derecho == null ? "pendiente" : Math.round(f.derecho)) + " EUR. Precio fondo: " + (f.precioSolicitado == null ? "pendiente" : Math.round(f.precioSolicitado)) + " EUR.");
      lines.push("Valor conservador: " + (f.valorConservador == null ? "pendiente" : Math.round(f.valorConservador)) + " EUR. Oferta recomendada: " + (f.oferta == null ? "pendiente" : Math.round(f.oferta)) + " EUR. Máximo: " + (f.maximo == null ? "pendiente" : Math.round(f.maximo)) + " EUR.");
      lines.push("Semáforo: " + f.semaforo + ". Estado: " + f.estado + ". Posesión: " + f.posesion + ".");
      lines.push("Pendiente: " + (f.documentacion || "nada de la lista automática") + (f.duplicado ? ". Duplicado: " + f.duplicado : ""));
      lines.push("");
    });
    lines.push("No es una oferta vinculante ni una rentabilidad garantizada.");
    return lines;
  }

  function pdfBytes(results) {
    return Pdf.documento("Fidelis NPL — informe de cartera", lineasInforme(results));
  }

  function pdfFicha(res) {
    var lines = [];
    lines.push((res.asset.vals.id || res.uid) + (res.ejemplo ? " — DATOS DE EJEMPLO, ficticios" : ""));
    lines.push("Semáforo: " + res.semaforo.titulo + " (" + res.semaforo.color + ").");
    lines.push(res.semaforo.avisos.join(" "));
    lines.push("Falta: " + (res.semaforo.faltas.join("; ") || "nada de la lista."));
    res.preguntas.forEach(function (p) {
      lines.push(p.n + ". " + p.pregunta);
      lines.push(p.respuesta);
      lines.push("");
    });
    return Pdf.documento("Fidelis NPL — ficha", lines);
  }

  function instantanea(globals, assets) {
    return { v: 1, app: "fidelis-ops", savedAt: new Date().toISOString(), globals: globals, assets: assets };
  }

  function leerInstantanea(obj) {
    if (!obj || obj.app !== "fidelis-ops" || !Array.isArray(obj.assets)) throw new Error("El archivo no es una copia de Fidelis.");
    return { globals: N.mergeGlobals(obj.globals), assets: obj.assets };
  }

  return {
    mapHeader: mapHeader,
    importarTexto: importarTexto,
    importarMatriz: importarMatriz,
    leerExcel: leerExcel,
    assetsDesdeMatriz: assetsDesdeMatriz,
    excelBytes: excelBytes,
    pdfBytes: pdfBytes,
    pdfFicha: pdfFicha,
    instantanea: instantanea,
    leerInstantanea: leerInstantanea,
    filasExport: filasExport
  };
});
