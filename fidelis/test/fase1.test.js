"use strict";
var assert = require("assert");
var N = require("../js/npl.js");

function close(a, b, eps) {
  eps = eps || 0.02;
  assert.ok(Math.abs(a - b) <= eps, a + " !~ " + b);
}

var g = N.defaults();
var ej = N.ejemplo();
var cartera = N.cartera(ej, g);
var byId = {};
cartera.forEach(function (r) { byId[r.uid] = r; });
var a = byId["ej-verde"];
var completo = byId["ej-completo"];
var cara = byId["ej-cara"];
var inc = byId["ej-incompleto"];
var cond = byId["ej-condicionado"];
var dup = byId["ej-dup"];

assert.strictEqual(a.valoracion.baseM2, 2279);
close(a.valoracion.razonable, 85 * 2279);
close(a.valoracion.conservador, 85 * 2279 * 0.85);
assert.strictEqual(a.valoracion.tipo, "estimacion");
assert.ok(a.valoracion.fuente.indexOf("MIVAU") !== -1);
assert.strictEqual(a.valoracion.fecha.indexOf("2026") !== -1, true);

assert.strictEqual(a.adjudicacion.aplicable, true);
close(a.adjudicacion.importe, 0.7 * 150000);
close(a.adjudicacion.consignacion, 0);

var pendiente = N.assetVacio({
  vals: { deudaTotal: "100000", tasacion: "100000", valorSubasta: "100000" },
  normativa: "pendiente"
});
var adjP = N.adjudicacion(pendiente, 100000, 100000, 100000);
assert.strictEqual(adjP.importe, null);
assert.ok(/no se usa un porcentaje universal/i.test(adjP.motivo));

assert.strictEqual(a.semaforo.color, "verde", JSON.stringify(a.semaforo));
assert.ok(a.recomendado > 0);
assert.ok(a.maximo >= a.recomendado);
assert.ok(a.inicial <= a.recomendado + 0.01);
assert.ok(a.precioFondo < a.maximo);
assert.ok(a.decision.antes > 0);
assert.strictEqual(a.noViable, false);

assert.strictEqual(cara.semaforo.color, "rojo", JSON.stringify({ s: cara.semaforo, max: cara.maximo, precio: cara.precioFondo, mot: cara.noViableTexto }));
assert.strictEqual(cara.noViable, true);
assert.ok(cara.precioFondo > cara.maximo);

assert.strictEqual(inc.semaforo.color, "gris");
assert.strictEqual(inc.valoracion.conservador, null);
assert.strictEqual(inc.deuda, null);
assert.ok(inc.preguntas[0].respuesta.indexOf("No hay base") !== -1);
assert.ok(inc.preguntas[9].respuesta.indexOf("condicionada") !== -1 || inc.preguntas[9].respuesta.indexOf("falta") !== -1);

assert.strictEqual(cond.semaforo.color, "amarillo", JSON.stringify(cond.semaforo));
assert.strictEqual(dup.duplicado, true);
assert.strictEqual(completo.duplicado, true);
assert.strictEqual(a.duplicado, false);
assert.notStrictEqual(dup.semaforo.color, "verde");
assert.strictEqual(completo.semaforo.color, "amarillo");

["A", "B", "C", "D", "E", "F"].forEach(function (id) {
  assert.strictEqual(a.escenarios[id].disponible, true, id + " " + a.escenarios[id].motivo);
  assert.strictEqual(a.escenarios[id].conPrecio, true, id);
  close(a.escenarios[id].desembolso, a.escenarios[id].P + a.escenarios[id].costes);
  var suma = a.escenarios[id].desglose.reduce(function (s, x) { return s + x.importe; }, 0);
  close(suma, a.escenarios[id].costes);
  assert.ok(a.escenarios[id].desglose.every(function (x) { return x.concepto.indexOf("Precio de la deuda") !== 0; }));
});

var F = a.escenarios.F;
assert.ok(!F.desglose.some(function (x) { return x.importe === a.adjudicacion.importe && x.concepto.indexOf("ITP") === -1 && x.concepto.indexOf("Consign") === -1; }));
var C = a.escenarios.C;
assert.ok(!C.desglose.some(function (x) { return /puja|adjudicaci/i.test(x.concepto); }));
close(C.ingreso, Math.min(165000, 0.7 * 150000));
assert.ok(C.costes < F.costes, "C no debe arrastrar los gastos inmobiliarios de F");

var P = 10000;
var crudo = N.buildScenario("F", ej[0], g, { baseVenta: "conservador" });
var cerrado = N.cerrar(crudo, P, g);
close(cerrado.desembolso, P + cerrado.costes);
assert.ok(Math.abs(cerrado.desembolso - (P + crudo.adjudicacion + cerrado.costes)) > 1000);

var vacio = N.analyze(N.assetVacio({ vals: { id: "X" } }), g);
assert.strictEqual(vacio.semaforo.color, "gris");
assert.strictEqual(vacio.escenarios.F.disponible, false);

var hs = N.horizontes(ej[0], g, a.recomendado);
assert.deepStrictEqual(hs.map(function (h) { return h.meses; }), [6, 12, 18, 24, 36]);
assert.ok(hs.some(function (h) { return h.escenario.salidaRealizada === false; }) || hs.every(function (h) { return h.escenario.disponible; }));
var est = N.estresVenta(ej[0], g, a.recomendado);
assert.strictEqual(est.length, 5);
assert.ok(est[4].escenario.ingreso < est[0].escenario.ingreso);

assert.strictEqual(a.preguntas.length, 10);
assert.ok(a.orientativo.texto.indexOf("No es el precio") !== -1);
assert.ok(a.inicial < a.recomendado);

