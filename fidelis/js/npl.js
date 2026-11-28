/* Fidelis – motor NPL de la fase 1.
   Los precios de compra salen del cálculo económico. El descuento por hito es solo orientativo.
   No se aplica un porcentaje de adjudicación si el régimen normativo no está elegido.
   Cada escenario se construye por separado: el precio de la deuda entra una sola vez. */
(function (root, factory) {
  var engine = root.FidelisEngine;
  if (!engine && typeof require === "function") engine = require("../engine.js");
  var api = factory(engine);
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FidelisNpl = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (E) {
  "use strict";

  var ESTADOS = [
    { key: "desconocido", label: "Sin identificar" },
    { key: "demanda", label: "Demanda presentada" },
    { key: "admitida", label: "Demanda admitida" },
    { key: "requerimiento", label: "Requerimiento de pago" },
    { key: "oposicion", label: "Oposición del ejecutado" },
    { key: "resolucion", label: "Resolución de la oposición" },
    { key: "certificacion", label: "Certificación de dominio y cargas" },
    { key: "solicitud", label: "Solicitud de subasta" },
    { key: "acordada", label: "Subasta acordada" },
    { key: "publicada", label: "Subasta publicada" },
    { key: "finalizada", label: "Subasta finalizada" },
    { key: "decreto", label: "Decreto de adjudicación" },
    { key: "cesion", label: "Cesión de remate" },
    { key: "posesion", label: "Entrega de posesión" }
  ];

  var RIESGOS = [
    { id: "oposicion", label: "Oposición del deudor", incompatible: false,
      explicacion: "El ejecutado puede oponerse por los motivos del art. 695 LEC. Mientras no se resuelva, el calendario y el resultado no están cerrados.",
      impacto: "Puede alargar el procedimiento y, si prospera, reducir o anular la ejecución.",
      documentos: "Auto que resuelva la oposición, o constancia de que el plazo precluyó sin oposición." },
    { id: "abusivas", label: "Cláusulas abusivas", incompatible: false,
      explicacion: "Un control de abusividad (intereses de demora, vencimiento, gastos) puede modificar la cantidad exigible o la continuación del procedimiento.",
      impacto: "Puede rebajar el derecho de cobro o paralizar la ejecución.",
      documentos: "Escritura de préstamo, liquidación y resolución judicial sobre cláusulas, si existe." },
    { id: "vencimiento", label: "Vencimiento anticipado", incompatible: false,
      explicacion: "El vencimiento anticipado debe cumplir el régimen aplicable al contrato y a la fecha de la cláusula.",
      impacto: "Si no es válido, la ejecución puede decaer.",
      documentos: "Cláusula de vencimiento, cuadros de impago y jurisprudencia aplicada por el juzgado." },
    { id: "prescripcion", label: "Prescripción", incompatible: true,
      explicacion: "La acción para reclamar puede estar prescrita según la norma temporal aplicable. No se presume vigente.",
      impacto: "Si está prescrita, el crédito puede no ser cobrable.",
      documentos: "Fechas de vencimiento, reclamaciones interruptivas y criterio del juzgado." },
    { id: "retracto", label: "Retracto de crédito litigioso", incompatible: false,
      explicacion: "Si el crédito es litigioso, el deudor puede tener retracto (art. 1535 CC) cuando la cesión se lo permita.",
      impacto: "El deudor podría quedarse el crédito por el precio de la cesión y anular la estrategia de ejecución.",
      documentos: "Contrato de cesión, fecha de la litis y análisis de si el retracto está excluido." },
    { id: "liberacion", label: "Liberación del bien o rehabilitación", incompatible: false,
      explicacion: "El deudor puede liberar el bien o rehabilitar el préstamo en los supuestos legales si consigna lo exigido.",
      impacto: "La recuperación del inmueble no se produce; el retorno pasa a ser el importe consignado.",
      documentos: "Estado de la consignación y si el plazo de liberación sigue abierto." },
    { id: "cargasAnteriores", label: "Cargas anteriores", incompatible: false,
      explicacion: "Lo anterior en rango cobra antes del remate y puede subsistir.",
      impacto: "Reduce lo recuperable en subasta y puede obligar a pagarlo para vender libre.",
      documentos: "Nota simple o certificación de dominio y cargas actualizada, con rango e importes." },
    { id: "rango", label: "Rango hipotecario", incompatible: false,
      explicacion: "Sin rango acreditado no se sabe si este crédito cobra primero.",
      impacto: "Un rango posterior puede dejar la recuperación en cero.",
      documentos: "Certificación registral con el número de hipoteca y cargas preferentes." },
    { id: "vulnerabilidad", label: "Vulnerabilidad", incompatible: false,
      explicacion: "La situación de vulnerabilidad puede suspender el lanzamiento y cambiar la estrategia de posesión.",
      impacto: "Alarga el plazo y puede impedir la puesta en venta.",
      documentos: "Información del juzgado y, si existe, resolución sobre vulnerabilidad. No se presume." },
    { id: "ley2013", label: "Ley 1/2013 y régimen de vivienda habitual", incompatible: false,
      explicacion: "La Ley 1/2013 y sus prórrogas afectan a determinados lanzamientos de vivienda habitual. No se aplica a todo inmueble.",
      impacto: "Puede retrasar la posesión aunque la adjudicación exista.",
      documentos: "Si es vivienda habitual, ingresos del ocupante y resolución sobre suspensión." },
    { id: "suspension", label: "Suspensión de lanzamiento", incompatible: false,
      explicacion: "Puede haber suspensión vigente por norma o por resolución del juzgado.",
      impacto: "La venta se retrasa aunque el crédito sea sólido.",
      documentos: "Consulta del estado del lanzamiento en el procedimiento." },
    { id: "herencia", label: "Fallecimiento y herencia", incompatible: false,
      explicacion: "Si el deudor ha fallecido, hay que dirigir el procedimiento contra la herencia yacerte o los herederos.",
      impacto: "Nulidad de trámites y meses de retraso si la sucesión no está hecha.",
      documentos: "Certificado de defunción, testamento o declaración de herederos, y emplazamiento correcto." },
    { id: "concurso", label: "Concurso de acreedores", incompatible: false,
      explicacion: "El concurso cambia la competencia y puede paralizar la ejecución hipotecaria.",
      impacto: "Pérdida de control del calendario y posible sacrificio del crédito.",
      documentos: "Consulta de concursalidad del deudor y sección del concurso, si existe." },
    { id: "legitimacion", label: "Legitimación del cesionario", incompatible: true,
      explicacion: "Quien compra el crédito debe poder suceder procesalmente al ejecutante.",
      impacto: "Sin sucesión procesal admitida no se controla la ejecución.",
      documentos: "Contrato de cesión, título inscrito si procede y escrito de sucesión procesal." },
    { id: "registral", label: "Riesgos registrales", incompatible: false,
      explicacion: "Titularidad, finca, referencia catastral y cargas pueden no coincidir con la cinta.",
      impacto: "Se puede estar valorando un inmueble distinto o con cargas no vistas.",
      documentos: "Nota simple reciente y cruce con catastro. En esta fase no se lee el PDF registral." },
    { id: "paralizacion", label: "Paralización del procedimiento", incompatible: true,
      explicacion: "Un procedimiento parado no tiene calendario útil.",
      impacto: "El capital queda inmovilizado sin vía de salida a la vista.",
      documentos: "Última resolución y explicación del juzgado sobre el impulso." }
  ];

  var POSESIONES = [
    { key: "desconocida", label: "Situación desconocida" },
    { key: "vacio", label: "Inmueble vacío" },
    { key: "propietario", label: "Propietario ocupante" },
    { key: "inquilino", label: "Inquilino con contrato" },
    { key: "sin_titulo", label: "Ocupación sin título" }
  ];

  var NORMATIVAS = [
    { key: "pendiente", label: "Pendiente de determinar (no se calcula adjudicación)" },
    { key: "lec_habitual", label: "LEC arts. 670 y 671 — vivienda habitual (70 % / 60 %)" },
    { key: "lec_otra", label: "LEC arts. 670 y 671 — finca que no es vivienda habitual (50 % / 40 %)" },
    { key: "manual", label: "Porcentaje concreto (régimen transitorio u otra norma)" }
  ];

  function defaults() {
    return {
      costes: {
        abogado: "3000", procurador: "1000", notaria: "600", registro: "400",
        impuestosPct: "", ibiMes: "", comunidadMes: "", derramas: "",
        negociacion: "", posesion: "3000", reforma: "", suministrosMes: "",
        segurosMes: "", mantenimientoMes: "", financiacionPct: "",
        comercializacionPct: "3", imprevistosPct: "", cesionGastos: "1500"
      },
      honorarios: {
        fordiaFijo: "", exonerisFijo: "", fordiaPctDeuda: "", exonerisPctDeuda: "",
        fordiaPctVenta: "", exonerisPctVenta: "", impuestoSociedadesPct: ""
      },
      hipotesis: { pctPuja: "70", pctAcuerdo: "" },
      negociacion: { descuentoOferta: "10" },
      objetivos: { capitalDisponible: "", beneficioMin: "0", roiMin: "15", tirMin: "12", plazoMax: "36", riesgo: "medio" },
      prudencia: { bajo: "5", medio: "10", alto: "15", gastosColchon: "5" },
      valoracion: { haircutConservador: "15", primaOptimista: "10" },
      orientativo: { demanda: "70", despacho: "56,7", notificacion: "47,8", finSin: "43,3", finCon: "52,9", convocatoria: "33,1", subasta: "30" },
      plazos: {
        demanda: "18", admitida: "16", requerimiento: "14", oposicion: "20", resolucion: "14",
        certificacion: "12", solicitud: "10", acordada: "6", publicada: "3", finalizada: "2",
        decreto: "2", cesion: "2", posesion: "1", acuerdo: "3", dacion: "3", cobro: "1",
        venta: "6", reforma: "3", cesionMeses: "1"
      },
      escenarioRef: "F",
      estres: { mesesRetraso: "0", gastosExtraPct: "0" }
    };
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function mergeGlobals(saved) {
    var base = defaults();
    if (!saved || typeof saved !== "object") return base;
    Object.keys(base).forEach(function (g) {
      if (typeof base[g] !== "object" || base[g] == null) {
        if (saved[g] != null && saved[g] !== "") base[g] = saved[g];
        return;
      }
      if (saved[g] && typeof saved[g] === "object") {
        Object.keys(base[g]).forEach(function (k) {
          if (saved[g][k] != null) base[g][k] = String(saved[g][k]);
        });
      }
    });
    if (saved.escenarioRef && "ABCDEF".indexOf(saved.escenarioRef) !== -1) base.escenarioRef = saved.escenarioRef;
    return base;
  }

  function parseComparables(t) {
    var out = [];
    String(t || "").split("\n").forEach(function (line) {
      var nums = (line.match(/\d[\d.,]*/g) || []).map(function (x) { return E.parseNum(x); }).filter(function (x) { return E.fin(x) && x > 0; });
      if (nums.length >= 2) {
        var precio = Math.max(nums[0], nums[1]);
        var m2 = Math.min(nums[0], nums[1]);
        if (m2 > 0) out.push(precio / m2);
      } else if (nums.length === 1) out.push(nums[0]);
    });
    return out;
  }
  function median(arr) {
    if (!arr.length) return NaN;
    var s = arr.slice().sort(function (x, y) { return x - y; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  function blank(s) { return s == null || String(s).trim() === ""; }
  function amount(s) {
    if (blank(s)) return null;
    var n = E.parseNum(String(s));
    return E.fin(n) ? n : null;
  }
  function gstr(globals, group, key) {
    if (!globals || !globals[group]) return "";
    var v = globals[group][key];
    return v == null ? "" : String(v);
  }
  function gamount(globals, group, key) {
    return amount(gstr(globals, group, key));
  }
  function gnum0(globals, group, key) {
    var n = gamount(globals, group, key);
    return n == null ? 0 : n;
  }
  function costo(asset, globals, key) {
    if (asset && asset.ajustes && !blank(asset.ajustes[key])) return amount(asset.ajustes[key]);
    return gamount(globals, "costes", key);
  }
  function costo0(asset, globals, key) {
    var n = costo(asset, globals, key);
    return n == null ? 0 : n;
  }
  function estadoLabel(key) {
    for (var i = 0; i < ESTADOS.length; i++) if (ESTADOS[i].key === key) return ESTADOS[i].label;
    return key || "Sin identificar";
  }
  function posesionLabel(key) {
    for (var i = 0; i < POSESIONES.length; i++) if (POSESIONES[i].key === key) return POSESIONES[i].label;
    return "Situación desconocida";
  }

  function detectarEstado(texto) {
    var n = E.norm(texto || "");
    if (!n) return null;
    if (/entrega de posesion|posesion entregada|lanzamiento/.test(n)) return "posesion";
    if (/cesion de remate/.test(n)) return "cesion";
    if (/decreto de adjudic|adjudicacion/.test(n)) return "decreto";
    if (/subasta (finalizada|desierta|celebrada)|desierta/.test(n)) return "finalizada";
    if (/subasta publicada|publicada|anunciada|portal de subastas|en el portal/.test(n)) return "publicada";
    if (/subasta acordada|senalada|convocada/.test(n)) return "acordada";
    if (/solicitud de subasta|subasta solicitada/.test(n)) return "solicitud";
    if (/certificacion de dominio|dominio y cargas/.test(n)) return "certificacion";
    if (/oposicion (desestimada|estimada|resuelta)|resolucion de la oposicion/.test(n)) return "resolucion";
    if (/oposicion/.test(n)) return "oposicion";
    if (/requerimiento|notificacion de la ejecucion|notificado/.test(n)) return "requerimiento";
    if (/admitida|admision|despacho de ejecucion|auto de despacho/.test(n)) return "admitida";
    if (/demanda/.test(n)) return "demanda";
    return null;
  }

  function resolverEstado(asset, globals) {
    if (asset.estadoProcesal && asset.estadoProcesal !== "auto") {
      return { key: asset.estadoProcesal, tipo: asset.estadoOrigen || "comprobado", detalle: "Elegido en la ficha." };
    }
    var det = detectarEstado(asset.vals && asset.vals.fase);
    if (det) return { key: det, tipo: "estimacion", detalle: "Lectura de la fase indicada en la cinta, no verificada en el juzgado." };
    return { key: "desconocido", tipo: "pendiente", detalle: "No consta el estado procesal." };
  }

  function mesesDeEstado(asset, globals, key) {
    if (!blank(asset.mesesManual)) return amount(asset.mesesManual);
    if (!key || key === "desconocido") return null;
    return gamount(globals, "plazos", key);
  }

  function adjudicacion(asset, tasacion, deuda, derecho) {
    var tope = derecho != null ? derecho : deuda;
    var norma = asset.normativa || "pendiente";
    if (norma === "pendiente") {
      return { importe: null, consignacion: null, aplicable: false, motivo: "Régimen de adjudicación pendiente. No se usa un porcentaje universal." };
    }
    if (tasacion == null || tope == null) {
      return { importe: null, consignacion: null, aplicable: false, motivo: "Falta el valor de subasta o el importe del crédito para aplicar el régimen elegido." };
    }
    var importe;
    var motivo;
    if (norma === "manual") {
      var pct = amount(asset.pctManual);
      if (pct == null) return { importe: null, consignacion: null, aplicable: false, motivo: "Falta el porcentaje del régimen indicado." };
      importe = tasacion * pct / 100;
      motivo = "Porcentaje indicado (" + pct + " %). Norma citada: " + (asset.normativaNota || "sin citar") + ".";
    } else if (norma === "lec_habitual") {
      if (tope >= 0.7 * tasacion) {
        importe = 0.7 * tasacion;
        motivo = "LEC arts. 670 y 671, solo porque se ha elegido vivienda habitual: la deuda cubre el 70 % del valor de subasta.";
      } else {
        importe = Math.max(tope, 0.6 * tasacion);
        motivo = "LEC arts. 670 y 671, vivienda habitual elegida: adjudicación por el crédito o por el 60 % si es mayor.";
      }
    } else if (norma === "lec_otra") {
      if (tope >= 0.5 * tasacion) {
        importe = 0.5 * tasacion;
        motivo = "LEC arts. 670 y 671, finca no habitual elegida: adjudicación al 50 %.";
      } else {
        importe = Math.max(tope, 0.4 * tasacion);
        motivo = "LEC arts. 670 y 671, finca no habitual elegida: adjudicación por el crédito o por el 40 % si es mayor.";
      }
    } else {
      return { importe: null, consignacion: null, aplicable: false, motivo: "Régimen no reconocido." };
    }
    return { importe: importe, consignacion: Math.max(0, importe - tope), aplicable: true, motivo: motivo, tope: tope };
  }

  function valoracion(asset, globals) {
    var m2 = amount(asset.vals && asset.vals.m2);
    var omv = amount(asset.vals && asset.vals.omv);
    var ref = E.findRef((asset.vals && asset.vals.municipio) || "", (asset.vals && asset.vals.provincia) || "");
    var comps = parseComparables(asset.comparables || "");
    var med = median(comps);
    var manual = amount(asset.refManual);
    var base = null;
    var fuente = "Sin referencia de €/m². No se inventa un valor.";
    var fecha = "";
    var confianza = "ninguna";
    if (asset.usarComp !== false && comps.length) {
      base = med;
      fuente = "Mediana de " + comps.length + " comparables escritos en la ficha. No se han consultado portales.";
      fecha = asset.fechaComparables || "Fecha de los testigos no indicada";
      confianza = comps.length >= 3 ? "media" : "baja";
    } else if (manual != null) {
      base = manual;
      fuente = "€/m² escrito a mano.";
      fecha = "Sin fecha de mercado";
      confianza = "baja";
    } else if (ref && ref.valor != null) {
      base = ref.valor;
      fuente = ref.fuente + ". Es valor tasado medio de vivienda libre, no un precio de compraventa cerrada.";
      fecha = "2.º trimestre 2026 (MIVAU, publicación 17/09/2026)";
      confianza = "baja";
    } else if (ref) {
      fuente = ref.fuente;
      confianza = "ninguna";
    }
    var hC = (gamount(globals, "valoracion", "haircutConservador") || 0) / 100;
    var hO = (gamount(globals, "valoracion", "primaOptimista") || 0) / 100;
    var razonable = m2 != null && base != null ? m2 * base : null;
    return {
      m2: m2, omv: omv, baseM2: base, fuente: fuente, fecha: fecha, confianza: confianza,
      tipo: razonable == null ? "pendiente" : "estimacion",
      razonable: razonable,
      conservador: razonable == null ? null : razonable * (1 - hC),
      optimista: razonable == null ? null : razonable * (1 + hO),
      nComp: comps.length
    };
  }

  function precioVenta(val, base) {
    if (base === "omv") {
      if (val.omv == null) return { importe: null, tipo: "pendiente", texto: "No hay OMV en la cinta." };
      return { importe: val.omv, tipo: "cinta", texto: "OMV figurado en la cinta. No está contrastado." };
    }
    var n = val[base];
    if (n == null) return { importe: null, tipo: "pendiente", texto: "No hay valor " + base + "." };
    return { importe: n, tipo: "estimacion", texto: "Valor " + base + ". " + val.fuente };
  }

  function capCredito(asset) {
    var derecho = amount(asset.vals && asset.vals.derechoCobro);
    var deuda = amount(asset.vals && asset.vals.deudaTotal);
    if (derecho != null) return { importe: derecho, tipo: asset.provenance && asset.provenance.derechoCobro || "cinta", texto: "Derecho de cobro informado." };
    if (asset.usarDeudaComoTope && deuda != null) return { importe: deuda, tipo: "estimacion", texto: "Tope provisional: se usa la deuda reclamada porque no hay liquidación distinta. No es el derecho de cobro." };
    return { importe: null, tipo: "pendiente", texto: "No hay derecho de cobro exigible. La deuda reclamada no se da por equivalente." };
  }

  function pujaDe(asset, globals, tas) {
    var manual = amount(asset.puja);
    if (manual != null) return { importe: manual, tipo: asset.pujaTipo || "cinta", texto: "Puja escrita para simular el escenario C." };
    var pct = gamount(globals, "hipotesis", "pctPuja");
    if (pct == null || tas == null) return { importe: null, tipo: "pendiente", texto: "Sin puja y sin valor de subasta." };
    return { importe: tas * pct / 100, tipo: "hipotesis", texto: "Hipótesis editable: puja al " + pct + " % del valor de subasta. No es un dato de mercado." };
  }

  function acuerdoDe(asset, globals, deuda) {
    var manual = amount(asset.acuerdoImporte);
    if (manual != null) return { importe: manual, tipo: asset.acuerdoTipo || "cinta", texto: "Importe de acuerdo escrito en la ficha." };
    var pct = gamount(globals, "hipotesis", "pctAcuerdo");
    if (pct == null || deuda == null) return { importe: null, tipo: "pendiente", texto: "Sin importe de acuerdo. No se supone un porcentaje." };
    return { importe: Math.min(deuda, deuda * pct / 100), tipo: "hipotesis", texto: "Hipótesis editable: acuerdo al " + pct + " % de la deuda reclamada." };
  }

  function cargasInfo(asset) {
    var anteriores = amount(asset.vals && asset.vals.cargas);
    var posteriores = amount(asset.vals && asset.vals.cargasPosteriores);
    var modo = asset.cargasSubsisten || "pendiente";
    return { anteriores: anteriores, posteriores: posteriores, modo: modo };
  }

  function suma(list) {
    var s = 0;
    for (var i = 0; i < list.length; i++) s += list[i].importe;
    return s;
  }

  function addItem(list, concepto, importe, tipo) {
    if (importe == null || !isFinite(importe) || Math.abs(importe) < 1e-9) return;
    list.push({ concepto: concepto, importe: importe, tipo: tipo || "ejemplo" });
  }

  function buildScenario(id, asset, globals, opts) {
    opts = opts || {};
    var val = opts.val || valoracion(asset, globals);
    var est = resolverEstado(asset, globals);
    var deuda = amount(asset.vals && asset.vals.deudaTotal);
    var tas = amount(asset.vals && asset.vals.valorSubasta);
    if (tas == null) tas = amount(asset.vals && asset.vals.tasacion);
    var cap = capCredito(asset);
    var adj = adjudicacion(asset, tas, deuda, cap.importe);
    var cargas = cargasInfo(asset);
    var baseVenta = opts.baseVenta || asset.ventaBase || "conservador";
    var venta0 = precioVenta(val, baseVenta);
    var factor = opts.ventaFactor == null ? 1 : opts.ventaFactor;
    var gFactor = opts.gastosFactor == null ? 1 : opts.gastosFactor;
    var venta = venta0.importe == null ? null : venta0.importe * factor;
    var mesesEstado = mesesDeEstado(asset, globals, est.key);
    var extra = opts.mesesExtra || 0;
    var nombres = {
      A: "A · Acuerdo de pago con el deudor",
      B: "B · Dación en pago",
      C: "C · Subasta con terceros postores",
      D: "D · Subasta desierta",
      E: "E · Cesión de remate",
      F: "F · Adjudicación, posesión y venta"
    };
    var out = {
      id: id, nombre: nombres[id], disponible: false, motivo: "", ingreso: null, ingresoTipo: "pendiente",
      ingresoTexto: "", C: 0, pRate: 0, meses: null, desglose: [], supuestos: [],
      adjudicacion: adj.importe, adjudicacionTexto: adj.motivo, vende: false, salidaRealizada: true
    };

    function fail(msg) { out.motivo = msg; return out; }

    var meses = null;
    var mesesHold = 0;
    var ingreso = null;
    var ingresoTipo = "pendiente";
    var ingresoTexto = "";
    var baseFiscal = null;
    var consignacion = 0;
    var pagarCargas = 0;
    var avisos = [];

    if (id === "A") {
      var ac = acuerdoDe(asset, globals, deuda);
      if (ac.importe == null) return fail(ac.texto);
      ingreso = ac.importe;
      ingresoTipo = ac.tipo;
      ingresoTexto = ac.texto;
      meses = (gamount(globals, "plazos", "acuerdo") || 0) + extra;
      if (!(meses > 0)) return fail("Falta el plazo estimado del acuerdo.");
    } else if (id === "B") {
      if (venta == null) return fail(venta0.texto);
      ingreso = venta;
      ingresoTipo = venta0.tipo;
      ingresoTexto = venta0.texto + (factor !== 1 ? " Factor de estrés " + factor + "." : "");
      var md = gamount(globals, "plazos", "dacion") || 0;
      var mv = gamount(globals, "plazos", "venta") || 0;
      meses = md + mv + extra;
      mesesHold = mv + extra;
      baseFiscal = venta;
      if (cargas.modo === "si" && cargas.anteriores) pagarCargas += cargas.anteriores;
      if (cargas.modo === "si" && cargas.posteriores) pagarCargas += cargas.posteriores;
      if (cargas.modo === "pendiente" && (cargas.anteriores || cargas.posteriores)) avisos.push("Hay cargas informadas y no se ha dicho si subsisten: no se han sumado al desembolso.");
    } else if (id === "C") {
      var puja = pujaDe(asset, globals, tas);
      if (puja.importe == null) return fail(puja.texto);
      if (cap.importe == null) return fail(cap.texto);
      var pref = cargas.anteriores || 0;
      if (cargas.anteriores == null) avisos.push("Cargas anteriores no informadas: no se han restado de la puja.");
      ingreso = Math.min(cap.importe, Math.max(0, puja.importe - pref));
      ingresoTipo = puja.tipo === "hipotesis" || cap.tipo === "estimacion" ? "hipotesis" : "estimacion";
      ingresoTexto = "De la puja (" + E.fmtEuro(puja.importe) + ", " + puja.texto + ") se atienden primero las cargas anteriores (" + E.fmtEuro(pref) + "). El tope es el crédito (" + E.fmtEuro(cap.importe) + "). " + cap.texto;
      if (mesesEstado == null) return fail("Falta el plazo del estado procesal para llegar a la subasta.");
      meses = mesesEstado + (gamount(globals, "plazos", "cobro") || 0) + extra;
    } else if (id === "D" || id === "F") {
      if (!adj.aplicable) return fail(adj.motivo);
      if (venta == null) return fail("Para cerrar la venta falta el valor. " + venta0.texto);
      ingreso = venta;
      ingresoTipo = venta0.tipo;
      ingresoTexto = venta0.texto;
      consignacion = adj.consignacion || 0;
      baseFiscal = adj.importe;
      if (mesesEstado == null) return fail("Falta el plazo del estado procesal.");
      var mPos = gamount(globals, "plazos", "posesion") || 0;
      var mVen = gamount(globals, "plazos", "venta") || 0;
      var mRef = 0;
      if (id === "F" && costo0(asset, globals, "reforma") > 0) mRef = gamount(globals, "plazos", "reforma") || 0;
      var mDec = id === "D" ? (gamount(globals, "plazos", "decreto") || 0) : 0;
      meses = mesesEstado + mDec + mPos + mRef + mVen + extra;
      mesesHold = mPos + mRef + mVen + extra;
      if (cargas.modo === "si") {
        if (cargas.anteriores) pagarCargas += cargas.anteriores;
        if (cargas.posteriores) pagarCargas += cargas.posteriores;
      }
      if (cargas.modo === "pendiente" && (cargas.anteriores || cargas.posteriores)) avisos.push("Cargas informadas sin criterio de subsistencia: no entran en el desembolso.");
      avisos.push("El importe de adjudicación (" + E.fmtEuro(adj.importe) + ") no se suma al precio de la deuda. Solo entra la consignación si la adjudicación supera el crédito, y el impuesto sobre esa base.");
    } else if (id === "E") {
      var ces = amount(asset.cesionPrecio);
      if (ces == null) return fail("Sin precio de cesión no se calcula el escenario E. No se inventa.");
      ingreso = ces;
      ingresoTipo = asset.cesionTipo || "hipotesis";
      ingresoTexto = ingresoTipo === "hipotesis" ? "Precio de cesión hipotético escrito en la ficha." : "Precio de cesión informado.";
      if (adj.aplicable) consignacion = adj.consignacion || 0;
      else avisos.push("Sin régimen de adjudicación no se ha calculado la consignación de la cesión.");
      if (mesesEstado == null) return fail("Falta el plazo del estado procesal.");
      meses = mesesEstado + (gamount(globals, "plazos", "cesionMeses") || 0) + extra;
    } else return fail("Escenario desconocido.");

    if (opts.sinSalida) {
      ingreso = 0;
      ingresoTipo = "estimacion";
      ingresoTexto = "En este horizonte la salida todavía no se ha producido. No hay ingreso.";
      meses = opts.mesesHorizonte;
      if (id === "B" || id === "D" || id === "F") mesesHold = opts.mesesHorizonte;
      out.salidaRealizada = false;
    } else if (opts.mesesHorizonte != null && opts.mesesHorizonte > meses) {
      var add = opts.mesesHorizonte - meses;
      meses = opts.mesesHorizonte;
      if (id === "B" || id === "D" || id === "F") mesesHold += add;
    }

    var items = [];
    function euro(key, label) {
      var n = costo(asset, globals, key);
      if (n == null) return;
      addItem(items, label, n * gFactor, "ejemplo");
    }
    euro("abogado", "Abogado");
    euro("procurador", "Procurador");
    if (id !== "A" && id !== "C") {
      euro("notaria", "Notaría");
      euro("registro", "Registro");
    }
    if (id === "B" || id === "D" || id === "F") {
      var itp = costo(asset, globals, "impuestosPct");
      if (itp == null) avisos.push("Tipo de ITP/AJD no informado: no se ha restado el impuesto de adquisición.");
      else if (baseFiscal != null) addItem(items, "ITP/AJD sobre la base de adquisición", baseFiscal * (itp / 100) * gFactor, "estimacion");
      if (consignacion > 0) addItem(items, "Consignación (adjudicación por encima del crédito)", consignacion, "estimacion");
      if (pagarCargas > 0) addItem(items, "Cargas que se pagan para disponer del inmueble", pagarCargas * gFactor, "cinta");
      euro("negociacion", "Negociación posesoria");
      euro("posesion", "Recuperación de posesión");
      var mes =
        (costo0(asset, globals, "ibiMes") + costo0(asset, globals, "comunidadMes") +
          costo0(asset, globals, "suministrosMes") + costo0(asset, globals, "segurosMes") +
          costo0(asset, globals, "mantenimientoMes"));
      addItem(items, "Tenencia (IBI, comunidad, suministros, seguros, mantenimiento)", mes * mesesHold * gFactor, "estimacion");
      euro("derramas", "Derramas");
      if (id === "F") euro("reforma", "Reforma");
      var com = costo(asset, globals, "comercializacionPct");
      if (com != null && ingreso > 0 && out.salidaRealizada !== false) addItem(items, "Comercialización", ingreso * (com / 100) * gFactor, "estimacion");
    }
    if (id === "E") {
      var cg = costo(asset, globals, "cesionGastos");
      if (cg != null) addItem(items, "Gastos e impuestos de la cesión", cg * gFactor, "ejemplo");
      if (consignacion > 0) addItem(items, "Consignación ligada a la adjudicación que se cede", consignacion, "estimacion");
    }
    var impPct = gamount(globals, "costes", "imprevistosPct");
    if (impPct) addItem(items, "Imprevistos sobre los gastos anteriores", suma(items) * impPct / 100, "estimacion");
    var hF = gamount(globals, "honorarios", "fordiaFijo");
    var hE = gamount(globals, "honorarios", "exonerisFijo");
    if (hF) addItem(items, "Honorarios Fordia Capital (fijo)", hF * gFactor, "configurable");
    if (hE) addItem(items, "Honorarios Exoneris Consulting (fijo)", hE * gFactor, "configurable");
    if ((id === "B" || id === "D" || id === "F") && ingreso > 0 && out.salidaRealizada !== false) {
      var pvf = gamount(globals, "honorarios", "fordiaPctVenta");
      var pve = gamount(globals, "honorarios", "exonerisPctVenta");
      if (pvf) addItem(items, "Honorarios Fordia Capital (% de la venta)", ingreso * pvf / 100, "configurable");
      if (pve) addItem(items, "Honorarios Exoneris Consulting (% de la venta)", ingreso * pve / 100, "configurable");
    }

    var pRate =
      ((gamount(globals, "honorarios", "fordiaPctDeuda") || 0) + (gamount(globals, "honorarios", "exonerisPctDeuda") || 0)) / 100 +
      ((gamount(globals, "costes", "financiacionPct") || 0) / 100) * (meses / 12);

    out.disponible = true;
    out.motivo = avisos.join(" ");
    out.avisos = avisos;
    out.ingreso = ingreso;
    out.ingresoTipo = out.salidaRealizada ? ingresoTipo : "estimacion";
    out.ingresoTexto = ingresoTexto;
    out.C = suma(items);
    out.pRate = pRate;
    out.meses = meses;
    out.desglose = items;
    out.vende = id === "B" || id === "D" || id === "F";
    out.supuestos = avisos.slice();
    out.taxPendiente = (id === "B" || id === "D" || id === "F") && costo(asset, globals, "impuestosPct") == null;
    out.cargasPendientes = cargas.modo === "pendiente" && (cargas.anteriores != null || cargas.posteriores != null);
    return out;
  }

  function atPrice(parts, P) {
    var costeP = P * parts.pRate;
    var desglose = parts.desglose.slice();
    if (Math.abs(costeP) > 1e-9) {
      desglose.push({ concepto: "Financiación y honorarios ligados al precio de la deuda", importe: costeP, tipo: "configurable" });
    }
    var costes = parts.C + costeP;
    var desembolso = P + costes;
    var bruto = parts.ingreso - P;
    var antes = parts.ingreso - desembolso;
    var tasaRaw = gamountSafe(parts._globals, "honorarios", "impuestoSociedadesPct");
    var tasa = parts.tasaSociedades;
    var despues = null;
    var despuesTipo = "pendiente";
    if (tasa == null) {
      despuesTipo = "pendiente";
    } else if (antes > 0) {
      despues = antes * (1 - tasa);
      despuesTipo = "estimacion";
    } else {
      despues = antes;
      despuesTipo = "estimacion";
    }
    var roi = desembolso > 0 ? antes / desembolso : null;
    var tir = desembolso > 0 && parts.ingreso > 0 && parts.meses > 0 && parts.salidaRealizada !== false
      ? Math.pow(parts.ingreso / desembolso, 12 / parts.meses) - 1 : null;
    return {
      conPrecio: true, P: P, costeP: costeP, costes: costes, desembolso: desembolso,
      bruto: bruto, antes: antes, despues: despues, despuesTipo: despuesTipo,
      roi: roi, tir: tir, desglose: desglose
    };
  }

  function gamountSafe(globals, group, key) {
    if (!globals) return null;
    return gamount(globals, group, key);
  }

  function cerrar(parts, P, globals) {
    var base = {
      id: parts.id, nombre: parts.nombre, disponible: parts.disponible, motivo: parts.motivo,
      avisos: parts.avisos || [], ingreso: parts.ingreso, ingresoTipo: parts.ingresoTipo,
      ingresoTexto: parts.ingresoTexto, C: parts.C, pRate: parts.pRate, meses: parts.meses,
      desglose: parts.desglose, adjudicacion: parts.adjudicacion, adjudicacionTexto: parts.adjudicacionTexto,
      vende: parts.vende, salidaRealizada: parts.salidaRealizada, supuestos: parts.supuestos || [],
      taxPendiente: parts.taxPendiente, cargasPendientes: parts.cargasPendientes, conPrecio: false
    };
    if (!parts.disponible || P == null) return base;
    var priced = atPrice(Object.assign({ tasaSociedades: (function () {
      var raw = globals && globals.honorarios ? globals.honorarios.impuestoSociedadesPct : "";
      if (blank(raw)) return null;
      var n = amount(raw);
      return n == null ? null : n / 100;
    })() }, parts), P);
    return Object.assign(base, priced);
  }

  function objetivosDe(globals) {
    var o = globals.objetivos || {};
    return {
      beneficioMin: amount(o.beneficioMin) == null ? 0 : amount(o.beneficioMin),
      roiMin: (amount(o.roiMin) || 0) / 100,
      tirMin: (amount(o.tirMin) || 0) / 100,
      plazoMax: amount(o.plazoMax),
      capitalDisponible: amount(o.capitalDisponible),
      riesgo: o.riesgo || "medio"
    };
  }

  function inversa(parts, obj) {
    if (!parts.disponible) return { calculable: false, noViable: false, motivo: parts.motivo, maximo: null, limites: [] };
    if (!(parts.ingreso > 0) || !(parts.meses > 0) || parts.salidaRealizada === false) {
      return { calculable: false, noViable: false, motivo: "Sin ingreso realizado no hay precio máximo.", maximo: null, limites: [] };
    }
    if (obj.plazoMax != null && parts.meses > obj.plazoMax + 1e-9) {
      return { calculable: true, noViable: true, motivo: "El plazo estimado (" + parts.meses + " meses) supera el máximo de " + obj.plazoMax + " meses.", maximo: null, limites: [] };
    }
    var inflow = parts.ingreso;
    var C = parts.C;
    var pr = 1 + (parts.pRate || 0);
    var limites = [];
    function push(nombre, v) { if (v != null && isFinite(v)) limites.push({ nombre: nombre, valor: v }); }
    push("Beneficio mínimo", (inflow - C - obj.beneficioMin) / pr);
    push("Rentabilidad neta mínima", (inflow - C * (1 + obj.roiMin)) / (pr * (1 + obj.roiMin)));
    var k = Math.pow(1 + obj.tirMin, parts.meses / 12);
    if (k > 0) push("Rentabilidad anualizada mínima", (inflow / k - C) / pr);
    if (obj.capitalDisponible != null) push("Capital disponible", (obj.capitalDisponible - C) / pr);
    if (!limites.length) return { calculable: false, noViable: false, motivo: "Sin restricciones numéricas.", maximo: null, limites: [] };
    var max = limites[0].valor;
    var quien = limites[0].nombre;
    for (var i = 1; i < limites.length; i++) if (limites[i].valor < max) { max = limites[i].valor; quien = limites[i].nombre; }
    if (!(max > 0)) {
      return { calculable: true, noViable: true, motivo: "Ni un precio cero, o un precio positivo, cumple los objetivos. El límite que lo impide: " + quien + ".", maximo: 0, limites: limites, limite: quien };
    }
    return { calculable: true, noViable: false, motivo: "El precio lo limita: " + quien + ".", maximo: max, limites: limites, limite: quien };
  }

  function haircutDe(globals) {
    var riesgo = (globals.objetivos && globals.objetivos.riesgo) || "medio";
    var h = gamount(globals, "prudencia", riesgo);
    if (h == null) h = 10;
    var g = gamount(globals, "prudencia", "gastosColchon");
    if (g == null) g = 0;
    return { ventaFactor: 1 - h / 100, gastosFactor: 1 + g / 100, puntos: h, gastos: g };
  }

  function orientativo(asset, globals, estadoKey) {
    var mapa = {
      demanda: "demanda", admitida: "despacho", requerimiento: "notificacion",
      oposicion: "finCon", resolucion: "finCon", certificacion: "finSin", solicitud: "finSin",
      acordada: "convocatoria", publicada: "convocatoria", finalizada: "subasta",
      decreto: "subasta", cesion: "subasta", posesion: "subasta"
    };
    var deuda = amount(asset.vals && asset.vals.deudaTotal);
    var key = mapa[estadoKey];
    if (!key || deuda == null) return { pct: null, precio: null, texto: "Sin estado que permita un descuento orientativo, o sin deuda. No se finge un descuento." };
    var pct = gamount(globals, "orientativo", key);
    if (pct == null) return { pct: null, precio: null, texto: "Descuento orientativo vacío." };
    return {
      pct: pct,
      precio: deuda * (1 - pct / 100),
      texto: "Descuento orientativo de negociación (" + pct + " %), criterio histórico editable. No es el precio de compra."
    };
  }

  function riesgosDe(asset) {
    var src = asset.riesgos || {};
    return RIESGOS.map(function (r) {
      var estado = src[r.id] || "no_consta";
      if (["no_consta", "descartado", "posible", "acreditado"].indexOf(estado) === -1) estado = "no_consta";
      return { id: r.id, label: r.label, estado: estado, incompatible: r.incompatible, explicacion: r.explicacion, impacto: r.impacto, documentos: r.documentos };
    });
  }

  function escenarioRef(asset, globals) {
    var id = asset.escenarioRef || globals.escenarioRef || "F";
    if ("ABCDEF".indexOf(id) === -1) id = "F";
    return id;
  }

  function analyze(asset, globals) {
    globals = mergeGlobals(globals);
    var val = valoracion(asset, globals);
    var est = resolverEstado(asset, globals);
    var deuda = amount(asset.vals && asset.vals.deudaTotal);
    var ob = amount(asset.vals && asset.vals.ob);
    var tas = amount(asset.vals && asset.vals.valorSubasta);
    if (tas == null) tas = amount(asset.vals && asset.vals.tasacion);
    var cap = capCredito(asset);
    var adj = adjudicacion(asset, tas, deuda, cap.importe);
    var refId = escenarioRef(asset, globals);
    var baseVista = asset.ventaBase || "conservador";
    var ids = ["A", "B", "C", "D", "E", "F"];
    var crudos = {};
    ids.forEach(function (id) {
      crudos[id] = buildScenario(id, asset, globals, { val: val, baseVenta: baseVista });
    });
    var decision = buildScenario(refId, asset, globals, { val: val, baseVenta: "conservador" });
    var obj = objetivosDe(globals);
    var inv = inversa(decision, obj);
    var hc = haircutDe(globals);
    var estres = buildScenario(refId, asset, globals, { val: val, baseVenta: "conservador", ventaFactor: hc.ventaFactor, gastosFactor: hc.gastosFactor });
    var invEstres = inversa(estres, obj);
    var maximo = inv.calculable && !inv.noViable ? inv.maximo : (inv.noViable ? 0 : null);
    var recomendado = null;
    if (invEstres.calculable && !invEstres.noViable && maximo != null) recomendado = Math.min(invEstres.maximo, maximo);
    var dNeg = gamount(globals, "negociacion", "descuentoOferta");
    if (dNeg == null) dNeg = 0;
    var inicial = recomendado == null ? null : Math.max(0, recomendado * (1 - dNeg / 100));
    var precioFondo = amount(asset.vals && asset.vals.precioPedido);
    var noViable = false;
    var noViableTexto = "";
    if (inv.calculable && inv.noViable) { noViable = true; noViableTexto = inv.motivo; }
    if (precioFondo != null && maximo != null && precioFondo > maximo + 0.5) {
      noViable = true;
      noViableTexto = "El precio solicitado por el fondo (" + E.fmtEuro(precioFondo) + ") supera el máximo admisible (" + E.fmtEuro(maximo) + ") bajo las condiciones introducidas.";
    }
    var precioUsado = recomendado != null ? recomendado : (precioFondo != null ? precioFondo : null);
    var escenarios = {};
    ids.forEach(function (id) { escenarios[id] = cerrar(crudos[id], precioUsado, globals); });
    var refCerrado = cerrar(decision, recomendado, globals);
    var alFondo = precioFondo == null ? null : cerrar(decision, precioFondo, globals);
    var caida20 = cerrar(buildScenario(refId, asset, globals, { val: val, baseVenta: "conservador", ventaFactor: 0.8, mesesExtra: gnum0(globals, "estres", "mesesRetraso"), gastosFactor: 1 + (gnum0(globals, "estres", "gastosExtraPct") / 100) }), recomendado, globals);

    var riesgos = riesgosDe(asset);
    var posesion = asset.posesion || { situacion: "desconocida", comprobado: false };
    var ori = orientativo(asset, globals, est.key);

    var sem = clasificar({
      asset: asset, val: val, est: est, deuda: deuda, ob: ob, cap: cap, adj: adj,
      inv: inv, maximo: maximo, recomendado: recomendado, inicial: inicial,
      noViable: noViable, noViableTexto: noViableTexto, ref: refCerrado, decision: decision,
      riesgos: riesgos, posesion: posesion, precioFondo: precioFondo, baseVista: baseVista,
      invEstres: invEstres
    });

    var preguntas = diezPreguntas({
      asset: asset, val: val, est: est, deuda: deuda, ob: ob, cap: cap, adj: adj,
      escenarios: escenarios, ref: refCerrado, inv: inv, maximo: maximo, recomendado: recomendado,
      inicial: inicial, sem: sem,       riesgos: riesgos, posesion: posesion, ori: ori, caida20: caida20,
      precioFondo: precioFondo, noViable: noViable, noViableTexto: noViableTexto, globals: globals
    });

    return {
      uid: asset.uid, ejemplo: !!asset.ejemplo, asset: asset,
      valoracion: val, estado: est, deuda: deuda, ob: ob, tasacion: tas, derecho: cap, adjudicacion: adj,
      escenarios: escenarios, refId: refId, decision: refCerrado, alFondo: alFondo,
      inversa: inv, estres: invEstres, haircut: hc, maximo: maximo, recomendado: recomendado, inicial: inicial,
      precioUsado: precioUsado,       precioFondo: precioFondo, noViable: noViable, noViableTexto: noViableTexto, caida20: caida20,
      riesgos: riesgos, posesion: posesion, orientativo: ori, semaforo: sem, preguntas: preguntas,
      duplicado: false, duplicadoMotivo: ""
    };
  }

  function clasificar(x) {
    var faltas = [];
    var avisos = [];
    if (x.deuda == null && x.ob == null) faltas.push("Deuda reclamada u outstanding balance");
    if (x.val.conservador == null) faltas.push("Valor de venta conservador");
    if (x.est.key === "desconocido") faltas.push("Estado procesal");
    if (x.cap.importe == null) faltas.push("Derecho de cobro exigible (o decisión expresa de usar la deuda como tope provisional)");
    if (!x.decision.disponible) faltas.push("Escenario de referencia calculable (" + (x.asset.escenarioRef || "F") + ")");
    if (x.decision.taxPendiente) faltas.push("Tipo de ITP/AJD de la adquisición");
    if (!(x.posesion && x.posesion.comprobado)) faltas.push("Situación posesoria comprobada en visita o documento");
    if (x.precioFondo == null) faltas.push("Precio solicitado por el fondo");
    if (x.baseVista !== "conservador") avisos.push("La ficha no está en valor conservador: no puede quedar en verde.");
    if (x.decision.cargasPendientes) faltas.push("Criterio sobre si las cargas subsisten");
    var sinRevisar = x.riesgos.filter(function (r) { return r.estado === "no_consta"; });
    var posibles = x.riesgos.filter(function (r) { return r.estado === "posible"; });
    var graves = x.riesgos.filter(function (r) { return r.estado === "acreditado" && r.incompatible; });
    if (sinRevisar.length) faltas.push("Revisión de riesgos aún en blanco (" + sinRevisar.length + ")");
    if (posibles.length) avisos.push("Riesgos abiertos: " + posibles.map(function (r) { return r.label; }).join(", "));
    var beneficio = x.ref && x.ref.conPrecio ? x.ref.antes : null;
    var datosMinimos = x.deuda != null || x.ob != null;
    var puedeCalcular = x.decision.disponible && x.inv.calculable && x.maximo != null && x.maximo > 0 && x.recomendado != null && beneficio != null && beneficio > 0;
    var color = "gris";
    var titulo = "Información insuficiente";
    if (graves.length) {
      color = "rojo";
      titulo = "Riesgo incompatible";
      avisos.unshift("Riesgo acreditado incompatible con la compra: " + graves.map(function (r) { return r.label; }).join(", "));
    } else if (x.noViable && x.inv.calculable) {
      color = "rojo";
      titulo = "No viable";
      if (x.noViableTexto) avisos.unshift(x.noViableTexto);
    } else if (!datosMinimos || x.val.conservador == null || !x.decision.disponible) {
      color = "gris";
      titulo = "Información insuficiente";
    } else if (puedeCalcular && !faltas.length && !posibles.length && x.baseVista === "conservador") {
      color = "verde";
      titulo = "Potencialmente viable";
    } else if (puedeCalcular || (x.inv.calculable && x.maximo > 0)) {
      color = "amarillo";
      titulo = "Viable solo si se resuelven condiciones";
    } else {
      color = "gris";
      titulo = "Información insuficiente";
    }
    if (x.asset._duplicado && color === "verde") {
      color = "amarillo";
      titulo = "Posible duplicado";
    }
    return { color: color, titulo: titulo, faltas: faltas, avisos: avisos, puedeCalcular: !!puedeCalcular };
  }

  function mejorEscenario(escenarios) {
    var ids = ["A", "B", "C", "D", "E", "F"];
    var firmes = [];
    var todos = [];
    ids.forEach(function (id) {
      var e = escenarios[id];
      if (!e || !e.disponible || !e.conPrecio || e.antes == null || e.salidaRealizada === false) return;
      todos.push(e);
      if (e.ingresoTipo !== "hipotesis") firmes.push(e);
    });
    var pool = firmes.length ? firmes : todos;
    pool.sort(function (a, b) { return (b.tir == null ? -99 : b.tir) - (a.tir == null ? -99 : a.tir); });
    return { escenario: pool[0] || null, soloHipotesis: !firmes.length && !!pool[0] };
  }

  function diezPreguntas(x) {
    var v = x.val;
    var q = [];
    q.push({
      n: 1, pregunta: "¿Cuánto vale realmente el activo?",
      respuesta: v.conservador == null
        ? "No hay base para valorarlo. Falta superficie y €/m², o comparables escritos. No se inventa un valor. " + v.fuente
        : "Decisión por el valor conservador: " + E.fmtEuro(v.conservador) + ". Razonable: " + E.fmtEuro(v.razonable) + ". Optimista: " + E.fmtEuro(v.optimista) + ". Fuente: " + v.fuente + " Fecha: " + (v.fecha || "no indicada") + ". Confianza: " + v.confianza + ". El OMV de la cinta, si existe (" + E.fmtEuro(v.omv) + "), no sustituye a estos tres valores."
    });
    var rec = [];
    ["A", "B", "C", "D", "E", "F"].forEach(function (id) {
      var e = x.escenarios[id];
      if (e && e.disponible) rec.push(e.nombre + ": ingreso " + E.fmtEuro(e.ingreso) + " (" + e.ingresoTipo + ").");
      else rec.push(e.nombre + ": no calculado. " + (e ? e.motivo : ""));
    });
    q.push({ n: 2, pregunta: "¿Cuánto dinero podemos recuperar?", respuesta: rec.join(" ") + (x.cap.importe == null ? " El derecho de cobro exigible no está acreditado." : " Tope de crédito usado: " + E.fmtEuro(x.cap.importe) + ". " + x.cap.texto) });
    var rz = x.riesgos.filter(function (r) { return r.estado === "posible" || r.estado === "acreditado"; });
    var rn = x.riesgos.filter(function (r) { return r.estado === "no_consta"; });
    q.push({
      n: 3, pregunta: "¿Qué riesgos jurídicos existen?",
      respuesta: (rz.length ? rz.map(function (r) { return r.label + " (" + r.estado + "): " + r.impacto + " Para descartarlo: " + r.documentos; }).join(" ") : "Ningún riesgo está marcado como posible o acreditado.") + (rn.length ? " Siguen sin revisar: " + rn.map(function (r) { return r.label; }).join(", ") + "." : " Todos los riesgos de la lista tienen un estado.")
    });
    var capTxt = x.recomendado == null || !x.ref || !x.ref.conPrecio
      ? "No se puede cerrar el capital necesario: falta el precio recomendado o el escenario de referencia."
      : "Al precio recomendado, el desembolso del escenario de referencia es " + E.fmtEuro(x.ref.desembolso) + " (precio de la deuda " + E.fmtEuro(x.ref.P) + " más gastos " + E.fmtEuro(x.ref.costes) + ").";
    q.push({ n: 4, pregunta: "¿Cuánto capital necesitamos?", respuesta: capTxt });
    q.push({
      n: 5, pregunta: "¿Cuánto podemos pagar por la deuda?",
      respuesta: x.maximo == null
        ? "No hay precio máximo: " + (x.inv.motivo || "faltan datos del escenario de referencia.")
        : "Oferta inicial de negociación " + E.fmtEuro(x.inicial) + " (lleva un descuento de negociación orientativo, no es una valoración). Precio recomendado " + E.fmtEuro(x.recomendado) + " (conservador con el margen de prudencia). Máximo admisible " + E.fmtEuro(x.maximo) + ". " + (x.noViableTexto || x.inv.motivo || "") + " El descuento por hito (" + (x.ori.pct == null ? "no aplicado" : x.ori.pct + " %") + ") no sustituye a estas cifras."
    });
    q.push({
      n: 6, pregunta: "¿Cuánto podemos ganar?",
      respuesta: !x.ref || !x.ref.conPrecio
        ? "Sin precio de compra y escenario cerrado no hay beneficio."
        : "Beneficio bruto (ingreso menos precio de la deuda) " + E.fmtEuro(x.ref.bruto) + ". Antes de impuestos " + E.fmtEuro(x.ref.antes) + ". Después de impuestos: " + (x.ref.despues == null ? "pendiente, no hay tipo informado." : E.fmtEuro(x.ref.despues) + ". No es una rentabilidad garantizada.")
    });
    q.push({
      n: 7, pregunta: "¿Cuánto tiempo puede tardar?",
      respuesta: x.est.key === "desconocido"
        ? "El estado procesal no está identificado: no hay plazo. Cualquier mes que se ponga sería una invención."
        : "Estado: " + estadoLabel(x.est.key) + " (" + x.est.tipo + "). " + x.est.detalle + (x.ref && x.ref.meses ? " El escenario de referencia suma " + x.ref.meses + " meses con los plazos editables, que son una estimación interna y no un plazo legal." : "")
    });
    var mejor = mejorEscenario(x.escenarios);
    q.push({
      n: 8, pregunta: "¿Cuál es la mejor estrategia de salida?",
      respuesta: !mejor.escenario
        ? "No hay un escenario calculable con precio. No se elige estrategia."
        : (mejor.soloHipotesis ? "Solo hay escenarios apoyados en hipótesis. El de mayor rentabilidad anualizada sería " : "Entre los escenarios que no dependen solo de una hipótesis, la mayor rentabilidad anualizada es ") + mejor.escenario.nombre + (mejor.escenario.tir == null ? "" : " (" + E.fmtPct(mejor.escenario.tir * 100) + " anualizada, estimación).") + " No es una recomendación de compra por sí sola."
    });
    var f = x.escenarios.F;
    q.push({
      n: 9, pregunta: "¿Qué ocurre si falla esa estrategia?",
      respuesta: "Si la salida elegida no se cumple, el respaldo es otro escenario y una rebaja del valor. " + (x.caida20 && x.caida20.disponible && x.caida20.conPrecio ? "Con el precio recomendado y el valor conservador un 20 % más bajo" + (gnum0(x.globals, "estres", "mesesRetraso") ? ", más el retraso indicado," : "") + " el beneficio antes de impuestos del escenario de referencia queda en " + E.fmtEuro(x.caida20.antes) + "." : "No se ha podido recalcular esa rebaja.") + (mejor.escenario ? " La estrategia ahora destacada es " + mejor.escenario.nombre + "." : "")
    });
    q.push({
      n: 10, pregunta: "¿Qué información necesitamos antes de comprar?",
      respuesta: x.sem.faltas.length
        ? "Recomendación condicionada. Antes de decidir falta: " + x.sem.faltas.join("; ") + "."
        : "La lista de huecos de documentación de esta ficha está vacía. Aun así, la rentabilidad no está garantizada y el semáforo es " + x.sem.titulo + "."
    });
    return q;
  }

  function marcarDuplicados(results) {
    var buckets = {};
    function add(key, idx, motivo) {
      if (!key) return;
      var k = motivo + "|" + key;
      if (!buckets[k]) buckets[k] = [];
      buckets[k].push(idx);
    }
    results.forEach(function (r, i) {
      var v = r.asset.vals || {};
      add(E.norm(v.id || ""), i, "identificador");
      add(E.norm(v.refCat || ""), i, "referencia catastral");
      var dir = E.norm((v.direccion || "") + " " + (v.municipio || ""));
      if (E.norm(v.direccion || "") && E.norm(v.municipio || "")) add(dir, i, "dirección");
    });
    Object.keys(buckets).forEach(function (k) {
      if (buckets[k].length < 2) return;
      var motivo = k.split("|")[0];
      buckets[k].forEach(function (i) {
        results[i].duplicado = true;
        results[i].duplicadoMotivo = results[i].duplicadoMotivo ? results[i].duplicadoMotivo + "; " + motivo : motivo;
        if (results[i].semaforo.color === "verde") {
          results[i].semaforo.color = "amarillo";
          results[i].semaforo.titulo = "Posible duplicado";
        }
        results[i].semaforo.avisos.push("Posible duplicado por " + motivo + ".");
      });
    });
    return results;
  }

  function cartera(assets, globals) {
    globals = mergeGlobals(globals);
    var results = (assets || []).map(function (a) { return analyze(a, globals); });
    return marcarDuplicados(results);
  }

  function fila(r) {
    var v = r.asset.vals || {};
    var ref = r.decision && r.decision.conPrecio ? r.decision : null;
    return {
      uid: r.uid,
      id: v.id || r.uid,
      localizacion: [v.municipio, v.provincia].filter(Boolean).join(", ") || "—",
      deuda: r.deuda,
      derecho: r.derecho.importe,
      precioSolicitado: r.precioFondo,
      valorConservador: r.valoracion.conservador,
      estado: estadoLabel(r.estado.key),
      posesion: posesionLabel(r.posesion.situacion) + (r.posesion.comprobado ? " (comprobado)" : " (no verificado)"),
      oferta: r.recomendado,
      maximo: r.maximo,
      capital: ref ? ref.desembolso : null,
      beneficio: ref ? ref.antes : null,
      roi: ref ? ref.roi : null,
      tir: ref ? ref.tir : null,
      semaforo: r.semaforo.color,
      escenario: r.refId,
      documentacion: r.semaforo.faltas.join("; "),
      duplicado: r.duplicado ? r.duplicadoMotivo : "",
      ejemplo: r.ejemplo ? "DATOS DE EJEMPLO" : ""
    };
  }

  function riesgosVacios() {
    var o = {};
    RIESGOS.forEach(function (r) { o[r.id] = "no_consta"; });
    return o;
  }

  function assetVacio(parcial) {
    var a = {
      uid: "op-" + Math.random().toString(36).slice(2, 10),
      ejemplo: false,
      origen: "manual",
      vals: {},
      provenance: {},
      normativa: "pendiente",
      normativaNota: "",
      pctManual: "",
      estadoProcesal: "auto",
      estadoOrigen: "pendiente",
      mesesManual: "",
      riesgos: riesgosVacios(),
      posesion: { situacion: "desconocida", comprobado: false, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "", administrador: "", conservacion: "", fotosNota: "", valorVisita: "", observaciones: "" },
      cargasSubsisten: "pendiente",
      comparables: "",
      fechaComparables: "",
      refManual: "",
      usarComp: true,
      ventaBase: "conservador",
      escenarioRef: "",
      puja: "",
      acuerdoImporte: "",
      cesionPrecio: "",
      cesionTipo: "hipotesis",
      usarDeudaComoTope: false,
      ajustes: {}
    };
    if (parcial) Object.keys(parcial).forEach(function (k) { a[k] = parcial[k]; });
    return a;
  }

  function ejemplo() {
    function base(extra) {
      var a = assetVacio(extra);
      a.ejemplo = true;
      a.origen = "ejemplo";
      RIESGOS.forEach(function (r) { a.riesgos[r.id] = "descartado"; });
      return a;
    }
    var completo = base({
      uid: "ej-completo",
      vals: {
        id: "EJ-NPL-001", deudaTotal: "165000", ob: "150000", principal: "140000", intereses: "20000", interesesDemora: "5000",
        costas: "8000", derechoCobro: "165000", precioPedido: "60000", tasacion: "150000", valorSubasta: "150000",
        responsabilidadHip: "180000", omv: "", m2: "85", direccion: "C/ Ejemplo 1", municipio: "Alicante", provincia: "Alicante",
        tipo: "Piso", refCat: "EJEMPLO0000000001", juzgado: "Juzgado de ejemplo", autos: "0001/2024",
        fase: "Subasta publicada", ocupacion: "Vacío", cargas: "0", habitual: "Sí", conservacion: "Estándar"
      },
      normativa: "lec_habitual",
      estadoProcesal: "publicada",
      estadoOrigen: "comprobado",
      posesion: { situacion: "vacio", comprobado: true, contacto: "No aplica: vacío en visita de ejemplo", negociaciones: "", preacuerdos: "", vecinos: "Visita de ejemplo", administrador: "", conservacion: "Habitable", fotosNota: "Sin archivos: las fotos no se suben en esta fase", valorVisita: "160000", observaciones: "Dato ficticio." },
      cargasSubsisten: "no",
      acuerdoImporte: "90000",
      acuerdoTipo: "hipotesis",
      cesionPrecio: "120000",
      cesionTipo: "hipotesis",
      ajustes: { impuestosPct: "10" }
    });
    Object.keys(completo.vals).forEach(function (k) { completo.provenance[k] = "cinta"; });
    completo.provenance.derechoCobro = "comprobado";

    var cara = base({
      uid: "ej-cara",
      vals: {
        id: "EJ-NPL-002", deudaTotal: "210000", derechoCobro: "210000", precioPedido: "190000",
        tasacion: "120000", valorSubasta: "120000", m2: "70", direccion: "C/ Ejemplo 2", municipio: "Elda", provincia: "Alicante",
        tipo: "Piso", refCat: "EJEMPLO0000000002", fase: "Demanda admitida", ocupacion: "Propietario", cargas: "0", habitual: "No"
      },
      normativa: "lec_otra",
      estadoProcesal: "admitida",
      estadoOrigen: "comprobado",
      posesion: { situacion: "propietario", comprobado: true, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "", administrador: "", conservacion: "", fotosNota: "", valorVisita: "", observaciones: "" },
      cargasSubsisten: "no",
      acuerdoImporte: "70000",
      cesionPrecio: "80000",
      ajustes: { impuestosPct: "10" }
    });
    Object.keys(cara.vals).forEach(function (k) { cara.provenance[k] = "cinta"; });

    var incompleto = assetVacio({
      uid: "ej-incompleto",
      ejemplo: true,
      origen: "ejemplo",
      vals: { id: "EJ-NPL-003", municipio: "Murcia", provincia: "Murcia", fase: "" },
      provenance: { id: "cinta", municipio: "cinta", provincia: "cinta" }
    });

    var condicionado = base({
      uid: "ej-condicionado",
      vals: {
        id: "EJ-NPL-004", deudaTotal: "120000", derechoCobro: "120000", precioPedido: "40000",
        tasacion: "130000", valorSubasta: "130000", m2: "75", direccion: "Av. Ejemplo 4", municipio: "Valencia", provincia: "Valencia",
        tipo: "Piso", refCat: "EJEMPLO0000000004", fase: "Oposición del ejecutado", ocupacion: "Inquilino con contrato", cargas: "0", habitual: "Sí"
      },
      normativa: "lec_habitual",
      estadoProcesal: "oposicion",
      estadoOrigen: "comprobado",
      posesion: { situacion: "inquilino", comprobado: false, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "", administrador: "", conservacion: "", fotosNota: "", valorVisita: "", observaciones: "La ocupación sale de la cinta y no de una visita." },
      cargasSubsisten: "no",
      acuerdoImporte: "60000",
      cesionPrecio: "90000",
      ajustes: { impuestosPct: "10" }
    });
    condicionado.riesgos.oposicion = "posible";
    condicionado.riesgos.abusivas = "posible";
    condicionado.posesion.comprobado = false;
    Object.keys(condicionado.vals).forEach(function (k) { condicionado.provenance[k] = "cinta"; });

    var dup = base({
      uid: "ej-dup",
      vals: {
        id: "EJ-NPL-001", deudaTotal: "165000", derechoCobro: "165000", precioPedido: "60000",
        tasacion: "150000", valorSubasta: "150000", m2: "85", direccion: "C/ Ejemplo 1", municipio: "Alicante", provincia: "Alicante",
        tipo: "Piso", refCat: "EJEMPLO0000000001", fase: "Subasta publicada", cargas: "0"
      },
      normativa: "lec_habitual",
      estadoProcesal: "publicada",
      estadoOrigen: "comprobado",
      posesion: { situacion: "vacio", comprobado: true, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "", administrador: "", conservacion: "", fotosNota: "", valorVisita: "", observaciones: "Repetido a propósito para probar duplicados." },
      cargasSubsisten: "no",
      acuerdoImporte: "90000",
      cesionPrecio: "120000",
      ajustes: { impuestosPct: "10" }
    });
    Object.keys(dup.vals).forEach(function (k) { dup.provenance[k] = "cinta"; });

    var verde = base({
      uid: "ej-verde",
      vals: {
        id: "EJ-NPL-006", deudaTotal: "165000", ob: "150000", principal: "140000", intereses: "20000", interesesDemora: "5000",
        costas: "8000", derechoCobro: "165000", precioPedido: "60000", tasacion: "150000", valorSubasta: "150000",
        responsabilidadHip: "180000", m2: "85", direccion: "C/ Ejemplo 6", municipio: "Alicante", provincia: "Alicante",
        tipo: "Piso", refCat: "EJEMPLO0000000006", juzgado: "Juzgado de ejemplo", autos: "0006/2024",
        fase: "Subasta publicada", ocupacion: "Vacío", cargas: "0", habitual: "Sí", conservacion: "Estándar"
      },
      normativa: "lec_habitual",
      estadoProcesal: "publicada",
      estadoOrigen: "comprobado",
      posesion: { situacion: "vacio", comprobado: true, contacto: "", negociaciones: "", preacuerdos: "", vecinos: "Visita de ejemplo", administrador: "", conservacion: "Habitable", fotosNota: "Sin archivos en esta fase", valorVisita: "160000", observaciones: "Expediente ficticio completo y no duplicado." },
      cargasSubsisten: "no",
      acuerdoImporte: "90000",
      acuerdoTipo: "hipotesis",
      cesionPrecio: "120000",
      cesionTipo: "hipotesis",
      ajustes: { impuestosPct: "10" }
    });
    Object.keys(verde.vals).forEach(function (k) { verde.provenance[k] = "cinta"; });
    verde.provenance.derechoCobro = "comprobado";

    return [completo, cara, incompleto, condicionado, dup, verde];
  }

  function horizontes(asset, globals, precio) {
    globals = mergeGlobals(globals);
    var hs = [6, 12, 18, 24, 36];
    var refId = escenarioRef(asset, globals);
    var val = valoracion(asset, globals);
    return hs.map(function (h) {
      var natural = buildScenario(refId, asset, globals, { val: val, baseVenta: "conservador" });
      var opts = { val: val, baseVenta: "conservador", mesesHorizonte: h };
      if (natural.disponible && natural.meses != null && h < natural.meses) opts.sinSalida = true;
      var parts = buildScenario(refId, asset, globals, opts);
      var cerrado = cerrar(parts, precio, globals);
      return { meses: h, natural: natural.meses, escenario: cerrado };
    });
  }

  function estresVenta(asset, globals, precio) {
    globals = mergeGlobals(globals);
    var refId = escenarioRef(asset, globals);
    var val = valoracion(asset, globals);
    var factores = [1, 0.95, 0.9, 0.85, 0.8];
    var extraM = gamount(globals, "plazos", "acuerdo") == null ? 0 : 0;
    return factores.map(function (f) {
      var parts = buildScenario(refId, asset, globals, { val: val, baseVenta: "conservador", ventaFactor: f, mesesExtra: gnum0(globals, "estres", "mesesRetraso"), gastosFactor: 1 + gnum0(globals, "estres", "gastosExtraPct") / 100 });
      return { factor: f, escenario: cerrar(parts, precio, globals) };
    });
  }

  function dtoHitoDeEstado(key) {
    var mapa = {
      demanda: "demanda", admitida: "despacho", requerimiento: "notificacion",
      oposicion: "finCon", resolucion: "finCon", certificacion: "finSin", solicitud: "finSin",
      acordada: "convocatoria", publicada: "convocatoria", finalizada: "subasta",
      decreto: "subasta", cesion: "subasta", posesion: "subasta"
    };
    return mapa[key] || null;
  }

  return {
    ESTADOS: ESTADOS, RIESGOS: RIESGOS, POSESIONES: POSESIONES, NORMATIVAS: NORMATIVAS,
    defaults: defaults, mergeGlobals: mergeGlobals, clone: clone,
    amount: amount, blank: blank,
    detectarEstado: detectarEstado, resolverEstado: resolverEstado, adjudicacion: adjudicacion,
    valoracion: valoracion, buildScenario: buildScenario, cerrar: cerrar, inversa: inversa,
    analyze: analyze, cartera: cartera, fila: fila, ejemplo: ejemplo, assetVacio: assetVacio,
    riesgosVacios: riesgosVacios, horizontes: horizontes, estresVenta: estresVenta,
    marcarDuplicados: marcarDuplicados, estadoLabel: estadoLabel, posesionLabel: posesionLabel,
    mejorEscenario: mejorEscenario, capCredito: capCredito, dtoHitoDeEstado: dtoHitoDeEstado
  };
});
