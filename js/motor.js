/* motor.js - Motor de autorización RBAC + ABAC + ReBAC (RF04, RF05, RF06)
   Estrategia: denegar-prevalece y denegar por defecto. */
const Motor = (function () {
  const OPS_ESCRITURA_TECNICO = ['modificar_recursos', 'administrar_dispositivos', 'abrir', 'reconfigurar'];
  const OPS_REBAC_PROFESOR = ['modificar_recursos', 'autorizar_solicitudes'];
  const OPS_IOT = ['abrir', 'leer_eventos', 'ver_monitoreo', 'reconfigurar'];

  // Catálogo de reglas editables (ABAC/ReBAC) para la vista Políticas
  function seedPoliticas() {
    return [
      { id: 'POL-RBAC', nombre: 'Política RBAC', revision: 1, reglas: [{ id: 'RBAC-01', desc: 'La operación requiere permiso del rol en la matriz de acceso', activa: true, fija: true }] },
      {
        id: 'POL-ABAC', nombre: 'Política ABAC', revision: 1, reglas: [
          { id: 'ABAC-1', desc: 'Un estudiante solo accede a recursos de su departamento', activa: true },
          { id: 'ABAC-2', desc: 'Un técnico modifica equipos solo en su horario (L–V, 08:00–20:00)', activa: true },
          { id: 'ABAC-3', desc: 'Un usuario con cuenta deshabilitada no accede a ningún recurso', activa: true },
          { id: 'ABAC-4', desc: 'Un dispositivo no confiable no opera sobre recursos restringidos', activa: true },
          { id: 'ABAC-5', desc: 'Los recursos restringidos solo se acceden desde VLAN 10 o 20', activa: true }
        ]
      },
      {
        id: 'POL-REBAC', nombre: 'Política ReBAC', revision: 1, reglas: [
          { id: 'REBAC-01', desc: 'Un profesor modifica/autoriza solo recursos de los grupos de los que es responsable', activa: true },
          { id: 'REBAC-02', desc: 'Un técnico modifica solo los equipos asignados a él', activa: true }
        ]
      }
    ];
  }

  function activa(estado, id) {
    for (let i = 0; i < estado.politicas.length; i++) {
      const r = estado.politicas[i].reglas.find(function (x) { return x.id === id; });
      if (r) return r.activa;
    }
    return true;
  }

  function den(regla, motivo) { return { resultado: 'DENEGADO', regla: regla, motivo: motivo }; }

  // s = {usuario, recurso, op, fecha, ctx:{vlan, dispositivoConfiable}}
  function evaluar(estado, s) {
    const fecha = s.fecha instanceof Date ? s.fecha : new Date(s.fecha || Date.now());
    const ctx = s.ctx || {};

    if (!s.usuario) return den('R-SES-01', 'Sin sesión: se requiere autenticación');
    const u = estado.usuarios.find(function (x) { return x.id === s.usuario; });
    if (!u) return den('R-USR-404', 'La identidad no está registrada en la plataforma');
    if (u.estado !== 'activo' && activa(estado, 'ABAC-3')) return den('ABAC-3', 'Cuenta deshabilitada: no puede acceder a ningún recurso');

    const r = estado.recursos.find(function (x) { return x.id === s.recurso; });
    if (!r) return den('R-RES-404', 'El recurso no existe; denegación por defecto');

    const esIoT = r.tipo === 'Dispositivo IoT' && OPS_IOT.indexOf(s.op) >= 0;
    if (esIoT && r.estado !== 'activo' && s.op !== 'reconfigurar') return den('R-DEV-01', 'Dispositivo deshabilitado');

    // RBAC
    let permitidoRBAC = false;
    if (esIoT) {
      permitidoRBAC = ((r.permisosIoT || {})[s.op] || []).indexOf(u.rol) >= 0;
    } else {
      const nivel = (estado.permisos[u.rol] || {})[s.op];
      permitidoRBAC = !!nivel && nivel !== 'no';
    }
    if (!permitidoRBAC) {
      const extra = s.op === 'eliminar_auditoria' ? ' (la bitácora es de solo anexado)' : '';
      return den('RBAC-01', 'El rol ' + u.rol + ' no tiene el permiso «' + s.op + '»' + extra);
    }
    const aplicadas = ['RBAC-01'];

    // ABAC
    if (u.rol === 'Estudiante' && activa(estado, 'ABAC-1')) {
      if (r.departamento !== u.departamento) return den('ABAC-1', 'El recurso pertenece a ' + r.departamento + ' y el estudiante a ' + u.departamento);
      aplicadas.push('ABAC-1');
    }
    if (u.rol === 'Técnico' && OPS_ESCRITURA_TECNICO.indexOf(s.op) >= 0 && activa(estado, 'ABAC-2')) {
      const dia = fecha.getDay(), h = fecha.getHours();
      const enHorario = dia >= 1 && dia <= 5 && h >= 8 && h < 20;
      if (!enHorario) return den('ABAC-2', 'Operación fuera del horario autorizado (L–V, 08:00–20:00)');
      aplicadas.push('ABAC-2');
    }
    if (r.clasificacion === 'restringida') {
      if (activa(estado, 'ABAC-4')) {
        if (ctx.dispositivoConfiable === false) return den('ABAC-4', 'Dispositivo no confiable sobre un recurso restringido');
        aplicadas.push('ABAC-4');
      }
      if (activa(estado, 'ABAC-5')) {
        if ([10, 20].indexOf(Number(ctx.vlan)) < 0) return den('ABAC-5', 'Recurso restringido: solo desde VLAN 10 o 20 (origen: ' + (ctx.vlan || 'desconocido') + ')');
        aplicadas.push('ABAC-5');
      }
    }

    // ReBAC
    if (u.rol === 'Profesor' && OPS_REBAC_PROFESOR.indexOf(s.op) >= 0 && activa(estado, 'REBAC-01')) {
      const grupos = estado.relaciones.responsable_de.filter(function (x) { return x.profesor === u.id; }).map(function (x) { return x.grupo; });
      if (!r.grupo || grupos.indexOf(r.grupo) < 0) return den('REBAC-01', 'El profesor no es responsable del grupo del recurso (' + (r.grupo || 'sin grupo') + ')');
      aplicadas.push('REBAC-01');
    }
    if (u.rol === 'Técnico' && OPS_ESCRITURA_TECNICO.indexOf(s.op) >= 0 && activa(estado, 'REBAC-02')) {
      if (r.tecnico !== u.id) return den('REBAC-02', 'El recurso no está asignado a ' + u.id);
      aplicadas.push('REBAC-02');
    }

    return { resultado: 'PERMITIDO', regla: aplicadas.join(' + '), motivo: 'Cumple RBAC, las reglas ABAC aplicables y la relación ReBAC requerida' };
  }

  // Evalúa y registra SIEMPRE la decisión en la auditoría
  function decidir(estado, s, etiqueta) {
    const r = evaluar(estado, s);
    if (typeof Auditoria !== 'undefined') {
      Auditoria.registrar(estado, {
        identidad: s.usuario || 'anónimo', recurso: s.recurso, operacion: s.op, resultado: r.resultado,
        motivo: (etiqueta ? '[' + etiqueta + '] ' : '') + r.regla + ': ' + r.motivo
      });
    }
    return r;
  }

  return { evaluar, decidir, seedPoliticas, activa, OPS_IOT };
})();
if (typeof module !== 'undefined') module.exports = Motor;
