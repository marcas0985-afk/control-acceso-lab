# Plataforma de control de acceso – Laboratorio universitario

Proyecto final de Control de Acceso (BUAP-FCC). Aplicación estática (HTML, CSS y JavaScript sin dependencias)
que evalúa solicitudes de acceso con **RBAC + ABAC + ReBAC**, registra una bitácora de solo anexado,
representa VLAN/ACL y dispositivos IoT, y se despliega en **Azure Static Web Apps (plan Free)**.

- Repositorio: https://github.com/marcas0985-afk/control-acceso-lab
- URL pública: https://icy-flower-04a4ebb1e.4.azurestaticapps.net

> Simulación académica: las comprobaciones en JavaScript y los datos en `localStorage` no protegen recursos reales.
> En producción las decisiones deben validarse en un componente de servidor.

## Estructura
| Archivo | Responsabilidad |
|---|---|
| `index.html`, `js/app.js`, `css/estilos.css` | Interfaz (8 vistas) |
| `js/identidades.js` | Usuarios, roles y matriz de acceso |
| `js/motor.js` | Motor de autorización (RBAC, ABAC, ReBAC; denegar por defecto) |
| `js/recursos.js` | Recursos protegidos y relaciones |
| `js/auditoria.js` | Bitácora de solo anexado y exportación |
| `js/red-iot.js` | VLAN, ACL y dispositivos IoT |
| `js/pruebas.js` | Casos de prueba P01–P18 |
| `tests/pruebas.test.js` | Ejecución automática de los casos y comprobaciones extra |
| `staticwebapp.config.json` | Cabeceras de seguridad |

## Instalación y ejecución
No hay dependencias que instalar. Se necesita un navegador y, para las pruebas automáticas, Node.js.
```bash
git clone https://github.com/marcas0985-afk/control-acceso-lab.git
cd control-acceso-lab
python3 -m http.server 8080      # abrir http://localhost:8080
node tests/pruebas.test.js       # pruebas automáticas del motor (sin dependencias)
```
Localmente se entra con sesiones de prueba (selector «Usuario de prueba»). Los datos se guardan en el
`localStorage` del navegador (clave `cas_estado_v1`); el botón «Restablecer datos de demostración» los reinicia.

## Arquitectura
```
Interfaz (index.html + app.js)
   │ construye la solicitud {usuario, recurso, operación, fecha, contexto}
   ▼
Motor de autorización (motor.js) ── consulta ──► identidades.js (usuarios, roles, matriz)
   │                                 ├────────► recursos.js (clasificación, grupo, técnico)
   │                                 └────────► red-iot.js (VLAN, ACL, dispositivos)
   ▼
Decisión {resultado, regla, motivo} ──► auditoria.js (bitácora de solo anexado) ──► interfaz
```
Orden de evaluación del motor (la primera regla que falla decide; si ninguna falla, PERMITIDO):
1. Sin sesión → `R-SES-01`. Usuario no registrado → `R-USR-404`. Cuenta deshabilitada → `ABAC-3`.
2. Recurso inexistente → `R-RES-404` (denegar por defecto). Dispositivo IoT deshabilitado → `R-DEV-01`.
3. RBAC: el rol debe tener el permiso de la operación → `RBAC-01`.
4. ABAC: `ABAC-1` (departamento del estudiante), `ABAC-2` (horario del técnico), `ABAC-4` (dispositivo
   confiable) y `ABAC-5` (recursos restringidos solo desde VLAN 10 o 20).
5. ReBAC: `REBAC-01` (profesor responsable del grupo) y `REBAC-02` (técnico asignado al recurso).
6. Toda decisión, permitida o denegada, se registra en la bitácora.

## Casos de prueba
Los casos P01–P18 están en `js/pruebas.js`; cada uno parte del estado inicial y su decisión queda en la
bitácora con la etiqueta `[Pxx]`. Se ejecutan desde la vista Solicitudes o con `node tests/pruebas.test.js`.

| ID | Qué verifica | Esperado |
|---|---|---|
| P01 | RBAC + ABAC-1 en consulta (estudiante, recurso de su departamento) | PERMITIDO |
| P02 | Un estudiante no modifica políticas | DENEGADO (RBAC-01) |
| P03 | ReBAC-02 y ABAC-2, caso válido (técnico asignado, 10:00) | PERMITIDO |
| P04 | Un técnico no modifica equipo ajeno | DENEGADO (REBAC-02) |
| P05 | El auditor lee la bitácora | PERMITIDO |
| P06 | La bitácora no se elimina (inmutabilidad) | DENEGADO (RBAC-01) |
| P07 | Cuenta deshabilitada | DENEGADO (ABAC-3) |
| P08 | VLAN 30 hacia VLAN 10 | DENEGADO (ACL-01) |
| P09 | LOCK-LAB01 envía estado al broker (tcp/8883) | PERMITIDO (ACL-07) |
| P10 | SENS-LAB01 intenta conectarse a la VLAN 10 | DENEGADO (ACL-02) |
| P11 | Solicitud sin sesión | DENEGADO (R-SES-01) |
| P12 | Profesor modifica recurso de otro grupo | DENEGADO (REBAC-01) |
| P13 | Técnico modifica a las 23:30 | DENEGADO (ABAC-2) |
| P14 | Estudiante intenta asignarse el rol Administrador | DENEGADO (RBAC-01) |
| P15 | Recurso inexistente (denegar por defecto) | DENEGADO (R-RES-404) |
| P16 | Estudiante intenta crear un usuario | DENEGADO (RBAC-01) |
| P17 | Dispositivo IoT deshabilitado | DENEGADO (R-DEV-01) |
| P18 | Estudiante consulta SRV-ADMIN escribiendo su identificador | DENEGADO (ABAC-5) |

## Autenticación
En Azure se usa la autenticación integrada de Static Web Apps con Microsoft Entra ID (`/.auth/login/aad`).
La cuenta autenticada se asocia con un usuario interno mediante el campo «Cuenta Entra ID» (Usuarios).
Localmente se usan sesiones de prueba. No se guardan contraseñas ni secretos en el repositorio.

## Despliegue
GitHub Actions publica la rama `main` en Azure Static Web Apps (plan Free; la aplicación es estática).
