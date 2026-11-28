/* PDF mínimo de texto. WinAnsi, sin librería externa. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FidelisPdf = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAP = {
    "á": "\\341", "é": "\\351", "í": "\\355", "ó": "\\363", "ú": "\\372", "ñ": "\\361",
    "Á": "\\301", "É": "\\311", "Í": "\\315", "Ó": "\\323", "Ú": "\\332", "Ñ": "\\321",
    "ü": "\\374", "Ü": "\\334", "¿": "\\277", "¡": "\\241", "€": " EUR", "º": "o", "ª": "a"
  };

  function escPdf(s) {
    var out = "";
    var str = String(s == null ? "" : s);
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      if (MAP[ch]) { out += MAP[ch]; continue; }
      var c = str.charCodeAt(i);
      if (ch === "\\" || ch === "(" || ch === ")") out += "\\" + ch;
      else if (c >= 32 && c <= 126) out += ch;
      else out += " ";
    }
    return out;
  }

  function wrap(line, width) {
    var words = String(line).split(/\s+/);
    var rows = [];
    var cur = "";
    words.forEach(function (w) {
      if (!w) return;
      if ((cur ? cur.length + 1 : 0) + w.length > width) {
        if (cur) rows.push(cur);
        cur = w.length > width ? w.slice(0, width) : w;
      } else cur = cur ? cur + " " + w : w;
    });
    if (cur) rows.push(cur);
    return rows.length ? rows : [""];
  }

  function documento(titulo, lineas) {
    var planas = [titulo, "Fidelis – Club de Inversores. Generado en el navegador. Cifras orientativas, no garantizadas.", ""];
    (lineas || []).forEach(function (l) { wrap(l, 95).forEach(function (r) { planas.push(r); }); });
    var paginas = [];
    for (var i = 0; i < planas.length; i += 46) paginas.push(planas.slice(i, i + 46));
    if (!paginas.length) paginas.push([""]);

    var n = paginas.length;
    var fontId = 1;
    var content0 = 2;
    var page0 = 2 + n;
    var pagesId = page0 + n;
    var catalogId = pagesId + 1;
    var objetos = [];

    objetos.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    paginas.forEach(function (lineasPag) {
      var cmds = ["BT", "/F1 9 Tf", "14 TL", "40 820 Td"];
      lineasPag.forEach(function (l, idx) {
        cmds.push((idx ? "T* " : "") + "(" + escPdf(l) + ") Tj");
      });
      cmds.push("ET");
      var stream = cmds.join("\n");
      objetos.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
    });
    for (var p = 0; p < n; p++) {
      objetos.push("<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 595 842] /Contents " + (content0 + p) + " 0 R /Resources << /Font << /F1 " + fontId + " 0 R >> >> >>");
    }
    var kids = [];
    for (var k = 0; k < n; k++) kids.push((page0 + k) + " 0 R");
    objetos.push("<< /Type /Pages /Count " + n + " /Kids [" + kids.join(" ") + "] >>");
    objetos.push("<< /Type /Catalog /Pages " + pagesId + " 0 R >>");

    var pdf = "%PDF-1.4\n";
    var offsets = [0];
    objetos.forEach(function (obj, idx) {
      offsets.push(pdf.length);
      pdf += (idx + 1) + " 0 obj\n" + obj + "\nendobj\n";
    });
    var xref = pdf.length;
    pdf += "xref\n0 " + (objetos.length + 1) + "\n0000000000 65535 f \n";
    for (var o = 1; o < offsets.length; o++) {
      var off = String(offsets[o]);
      pdf += new Array(11 - off.length).join("0") + off + " 00000 n \n";
    }
    pdf += "trailer << /Size " + (objetos.length + 1) + " /Root " + catalogId + " 0 R >>\nstartxref\n" + xref + "\n%%EOF";
    var arr = new Uint8Array(pdf.length);
    for (var c = 0; c < pdf.length; c++) arr[c] = pdf.charCodeAt(c) & 255;
    return arr;
  }

  return { documento: documento };
});
