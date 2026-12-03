/* app.js - Interfaz de usuario (8 vistas). Toda operación pasa por el motor de autorización. */
(function () {
  'use strict';
  let est = Estado.cargar();
  let vista = 'panel';
  let gate = null;            // resultado de la comprobación de acceso a la vista actual
  let principal = null;       // identidad devuelta por /.auth/me (Entra ID)
  let editUsuario = null;     // usuario cargado en el formulario
  let editRecurso = null;     // id del recurso en edición
  let filtros = { usuario: '', recurso: '', resultado: '', desde: '', hasta: '' };
  let ultimaSolicitud = null;
  let ultimaRed = null;
  let ultimoDisp = {};
  let erroresForm = [];
  let rolSel = 'Administrador';

  const VISTAS = [['panel', 'Panel principal'], ['usuarios', 'Usuarios'], ['recursos', 'Recursos'], ['politicas', 'Políticas'],
    ['solicitudes', 'Solicitudes'], ['auditoria', 'Auditoría'], ['red', 'Red'], ['dispositivos', 'Dispositivos']];
  const OPS_SOLICITUD = Identidades.OPERACIONES.concat([['abrir', 'Abrir (IoT)'], ['leer_eventos', 'Leer eventos (IoT)'], ['ver_monitoreo', 'Ver monitoreo (IoT)'], ['reconfigurar', 'Reconfigurar (IoT)'], ['eliminar_auditoria', 'Eliminar evento de auditoría']]);
  const ETQ_OP = {}; OPS_SOLICITUD.forEach(function (o) { ETQ_OP[o[0]] = o[1]; });

  const $ = function (s) { return document.querySelector(s); };
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const opts = function (lista, sel) { return lista.map(function (v) { const val = Array.isArray(v) ? v[0] : v, txt = Array.isArray(v) ? v[1] : v; return '<option value="' + esc(val) + '"' + (String(val) === String(sel) ? ' selected' : '') + '>' + esc(txt) + '</option>'; }).join(''); };
  const guardar = function () { Estado.guardar(est); };
  const usuarioActual = function () { return est.sesion ? est.usuarios.find(function (u) { return u.id === est.sesion.usuario; }) : null; };
  const pad = function (n) { return String(n).padStart(2, '0'); };
  const localISO = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const ahoraSim = function () { return est.contexto.fechaSim ? new Date(est.contexto.fechaSim) : new Date(); };
  const ctx = function () { return { vlan: Number(est.contexto.vlan), dispositivoConfiable: !!est.contexto.confiable }; };
  const etq = function (r) { return '<span class="etq ' + (r === 'PERMITIDO' ? 'ok' : 'mal') + '">' + esc(r) + '</span>'; };

  let tAviso = null;
  function aviso(txt, ok) {
    const a = $('#aviso'); a.textContent = txt; a.className = 'aviso ' + (ok ? 'ok' : 'mal');
    clearTimeout(tAviso); tAviso = setTimeout(function () { a.className = 'aviso'; }, 5000);
  }

  function puedeVer(op) {
    if (est.contexto.mostrarAdmin) return true; // modo de prueba: la validación real sigue en el motor
    const u = usuarioActual(); if (!u) return false;
    const n = est.permisos[u.rol] && est.permisos[u.rol][op];
    return !!n && n !== 'no';
  }

  // Envía una solicitud al motor (se registra siempre en la auditoría)
  function pedir(op, recurso, o) {
    o = o || {};
    const s = { usuario: est.sesion ? est.sesion.usuario : null, recurso: recurso, op: op, fecha: o.fecha || ahoraSim(), ctx: o.ctx || ctx() };
    const r = Motor.decidir(est, s);
    guardar();
    return r;
  }
  function informar(r, okMsg) { aviso(r.resultado === 'PERMITIDO' ? okMsg : 'DENEGADO (' + r.regla + '): ' + r.motivo, r.resultado === 'PERMITIDO'); }

  function evento(identidad, recurso, operacion, resultado, motivo) {
    Auditoria.registrar(est, { identidad: identidad, recurso: recurso, operacion: operacion, resultado: resultado, motivo: motivo });
    guardar();
  }

  /* ---------- Sesión ---------- */
  function iniciarSesion(id, via) {
    const u = est.usuarios.find(function (x) { return x.id === id; });
    if (!u) return;
    est.sesion = { usuario: id, via: via };
    if (u.estado === 'activo') evento(id, 'SESION', 'inicio_sesion', 'PERMITIDO', 'Inicio de sesión (' + via + ')');
    else evento(id, 'SESION', 'inicio_sesion', 'DENEGADO', 'ABAC-3: cuenta deshabilitada; la sesión no concede acceso a recursos');
    guardar(); navegar('panel');
  }
  function cerrarSesion() {
    const u = est.sesion && est.sesion.usuario, via = est.sesion && est.sesion.via;
    if (u) evento(u, 'SESION', 'cierre_sesion', 'PERMITIDO', 'Cierre de sesión');
    est.sesion = null; guardar();
    if (via === 'Entra ID') { window.location.href = '/.auth/logout?post_logout_redirect_uri=/'; return; }
    navegar('panel');
  }
  function consultarEntra() {
    fetch('/.auth/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      principal = j && j.clientPrincipal ? j.clientPrincipal : null;
      if (principal) {
        const u = Identidades.buscarPorPrincipal(est.usuarios, principal);
        if (u) { if (!est.sesion || est.sesion.usuario !== u.id || est.sesion.via !== 'Entra ID') iniciarSesion(u.id, 'Entra ID'); }
        else { if (est.sesion && est.sesion.via === 'Entra ID') est.sesion = null; evento('anónimo', 'SESION', 'inicio_sesion', 'DENEGADO', 'R-USR-404: identidad autenticada (' + principal.userDetails + ') sin registro en la plataforma'); }
      }
      render();
    }).catch(function () { /* sin /.auth (ejecución local): solo sesiones de prueba */ });
  }

  /* ---------- Navegación con comprobación de acceso ---------- */
  const GATES = { usuarios: ['consultar_usuarios', 'USUARIOS', true], recursos: ['consultar_recursos', 'CATALOGO', true], auditoria: ['consultar_auditoria', 'AUDITORIA', true],
    politicas: ['consultar_recursos', 'CATALOGO', false], solicitudes: ['consultar_recursos', 'CATALOGO', false], red: ['consultar_recursos', 'CATALOGO', false], dispositivos: ['consultar_recursos', 'CATALOGO', false] };
  function navegar(v) {
    vista = v; gate = null; erroresForm = [];
    const g = GATES[v];
    if (g) {
      if (g[2]) gate = pedir(g[0], g[1]);
      else gate = Motor.evaluar(est, { usuario: est.sesion ? est.sesion.usuario : null, recurso: g[1], op: g[0], fecha: ahoraSim(), ctx: ctx() });
    }
    render();
  }

  /* ---------- Render general ---------- */
  function render() {
    const u = usuarioActual();
    // Sesión
    let s = '';
    if (u) {
      s = '<span>' + esc(u.nombre) + ' · <strong>' + esc(u.rol) + '</strong> · ' + esc(est.sesion.via) + (u.estado !== 'activo' ? ' · <em>cuenta deshabilitada</em>' : '') + '</span><button class="btn sec chico" data-act="logout" type="button">Cerrar sesión</button>';
    } else {
      s = (principal ? '<span>Entra ID: <strong>' + esc(principal.userDetails) + '</strong> · id <span class="mono">' + esc(principal.userId) + '</span> (sin registro en la plataforma)</span>' : '') +
        '<select id="sel-login" aria-label="Usuario de prueba">' + opts(est.usuarios.map(function (x) { return [x.id, x.id + ' (' + x.rol + ')']; })) + '</select>' +
        '<button class="btn sec chico" data-act="login" type="button">Entrar (sesión de prueba)</button>' +
        (principal ? '<a class="btn chico" style="text-decoration:none" href="/.auth/logout?post_logout_redirect_uri=/">Salir de Entra ID</a>'
          : '<a class="btn chico" style="text-decoration:none" href="/.auth/login/aad?post_login_redirect_uri=/">Entrar con Microsoft Entra ID</a>');
    }
    $('#sesion').innerHTML = s;
    // Contexto
    const c = est.contexto;
    $('#contexto').innerHTML =
      '<strong>Contexto de la solicitud:</strong>' +
      '<label>VLAN de origen <select data-ctx="vlan">' + opts(RedIoT.VLANS.map(function (v) { return [v.vlan, v.vlan + ' – ' + v.segmento]; }), c.vlan) + '</select></label>' +
      '<label>Dispositivo <select data-ctx="confiable">' + opts([['1', 'confiable'], ['0', 'no confiable']], c.confiable ? '1' : '0') + '</select></label>' +
      '<label>Fecha y hora simuladas <input type="datetime-local" data-ctx="fechaSim" value="' + esc(c.fechaSim) + '"></label>' +
      '<button class="enlace" data-act="horaReal" type="button">usar hora actual</button>' +
      '<label><input type="checkbox" data-ctx="mostrarAdmin"' + (c.mostrarAdmin ? ' checked' : '') + '> Modo prueba: mostrar controles administrativos (la validación sigue en el motor)</label>';
    // Navegación
    $('#nav').innerHTML = VISTAS.map(function (v) { return '<button type="button" data-nav="' + v[0] + '"' + (v[0] === vista ? ' aria-current="page"' : '') + '>' + v[1] + '</button>'; }).join('');
    $('#contenido').innerHTML = VISTA[vista]();
  }

  function bloqueoVista() {
    if (!gate) return '';
    if (gate.resultado === 'PERMITIDO') return '';
    return '<div class="resultado mal"><div class="grande">DENEGADO</div><div>Regla: <strong>' + esc(gate.regla) + '</strong> — ' + esc(gate.motivo) + '</div></div>';
  }
  const titulo = function (t, d) { return '<h1>' + t + '</h1><p class="desc">' + d + '</p>'; };
  function sinSesion() { return '<div class="nota">No hay sesión activa. Inicie sesión (arriba) para usar esta vista; sin sesión, toda solicitud se deniega (R-SES-01).</div>'; }

  const VISTA = {
    /* ===== Panel principal ===== */
    panel: function () {
      const u = usuarioActual();
      let h = titulo('Panel principal', 'Resumen de usuarios, recursos y solicitudes de acceso.');
      if (!u) return h + sinSesion();
      const perm = est.solicitudes.filter(function (x) { return x.resultado === 'PERMITIDO'; }).length;
      const act = est.usuarios.filter(function (x) { return x.estado === 'activo'; }).length;
      const recs = est.recursos.filter(function (r) { return r.tipo !== 'Sistema' && r.tipo !== 'Política'; }).length;
      h += '<div class="rejilla">' +
        '<div class="dato"><div class="n">' + act + ' / ' + est.usuarios.length + '</div><div class="t">Usuarios activos / totales</div></div>' +
        '<div class="dato"><div class="n">' + recs + '</div><div class="t">Recursos protegidos</div></div>' +
        '<div class="dato"><div class="n">' + perm + '</div><div class="t">Solicitudes permitidas</div></div>' +
        '<div class="dato"><div class="n">' + (est.solicitudes.length - perm) + '</div><div class="t">Solicitudes denegadas</div></div>' +
        '<div class="dato"><div class="n">' + est.auditoria.length + '</div><div class="t">Eventos en la bitácora</div></div></div>';
      h += '<div class="tarjeta"><h2>Mi sesión</h2><p>' + esc(u.nombre) + ' (<span class="mono">' + esc(u.id) + '</span>) · rol <strong>' + esc(u.rol) + '</strong> · departamento ' + esc(u.departamento) + ' · cuenta ' + esc(u.estado) + '.</p>' +
        '<div class="tabla-scroll"><table><tr><th>Operación</th><th>Permiso del rol</th></tr>' + Identidades.OPERACIONES.map(function (o) {
          const n = est.permisos[u.rol][o[0]]; return '<tr><td>' + o[1] + '</td><td>' + (n === 'si' ? '✔ permitido' : n === 'cond' ? '✔* sujeto a ABAC/ReBAC' : '✘ denegado') + '</td></tr>'; }).join('') + '</table></div></div>';
      h += '<div class="tarjeta"><h2>Últimas solicitudes</h2>' + tablaSolicitudes(5) + '</div>';
      return h;
    },

    /* ===== Usuarios ===== */
    usuarios: function () {
      const u = usuarioActual();
      let h = titulo('Usuarios', 'Registro, consulta y administración de identidades y roles (RF01, RF02). Sin contraseñas: la autenticación la hace Entra ID.');
      if (!est.sesion) return h + sinSesion() + bloqueoVista();
      h += bloqueoVista();
      if (gate && gate.resultado === 'PERMITIDO') {
        let lista = est.usuarios;
        if (u.rol === 'Profesor') lista = lista.filter(function (x) { return x.departamento === u.departamento; });
        h += '<div class="tarjeta"><h2>Listado' + (u.rol === 'Profesor' ? ' (ámbito académico: su departamento)' : '') + '</h2><div class="tabla-scroll"><table><tr><th>ID</th><th>Nombre</th><th>Rol</th><th>Depto.</th><th>Estado</th><th>Alta</th><th>Cuenta Entra ID</th><th>Acciones</th></tr>' +
          lista.map(function (x) {
            const acc = (puedeVer('modificar_usuarios') ? '<select aria-label="Rol de ' + esc(x.id) + '">' + opts(Identidades.ROLES, x.rol) + '</select> <button class="btn chico" data-act="rol" data-id="' + esc(x.id) + '" type="button">Asignar rol</button> <button class="btn sec chico" data-act="estado" data-id="' + esc(x.id) + '" type="button">' + (x.estado === 'activo' ? 'Deshabilitar' : 'Habilitar') + '</button> <button class="btn sec chico" data-act="editar" data-id="' + esc(x.id) + '" type="button">Editar</button> ' : '') +
              (puedeVer('eliminar_usuarios') ? '<button class="btn pel chico" data-act="eliminar" data-id="' + esc(x.id) + '" type="button">Eliminar</button>' : '');
            return '<tr><td class="mono">' + esc(x.id) + '</td><td>' + esc(x.nombre) + '</td><td>' + esc(x.rol) + '</td><td>' + esc(x.departamento) + '</td><td><span class="etq ' + (x.estado === 'activo' ? 'ok' : 'mal') + '">' + esc(x.estado) + '</span></td><td>' + esc(x.fechaRegistro) + '</td><td class="mono">' + esc(x.upn || '—') + '</td><td>' + (acc || '—') + '</td></tr>'; }).join('') + '</table></div></div>';
      }
      if (puedeVer('crear_usuarios') || puedeVer('modificar_usuarios')) {
        const e = editUsuario || { id: '', nombre: '', rol: 'Estudiante', departamento: 'Sistemas', upn: '' };
        h += '<div class="tarjeta"><h2>' + (editUsuario ? 'Modificar usuario' : 'Registrar usuario') + '</h2><form data-form="usuario"><div class="fila-form">' +
          '<label>ID<input name="id" value="' + esc(e.id) + '"' + (editUsuario ? ' readonly' : '') + ' maxlength="30"></label>' +
          '<label>Nombre (ficticio)<input name="nombre" value="' + esc(e.nombre) + '" maxlength="60"></label>' +
          '<label>Rol<select name="rol">' + opts(Identidades.ROLES, e.rol) + '</select></label>' +
          '<label>Departamento<select name="departamento">' + opts(Identidades.DEPARTAMENTOS, e.departamento) + '</select></label>' +
          '<label>Cuenta Entra ID (correo o id, opcional)<input name="upn" value="' + esc(e.upn) + '" maxlength="80"></label>' +
          '<button class="btn" type="submit">' + (editUsuario ? 'Guardar cambios' : 'Registrar usuario') + '</button>' + (editUsuario ? '<button class="btn sec" data-act="cancelarUsuario" type="button">Cancelar</button>' : '') +
          '</div></form>' + (erroresForm.length ? '<ul class="errores">' + erroresForm.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      }
      if (u) {
        h += '<div class="tarjeta"><h2>Mi cuenta</h2><p>Rol actual: <strong>' + esc(u.rol) + '</strong>. Solo el Administrador puede asignar roles; cualquier intento se evalúa y se registra.</p>' +
          '<div class="fila-form"><label>Solicitar rol<select id="rol-propio">' + opts(Identidades.ROLES, 'Administrador') + '</select></label><button class="btn sec" data-act="rolPropio" type="button">Asignarme este rol</button></div></div>';
      }
      return h;
    },

    /* ===== Recursos ===== */
    recursos: function () {
      let h = titulo('Recursos', 'Registro y consulta de los recursos protegidos (RF03). Cada fila visible fue autorizada por el motor.');
      if (!est.sesion) return h + sinSesion() + bloqueoVista();
      h += bloqueoVista();
      if (gate && gate.resultado === 'PERMITIDO') {
        const f = { usuario: est.sesion.usuario, op: 'consultar_recursos', fecha: ahoraSim(), ctx: ctx() };
        const vis = est.recursos.filter(function (r) { return r.tipo !== 'Sistema' && r.tipo !== 'Política' && Motor.evaluar(est, Object.assign({ recurso: r.id }, f)).resultado === 'PERMITIDO'; });
        const total = est.recursos.filter(function (r) { return r.tipo !== 'Sistema' && r.tipo !== 'Política'; }).length;
        h += '<div class="tarjeta"><h2>Catálogo (' + vis.length + ' de ' + total + ' visibles para este perfil y contexto)</h2><div class="tabla-scroll"><table><tr><th>ID</th><th>Tipo</th><th>Nombre</th><th>Depto.</th><th>Clasificación</th><th>Grupo</th><th>Técnico</th><th>Estado</th><th>Nota</th><th></th></tr>' +
          vis.map(function (r) { return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + esc(r.tipo) + '</td><td>' + esc(r.nombre) + '</td><td>' + esc(r.departamento) + '</td><td>' + esc(r.clasificacion) + '</td><td>' + esc(r.grupo || '—') + '</td><td class="mono">' + esc(r.tecnico || '—') + '</td><td>' + esc(r.estado) + '</td><td>' + esc(r.nota || '') + '</td><td>' + (puedeVer('modificar_recursos') ? '<button class="btn sec chico" data-act="editarRec" data-id="' + esc(r.id) + '" type="button">Modificar</button>' : '') + '</td></tr>'; }).join('') + '</table></div></div>';
      }
      if (puedeVer('modificar_recursos')) {
        const r = editRecurso ? est.recursos.find(function (x) { return x.id === editRecurso; }) : null;
        const e = r || { id: '', tipo: 'Equipo de cómputo', nombre: '', departamento: 'Sistemas', clasificacion: 'interna', grupo: '', tecnico: '', nota: '' };
        const tecs = [['', '— sin asignar —']].concat(est.usuarios.filter(function (x) { return x.rol === 'Técnico'; }).map(function (x) { return [x.id, x.id]; }));
        h += '<div class="tarjeta"><h2>' + (r ? 'Modificar recurso ' + esc(r.id) : 'Registrar recurso') + '</h2><form data-form="recurso"><div class="fila-form">' +
          '<label>ID<input name="id" value="' + esc(e.id) + '"' + (r ? ' readonly' : '') + ' maxlength="20"></label>' +
          '<label>Nombre<input name="nombre" value="' + esc(e.nombre) + '" maxlength="60"></label>' +
          '<label>Depto.<select name="departamento">' + opts(Identidades.DEPARTAMENTOS, e.departamento) + '</select></label>' +
          '<label>Clasificación<select name="clasificacion">' + opts(Recursos.CLASIFICACIONES, e.clasificacion) + '</select></label>' +
          '<label>Grupo<input name="grupo" value="' + esc(e.grupo) + '" placeholder="GRP-A" maxlength="6"></label>' +
          '<label>Técnico asignado<select name="tecnico">' + opts(tecs, e.tecnico) + '</select></label>' +
          '<label>Nota de mantenimiento<input name="nota" value="' + esc(e.nota) + '" maxlength="80"></label>' +
          '<button class="btn" type="submit">' + (r ? 'Guardar cambios' : 'Registrar recurso') + '</button>' + (r ? '<button class="btn sec" data-act="cancelarRec" type="button">Cancelar</button>' : '') +
          '</div></form><p class="desc">Si no es Administrador, solo se aplica la nota de mantenimiento y únicamente sobre recursos que el motor autorice (ReBAC).</p>' +
          (erroresForm.length ? '<ul class="errores">' + erroresForm.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      }
      return h;
    },

    /* ===== Políticas ===== */
    politicas: function () {
      let h = titulo('Políticas', 'Matriz RBAC, reglas ABAC y relaciones ReBAC (RF02, RF04). Las decisiones combinan los tres modelos con denegar-prevalece.');
      if (!est.sesion) return h + sinSesion();
      h += bloqueoVista();
      const sim = { 'si': '✔', 'cond': '✔*', 'no': '✘' };
      h += '<div class="tarjeta"><h2>Permisos de un rol</h2><div class="fila-form"><label>Rol<select data-rolsel>' + opts(Identidades.ROLES, rolSel) + '</select></label></div>' +
        '<div class="tabla-scroll"><table><tr><th>Operación</th><th>Permiso</th></tr>' + Identidades.OPERACIONES.map(function (o) { return '<tr><td>' + o[1] + '</td><td>' + sim[est.permisos[rolSel][o[0]]] + '</td></tr>'; }).join('') + '</table></div></div>';
      h += '<div class="tarjeta"><h2>Matriz de acceso RBAC</h2><p class="desc">✔ permitido · ✘ denegado · ✔* permitido sujeto a condiciones ABAC o ReBAC</p><div class="tabla-scroll"><table class="matriz"><tr><th>Operación</th>' + Identidades.ROLES.map(function (r) { return '<th>' + r + '</th>'; }).join('') + '</tr>' +
        Identidades.OPERACIONES.map(function (o) { return '<tr><td>' + o[1] + '</td>' + Identidades.ROLES.map(function (r) { return '<td>' + sim[est.permisos[r][o[0]]] + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div></div>';
      h += '<div class="tarjeta"><h2>Políticas de autorización</h2><div class="tabla-scroll"><table><tr><th>Política</th><th>Regla</th><th>Descripción</th><th>Estado</th><th></th></tr>' +
        est.politicas.map(function (p) {
          return p.reglas.map(function (r, i) {
            return '<tr>' + (i === 0 ? '<td rowspan="' + p.reglas.length + '"><strong class="mono">' + p.id + '</strong><br>revisión ' + p.revision + (puedeVer('modificar_politicas') ? '<br><button class="btn sec chico" data-act="revPol" data-id="' + p.id + '" type="button">Modificar</button>' : '') + '</td>' : '') +
              '<td class="mono">' + r.id + '</td><td>' + esc(r.desc) + '</td><td>' + (r.activa ? '<span class="etq ok">activa</span>' : '<span class="etq mal">inactiva</span>') + '</td><td>' +
              (!r.fija && puedeVer('modificar_politicas') ? '<button class="btn sec chico" data-act="togRegla" data-pol="' + p.id + '" data-id="' + r.id + '" type="button">' + (r.activa ? 'Desactivar' : 'Activar') + '</button>' : '') + '</td></tr>'; }).join(''); }).join('') + '</table></div></div>';
      h += '<div class="tarjeta"><h2>Relaciones usadas por ReBAC</h2><div class="tabla-scroll"><table><tr><th>Relación</th><th>Sujeto → Objeto</th></tr>' +
        est.relaciones.responsable_de.map(function (x) { return '<tr><td>responsable_de</td><td>' + esc(x.profesor) + ' → ' + esc(x.grupo) + '</td></tr>'; }).join('') +
        est.recursos.filter(function (r) { return r.grupo; }).map(function (r) { return '<tr><td>pertenece_a</td><td>' + esc(r.id) + ' → ' + esc(r.grupo) + '</td></tr>'; }).join('') +
        est.recursos.filter(function (r) { return r.tecnico; }).map(function (r) { return '<tr><td>asignado_a</td><td>' + esc(r.id) + ' → ' + esc(r.tecnico) + '</td></tr>'; }).join('') + '</table></div></div>';
      return h;
    },

    /* ===== Solicitudes ===== */
    solicitudes: function () {
      let h = titulo('Solicitudes de acceso', 'Simula una solicitud: el motor responde PERMITIDO o DENEGADO con la regla que decidió (RF05, RF06).');
      if (!est.sesion) h += sinSesion();
      h += bloqueoVista();
      const c = est.contexto;
      h += '<div class="tarjeta"><h2>Nueva solicitud</h2><form data-form="solicitud"><div class="fila-form">' +
        '<label>Recurso<input name="recurso" list="lista-recursos" value="EQ-PC01" maxlength="20"></label><datalist id="lista-recursos">' + est.recursos.map(function (r) { return '<option value="' + esc(r.id) + '">'; }).join('') + '</datalist>' +
        '<label>Operación<select name="op">' + opts(OPS_SOLICITUD, 'consultar_recursos') + '</select></label>' +
        '<label>Fecha y hora<input type="datetime-local" name="fecha" value="' + esc(c.fechaSim || localISO(new Date())) + '"></label>' +
        '<label>VLAN de origen<select name="vlan">' + opts(RedIoT.VLANS.map(function (v) { return [v.vlan, v.vlan + ' – ' + v.segmento]; }), c.vlan) + '</select></label>' +
        '<label>Dispositivo<select name="confiable">' + opts([['1', 'confiable'], ['0', 'no confiable']], c.confiable ? '1' : '0') + '</select></label>' +
        '<button class="btn" type="submit">Evaluar solicitud</button></div></form>';
      if (ultimaSolicitud) {
        const r = ultimaSolicitud;
        h += '<div class="resultado ' + (r.resultado === 'PERMITIDO' ? 'ok' : 'mal') + '"><div class="grande">' + r.resultado + '</div><div>Regla: <strong>' + esc(r.regla) + '</strong></div><div>Motivo: ' + esc(r.motivo) + '</div><div class="mono">' + esc(r.resumen) + '</div></div>';
      }
      h += '</div><div class="tarjeta"><h2>Historial de solicitudes</h2>' + tablaSolicitudes(10) + '</div>';
      h += '<div class="tarjeta"><h2>Resultados de pruebas (P01–P18)</h2><p class="desc">Cada prueba parte del estado inicial y su decisión queda en la bitácora con la etiqueta [Pxx] (RF11).</p>' +
        '<button class="btn" data-act="correrPruebas" type="button">Ejecutar pruebas P01–P18</button> ' + (est.pruebas.length ? '<button class="btn sec" data-act="exportPruebas" type="button">Exportar resultados (CSV)</button>' : '') + tablaPruebas() + '</div>';
      return h;
    },

    /* ===== Auditoría ===== */
    auditoria: function () {
      let h = titulo('Auditoría', 'Bitácora de solo anexado: ningún rol puede editar ni eliminar eventos (RF07, RF08, RF12).');
      if (!est.sesion) return h + sinSesion() + bloqueoVista();
      h += bloqueoVista();
      if (!(gate && gate.resultado === 'PERMITIDO')) return h;
      const lista = Auditoria.filtrar(est.auditoria, filtros).slice().reverse();
      const ids = Array.from(new Set(est.auditoria.map(function (e) { return e.identidad; }))).sort();
      h += '<div class="tarjeta"><form data-form="filtros"><div class="fila-form">' +
        '<label>Usuario<select name="usuario">' + opts([['', 'todos']].concat(ids.map(function (i) { return [i, i]; })), filtros.usuario) + '</select></label>' +
        '<label>Desde<input type="date" name="desde" value="' + esc(filtros.desde) + '"></label><label>Hasta<input type="date" name="hasta" value="' + esc(filtros.hasta) + '"></label>' +
        '<label>Recurso<input name="recurso" value="' + esc(filtros.recurso) + '" maxlength="20"></label>' +
        '<label>Resultado<select name="resultado">' + opts([['', 'todos'], ['PERMITIDO', 'PERMITIDO'], ['DENEGADO', 'DENEGADO']], filtros.resultado) + '</select></label>' +
        '<button class="btn" type="submit">Filtrar</button><button class="btn sec" data-act="limpiarFiltros" type="button">Limpiar</button>' +
        '<button class="btn sec" data-act="expCSV" type="button">Exportar CSV</button><button class="btn sec" data-act="expJSON" type="button">Exportar JSON</button></div></form></div>';
      h += '<div class="tarjeta"><h2>Eventos (' + lista.length + ' de ' + est.auditoria.length + ')</h2><div class="tabla-scroll"><table><tr><th>ID</th><th>Fecha y hora</th><th>Identidad</th><th>Recurso</th><th>Operación</th><th>Resultado</th><th>Motivo</th>' + (puedeVer('eliminar_auditoria') ? '<th></th>' : '') + '</tr>' +
        lista.slice(0, 200).map(function (e) { return '<tr><td class="mono">' + e.idEvento + '</td><td class="mono">' + esc(e.fechaHora.replace('T', ' ').slice(0, 19)) + '</td><td class="mono">' + esc(e.identidad) + '</td><td class="mono">' + esc(e.recurso) + '</td><td>' + esc(e.operacion) + '</td><td>' + etq(e.resultado) + '</td><td>' + esc(e.motivo) + '</td>' + (puedeVer('eliminar_auditoria') ? '<td><button class="btn pel chico" data-act="elimEv" data-id="' + e.idEvento + '" type="button">Eliminar</button></td>' : '') + '</tr>'; }).join('') + '</table></div></div>';
      return h;
    },

    /* ===== Red ===== */
    red: function () {
      let h = titulo('Red', 'Segmentación en VLAN y reglas ACL representadas (RF10). La primera coincidencia decide; deniega por defecto. No se aplican a una red real.');
      if (!est.sesion) h += sinSesion();
      h += bloqueoVista();
      h += '<div class="tarjeta"><h2>Segmentos</h2><div class="tabla-scroll"><table><tr><th>VLAN</th><th>Segmento</th><th>Red</th><th>Equipos</th></tr>' + RedIoT.VLANS.map(function (v) { return '<tr><td>' + v.vlan + '</td><td>' + v.segmento + '</td><td class="mono">' + v.red + '</td><td>' + v.equipos + '</td></tr>'; }).join('') + '</table></div></div>';
      h += '<div class="tarjeta"><h2>Reglas ACL</h2><div class="tabla-scroll"><table><tr><th>ID</th><th>Origen → Destino</th><th>Acción</th></tr>' + RedIoT.ACL.map(function (a) { return '<tr><td class="mono">' + a.id + '</td><td>' + esc(a.desc) + '</td><td>' + (a.accion === 'PERMITIR' ? '<span class="etq ok">PERMITIR</span>' : '<span class="etq mal">DENEGAR</span>') + '</td></tr>'; }).join('') + '</table></div></div>';
      const orig = RedIoT.VLANS.map(function (v) { return ['vlan:' + v.vlan, 'VLAN ' + v.vlan + ' – ' + v.segmento]; }).concat(['LOCK-LAB01', 'SENS-LAB01', 'MON-LAB01'].map(function (d) { return ['host:' + d, d + ' (VLAN 40)']; }));
      const dest = RedIoT.VLANS.map(function (v) { return ['vlan:' + v.vlan, 'VLAN ' + v.vlan + ' – ' + v.segmento]; }).concat(['SRV-ACAD', 'SRV-ADMIN', 'BROKER-IOT'].map(function (d) { return ['host:' + d, d + ' (VLAN 50)']; }));
      h += '<div class="tarjeta"><h2>Simular comunicación</h2><form data-form="red"><div class="fila-form"><label>Origen<select name="origen">' + opts(orig, 'vlan:30') + '</select></label><label>Destino<select name="destino">' + opts(dest, 'vlan:10') + '</select></label><label>Puerto tcp<input type="number" name="puerto" value="443" min="1" max="65535"></label><button class="btn" type="submit">Simular</button></div></form>';
      if (ultimaRed) h += '<div class="resultado ' + (ultimaRed.resultado === 'PERMITIDO' ? 'ok' : 'mal') + '"><div class="grande">' + ultimaRed.resultado + '</div><div>Regla: <strong>' + esc(ultimaRed.regla) + '</strong> — ' + esc(ultimaRed.motivo) + '</div><div class="mono">' + esc(ultimaRed.resumen) + '</div></div>';
      return h + '</div>';
    },

    /* ===== Dispositivos ===== */
    dispositivos: function () {
      let h = titulo('Dispositivos IoT', 'Estado, nivel y permisos de los dispositivos simulados (RF09). Un dispositivo deshabilitado no puede operar.');
      if (!est.sesion) h += sinSesion();
      h += bloqueoVista();
      const nomOp = { abrir: 'Abrir', leer_eventos: 'Leer eventos', ver_monitoreo: 'Ver monitoreo', reconfigurar: 'Reconfigurar' };
      h += '<div class="disp">' + est.recursos.filter(Recursos.esIoT).map(function (d) {
        const ops = Object.keys(d.permisosIoT);
        const ver = ops.filter(function (o) { return o !== 'reconfigurar'; });
        const ud = ultimoDisp[d.id];
        return '<div class="tarjeta"><h2><span class="mono">' + d.id + '</span> ' + (d.estado === 'activo' ? '<span class="etq ok">activo</span>' : '<span class="etq mal">deshabilitado</span>') + '</h2>' +
          '<p>' + esc(d.nombre) + '<br>VLAN ' + d.vlan + ' · nivel ' + esc(d.nivel) + ' · técnico asignado: ' + esc(d.tecnico || '—') + '</p>' +
          '<table><tr><th>Operación</th><th>Roles con permiso</th></tr>' + ops.map(function (o) { return '<tr><td>' + nomOp[o] + '</td><td>' + esc(d.permisosIoT[o].join(', ')) + '</td></tr>'; }).join('') + '</table><p>' +
          ver.map(function (o) { return '<button class="btn chico" data-act="opDisp" data-id="' + d.id + '" data-op="' + o + '" type="button">' + nomOp[o] + '</button> '; }).join('') +
          '<button class="btn sec chico" data-act="evDisp" data-id="' + d.id + '" data-dest="host:BROKER-IOT" data-puerto="8883" type="button">Enviar estado al broker (tcp/8883)</button> ' +
          '<button class="btn sec chico" data-act="evDisp" data-id="' + d.id + '" data-dest="vlan:10" data-puerto="443" type="button">Conectar a VLAN 10</button></p>' +
          (puedeVer('administrar_dispositivos') ? '<div class="nota"><strong>Administración</strong><br>' + ops.map(function (o) { return '<div>' + nomOp[o] + ': ' + Identidades.ROLES.map(function (r) { return '<label class="chk"><input type="checkbox" data-perm="' + d.id + '|' + o + '|' + r + '"' + (d.permisosIoT[o].indexOf(r) >= 0 ? ' checked' : '') + (r === 'Administrador' ? ' disabled' : '') + '>' + r + '</label>'; }).join('') + '</div>'; }).join('') +
            '<button class="btn chico" data-act="guardarPerm" data-id="' + d.id + '" type="button">Guardar permisos</button> <button class="btn sec chico" data-act="togDisp" data-id="' + d.id + '" type="button">' + (d.estado === 'activo' ? 'Deshabilitar' : 'Habilitar') + ' dispositivo</button></div>' : '') +
          (ud ? '<div class="resultado ' + (ud.resultado === 'PERMITIDO' ? 'ok' : 'mal') + '"><strong>' + ud.resultado + '</strong> — ' + esc(ud.texto) + '<br>Regla: ' + esc(ud.regla) + ' · ' + esc(ud.motivo) + '</div>' : '') + '</div>'; }).join('') + '</div>';
      return h;
    }
  };

  function tablaSolicitudes(n) {
    if (!est.solicitudes.length) return '<p class="desc">Aún no hay solicitudes.</p>';
    return '<div class="tabla-scroll"><table><tr><th>Fecha</th><th>Usuario</th><th>Recurso</th><th>Operación</th><th>Resultado</th><th>Regla</th></tr>' + est.solicitudes.slice(0, n).map(function (x) {
      return '<tr><td class="mono">' + esc(x.fecha) + '</td><td class="mono">' + esc(x.usuario) + '</td><td class="mono">' + esc(x.recurso) + '</td><td>' + esc(ETQ_OP[x.op] || x.op) + '</td><td>' + etq(x.resultado) + '</td><td class="mono">' + esc(x.regla) + '</td></tr>'; }).join('') + '</table></div>';
  }
  function tablaPruebas() {
    if (!est.pruebas.length) return '';
    const ok = est.pruebas.filter(function (p) { return p.ok; }).length;
    return '<p><strong>' + ok + ' de ' + est.pruebas.length + ' pruebas coinciden con lo esperado.</strong></p><div class="tabla-scroll"><table><tr><th>ID</th><th>Objetivo</th><th>Acción</th><th>Esperado</th><th>Obtenido</th><th>Conclusión</th></tr>' + est.pruebas.map(function (p) {
      return '<tr><td>' + p.id + '</td><td>' + esc(p.objetivo) + '</td><td>' + esc(p.accion) + '</td><td>' + esc(p.esperado) + '</td><td>' + esc(p.obtenido) + '</td><td>' + (p.ok ? '<span class="etq ok">COINCIDE</span>' : '<span class="etq mal">DIFIERE</span>') + '</td></tr>'; }).join('') + '</table></div>';
  }

  function descargar(nombre, texto, tipo) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------- Acciones (clic) ---------- */
  const ACCIONES = {
    login: function () { iniciarSesion($('#sel-login').value, 'sesión de prueba'); },
    logout: cerrarSesion,
    horaReal: function () { est.contexto.fechaSim = ''; guardar(); render(); },
    rol: function (b) {
      const r = pedir('modificar_usuarios', 'USUARIOS'); const sel = b.closest('tr').querySelector('select');
      if (r.resultado === 'PERMITIDO') { const x = est.usuarios.find(function (u) { return u.id === b.dataset.id; }); x.rol = sel.value; evento(est.sesion.usuario, 'USUARIOS', 'asignar_rol ' + x.id, 'PERMITIDO', 'Rol de ' + x.id + ' → ' + x.rol); }
      informar(r, 'Rol actualizado.'); render();
    },
    rolPropio: function () {
      const nuevo = $('#rol-propio').value, r = pedir('modificar_usuarios', 'USUARIOS');
      if (r.resultado === 'PERMITIDO') { usuarioActual().rol = nuevo; guardar(); }
      informar(r, 'Rol actualizado.'); render();
    },
    estado: function (b) {
      const r = pedir('modificar_usuarios', 'USUARIOS');
      if (r.resultado === 'PERMITIDO') { const x = est.usuarios.find(function (u) { return u.id === b.dataset.id; }); x.estado = x.estado === 'activo' ? 'deshabilitado' : 'activo'; evento(est.sesion.usuario, 'USUARIOS', 'cambiar_estado ' + x.id, 'PERMITIDO', x.id + ' → ' + x.estado); }
      informar(r, 'Estado actualizado.'); render();
    },
    eliminar: function (b) {
      const r = pedir('eliminar_usuarios', 'USUARIOS');
      if (r.resultado === 'PERMITIDO') {
        if (b.dataset.id === est.sesion.usuario) { aviso('No puede eliminar su propia cuenta activa.', false); return; }
        est.usuarios = est.usuarios.filter(function (u) { return u.id !== b.dataset.id; }); guardar();
      }
      informar(r, 'Usuario eliminado.'); render();
    },
    editar: function (b) { editUsuario = Object.assign({}, est.usuarios.find(function (u) { return u.id === b.dataset.id; })); erroresForm = []; render(); },
    cancelarUsuario: function () { editUsuario = null; erroresForm = []; render(); },
    editarRec: function (b) { editRecurso = b.dataset.id; erroresForm = []; render(); },
    cancelarRec: function () { editRecurso = null; erroresForm = []; render(); },
    revPol: function (b) {
      const r = pedir('modificar_politicas', b.dataset.id);
      if (r.resultado === 'PERMITIDO') { est.politicas.find(function (p) { return p.id === b.dataset.id; }).revision++; guardar(); }
      informar(r, 'Política modificada (nueva revisión).'); render();
    },
    togRegla: function (b) {
      const r = pedir('modificar_politicas', b.dataset.pol);
      if (r.resultado === 'PERMITIDO') { const rg = est.politicas.find(function (p) { return p.id === b.dataset.pol; }).reglas.find(function (x) { return x.id === b.dataset.id; }); rg.activa = !rg.activa; evento(est.sesion.usuario, b.dataset.pol, 'modificar_regla ' + rg.id, 'PERMITIDO', rg.id + ' → ' + (rg.activa ? 'activa' : 'inactiva')); }
      informar(r, 'Regla actualizada.'); render();
    },
    correrPruebas: function () { Pruebas.ejecutar(est); guardar(); aviso('Pruebas ejecutadas y registradas en la bitácora.', true); render(); },
    exportPruebas: function () {
      const q = function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; };
      descargar('resultados_pruebas.csv', ['ID,Objetivo,Accion,Esperado,Obtenido,Conclusion'].concat(est.pruebas.map(function (p) { return [p.id, p.objetivo, p.accion, p.esperado, p.obtenido, p.ok ? 'COINCIDE' : 'DIFIERE'].map(q).join(','); })).join('\n'), 'text/csv');
    },
    limpiarFiltros: function () { filtros = { usuario: '', recurso: '', resultado: '', desde: '', hasta: '' }; render(); },
    expCSV: function () { exportarAud('csv'); }, expJSON: function () { exportarAud('json'); },
    elimEv: function (b) { const r = pedir('eliminar_auditoria', 'AUDITORIA'); informar(r, 'No debería ocurrir.'); render(); },
    opDisp: function (b) {
      const r = pedir(b.dataset.op, b.dataset.id);
      ultimoDisp[b.dataset.id] = { resultado: r.resultado, regla: r.regla, motivo: r.motivo, texto: b.textContent + ' sobre ' + b.dataset.id };
      informar(r, b.textContent + ': operación autorizada.'); render();
    },
    evDisp: function (b) {
      const r = RedIoT.eventoDeDispositivo(est.recursos, b.dataset.id, b.dataset.dest, b.dataset.puerto);
      evento(b.dataset.id, b.dataset.dest, 'evento_dispositivo tcp/' + b.dataset.puerto, r.resultado, r.regla + ': ' + r.motivo);
      ultimoDisp[b.dataset.id] = { resultado: r.resultado, regla: r.regla, motivo: r.motivo, texto: 'Evento de ' + b.dataset.id + ' hacia ' + b.dataset.dest + ' (tcp/' + b.dataset.puerto + ')' };
      informar(r, 'Evento del dispositivo permitido.'); render();
    },
    togDisp: function (b) {
      const r = pedir('reconfigurar', b.dataset.id);
      if (r.resultado === 'PERMITIDO') { const d = est.recursos.find(function (x) { return x.id === b.dataset.id; }); d.estado = d.estado === 'activo' ? 'deshabilitado' : 'activo'; evento(est.sesion.usuario, d.id, 'cambiar_estado_dispositivo', 'PERMITIDO', d.id + ' → ' + d.estado); }
      informar(r, 'Estado del dispositivo actualizado.'); render();
    },
    guardarPerm: function (b) {
      const r = pedir('reconfigurar', b.dataset.id);
      if (r.resultado === 'PERMITIDO') {
        const d = est.recursos.find(function (x) { return x.id === b.dataset.id; });
        Object.keys(d.permisosIoT).forEach(function (o) {
          d.permisosIoT[o] = Identidades.ROLES.filter(function (rol) { const c = document.querySelector('[data-perm="' + d.id + '|' + o + '|' + rol + '"]'); return rol === 'Administrador' || (c && c.checked); });
        });
        evento(est.sesion.usuario, d.id, 'modificar_permisos_dispositivo', 'PERMITIDO', 'Permisos de ' + d.id + ' modificados por el Administrador');
      }
      informar(r, 'Permisos del dispositivo modificados.'); render();
    }
  };

  function exportarAud(fmt) {
    const r = pedir('consultar_auditoria', 'AUDITORIA');
    if (r.resultado !== 'PERMITIDO') { informar(r, ''); render(); return; }
    const lista = Auditoria.filtrar(est.auditoria, filtros);
    if (fmt === 'csv') descargar('auditoria.csv', Auditoria.aCSV(lista), 'text/csv'); else descargar('auditoria.json', JSON.stringify(lista, null, 2), 'application/json');
    aviso('Exportados ' + lista.length + ' eventos.', true);
  }

  /* ---------- Formularios ---------- */
  const FORMS = {
    usuario: function (d) {
      const crear = !editUsuario; erroresForm = [];
      const r = pedir(crear ? 'crear_usuarios' : 'modificar_usuarios', 'USUARIOS');
      if (r.resultado !== 'PERMITIDO') { informar(r, ''); render(); return; }
      const nuevo = { id: d.id.trim(), nombre: d.nombre.trim(), rol: d.rol, departamento: d.departamento, upn: d.upn.trim() };
      const err = Identidades.validar(nuevo, crear ? est.usuarios : null);
      if (err.length) { erroresForm = err; render(); return; }
      if (crear) { est.usuarios.push(Object.assign({ estado: 'activo', fechaRegistro: new Date().toISOString().slice(0, 10) }, nuevo)); evento(est.sesion.usuario, 'USUARIOS', 'crear_usuario ' + nuevo.id, 'PERMITIDO', 'Usuario ' + nuevo.id + ' registrado'); }
      else { Object.assign(est.usuarios.find(function (u) { return u.id === nuevo.id; }), nuevo); editUsuario = null; evento(est.sesion.usuario, 'USUARIOS', 'modificar_usuario ' + nuevo.id, 'PERMITIDO', 'Usuario ' + nuevo.id + ' modificado'); }
      guardar(); aviso('Usuario guardado.', true); render();
    },
    recurso: function (d) {
      erroresForm = []; const nuevo = !editRecurso;
      const r = pedir('modificar_recursos', nuevo ? 'CATALOGO' : editRecurso);
      if (r.resultado !== 'PERMITIDO') { informar(r, ''); render(); return; }
      const u = usuarioActual();
      if (nuevo) {
        const rec = { id: d.id.trim().toUpperCase(), tipo: 'Equipo de cómputo', nombre: d.nombre.trim(), departamento: d.departamento, clasificacion: d.clasificacion, grupo: d.grupo.trim().toUpperCase(), tecnico: d.tecnico, estado: 'activo', nota: d.nota.trim() };
        const err = Recursos.validar(rec, est.recursos); if (err.length) { erroresForm = err; render(); return; }
        est.recursos.push(rec); evento(u.id, rec.id, 'registrar_recurso', 'PERMITIDO', 'Recurso ' + rec.id + ' registrado');
      } else {
        const x = est.recursos.find(function (q) { return q.id === editRecurso; });
        x.nota = d.nota.trim();
        if (u.rol === 'Administrador') {
          const tmp = { id: x.id, nombre: d.nombre.trim(), clasificacion: d.clasificacion, grupo: d.grupo.trim().toUpperCase() };
          const err = Recursos.validar(tmp, null); if (err.length) { erroresForm = err; render(); return; }
          Object.assign(x, { nombre: tmp.nombre, departamento: d.departamento, clasificacion: d.clasificacion, grupo: tmp.grupo, tecnico: d.tecnico });
        }
        evento(u.id, x.id, 'modificar_recurso', 'PERMITIDO', 'Recurso ' + x.id + ' modificado'); editRecurso = null;
      }
      guardar(); aviso('Recurso guardado.', true); render();
    },
    solicitud: function (d) {
      const fecha = d.fecha ? new Date(d.fecha) : new Date();
      const c = { vlan: Number(d.vlan), dispositivoConfiable: d.confiable === '1' };
      const rec = d.recurso.trim().slice(0, 20);
      const r = pedir(d.op, rec, { fecha: fecha, ctx: c });
      const res = { resultado: r.resultado, regla: r.regla, motivo: r.motivo, resumen: (est.sesion ? est.sesion.usuario : 'anónimo') + ' · ' + d.op + ' · ' + rec + ' · VLAN ' + c.vlan + ' · ' + (c.dispositivoConfiable ? 'confiable' : 'no confiable') + ' · ' + localISO(fecha).replace('T', ' ') };
      ultimaSolicitud = res;
      est.solicitudes.unshift({ fecha: localISO(fecha).replace('T', ' '), usuario: est.sesion ? est.sesion.usuario : 'anónimo', recurso: rec, op: d.op, resultado: r.resultado, regla: r.regla });
      est.solicitudes = est.solicitudes.slice(0, 100); guardar(); render();
    },
    filtros: function (d) { filtros = { usuario: d.usuario, recurso: d.recurso.trim(), resultado: d.resultado, desde: d.desde, hasta: d.hasta }; render(); },
    red: function (d) {
      const r = RedIoT.evaluarACL(d.origen, d.destino, d.puerto);
      const resumen = d.origen + ' → ' + d.destino + ' tcp/' + d.puerto;
      ultimaRed = { resultado: r.resultado, regla: r.regla, motivo: r.motivo, resumen: resumen };
      evento(est.sesion ? est.sesion.usuario : 'anónimo', d.destino, 'comunicacion ' + d.origen + ' tcp/' + d.puerto, r.resultado, r.regla + ': ' + r.motivo);
      render();
    }
  };

  /* ---------- Eventos ---------- */
  document.addEventListener('click', function (e) {
    const n = e.target.closest('[data-nav]'); if (n) { navegar(n.dataset.nav); return; }
    const b = e.target.closest('[data-act]'); if (b && ACCIONES[b.dataset.act]) ACCIONES[b.dataset.act](b);
  });
  document.addEventListener('submit', function (e) {
    const f = e.target.closest('[data-form]'); if (!f) return;
    e.preventDefault();
    const d = {}; new FormData(f).forEach(function (v, k) { d[k] = String(v); });
    // los campos readonly no se envían en algunos navegadores: se completan a mano
    f.querySelectorAll('input[readonly]').forEach(function (i) { d[i.name] = i.value; });
    FORMS[f.dataset.form](d);
  });
  document.addEventListener('change', function (e) {
    const t = e.target;
    if (t.dataset.ctx) {
      const k = t.dataset.ctx;
      if (k === 'vlan') est.contexto.vlan = Number(t.value);
      else if (k === 'confiable') est.contexto.confiable = t.value === '1';
      else if (k === 'fechaSim') est.contexto.fechaSim = t.value;
      else if (k === 'mostrarAdmin') est.contexto.mostrarAdmin = t.checked;
      guardar(); render();
    } else if (t.hasAttribute('data-rolsel')) { rolSel = t.value; render(); }
  });
  $('#btn-reset').addEventListener('click', function () {
    if (window.confirm('Se borrarán los datos locales de demostración, incluida la bitácora. ¿Continuar?')) { Estado.borrar(); window.location.reload(); }
  });

  render();
  consultarEntra();
})();
