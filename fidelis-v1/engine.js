/* Fidelis – Club de Inversores. Motor del analizador de ofertas de crédito.
   Lógica portada del panel original. Sin red y sin dependencias. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FidelisEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var FIELD_LABELS = {
    ignorar: "— Ignorar —",
    id: "ID / NDG / referencia",
    deudaTotal: "Deuda total / reclamada",
    principal: "Principal pendiente",
    intereses: "Intereses",
    costas: "Costas / gastos",
    tasacion: "Tasación / valor de subasta",
    omv: "OMV / valor de mercado",
    precioPedido: "Precio pedido por el fondo",
    direccion: "Dirección",
    municipio: "Municipio",
    provincia: "Provincia",
    cp: "Código postal",
    m2: "Superficie m²",
    tipo: "Tipo de inmueble",
    refCat: "Referencia catastral",
    juzgado: "Juzgado",
    autos: "Nº de autos",
    fase: "Fase / estado procesal",
    fechaSubasta: "Fecha de subasta",
    ocupacion: "Ocupación",
    cargas: "Cargas previas (€)",
    rango: "Rango de la hipoteca",
    habitual: "Vivienda habitual (sí/no)",
    conservacion: "Estado de conservación"
  };

  var FIELD_OPTIONS = Object.keys(FIELD_LABELS).map(function (k) {
    return { value: k, label: FIELD_LABELS[k] };
  });

  var FIELD_RULES = [
    ["refCat", /catastr/],
    ["conservacion", /conservac|estado fisico|estado del inmueble|estado inmueble/],
    ["fechaSubasta", /fecha.*subasta|subasta.*fecha|senalamiento/],
    ["habitual", /habitual/],
    ["fase", /fase|estado procesal|estado judicial|situacion procesal|situacion judicial|hito|status|^estado$|estado del procedimiento/],
    ["autos", /autos|procedimiento/],
    ["juzgado", /juzgado|tribunal|organo judicial/],
    ["precioPedido", /precio|asking|oferta minima|importe pedido/],
    ["deudaTotal", /deuda total|deuda reclamada|total deuda|importe reclamado|cantidad reclamada|gbv|exposicion|saldo total|^deuda$/],
    ["intereses", /interes/],
    ["costas", /costas|gastos judiciales/],
    ["principal", /principal|capital|saldo vivo|opb|pendiente/],
    ["omv", /omv|mercado|market|valor estimado/],
    ["tasacion", /tasaci|subasta|tasado|appraisal/],
    ["cp", /^cp$|^c p$|postal/],
    ["m2", /m2|metros|superficie|^sup/],
    ["direccion", /direcci|domicilio|calle|address|ubicacion/],
    ["municipio", /municipio|localidad|poblacion|ciudad|city/],
    ["provincia", /provincia/],
    ["tipo", /tipo|tipologia|^uso|clase/],
    ["ocupacion", /ocupa|posesi/],
    ["rango", /rango/],
    ["cargas", /carga|preferente|hipoteca previa|anterior/],
    ["id", /^id|ndg|referencia|^ref|loan|asset|codigo|contrato|prestamo|activo/]
  ];

  var HITOS = [
    { key: "previo", label: "Antes de la demanda (precontencioso)", sin: 9, con: 14, dto: "demanda" },
    { key: "demanda", label: "Presentación de la demanda", sin: 9, con: 14, dto: "demanda" },
    { key: "despacho", label: "Auto de despacho de ejecución", sin: 6, con: 11, dto: "despacho" },
    { key: "notificacion", label: "Requerimiento / notificación al deudor", sin: 4, con: 9, dto: "notificacion" },
    { key: "finSin", label: "Pendiente de subasta (sin oposición)", sin: 3, con: 8, dto: "finSin" },
    { key: "finCon", label: "Oposición formulada", sin: 8, con: 8, dto: "finCon" },
    { key: "convocatoria", label: "Subasta señalada / convocada", sin: 0.7, con: 0.7, dto: "convocatoria" },
    { key: "subasta", label: "Fecha de subasta / subasta celebrada", sin: 0.3, con: 0.3, dto: "subasta" },
    { key: "adjudicado", label: "Adjudicado (REO, ya no es crédito)", sin: 0, con: 0, dto: null }
  ];

  var HITO_OPTIONS = HITOS.map(function (h) {
    return { value: h.key, label: h.label };
  }).concat([{ value: "desconocido", label: "Sin identificar (elegir)" }]);

  var DTO_LABELS = [
    ["demanda", "Demanda presentada"],
    ["despacho", "Auto de despacho"],
    ["notificacion", "Notificación"],
    ["finSin", "Fin de oposición (sin)"],
    ["finCon", "Fin de oposición (con)"],
    ["convocatoria", "Convocatoria de subasta"],
    ["subasta", "Fecha de subasta"]
  ];

  var DEFAULT_PARAMS = {
    dto: { demanda: "70", despacho: "56,7", notificacion: "47,8", finSin: "43,3", finCon: "52,9", convocatoria: "33,1", subasta: "30" },
    riesgo: { oposicion: "5", abusividad: "5", ocupacion: "5", edictos: "3", lento: "3" },
    mesesExtra: { edictos: "2", lento: "3", preparacion: "2" },
    costes: { abogado: "3000", procurador: "1000", cesion: "1500", itpPct: "0", desocupacion: "3000", ventaPct: "3" },
    hip: { pctTercero: "70", mesesPost: "1", mesesVenta: "6", pctAcuerdo: "45", mesesAcuerdo: "3", mesesDacion: "3", tirObj: "20" },
    val: { reformado: "5", aReformar: "-15", ruina: "-30", conTitulo: "-10", sinTitulo: "-25", baja: "-5", atico: "5", altaSinAscensor: "-10" }
  };

  /* €/m² — Valor tasado medio de vivienda libre, 2.º trimestre 2026 (MIVAU), municipios > 25.000 hab. */
  var REF = [
    { m: "Alcoy/Alcoi", p: "Alicante", v: 1132, alias: ["alcoy", "alcoi"] },
    { m: "Alicante/Alacant", p: "Alicante", v: 2279, alias: ["alicante", "alacant"] },
    { m: "Benidorm", p: "Alicante", v: 3217, alias: ["benidorm"] },
    { m: "Calpe/Calp", p: "Alicante", v: 3269, alias: ["calpe", "calp"] },
    { m: "El Campello", p: "Alicante", v: 2836, alias: ["campello", "el campello", "campello el"] },
    { m: "Crevillent", p: "Alicante", v: 1044, alias: ["crevillent", "crevillente"] },
    { m: "Dénia", p: "Alicante", v: 2985, alias: ["denia"] },
    { m: "Elche/Elx", p: "Alicante", v: 1635, alias: ["elche", "elx"] },
    { m: "Elda", p: "Alicante", v: 1013, alias: ["elda"] },
    { m: "Jávea/Xàbia", p: "Alicante", v: 3507, alias: ["javea", "xabia"] },
    { m: "Novelda", p: "Alicante", v: 1015, alias: ["novelda"] },
    { m: "Orihuela", p: "Alicante", v: 2080, alias: ["orihuela", "oriola"] },
    { m: "Petrer", p: "Alicante", v: 1113, alias: ["petrer", "petrel"] },
    { m: "Santa Pola", p: "Alicante", v: 2614, alias: ["santa pola"] },
    { m: "San Vicente del Raspeig", p: "Alicante", v: 1974, alias: ["san vicente del raspeig", "sant vicent del raspeig", "san vicente"] },
    { m: "Torrevieja", p: "Alicante", v: 2254, alias: ["torrevieja"] },
    { m: "Villajoyosa/La Vila Joiosa", p: "Alicante", v: 2222, alias: ["villajoyosa", "vila joiosa", "la vila joiosa"] },
    { m: "Villena", p: "Alicante", v: 994, alias: ["villena"] },
    { m: "Altea", p: "Alicante", v: null, alias: ["altea"] },
    { m: "Aspe", p: "Alicante", v: null, alias: ["aspe"] },
    { m: "Mutxamel", p: "Alicante", v: null, alias: ["mutxamel", "muchamiel"] },
    { m: "Pilar de la Horadada", p: "Alicante", v: null, alias: ["pilar de la horadada"] },
    { m: "Alaquàs", p: "Valencia", v: 1679, alias: ["alaquas"] },
    { m: "Aldaia", p: "Valencia", v: 1645, alias: ["aldaia", "aldaya"] },
    { m: "Algemesí", p: "Valencia", v: 1070, alias: ["algemesi"] },
    { m: "Alzira", p: "Valencia", v: 1221, alias: ["alzira", "alcira"] },
    { m: "Burjassot", p: "Valencia", v: 1979, alias: ["burjassot", "burjasot"] },
    { m: "Catarroja", p: "Valencia", v: 1668, alias: ["catarroja"] },
    { m: "Gandia", p: "Valencia", v: 1757, alias: ["gandia"] },
    { m: "Manises", p: "Valencia", v: 1866, alias: ["manises"] },
    { m: "Mislata", p: "Valencia", v: 2314, alias: ["mislata"] },
    { m: "Oliva", p: "Valencia", v: 1504, alias: ["oliva"] },
    { m: "Ontinyent", p: "Valencia", v: 1138, alias: ["ontinyent", "onteniente"] },
    { m: "Paterna", p: "Valencia", v: 2295, alias: ["paterna"] },
    { m: "Quart de Poblet", p: "Valencia", v: 1925, alias: ["quart de poblet", "cuart de poblet"] },
    { m: "Sagunto/Sagunt", p: "Valencia", v: 1629, alias: ["sagunto", "sagunt"] },
    { m: "Sueca", p: "Valencia", v: 1462, alias: ["sueca"] },
    { m: "Torrent", p: "Valencia", v: 1904, alias: ["torrent", "torrente"] },
    { m: "València", p: "Valencia", v: 2973, alias: ["valencia"] },
    { m: "Xàtiva", p: "Valencia", v: 1209, alias: ["xativa", "jativa"] },
    { m: "Xirivella", p: "Valencia", v: 1790, alias: ["xirivella", "chirivella"] },
    { m: "Alboraia", p: "Valencia", v: null, alias: ["alboraia", "alboraya"] },
    { m: "Cullera", p: "Valencia", v: null, alias: ["cullera"] },
    { m: "Llíria", p: "Valencia", v: null, alias: ["lliria", "liria"] },
    { m: "Moncada", p: "Valencia", v: null, alias: ["moncada"] },
    { m: "Paiporta", p: "Valencia", v: null, alias: ["paiporta"] },
    { m: "Riba-roja de Túria", p: "Valencia", v: null, alias: ["riba roja de turia", "ribarroja del turia", "riba roja"] },
    { m: "Águilas", p: "Murcia", v: 1454, alias: ["aguilas"] },
    { m: "Alcantarilla", p: "Murcia", v: 1070, alias: ["alcantarilla"] },
    { m: "Caravaca de la Cruz", p: "Murcia", v: 903, alias: ["caravaca de la cruz", "caravaca"] },
    { m: "Cartagena", p: "Murcia", v: 1486, alias: ["cartagena"] },
    { m: "Cieza", p: "Murcia", v: 954, alias: ["cieza"] },
    { m: "Jumilla", p: "Murcia", v: 829, alias: ["jumilla"] },
    { m: "Lorca", p: "Murcia", v: 1170, alias: ["lorca"] },
    { m: "Mazarrón", p: "Murcia", v: 1584, alias: ["mazarron"] },
    { m: "Molina de Segura", p: "Murcia", v: 1325, alias: ["molina de segura", "molina"] },
    { m: "Murcia", p: "Murcia", v: 1580, alias: ["murcia"] },
    { m: "San Javier", p: "Murcia", v: 1953, alias: ["san javier"] },
    { m: "Torre-Pacheco", p: "Murcia", v: 1378, alias: ["torre pacheco"] },
    { m: "Totana", p: "Murcia", v: 968, alias: ["totana"] },
    { m: "Yecla", p: "Murcia", v: 882, alias: ["yecla"] },
    { m: "Archena", p: "Murcia", v: null, alias: ["archena"] },
    { m: "Los Alcázares", p: "Murcia", v: null, alias: ["los alcazares", "alcazares"] },
    { m: "Mula", p: "Murcia", v: null, alias: ["mula"] },
    { m: "San Pedro del Pinatar", p: "Murcia", v: null, alias: ["san pedro del pinatar"] }
  ];

  var PROV_MEDIA = { alicante: 2021, alacant: 2021, valencia: 1980, murcia: 1350 };

  var EJEMPLO = "# DATOS DE EJEMPLO (ficticios, solo para probar el analizador). Pulse «Limpiar» y pegue aquí la cinta o la ficha del fondo.\n" +
    "ID;Municipio;Provincia;Dirección;Superficie m2;Tipo inmueble;Deuda total;Valor tasación;OMV;Fase procesal;Ocupación;Cargas previas;Vivienda habitual;Precio pedido;Juzgado;Nº autos;Ref. catastral\n" +
    "EJ-001;Alicante;Alicante;C/ Ejemplo 1, 3º B;85;Piso;165.000;150.000;;Demanda presentada;Ocupado por el deudor;0;Sí;60.000;JPI ejemplo Alicante;0000/2026;EJEMPLO\n" +
    "EJ-002;Valencia;Valencia;Av. Ejemplo 2, 5º;70;Piso;120.000;130.000;;Auto de despacho dictado;Libre;0;No;55.000;JPI ejemplo Valencia;0000/2026;EJEMPLO\n" +
    "EJ-003;Murcia;Murcia;C/ Ejemplo 3;110;Chalet adosado;210.000;190.000;;Subasta señalada;Ocupado sin título;5.000;Sí;130.000;JPI ejemplo Murcia;0000/2026;EJEMPLO";

  var ESC_LABEL = {
    tercero: "Subasta: remate a tercero",
    adjudicacion: "Adjudicación y venta",
    acuerdo: "Acuerdo con el deudor",
    dacion: "Dación en pago"
  };

  function norm(s) {
    return String(s || "").toLowerCase().replace(/²/g, "2").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/n[º°]\s*/g, "n ").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function parseNum(raw) {
    if (!raw) return NaN;
    var s = String(raw).replace(/[\s\u00a0]/g, "");
    var m = s.match(/-?\d[\d.,]*/);
    if (!m) return NaN;
    var t = m[0].replace(/[.,]+$/, "");
    var hasDot = t.indexOf(".") !== -1;
    var hasComma = t.indexOf(",") !== -1;
    if (hasDot && hasComma) {
      t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    } else if (hasComma) {
      t = /^-?\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
    } else if (hasDot && /^-?\d{1,3}(\.\d{3})+$/.test(t)) {
      t = t.replace(/\./g, "");
    }
    var n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  }

  function num(s) {
    var n = parseNum(s);
    return Number.isFinite(n) ? n : 0;
  }

  function fin(n) {
    return Number.isFinite(n);
  }

  function fmtEuro(n) {
    return fin(n) ? n.toLocaleString("es-ES", { maximumFractionDigits: 0 }) + " €" : "—";
  }

  function fmtPct(n, d) {
    if (d === undefined) d = 1;
    return fin(n) ? n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }) + " %" : "—";
  }

  function fmtMeses(n) {
    if (!fin(n)) return "—";
    if (n < 1) return Math.round(n * 30) + " días";
    return n.toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " meses";
  }

  function autoField(header) {
    var n = norm(header);
    if (!n) return "ignorar";
    for (var i = 0; i < FIELD_RULES.length; i++) {
      if (FIELD_RULES[i][1].test(n)) return FIELD_RULES[i][0];
    }
    return "ignorar";
  }

  function splitRow(line, d) {
    if (d === "\t") return line.split("\t").map(function (c) { return c.trim(); });
    var out = [];
    var cur = "";
    var q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') { cur += '"'; i++; }
        else q = !q;
      } else if (ch === d && !q) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }

  function buildFicha(lines, getKV, formato) {
    var headers = [];
    var rows = [];
    var cur = {};
    function flush() {
      if (Object.keys(cur).length) rows.push(cur);
      cur = {};
    }
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l.trim() === "") { flush(); continue; }
      var kv = getKV(l);
      if (!kv) continue;
      var k = kv[0];
      var v = kv[1];
      if (Object.prototype.hasOwnProperty.call(cur, k)) flush();
      if (headers.indexOf(k) === -1) headers.push(k);
      cur[k] = v;
    }
    flush();
    return {
      formato: formato,
      headers: headers,
      rows: rows.map(function (r) { return headers.map(function (h) { return r[h] || ""; }); })
    };
  }

  function parseInput(text) {
    var lines = String(text || "").replace(/\r/g, "").split("\n").filter(function (l) { return !l.trim().startsWith("#"); });
    var ne = lines.filter(function (l) { return l.trim() !== ""; });
    if (!ne.length) return { formato: "vacío", headers: [], rows: [] };
    var kvRe = /^\s*([^:=\t;|]{2,60}?)\s*[:=]\s*(.*)$/;
    var firstTab = ne[0].indexOf("\t") !== -1;
    if (firstTab && ne.length >= 3 && ne.every(function (l) {
      return l.split("\t").filter(function (c) { return c.trim() !== ""; }).length <= 2;
    })) {
      var known = ne.filter(function (l) { return autoField(l.split("\t")[0]) !== "ignorar"; }).length;
      var secondKnown = autoField(ne[0].split("\t")[1] || "") !== "ignorar";
      if (known >= 3 && !secondKnown) {
        return buildFicha(lines, function (l) {
          var c = l.split("\t");
          return c[0].trim() ? [c[0].trim(), (c[1] || "").trim()] : null;
        }, "Ficha vertical (campo ⇥ valor)");
      }
    }
    var kvCount = ne.filter(function (l) { return kvRe.test(l); }).length;
    if (!firstTab && kvCount >= Math.max(2, Math.ceil(ne.length * 0.6))) {
      return buildFicha(lines, function (l) {
        var m = l.match(kvRe);
        return m ? [m[1].trim(), m[2].trim()] : null;
      }, "Ficha de texto (campo: valor)");
    }
    var d = null;
    var f = ne[0];
    if (firstTab) d = "\t";
    else if ((f.match(/;/g) || []).length >= 1) d = ";";
    else if ((f.match(/\|/g) || []).length >= 2) d = "|";
    else if ((f.match(/,/g) || []).length >= 2) d = ",";
    if (!d) return { formato: "No reconocido", headers: [], rows: [] };
    var all = ne.map(function (l) { return splitRow(l, d); });
    var first = all[0];
    var isHeader = first.filter(function (c) { return autoField(c) !== "ignorar"; }).length >= 2
      && first.filter(function (c) { return fin(parseNum(c)) && /^\s*[\d.,€\s-]+\s*$/.test(c); }).length === 0;
    var width = Math.max.apply(null, all.map(function (r) { return r.length; }));
    var headers = isHeader
      ? first.concat(Array(Math.max(0, width - first.length)).fill("")).map(function (h, i) { return h || ("Columna " + (i + 1)); })
      : Array.from({ length: width }, function (_, i) { return "Columna " + (i + 1); });
    var body = (isHeader ? all.slice(1) : all).filter(function (r) {
      return r.some(function (c) { return c !== ""; });
    }).map(function (r) {
      return headers.map(function (_, i) { return r[i] || ""; });
    });
    var nombre = d === "\t" ? "Tabla con tabuladores (Excel)" : d === ";" ? "CSV con punto y coma" : d === "|" ? "Tabla con barras |" : "CSV con comas";
    return { formato: nombre + (isHeader ? "" : " sin cabecera"), headers: headers, rows: body };
  }

  function detectHito(fase, fecha) {
    var n = norm(fase);
    if (/adjudic|testimonio|lanzamiento|toma de posesion|\breo\b/.test(n)) return "adjudicado";
    if (/subasta (celebrada|cerrada|finalizada|desierta)|celebrad/.test(n)) return "subasta";
    if (/senalad|convocad|anunciad|portal|fecha (de )?subasta|subasta (abierta|en curso)|en subasta/.test(n)) return "convocatoria";
    if (/pendiente (de )?(la )?subasta|solicitud (de )?subasta|subasta solicitada|pdte subasta|pte subasta/.test(n)) return "finSin";
    if (/oposici/.test(n)) return "finCon";
    if (/requerim|notific|edicto|emplaz/.test(n)) return "notificacion";
    if (/despach|admitid|admision|\bauto\b/.test(n)) return "despacho";
    if (/demanda|presentad|interpuest|judicializ/.test(n)) return "demanda";
    if (/pre ?judicial|precontencioso|vencimiento anticipado|impago|mora|amistos/.test(n)) return "previo";
    if (/subasta/.test(n)) return "finSin";
    if (String(fecha || "").trim()) return "convocatoria";
    return "desconocido";
  }

  function findRef(municipio, provincia) {
    var n = norm(municipio);
    if (n) {
      for (var i = 0; i < REF.length; i++) {
        var r = REF[i];
        var keys = [norm(r.m)].concat(r.alias);
        if (keys.some(function (k) { return k === n; })) {
          return {
            valor: r.v,
            nombre: r.m,
            fuente: r.v === null ? (r.m + ": sin dato publicado (introducir manualmente)") : ("MIVAU 2T 2026 · " + r.m)
          };
        }
      }
    }
    var p = norm(provincia);
    if (p && Object.prototype.hasOwnProperty.call(PROV_MEDIA, p)) {
      return { valor: PROV_MEDIA[p], nombre: provincia, fuente: "MIVAU 2T 2026 · media provincial de " + provincia + " (municipio sin dato)" };
    }
    return null;
  }

  function parseComparables(t) {
    var out = [];
    String(t || "").split("\n").forEach(function (line) {
      var nums = (line.match(/\d[\d.,]*/g) || []).map(parseNum).filter(function (x) { return fin(x) && x > 0; });
      if (nums.length >= 2) {
        var precio = Math.max(nums[0], nums[1]);
        var m2 = Math.min(nums[0], nums[1]);
        if (m2 > 0) out.push(precio / m2);
      } else if (nums.length === 1) out.push(nums[0]);
    });
    return out;
  }

  function median(a) {
    if (!a.length) return NaN;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function estadoAuto(t) {
    var n = norm(t || "");
    if (/ruina|derrib/.test(n)) return "ruina";
    if (/a reformar|para reformar|reforma integral|mal estado|deficiente/.test(n)) return "aReformar";
    if (/reformad/.test(n)) return "reformado";
    return "estandar";
  }

  function resEsc(b, P) {
    var inversion = P + b.otros;
    var beneficio = b.ingreso - inversion;
    var roi = inversion > 0 ? beneficio / inversion : NaN;
    var tir = inversion > 0 && b.ingreso > 0 && b.meses > 0 ? Math.pow(b.ingreso / inversion, 12 / b.meses) - 1 : NaN;
    return { disponible: b.disponible, ingreso: b.ingreso, otros: b.otros, meses: b.meses, nota: b.nota, inversion: inversion, beneficio: beneficio, roi: roi, tir: tir };
  }

  function analyze(a, o, p) {
    o = o || {};
    var v = a.vals;
    var faseTxt = v.fase || "";
    var nf = norm(faseTxt);
    var hitoAuto = detectHito(faseTxt, v.fechaSubasta || "");
    var hito = o.hito || hitoAuto;
    var h = null;
    for (var hi = 0; hi < HITOS.length; hi++) if (HITOS[hi].key === hito) h = HITOS[hi];
    var ocTxt = norm(v.ocupacion || "");
    var autoOcupado = /ocupad|okupa|precario|vulnerab|arrend|alquil|inquilin/.test(ocTxt) && !/desocupad|libre|vacio|vacia/.test(ocTxt);
    var oposicion = o.oposicion !== undefined ? o.oposicion : (hito === "finCon" || /oposici/.test(nf));
    var ocupacion = o.ocupacion !== undefined ? o.ocupacion : autoOcupado;
    var edictos = o.edictos !== undefined ? o.edictos : /edict/.test(nf);
    var abusividad = o.abusividad !== undefined ? o.abusividad : /abusiv/.test(nf);
    var lento = o.lento !== undefined ? o.lento : false;

    var dT = parseNum(v.deudaTotal);
    var pr = parseNum(v.principal);
    var it = parseNum(v.intereses);
    var co = parseNum(v.costas);
    var deuda = fin(dT) ? dT : fin(pr) ? pr + (fin(it) ? it : 0) + (fin(co) ? co : 0) : NaN;
    var deudaFuente = fin(dT) ? "deuda total pegada" : fin(pr) ? "principal + intereses + costas" : "sin dato";
    var tas = parseNum(v.tasacion);
    var omv = parseNum(v.omv);
    var m2 = parseNum(v.m2);
    var cN = parseNum(v.cargas);
    var cargas = fin(cN) ? cN : 0;
    var pedido = parseNum(v.precioPedido);
    var tipoN = norm(v.tipo || "");
    var esVivienda = tipoN === "" || /vivienda|piso|casa|chalet|apartamento|adosado|duplex|atico|unifamiliar|estudio|bungalow/.test(tipoN);
    var hab = norm(v.habitual || "");
    var habitual = o.habitual !== undefined ? o.habitual : (hab ? /^(s|si|yes|y|true|1|x)\b/.test(hab) : esVivienda);
    var habitualSupuesto = o.habitual === undefined && !hab;

    var prep = hito === "previo" ? num(p.mesesExtra.preparacion) : 0;
    var extraEd = edictos && ["previo", "demanda", "despacho", "notificacion"].indexOf(hito) !== -1 ? num(p.mesesExtra.edictos) : 0;
    var extraLento = lento && hito !== "adjudicado" ? num(p.mesesExtra.lento) : 0;
    var mesesSin = h ? h.sin + prep + extraEd + extraLento : NaN;
    var mesesCon = h ? h.con + prep + extraEd + extraLento : NaN;
    var restante = oposicion ? mesesCon : mesesSin;

    var r = p.riesgo;
    var baseDto = h && h.dto ? num(p.dto[h.dto]) : NaN;
    var ajustes = [];
    var adjPp = 0;
    if (oposicion && hito !== "finCon") { adjPp += num(r.oposicion); ajustes.push("oposición +" + r.oposicion); }
    if (abusividad) { adjPp += num(r.abusividad); ajustes.push("abusividad +" + r.abusividad); }
    if (ocupacion) { adjPp += num(r.ocupacion); ajustes.push("ocupación/vulnerabilidad +" + r.ocupacion); }
    if (edictos) { adjPp += num(r.edictos); ajustes.push("edictos +" + r.edictos); }
    if (lento) { adjPp += num(r.lento); ajustes.push("juzgado lento +" + r.lento); }
    var dto = fin(baseDto) ? Math.min(95, Math.max(0, baseDto + adjPp)) : NaN;

    var ref = findRef(v.municipio || "", v.provincia || "");
    var comps = parseComparables(o.comparables || "");
    var compMed = median(comps);
    var refManual = parseNum(o.refManual);
    var baseM2 = NaN;
    var baseFuente = "sin referencia";
    if ((o.usarComp !== undefined ? o.usarComp : true) && comps.length) {
      baseM2 = compMed;
      baseFuente = "mediana de " + comps.length + " comparables pegados";
    } else if (fin(refManual)) {
      baseM2 = refManual;
      baseFuente = "€/m² introducido a mano";
    } else if (ref && ref.valor !== null) {
      baseM2 = ref.valor;
      baseFuente = ref.fuente;
    } else if (ref) baseFuente = ref.fuente;

    var estado = o.estado || estadoAuto(v.conservacion);
    var ocupVal = o.ocupVal || (autoOcupado ? (/arrend|alquil|inquilin|contrato/.test(ocTxt) ? "conTitulo" : "sinTitulo") : "libre");
    var planta = o.planta || "intermedia";
    var vp = p.val;
    var adjEstado = estado === "estandar" ? 0 : num(vp[estado]);
    var adjOcup = ocupVal === "libre" ? 0 : num(vp[ocupVal]);
    var adjPlanta = planta === "intermedia" ? 0 : num(vp[planta]);
    var ajusteVal = adjEstado + adjOcup + adjPlanta;
    var valorEst = fin(m2) && fin(baseM2) ? m2 * baseM2 * (1 + ajusteVal / 100) : NaN;
    var vMercado = fin(omv) ? omv : valorEst;
    var vFuente = fin(omv) ? "OMV pegado del fondo" : fin(valorEst) ? "estimación €/m² del módulo de dación" : "sin dato";

    var adj = NaN;
    if (fin(tas) && fin(deuda)) {
      adj = habitual
        ? (deuda >= 0.7 * tas ? 0.7 * tas : Math.max(deuda, 0.6 * tas))
        : (deuda >= 0.5 * tas ? 0.5 * tas : Math.max(deuda, 0.4 * tas));
    }
    var consign = fin(adj) ? Math.max(0, adj - deuda) : NaN;
    var remanente = fin(adj) ? Math.max(0, deuda - adj) : NaN;
    var rdl = esVivienda && fin(adj) && fin(vMercado) && adj < 0.7 * vMercado;

    var c = p.costes;
    var hp = p.hip;
    var K = num(c.abogado) + num(c.procurador) + num(c.cesion);
    var desoc = ocupacion || ocupVal !== "libre" ? num(c.desocupacion) : 0;
    var ventaF = 1 - num(c.ventaPct) / 100;
    var itpF = num(c.itpPct) / 100;
    var noCredito = hito === "adjudicado" || !h;
    var base = {
      tercero: {
        disponible: !noCredito && fin(tas) && fin(deuda),
        ingreso: Math.min(deuda, Math.max(0, (num(hp.pctTercero) / 100) * tas - cargas)),
        otros: K,
        meses: restante + num(hp.mesesPost),
        nota: "Remate hipotético al " + hp.pctTercero + " % del valor de subasta, menos cargas previas; tope: deuda reclamada."
      },
      adjudicacion: {
        disponible: !noCredito && fin(adj) && fin(vMercado),
        ingreso: vMercado * ventaF - cargas,
        otros: K + (fin(consign) ? consign : 0) + itpF * (fin(adj) ? adj : 0) + desoc,
        meses: restante + num(hp.mesesPost) + num(hp.mesesVenta),
        nota: "Adjudicación al acreedor y venta posterior al valor de mercado, menos costes de venta y cargas."
      },
      acuerdo: {
        disponible: !noCredito && fin(deuda),
        ingreso: Math.min(deuda, (num(hp.pctAcuerdo) / 100) * deuda),
        otros: K,
        meses: num(hp.mesesAcuerdo),
        nota: "Cobro pactado del " + hp.pctAcuerdo + " % de la deuda (hipótesis)."
      },
      dacion: {
        disponible: !noCredito && fin(vMercado),
        ingreso: vMercado * ventaF - cargas,
        otros: K + itpF * (fin(vMercado) ? vMercado : 0) + desoc,
        meses: num(hp.mesesDacion) + num(hp.mesesVenta),
        nota: "Entrega del inmueble en pago y venta posterior; sin pasar por subasta."
      }
    };
    var escPrincipal = o.escenario || (fin(tas) ? "tercero" : "dacion");
    var tirObj = num(hp.tirObj) / 100;
    var Pdesc = fin(deuda) && fin(dto) ? deuda * (1 - dto / 100) : NaN;
    var bp = base[escPrincipal];
    var Pmax = bp.disponible && fin(bp.ingreso) && fin(bp.meses) ? bp.ingreso / Math.pow(1 + tirObj, bp.meses / 12) - bp.otros : NaN;

    return {
      a: a, hito: hito, hitoAuto: hitoAuto, h: h, faseTxt: faseTxt,
      oposicion: oposicion, ocupacion: ocupacion, edictos: edictos, abusividad: abusividad, lento: lento,
      deuda: deuda, deudaFuente: deudaFuente, tas: tas, omv: omv, m2: m2, cargas: cargas, pedido: pedido,
      esVivienda: esVivienda, habitual: habitual, habitualSupuesto: habitualSupuesto,
      mesesSin: mesesSin, mesesCon: mesesCon, restante: restante,
      baseDto: baseDto, adjPp: adjPp, ajustes: ajustes, dto: dto,
      ref: ref, comps: comps, compMed: compMed, baseM2: baseM2, baseFuente: baseFuente,
      estado: estado, ocupVal: ocupVal, planta: planta, ajusteVal: ajusteVal,
      valorEst: valorEst, vMercado: vMercado, vFuente: vFuente,
      adj: adj, consign: consign, remanente: remanente, rdl: rdl,
      base: base, escPrincipal: escPrincipal, tirObj: tirObj, Pdesc: Pdesc, Pmax: Pmax,
      noCredito: noCredito, usarComp: o.usarComp !== undefined ? o.usarComp : true,
      refManual: o.refManual || "", comparables: o.comparables || ""
    };
  }

  function ofertaDe(x, limitar) {
    if (!fin(x.Pdesc)) return NaN;
    return limitar && fin(x.Pmax) ? Math.max(0, Math.min(x.Pdesc, x.Pmax)) : x.Pdesc;
  }

  function semaforo(x, oferta) {
    var b = x.base.dacion;
    if (!b.disponible || !fin(oferta)) {
      return { tone: "neutral", label: "Sin valor", detalle: "Falta valor de mercado (OMV o m² y €/m²) o el activo no es un crédito." };
    }
    var r = resEsc(b, oferta);
    if (fin(r.tir) && r.tir >= x.tirObj) {
      return { tone: "success", label: "Interesa", detalle: "TIR de la dación " + fmtPct(r.tir * 100) + " ≥ objetivo " + fmtPct(x.tirObj * 100) + "." };
    }
    if (r.beneficio > 0) {
      return { tone: "warning", label: "Margen corto", detalle: "Beneficio positivo pero TIR " + fmtPct(r.tir * 100) + " < objetivo." };
    }
    return { tone: "danger", label: "No interesa", detalle: "El valor neto del inmueble no cubre la inversión." };
  }

  function lineaActivo(x, of) {
    var ubic = [x.a.vals.direccion, x.a.vals.municipio, x.a.vals.provincia].filter(Boolean).join(", ");
    var ident = [x.a.vals.juzgado, x.a.vals.autos ? ("autos " + x.a.vals.autos) : ""].filter(Boolean).join(", ");
    if (x.noCredito) {
      return "• " + x.a.id + (ubic ? " (" + ubic + ")" : "") + ": " +
        (x.hito === "adjudicado"
          ? "activo adjudicado (REO); se valorará como inmueble, no como crédito"
          : "fase procesal sin identificar; pendiente de revisar") + ".";
    }
    return [
      "• " + x.a.id + (ubic ? " (" + ubic + ")" : "") + (ident ? " — " + ident : ""),
      "  Fase: " + (x.h ? x.h.label : "—") + ". Tiempo estimado hasta subasta: " + fmtMeses(x.mesesSin) + " sin oposición / " + fmtMeses(x.mesesCon) + " con oposición.",
      "  Deuda reclamada: " + fmtEuro(x.deuda) + ". Valor de subasta: " + fmtEuro(x.tas) + "." + (fin(x.pedido) ? " Precio solicitado: " + fmtEuro(x.pedido) + "." : ""),
      "  Oferta: " + fmtEuro(of) + " (" + fmtPct(fin(x.deuda) && x.deuda > 0 ? (of / x.deuda) * 100 : NaN) + " de la deuda reclamada)."
    ].join("\n");
  }

  var CONDICIONES = "Oferta no vinculante, sujeta a due diligence legal y registral del expediente, a la documentación de la cesión del crédito y a la verificación del régimen del art. 25 bis de la Ley 5/2019 y del RDL 29/2026 cuando resulten aplicables. Validez: 15 días.";

  function buildTextoOferta(analisis, ofertas, modo, actual, totOferta, totDeuda) {
    if (!analisis.length) return "";
    if (modo === "activo" && actual) {
      var idx = -1;
      for (var i = 0; i < analisis.length; i++) {
        if (analisis[i] === actual || analisis[i].a.key === actual.a.key) idx = i;
      }
      var ofAct = idx >= 0 ? ofertas[idx] : NaN;
      return "Asunto: Oferta por el crédito " + actual.a.id + "\n\nBuenos días:\n\nEn nombre de Fidelis Club de Inversores les trasladamos nuestra oferta por el siguiente crédito:\n\n" +
        lineaActivo(actual, ofAct) + "\n\n" + CONDICIONES + "\n\nQuedamos a su disposición.\nUn saludo.";
    }
    return "Asunto: Oferta por cartera de " + analisis.length + " crédito" + (analisis.length === 1 ? "" : "s") +
      "\n\nBuenos días:\n\nEn nombre de Fidelis Club de Inversores les trasladamos nuestra oferta, activo por activo:\n\n" +
      analisis.map(function (x, i) { return lineaActivo(x, ofertas[i]); }).join("\n\n") +
      "\n\nTotal ofertado: " + fmtEuro(totOferta) + " sobre una deuda reclamada de " + fmtEuro(totDeuda) +
      " (" + fmtPct(totDeuda > 0 ? (totOferta / totDeuda) * 100 : NaN) + ").\n\n" + CONDICIONES + "\n\nQuedamos a su disposición.\nUn saludo.";
  }

  function cloneParams(p) {
    return JSON.parse(JSON.stringify(p || DEFAULT_PARAMS));
  }

  function mergeParams(saved) {
    var out = cloneParams(DEFAULT_PARAMS);
    if (!saved || typeof saved !== "object") return out;
    Object.keys(out).forEach(function (g) {
      if (saved[g] && typeof saved[g] === "object") {
        Object.keys(out[g]).forEach(function (k) {
          if (saved[g][k] !== undefined && saved[g][k] !== null) out[g][k] = String(saved[g][k]);
        });
      }
    });
    return out;
  }

  return {
    FIELD_LABELS: FIELD_LABELS,
    FIELD_OPTIONS: FIELD_OPTIONS,
    HITOS: HITOS,
    HITO_OPTIONS: HITO_OPTIONS,
    DTO_LABELS: DTO_LABELS,
    DEFAULT_PARAMS: DEFAULT_PARAMS,
    REF: REF,
    PROV_MEDIA: PROV_MEDIA,
    EJEMPLO: EJEMPLO,
    ESC_LABEL: ESC_LABEL,
    CONDICIONES: CONDICIONES,
    norm: norm,
    parseNum: parseNum,
    num: num,
    fin: fin,
    fmtEuro: fmtEuro,
    fmtPct: fmtPct,
    fmtMeses: fmtMeses,
    autoField: autoField,
    parseInput: parseInput,
    detectHito: detectHito,
    findRef: findRef,
    analyze: analyze,
    ofertaDe: ofertaDe,
    semaforo: semaforo,
    resEsc: resEsc,
    lineaActivo: lineaActivo,
    buildTextoOferta: buildTextoOferta,
    cloneParams: cloneParams,
    mergeParams: mergeParams
  };
});
