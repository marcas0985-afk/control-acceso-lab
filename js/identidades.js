/* identidades.js - Módulo de identidades (RF01, RF02)
   Usuarios de prueba con datos ficticios. No se almacenan contraseñas. */
const Identidades = (function () {
  const ROLES = ['Administrador', 'Profesor', 'Técnico', 'Estudiante', 'Auditor'];
  const DEPARTAMENTOS = ['Sistemas', 'Redes', 'Auditoría'];

  function seed() {
    const f = '2026-11-01';
    return [
      { id: 'usr_admin1', nombre: 'Admin Uno (prueba)', rol: 'Administrador', departamento: 'Sistemas', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_prof1', nombre: 'Profesor Uno (prueba)', rol: 'Profesor', departamento: 'Sistemas', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_prof2', nombre: 'Profesor Dos (prueba)', rol: 'Profesor', departamento: 'Redes', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_tec1', nombre: 'Técnico Uno (prueba)', rol: 'Técnico', departamento: 'Sistemas', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_tec2', nombre: 'Técnico Dos (prueba)', rol: 'Técnico', departamento: 'Redes', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_est1', nombre: 'Estudiante Uno (prueba)', rol: 'Estudiante', departamento: 'Sistemas', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_aud1', nombre: 'Auditor Uno (prueba)', rol: 'Auditor', departamento: 'Auditoría', estado: 'activo', fechaRegistro: f, upn: '' },
      { id: 'usr_dis1', nombre: 'Estudiante Deshabilitado (prueba)', rol: 'Estudiante', departamento: 'Sistemas', estado: 'deshabilitado', fechaRegistro: f, upn: '' }
    ];
  }

  // Matriz RBAC (Cuadro 5): 'si' = permitido, 'cond' = sujeto a ABAC/ReBAC, 'no' = denegado
  const OPERACIONES = [
    ['consultar_usuarios', 'Consultar usuarios'],
    ['crear_usuarios', 'Crear usuarios'],
    ['modificar_usuarios', 'Modificar usuarios'],
    ['eliminar_usuarios', 'Eliminar usuarios'],
    ['consultar_recursos', 'Consultar recursos'],
    ['modificar_recursos', 'Modificar recursos'],
    ['autorizar_solicitudes', 'Autorizar solicitudes'],
    ['consultar_auditoria', 'Consultar auditoría'],
    ['modificar_politicas', 'Modificar políticas'],
    ['administrar_dispositivos', 'Administrar dispositivos']
  ];
  function seedPermisos() {
    const m = {
      'Administrador': ['si', 'si', 'si', 'si', 'si', 'si', 'si', 'si', 'si', 'si'],
      'Profesor': ['cond', 'no', 'no', 'no', 'si', 'cond', 'cond', 'no', 'no', 'no'],
      'Técnico': ['no', 'no', 'no', 'no', 'cond', 'cond', 'no', 'no', 'no', 'cond'],
      'Estudiante': ['no', 'no', 'no', 'no', 'cond', 'no', 'no', 'no', 'no', 'no'],
      'Auditor': ['si', 'no', 'no', 'no', 'si', 'no', 'no', 'si', 'no', 'no']
    };
    const out = {};
    ROLES.forEach(function (r) {
      out[r] = {};
      OPERACIONES.forEach(function (o, i) { out[r][o[0]] = m[r][i]; });
    });
    return out;
  }

  function validar(u, existentes) {
    const err = [];
    if (!/^[a-z0-9_]{3,30}$/.test(u.id || '')) err.push('ID inválido (3-30 caracteres: minúsculas, números o _).');
    if (existentes && existentes.some(function (x) { return x.id === u.id; })) err.push('El ID ya existe.');
    if (!u.nombre || u.nombre.trim().length < 2 || u.nombre.length > 60) err.push('Nombre de 2 a 60 caracteres.');
    if (ROLES.indexOf(u.rol) < 0) err.push('Rol no válido.');
    if (DEPARTAMENTOS.indexOf(u.departamento) < 0) err.push('Departamento no válido.');
    if (u.upn && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.upn) && !/^[0-9a-f-]{32,36}$/i.test(u.upn)) err.push('Cuenta Entra ID no válida (correo o id de 32-36 caracteres hexadecimales).');
    return err;
  }

  // Asocia la identidad devuelta por /.auth/me con un usuario interno (sección 10.3)
  function buscarPorPrincipal(usuarios, principal) {
    if (!principal) return null;
    // Entra ID puede devolver el correo enmascarado; el id de usuario (userId) es estable
    const claves = [principal.userId, principal.userDetails].filter(Boolean).map(function (x) { return String(x).toLowerCase(); });
    return usuarios.find(function (u) { return u.upn && claves.indexOf(u.upn.toLowerCase()) >= 0; }) || null;
  }

  return { ROLES, DEPARTAMENTOS, OPERACIONES, seed, seedPermisos, validar, buscarPorPrincipal };
})();
if (typeof module !== 'undefined') module.exports = Identidades;
