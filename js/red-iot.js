/* red-iot.js - Segmentación de red, ACL y dispositivos IoT (RF09, RF10)
   Las ACL son una representación: no se aplican a una red real. */
const RedIoT = (function () {
  const VLANS = [
    { vlan: 10, segmento: 'Administración', red: '192.168.10.0/24', equipos: 'Estaciones de administración' },
    { vlan: 20, segmento: 'Profesores', red: '192.168.20.0/24', equipos: 'Equipos de profesores' },
    { vlan: 30, segmento: 'Estudiantes', red: '192.168.30.0/24', equipos: 'Equipos de estudiantes' },
    { vlan: 40, segmento: 'Dispositivos IoT', red: '192.168.40.0/24', equipos: 'LOCK-LAB01, SENS-LAB01, MON-LAB01' },
    { vlan: 50, segmento: 'Servidores', red: '192.168.50.0/24', equipos: 'SRV-ACAD, SRV-ADMIN, BROKER-IOT' }
  ];

  // Hosts con nombre (todos viven en VLAN 50 salvo los IoT)
  const HOSTS = {
    'SRV-ACAD': 50, 'SRV-ADMIN': 50, 'BROKER-IOT': 50,
    'LOCK-LAB01': 40, 'SENS-LAB01': 40, 'MON-LAB01': 40
  };

  // La primera coincidencia decide. src/dst: {vlan?, vlans?, host?}. puerto null = cualquiera
  const ACL = [
    { id: 'ACL-01', desc: 'VLAN 30 → VLAN 10 (cualquiera)', accion: 'DENEGAR', src: { vlan: 30 }, dst: { vlans: [10] }, puerto: null },
    { id: 'ACL-02', desc: 'VLAN 40 → VLAN 10 (conexión iniciada)', accion: 'DENEGAR', src: { vlan: 40 }, dst: { vlans: [10] }, puerto: null },
    { id: 'ACL-03', desc: 'VLAN 20 → SRV-ACAD (tcp/443)', accion: 'PERMITIR', src: { vlan: 20 }, dst: { host: 'SRV-ACAD' }, puerto: 443 },
    { id: 'ACL-04', desc: 'VLAN 10 → VLAN 20/30/40/50 (consulta)', accion: 'PERMITIR', src: { vlan: 10 }, dst: { vlans: [20, 30, 40, 50] }, puerto: null },
    { id: 'ACL-05', desc: 'VLAN 30 → SRV-ADMIN (cualquiera)', accion: 'DENEGAR', src: { vlan: 30 }, dst: { host: 'SRV-ADMIN' }, puerto: null },
    { id: 'ACL-06', desc: 'VLAN 30 → SRV-ACAD (tcp/443)', accion: 'PERMITIR', src: { vlan: 30 }, dst: { host: 'SRV-ACAD' }, puerto: 443 },
    { id: 'ACL-07', desc: 'VLAN 40 → broker IoT en VLAN 50 (tcp/8883)', accion: 'PERMITIR', src: { vlan: 40 }, dst: { host: 'BROKER-IOT' }, puerto: 8883 },
    { id: 'ACL-99', desc: 'Cualquiera → cualquiera', accion: 'DENEGAR', src: {}, dst: {}, puerto: null }
  ];

  // Un extremo se describe como "vlan:30" o "host:SRV-ACAD"
  function parseExtremo(txt) {
    const p = String(txt || '').split(':');
    if (p[0] === 'vlan') return { vlan: Number(p[1]) };
    if (p[0] === 'host') return { host: p[1], vlan: HOSTS[p[1]] };
    return {};
  }

  function coincideSrc(regla, o) {
    return regla.src.vlan === undefined || regla.src.vlan === o.vlan;
  }
  function coincideDst(regla, d) {
    if (regla.dst.host) return d.host === regla.dst.host;
    if (regla.dst.vlans) return regla.dst.vlans.indexOf(d.vlan) >= 0;
    return true;
  }

  function evaluarACL(origen, destino, puerto) {
    const o = parseExtremo(origen), d = parseExtremo(destino);
    if (!o.vlan || !d.vlan) return { resultado: 'DENEGADO', regla: 'ACL-99', motivo: 'Extremo no válido; denegación por defecto' };
    for (let i = 0; i < ACL.length; i++) {
      const r = ACL[i];
      if (!coincideSrc(r, o) || !coincideDst(r, d)) continue;
      if (r.puerto !== null && Number(puerto) !== r.puerto) continue;
      return {
        resultado: r.accion === 'PERMITIR' ? 'PERMITIDO' : 'DENEGADO',
        regla: r.id,
        motivo: r.desc + (r.id === 'ACL-99' ? ' (denegación por defecto)' : '')
      };
    }
    return { resultado: 'DENEGADO', regla: 'ACL-99', motivo: 'Denegación por defecto' };
  }

  // Un dispositivo IoT deshabilitado no puede realizar operaciones (IoT-3, P17)
  function eventoDeDispositivo(recursos, idDisp, destino, puerto) {
    const d = recursos.find(function (r) { return r.id === idDisp && r.tipo === 'Dispositivo IoT'; });
    if (!d) return { resultado: 'DENEGADO', regla: 'R-DEV-404', motivo: 'Dispositivo inexistente' };
    if (d.estado !== 'activo') return { resultado: 'DENEGADO', regla: 'R-DEV-01', motivo: 'Dispositivo deshabilitado: no puede operar' };
    return evaluarACL('host:' + idDisp, destino, puerto);
  }

  return { VLANS, HOSTS, ACL, parseExtremo, evaluarACL, eventoDeDispositivo };
})();
if (typeof module !== 'undefined') module.exports = RedIoT;
