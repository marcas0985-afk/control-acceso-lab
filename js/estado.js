/* estado.js - Estado inicial de la plataforma y persistencia local (simulación académica) */
const Estado = (function () {
  const CLAVE = 'cas_estado_v1';

  function inicial() {
    return {
      usuarios: Identidades.seed(),
      permisos: Identidades.seedPermisos(),
      recursos: Recursos.seed(),
      relaciones: Recursos.seedRelaciones(),
      politicas: Motor.seedPoliticas(),
      auditoria: [],
      contadorEv: 0,
      solicitudes: [],
      pruebas: [],
      sesion: null,
      contexto: { vlan: 10, confiable: true, fechaSim: '', mostrarAdmin: false }
    };
  }

  function clonar(e) { return JSON.parse(JSON.stringify(e)); }

  function cargar() {
    try {
      const t = localStorage.getItem(CLAVE);
      if (t) {
        const e = JSON.parse(t);
        if (e && e.usuarios && e.recursos && e.auditoria) return e;
      }
    } catch (x) { /* almacenamiento no disponible */ }
    return inicial();
  }

  function guardar(e) {
    try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch (x) { /* sin almacenamiento */ }
  }

  function borrar() { try { localStorage.removeItem(CLAVE); } catch (x) { /* nada */ } }

  return { inicial, clonar, cargar, guardar, borrar };
})();
if (typeof module !== 'undefined') module.exports = Estado;
