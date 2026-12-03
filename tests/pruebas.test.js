// Ejecutar con: node tests/pruebas.test.js
const path = require('path');
const cargar = (n) => require(path.join(__dirname, '..', 'js', n));
global.Identidades = cargar('identidades.js');
global.Recursos = cargar('recursos.js');
global.Auditoria = cargar('auditoria.js');
global.RedIoT = cargar('red-iot.js');
global.Motor = cargar('motor.js');
global.Estado = cargar('estado.js');
global.Pruebas = cargar('pruebas.js');

const est = Estado.inicial();
const res = Pruebas.ejecutar(est);
let fallos = 0;
res.forEach(r => { if (!r.ok) fallos++; console.log((r.ok ? 'OK   ' : 'FALLA'), r.id, '| esperado:', r.esperado, '| obtenido:', r.obtenido); });
console.log(`\n${res.length - fallos}/${res.length} pruebas coinciden con lo esperado; eventos en bitácora: ${est.auditoria.length}`);

// Comprobaciones extra
const e2 = Estado.inicial();
const t = (u, rec, op, f, ctx) => Motor.evaluar(e2, { usuario: u, recurso: rec, op, fecha: f, ctx: ctx || { vlan: 10, dispositivoConfiable: true } });
const extra = [
  ['IoT-1 prof1 abre cerradura (VLAN 20)', t('usr_prof1', 'LOCK-LAB01', 'abrir', '2026-12-02T10:00:00', { vlan: 20, dispositivoConfiable: true }).resultado === 'PERMITIDO'],
  ['IoT-2 est1 no abre cerradura', t('usr_est1', 'LOCK-LAB01', 'abrir', '2026-12-02T10:00:00', { vlan: 30, dispositivoConfiable: true }).resultado === 'DENEGADO'],
  ['ABAC-5 admin en VLAN 30 sobre SRV-ADMIN', t('usr_admin1', 'SRV-ADMIN', 'consultar_recursos', null, { vlan: 30, dispositivoConfiable: true }).regla === 'ABAC-5'],
  ['ABAC-4 dispositivo no confiable', t('usr_admin1', 'SRV-ADMIN', 'consultar_recursos', null, { vlan: 10, dispositivoConfiable: false }).regla === 'ABAC-4'],
  ['ABAC-1 estudiante recurso de Redes', t('usr_est1', 'EQ-PC04', 'consultar_recursos', null, { vlan: 30, dispositivoConfiable: true }).regla === 'ABAC-1'],
  ['REBAC-01 prof1 modifica EQ-PC03 (GRP-A)', t('usr_prof1', 'EQ-PC03', 'modificar_recursos', null, { vlan: 20, dispositivoConfiable: true }).resultado === 'PERMITIDO'],
  ['Admin no modifica auditoría (eliminar)', t('usr_admin1', 'AUDITORIA', 'eliminar_auditoria').regla === 'RBAC-01'],
  ['Usuario inexistente', t('nadie', 'EQ-PC01', 'consultar_recursos').regla === 'R-USR-404'],
  ['ACL-04 VLAN10 -> VLAN30 permitido', RedIoT.evaluarACL('vlan:10', 'vlan:30', 80).regla === 'ACL-04'],
  ['ACL-06 VLAN30 -> SRV-ACAD 443', RedIoT.evaluarACL('vlan:30', 'host:SRV-ACAD', 443).regla === 'ACL-06'],
  ['ACL-05 VLAN30 -> SRV-ADMIN', RedIoT.evaluarACL('vlan:30', 'host:SRV-ADMIN', 443).regla === 'ACL-05'],
  ['ACL-99 por defecto (VLAN20 -> VLAN30)', RedIoT.evaluarACL('vlan:20', 'vlan:30', 80).regla === 'ACL-99'],
  ['Evento de auditoría inmutable', (() => { try { 'use strict'; est.auditoria[0].resultado = 'X'; } catch (e) {} return est.auditoria[0].resultado !== 'X'; })()]
];
extra.forEach(([n, ok]) => { if (!ok) fallos++; console.log(ok ? 'OK   ' : 'FALLA', n); });
process.exit(fallos ? 1 : 0);