var filas = cartera.map(N.fila);
assert.strictEqual(filas.length, 6);
assert.strictEqual(filas[2].deuda, null);

var Io = require("../js/io.js");
var Pdf = require("../js/pdf.js");
var csv = "ID;Municipio;Provincia;Deuda reclamada;Derecho de cobro;Valor de subasta;Superficie m2;Fase procesal\n";
for (var i = 1; i <= 20; i++) csv += "M-" + i + ";Alicante;Alicante;" + (100000 + i) + ";" + (100000 + i) + ";90000;60;Demanda presentada\n";
csv += "M-1;Alicante;Alicante;100001;100001;90000;60;Demanda presentada\n";
var imp = Io.importarTexto(csv);
assert.strictEqual(imp.formato, "CSV con punto y coma");
assert.strictEqual(imp.assets.length, 21);
assert.strictEqual(imp.mapping[3], "deudaTotal");
assert.strictEqual(imp.mapping[4], "derechoCobro");
var masa = N.cartera(imp.assets, g);
assert.strictEqual(masa.filter(function (r) { return r.duplicado; }).length, 2);

var pdf = Pdf.documento("Informe", Io.lineasInforme ? [] : ["Línea"]);
var head = String.fromCharCode.apply(null, pdf.slice(0, 8));
assert.strictEqual(head, "%PDF-1.4");
var carteraPdf = Io.pdfBytes(cartera);
assert.ok(String.fromCharCode.apply(null, Array.prototype.slice.call(carteraPdf, 0, 8)).indexOf("%PDF") === 0);
var fichaPdf = Io.pdfFicha(a);
assert.ok(fichaPdf.length > 500);

var snap = Io.instantanea(g, ej);
var back = Io.leerInstantanea(JSON.parse(JSON.stringify(snap)));
assert.strictEqual(back.assets.length, ej.length);
assert.throws(function () { Io.leerInstantanea({ app: "otro" }); });

var verdeAsset = ej.filter(function (x) { return x.uid === "ej-verde"; })[0];
var gCaro = N.defaults();
gCaro.costes.abogado = "20000";
var conMasGasto = N.analyze(verdeAsset, gCaro);
assert.ok(conMasGasto.escenarios.F.costes > a.escenarios.F.costes);
assert.ok(conMasGasto.escenarios.F.desglose.some(function (x) { return x.concepto === "Abogado" && x.importe === 20000; }));
close(conMasGasto.escenarios.F.costes, conMasGasto.escenarios.F.desglose.reduce(function (s, x) { return s + x.importe; }, 0));

var gHon = N.defaults();
gHon.honorarios.fordiaFijo = "4000";
gHon.honorarios.exonerisFijo = "2500";
var conHon = N.analyze(verdeAsset, gHon);
assert.ok(conHon.escenarios.F.desglose.some(function (x) { return x.concepto.indexOf("Fordia") !== -1 && x.importe === 4000; }));
assert.ok(conHon.escenarios.F.desglose.some(function (x) { return x.concepto.indexOf("Exoneris") !== -1 && x.importe === 2500; }));
assert.ok(conHon.escenarios.F.costes > a.escenarios.F.costes);

var gPlazo = N.defaults();
gPlazo.plazos.publicada = "40";
var largo = N.analyze(verdeAsset, gPlazo);
assert.ok(largo.escenarios.F.meses > a.escenarios.F.meses);

var grave = JSON.parse(JSON.stringify(verdeAsset));
grave.uid = "grave";
grave.vals.id = "GRAVE";
grave.vals.refCat = "OTRA";
grave.vals.direccion = "Otra calle";
grave.riesgos.prescripcion = "acreditado";
assert.strictEqual(N.analyze(grave, g).semaforo.color, "rojo");

var sinVisita = JSON.parse(JSON.stringify(verdeAsset));
sinVisita.uid = "sin-visita";
sinVisita.vals.id = "VISITA";
sinVisita.vals.refCat = "OTRA2";
sinVisita.vals.direccion = "Otra dos";
sinVisita.posesion.comprobado = false;
assert.notStrictEqual(N.analyze(sinVisita, g).semaforo.color, "verde");

var hsVerde = N.horizontes(verdeAsset, g, a.recomendado);
assert.deepStrictEqual(hsVerde.map(function (h) { return h.meses; }), [6, 12, 18, 24, 36]);
assert.strictEqual(hsVerde[0].escenario.salidaRealizada, false);
assert.strictEqual(hsVerde[4].escenario.salidaRealizada, true);
assert.ok(hsVerde[0].escenario.antes < 0);

var rebaja = N.estresVenta(verdeAsset, g, a.recomendado);
assert.deepStrictEqual(rebaja.map(function (x) { return x.factor; }), [1, 0.95, 0.9, 0.85, 0.8]);
assert.ok(rebaja[4].escenario.ingreso < rebaja[0].escenario.ingreso);
var gRetraso = N.defaults();
gRetraso.estres.mesesRetraso = "12";
var conRetraso = N.estresVenta(verdeAsset, gRetraso, a.recomendado);
assert.strictEqual(conRetraso[0].escenario.meses, rebaja[0].escenario.meses + 12);

console.log("fase1 ok", {
  verde: a.semaforo.color,
  max: Math.round(a.maximo),
  rec: Math.round(a.recomendado),
  ini: Math.round(a.inicial),
  fondo: a.precioFondo,
  Fbeneficio: Math.round(F.antes),
  Crojo: cara.semaforo.color,
  gris: inc.semaforo.color,
  amarillo: cond.semaforo.color
});
