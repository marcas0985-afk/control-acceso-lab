/* auditoria.js - Módulo de auditoría (RF07, RF08, RF12)
   Bitácora de SOLO ANEXADO: este módulo no expone ninguna función para editar
   ni eliminar eventos. */
const Auditoria = (function () {
  function registrar(estado, ev) {
    estado.contadorEv = (estado.contadorEv || 0) + 1;
    const evento = Object.freeze({
      idEvento: 'EV-' + String(estado.contadorEv).padStart(4, '0'),
      fechaHora: new Date().toISOString(),
      identidad: ev.identidad || 'anónimo',
      recurso: ev.recurso || '-',
      operacion: ev.operacion || '-',
      resultado: ev.resultado,
      motivo: ev.motivo || ''
    });
    estado.auditoria.push(evento);
    return evento;
  }

  function filtrar(lista, f) {
    f = f || {};
    return lista.filter(function (e) {
      if (f.usuario && e.identidad !== f.usuario) return false;
      if (f.recurso && e.recurso.toLowerCase().indexOf(f.recurso.toLowerCase()) < 0) return false;
      if (f.resultado && e.resultado !== f.resultado) return false;
      const dia = e.fechaHora.slice(0, 10);
      if (f.desde && dia < f.desde) return false;
      if (f.hasta && dia > f.hasta) return false;
      return true;
    });
  }

  function aCSV(lista) {
    const cab = ['idEvento', 'fechaHora', 'identidad', 'recurso', 'operacion', 'resultado', 'motivo'];
    const esc = function (v) {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // evita inyección de fórmulas en hojas de cálculo
      return '"' + s.replace(/"/g, '""') + '"';
    };
    return [cab.join(',')].concat(lista.map(function (e) { return cab.map(function (c) { return esc(e[c]); }).join(','); })).join('\n');
  }

  return { registrar, filtrar, aCSV };
})();
if (typeof module !== 'undefined') module.exports = Auditoria;
