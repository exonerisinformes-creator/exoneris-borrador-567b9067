/* Capa de datos de Fidelis.
   Hoy guarda en localStorage de este navegador.
   Un backend futuro puede sustituir load/save/exportar/importar sin tocar el motor. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.FidelisStore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var KEY = "fidelis-ops-v1";

  function memoria() {
    return {
      load: function () {
        try {
          var raw = localStorage.getItem(KEY);
          if (!raw) return null;
          var data = JSON.parse(raw);
          return data && typeof data === "object" ? data : null;
        } catch (e) { return null; }
      },
      save: function (data) {
        localStorage.setItem(KEY, JSON.stringify(data));
      },
      clear: function () { localStorage.removeItem(KEY); }
    };
  }

  return { KEY: KEY, memoria: memoria };
});
