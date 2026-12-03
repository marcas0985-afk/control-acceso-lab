/* recursos.js - Módulo de recursos protegidos (RF03) y relaciones ReBAC (Cuadro 7) */
const Recursos = (function () {
  const CLASIFICACIONES = ['pública', 'interna', 'restringida'];
  const OPS_IOT = ['abrir', 'leer_eventos', 'ver_monitoreo', 'reconfigurar'];

  function seed() {
    const R = function (id, tipo, nombre, dep, clas, grupo, tec, extra) {
      return Object.assign({ id: id, tipo: tipo, nombre: nombre, departamento: dep, clasificacion: clas, grupo: grupo, tecnico: tec, estado: 'activo', nota: '' }, extra || {});
    };
    return [
      R('EQ-PC01', 'Equipo de cómputo', 'PC laboratorio 1', 'Sistemas', 'pública', '', ''),
      R('EQ-PC02', 'Equipo de cómputo', 'PC laboratorio 2', 'Sistemas', 'interna', '', 'usr_tec1'),
      R('EQ-PC03', 'Equipo de cómputo', 'PC laboratorio 3', 'Sistemas', 'interna', 'GRP-A', ''),
      R('EQ-PC04', 'Equipo de cómputo', 'PC laboratorio 4', 'Redes', 'interna', 'GRP-B', ''),
      R('EQ-PC05', 'Equipo de cómputo', 'PC laboratorio 5', 'Redes', 'interna', 'GRP-B', 'usr_tec2'),
      R('SRV-ACAD', 'Servidor', 'Servidor académico', 'Sistemas', 'interna', 'GRP-A', ''),
      R('SRV-ADMIN', 'Servidor', 'Servidor administrativo', 'Sistemas', 'restringida', '', ''),
      R('SW-LAB01', 'Dispositivo de red', 'Switch del laboratorio', 'Redes', 'restringida', '', 'usr_tec2'),
      R('LOCK-LAB01', 'Dispositivo IoT', 'Cerradura electrónica (Puerta Lab)', 'Sistemas', 'restringida', '', 'usr_tec1',
        { vlan: 40, nivel: 'Alto', ubicacion: 'Puerta Lab', permisosIoT: { abrir: ['Administrador', 'Profesor', 'Técnico'], reconfigurar: ['Administrador', 'Técnico'] } }),
      R('SENS-LAB01', 'Dispositivo IoT', 'Sensor de acceso (Entrada Lab)', 'Sistemas', 'interna', '', 'usr_tec1',
        { vlan: 40, nivel: 'Medio', ubicacion: 'Entrada Lab', permisosIoT: { leer_eventos: ['Administrador', 'Técnico', 'Auditor'], reconfigurar: ['Administrador', 'Técnico'] } }),
      R('MON-LAB01', 'Dispositivo IoT', 'Equipo de monitoreo (Rack Lab)', 'Sistemas', 'interna', '', 'usr_tec1',
        { vlan: 40, nivel: 'Medio', ubicacion: 'Rack Lab', permisosIoT: { ver_monitoreo: ['Administrador', 'Técnico', 'Auditor'], reconfigurar: ['Administrador', 'Técnico'] } }),
      // Objetos del sistema que también se protegen con el motor
      R('CATALOGO', 'Sistema', 'Catálogo de recursos', 'Sistemas', 'interna', '', ''),
      R('USUARIOS', 'Sistema', 'Cuentas del sistema', 'Sistemas', 'interna', '', ''),
      R('AUDITORIA', 'Sistema', 'Bitácora de eventos', 'Auditoría', 'restringida', '', ''),
      R('POL-RBAC', 'Política', 'Política RBAC', 'Sistemas', 'restringida', '', ''),
      R('POL-ABAC', 'Política', 'Política ABAC', 'Sistemas', 'restringida', '', ''),
      R('POL-REBAC', 'Política', 'Política ReBAC', 'Sistemas', 'restringida', '', '')
    ];
  }

  // Relación responsable_de: profesor -> grupo (Cuadro 7)
  function seedRelaciones() {
    return { responsable_de: [{ profesor: 'usr_prof1', grupo: 'GRP-A' }, { profesor: 'usr_prof2', grupo: 'GRP-B' }] };
  }

  function esIoT(r) { return r && r.tipo === 'Dispositivo IoT'; }

  function validar(r, existentes) {
    const err = [];
    if (!/^[A-Z0-9-]{3,20}$/.test(r.id || '')) err.push('ID inválido (3-20 caracteres: mayúsculas, números o -).');
    if (existentes && existentes.some(function (x) { return x.id === r.id; })) err.push('El ID ya existe.');
    if (!r.nombre || r.nombre.trim().length < 2 || r.nombre.length > 60) err.push('Nombre de 2 a 60 caracteres.');
    if (CLASIFICACIONES.indexOf(r.clasificacion) < 0) err.push('Clasificación no válida.');
    if (r.grupo && !/^GRP-[A-Z0-9]{1,4}$/.test(r.grupo)) err.push('Grupo con formato GRP-X.');
    return err;
  }

  return { CLASIFICACIONES, OPS_IOT, seed, seedRelaciones, esIoT, validar };
})();
if (typeof module !== 'undefined') module.exports = Recursos;
