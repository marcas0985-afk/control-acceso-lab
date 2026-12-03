# Plataforma de control de acceso – Laboratorio universitario

Proyecto final de Control de Acceso (BUAP-FCC). Aplicación estática (HTML, CSS y JavaScript sin dependencias)
que evalúa solicitudes de acceso con **RBAC + ABAC + ReBAC**, registra una bitácora de solo anexado,
representa VLAN/ACL y dispositivos IoT, y se despliega en **Azure Static Web Apps (plan Free)**.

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
| `js/pruebas.js` | Casos de prueba P01–P17 |
| `staticwebapp.config.json` | Cabeceras de seguridad |

## Ejecutar localmente
```bash
python3 -m http.server 8080      # abrir http://localhost:8080
node tests/pruebas.test.js       # pruebas automáticas del motor (sin dependencias)
```

## Autenticación
En Azure se usa la autenticación integrada de Static Web Apps con Microsoft Entra ID (`/.auth/login/aad`).
La cuenta autenticada se asocia con un usuario interno mediante el campo «Cuenta Entra ID» (Usuarios).
Localmente se usan sesiones de prueba. No se guardan contraseñas ni secretos en el repositorio.
