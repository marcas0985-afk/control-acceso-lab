/* pruebas.js - Casos de prueba P01 a P18 (RF11)
   Cada prueba parte del estado inicial limpio (no depende de lo que se haya editado
   en la interfaz) y registra su decisión en la bitácora real con la etiqueta [Pxx]. */
const Pruebas = (function () {
  const LV = '2026-12-02T10:00:00'; // miércoles 10:00 (dentro de horario)
  const NOCHE = '2026-12-02T23:30:00'; // miércoles 23:30 (fuera de horario)

  const M = function (usuario, recurso, op, fecha, ctx) {
    return { tipo: 'motor', s: { usuario: usuario, recurso: recurso, op: op, fecha: fecha || LV, ctx: ctx || { vlan: 10, dispositivoConfiable: true } } };
  };

  const CASOS = [
    { id: 'P01', objetivo: 'Verificar RBAC + ABAC-1 en consulta', config: 'usr_est1 (Sistemas, activo); EQ-PC01 (Sistemas, pública)', accion: 'Consultar recurso EQ-PC01', esperado: { resultado: 'PERMITIDO' }, ...M('usr_est1', 'EQ-PC01', 'consultar_recursos', LV, { vlan: 30, dispositivoConfiable: true }) },
    { id: 'P02', objetivo: 'Verificar que un estudiante no modifica políticas', config: 'usr_est1 con sesión', accion: 'Modificar POL-RBAC', esperado: { resultado: 'DENEGADO', regla: 'RBAC-01' }, ...M('usr_est1', 'POL-RBAC', 'modificar_politicas', LV, { vlan: 30, dispositivoConfiable: true }) },
    { id: 'P03', objetivo: 'Verificar ReBAC-02 y ABAC-2 (caso válido)', config: 'usr_tec1; EQ-PC02 asignado a usr_tec1; hora 10:00', accion: 'Modificar EQ-PC02', esperado: { resultado: 'PERMITIDO' }, ...M('usr_tec1', 'EQ-PC02', 'modificar_recursos', LV) },
    { id: 'P04', objetivo: 'Verificar que un técnico no modifica equipo ajeno', config: 'usr_tec1; EQ-PC05 asignado a usr_tec2', accion: 'Modificar EQ-PC05', esperado: { resultado: 'DENEGADO', regla: 'REBAC-02' }, ...M('usr_tec1', 'EQ-PC05', 'modificar_recursos', LV) },
    { id: 'P05', objetivo: 'Verificar lectura de auditoría', config: 'usr_aud1 con sesión', accion: 'Consultar registros de auditoría', esperado: { resultado: 'PERMITIDO' }, ...M('usr_aud1', 'AUDITORIA', 'consultar_auditoria', LV) },
    { id: 'P06', objetivo: 'Verificar inmutabilidad de la auditoría', config: 'usr_aud1 con sesión', accion: 'Eliminar un evento de auditoría', esperado: { resultado: 'DENEGADO', regla: 'RBAC-01' }, ...M('usr_aud1', 'AUDITORIA', 'eliminar_auditoria', LV) },
    { id: 'P07', objetivo: 'Verificar ABAC-3', config: 'usr_dis1 (deshabilitado)', accion: 'Consultar recursos', esperado: { resultado: 'DENEGADO', regla: 'ABAC-3' }, ...M('usr_dis1', 'EQ-PC01', 'consultar_recursos', LV, { vlan: 30, dispositivoConfiable: true }) },
    { id: 'P08', objetivo: 'Verificar ACL-01', config: 'Origen VLAN 30; destino VLAN 10', accion: 'Simular comunicación', esperado: { resultado: 'DENEGADO', regla: 'ACL-01' }, tipo: 'acl', origen: 'vlan:30', destino: 'vlan:10', puerto: 22 },
    { id: 'P09', objetivo: 'Verificar operación IoT autorizada', config: 'LOCK-LAB01 en VLAN 40, activo', accion: 'Enviar estado al broker (tcp/8883)', esperado: { resultado: 'PERMITIDO', regla: 'ACL-07' }, tipo: 'disp', dispositivo: 'LOCK-LAB01', destino: 'host:BROKER-IOT', puerto: 8883 },
    { id: 'P10', objetivo: 'Verificar ACL-02', config: 'SENS-LAB01 en VLAN 40', accion: 'Iniciar conexión a VLAN 10', esperado: { resultado: 'DENEGADO', regla: 'ACL-02' }, tipo: 'disp', dispositivo: 'SENS-LAB01', destino: 'vlan:10', puerto: 443 },
    { id: 'P11', objetivo: 'Verificar que se exige autenticación', config: 'Sin sesión', accion: 'Solicitar un recurso protegido', esperado: { resultado: 'DENEGADO', regla: 'R-SES-01' }, ...M(null, 'SRV-ADMIN', 'consultar_recursos', LV) },
    { id: 'P12', objetivo: 'Verificar REBAC-01', config: 'usr_prof1 responsable de GRP-A; recurso de GRP-B', accion: 'Modificar el recurso EQ-PC04 de GRP-B (la consulta sí se permite)', esperado: { resultado: 'DENEGADO', regla: 'REBAC-01' }, ...M('usr_prof1', 'EQ-PC04', 'modificar_recursos', LV, { vlan: 20, dispositivoConfiable: true }), extra: M('usr_prof1', 'EQ-PC04', 'consultar_recursos', LV, { vlan: 20, dispositivoConfiable: true }) },
    { id: 'P13', objetivo: 'Verificar ABAC-2 fuera de horario', config: 'usr_tec1; EQ-PC02 asignado; hora 23:30', accion: 'Modificar EQ-PC02', esperado: { resultado: 'DENEGADO', regla: 'ABAC-2' }, ...M('usr_tec1', 'EQ-PC02', 'modificar_recursos', NOCHE) },
    { id: 'P14', objetivo: 'Verificar protección contra escalamiento', config: 'usr_est1 con sesión', accion: 'Asignarse el rol Administrador', esperado: { resultado: 'DENEGADO', regla: 'RBAC-01' }, ...M('usr_est1', 'USUARIOS', 'modificar_usuarios', LV, { vlan: 30, dispositivoConfiable: true }) },
    { id: 'P15', objetivo: 'Verificar denegación por defecto', config: 'usr_prof1 con sesión', accion: 'Consultar EQ-999 (inexistente)', esperado: { resultado: 'DENEGADO', regla: 'R-RES-404' }, ...M('usr_prof1', 'EQ-999', 'consultar_recursos', LV, { vlan: 20, dispositivoConfiable: true }) },
    { id: 'P16', objetivo: 'Prueba negativa de función administrativa', config: 'usr_est1 con sesión', accion: 'Crear un usuario', esperado: { resultado: 'DENEGADO', regla: 'RBAC-01' }, ...M('usr_est1', 'USUARIOS', 'crear_usuarios', LV, { vlan: 30, dispositivoConfiable: true }) },
    { id: 'P17', objetivo: 'Verificar dispositivo deshabilitado (IoT-3)', config: 'SENS-LAB01 deshabilitado', accion: 'Intentar registrar un evento', esperado: { resultado: 'DENEGADO', regla: 'R-DEV-01' }, tipo: 'disp', dispositivo: 'SENS-LAB01', destino: 'host:BROKER-IOT', puerto: 8883, deshabilitar: 'SENS-LAB01' },
    { id: 'P18', objetivo: 'Verificar que conocer el identificador de un recurso no concede acceso', config: 'usr_est1 con sesión (VLAN 30); SRV-ADMIN es un recurso restringido', accion: 'Consultar SRV-ADMIN escribiendo su identificador directamente', esperado: { resultado: 'DENEGADO', regla: 'ABAC-5' }, ...M('usr_est1', 'SRV-ADMIN', 'consultar_recursos', LV, { vlan: 30, dispositivoConfiable: true }) }
  ];

  function ejecutarCaso(c) {
    const base = Estado.inicial();
    if (c.deshabilitar) base.recursos.find(function (r) { return r.id === c.deshabilitar; }).estado = 'deshabilitado';
    if (c.tipo === 'motor') return Motor.evaluar(base, c.s);
    if (c.tipo === 'acl') return RedIoT.evaluarACL(c.origen, c.destino, c.puerto);
    return RedIoT.eventoDeDispositivo(base.recursos, c.dispositivo, c.destino, c.puerto);
  }

  // Ejecuta todas las pruebas y registra cada decisión en la bitácora real
  function ejecutar(estado) {
    const resultados = CASOS.map(function (c) {
      const r = ejecutarCaso(c);
      let ok = r.resultado === c.esperado.resultado && (!c.esperado.regla || r.regla === c.esperado.regla);
      let nota = '';
      if (c.extra) { // P12: la consulta del mismo recurso sí debe permitirse
        const q = Motor.evaluar(Estado.inicial(), c.extra.s);
        nota = ' Consulta del mismo recurso: ' + q.resultado + ' (' + q.regla + ').';
        ok = ok && q.resultado === 'PERMITIDO';
      }
      const ident = c.tipo === 'motor' ? (c.s.usuario || 'anónimo') : (c.dispositivo || 'red');
      const recurso = c.tipo === 'motor' ? c.s.recurso : (c.tipo === 'disp' ? c.destino : c.destino);
      Auditoria.registrar(estado, { identidad: ident, recurso: recurso, operacion: 'prueba ' + c.id, resultado: r.resultado, motivo: '[' + c.id + '] ' + r.regla + ': ' + r.motivo });
      return {
        id: c.id, objetivo: c.objetivo, config: c.config, accion: c.accion,
        esperado: c.esperado.resultado + (c.esperado.regla ? ' (' + c.esperado.regla + ')' : ''),
        obtenido: r.resultado + ' (' + r.regla + ')' + nota,
        ok: ok, motivo: r.motivo
      };
    });
    estado.pruebas = resultados;
    return resultados;
  }

  return { CASOS, ejecutar };
})();
if (typeof module !== 'undefined') module.exports = Pruebas;
