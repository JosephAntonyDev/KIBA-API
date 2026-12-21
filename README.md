# KIBA-API

API de torneos 1v1, ligas y sorteos para clanes. Proyecto independiente en TypeScript con Hono, Zod, Cloudflare Workers y D1. Producción usa Firebase Authentication y D1. El Worker queda fijado a la cuenta de KIBA.

## Integración con Firebase

En el frontend habilita el dominio de la web en Authentication, inicia sesión con Google o correo y contraseña y usa `await user.getIdToken()` del SDK web en cada petición. Envía el resultado como `Authorization: Bearer <ID token>`. Nunca envíes contraseñas a KIBA. El Worker valida firma, emisor, proyecto, tiempos y proveedor. No comprueba revocación anticipada ni exige correo verificado.

- GET /v1/me crea o devuelve el perfil. Para PUT envía revision, name, bio, avatar, cover, favorites (IDs de juegos) y sound (booleano). Omite id.
- La identidad se deriva del UID verificado. Los invitados locales y los datos del mockup no se importan automáticamente.
- Workers Builds ejecuta npm run build y npx wrangler deploy en main. GET /health o el primer acceso autenticado inicializan las tablas resources y event_links y los índices parciales del catálogo mediante 0002 a 0005. Las futuras migraciones deben aplicarse explícitamente.
- CORS permite el origen FRONTEND_ORIGIN. El límite por IP es de 100 solicitudes por minuto por ubicación de Cloudflare.

## Desarrollo

Con Node.js 24 y npm, desde la raíz de este repositorio ejecuta

```sh
npm ci
npm run db:local
npm run dev
```

El Worker escucha en http://127.0.0.1:8787. La base local queda en `.wrangler/`. Solo npm run dev habilita AUTH_MODE=local para invitados. El comando `npm run build` comprueba tipos y genera un paquete de prueba sin publicarlo.

## Primer sorteo en PowerShell

Con el Worker activo, abre otra terminal y ejecuta

```powershell
$api = "http://127.0.0.1:8787"
Invoke-RestMethod "$api/health"
$session = Invoke-RestMethod "$api/v1/sessions" -Method Post
$headers = @{ Authorization = "Bearer $($session.token)" }
$draft = @{
  title = "Copa del clan"
  format = "wheel"
  game = "mlbb"
  players = @("Nolan", "Sun", "Alpha")
  prizes = @("500 diamantes", "250 diamantes")
} | ConvertTo-Json
$event = Invoke-RestMethod "$api/v1/events" -Headers $headers -Method Post -ContentType "application/json" -Body $draft
$url = "$api/v1/events/$($event.data.id)"
$body = @{revision = $event.revision} | ConvertTo-Json
$draw = Invoke-RestMethod "$url/draw" -Method Post -Headers $headers -ContentType "application/json" -Body $body
$draw.data.awards
```

## Contrato HTTP

Las rutas de clanes y eventos requieren `Authorization: Bearer <token>`. Usa JSON para los cuerpos. Las respuestas individuales contienen `data` y `revision`. Las listas devuelven hasta 20 elementos por página, ordenados por identificador. Para continuar usa `?after=<último id>`.

| Método | Ruta | Operación |
| --- | --- | --- |
| GET, POST, DELETE | /v1/events/:id/share | Consultar, activar o revocar el enlace del organizador |
| GET | /v1/public/clans/:id | Nombre, logo, portada e integrantes mientras el clan tenga eventos públicos. Filtra sus eventos con ?clan=UUID en el catálogo |
| GET | /v1/public/events | Catálogo sin sesión, 12 por página. Usa type=todos, torneos o sorteos y before=next para continuar. Filtros opcionales combinables con q (evento, clan o juego), game (ID o nombre del catálogo) y status (Pendiente, En curso, Finalizado) |
| GET | /v1/public/:token | Vista de espectador mediante enlace del creador o ID de evento público. Con ?live=1 recibe SSE con renovación periódica |
| GET | /health | Comprobar D1 |
| POST | /v1/sessions | Crear sesión temporal de invitado solo en local |
| POST, GET | /v1/clans | Crear o listar clanes |
| GET, PUT | /v1/clans/:id | Consultar o sustituir el clan |
| POST, GET | /v1/events | Crear o listar eventos |
| GET, PUT, DELETE | /v1/events/:id | Consultar, cambiar detalles o eliminar |
| PATCH | /v1/events/:id/participants | Agregar, renombrar o quitar un jugador |
| POST | /v1/events/:id/draw | Girar la ruleta |
| POST | /v1/events/:id/results | Registrar el ganador de un duelo |
| POST | /v1/events/:id/undo | Deshacer el último duelo con revision |
| POST | /v1/events/:id/reset | Borrar resultados y conservar participantes y premios |

- Los clanes requieren `name` y `members`. Los campos opcionales `cover` y `logo` aceptan identificadores del catálogo.
- Para crear un evento elige `wheel`, `cup`, `league` o `mixed`. Admite de 2 a 50 jugadores. Si envías `clanId` sin `players`, se copia la plantilla del clan. Para un puesto sin premio usa una cadena vacía en `prizes`.
- Las ligas aceptan `plan` con `opponents`, `target` y `minutes`. Cero rivales representa todos contra todos. La meta es múltiplo de tres o cero para puntaje final. En modo mixto indica `qualifiers` con una potencia de dos menor al número de jugadores.
- Para actualizar un evento envía título, juego, premios y opcionalmente portada y plan de liga antes del primer duelo. Para participantes usa `kind` con `add`, `rename` o `remove`, `name` para el nombre anterior e `input` para el nuevo.
- Consulta `board` en el detalle del torneo para obtener los duelos. Envía `matchId` y `winner` a la ruta de resultados. La API comprueba el cruce y calcula la clasificación.
- Incluye la última `revision` en el cuerpo de toda modificación, incluido DELETE. El giro y el reinicio solo necesitan ese campo. Ante un 409 vuelve a consultar el estado antes de decidir si corresponde otra acción.

## Arquitectura hexagonal

- `core/` contiene las reglas de negocio independientes de HTTP y D1, adaptadas del prototipo KIBA.
- `src/modules/` agrupa sesiones, clanes, eventos, sorteos y torneos. Los casos de uso reciben puertos de repositorio o funciones como la fuente de aleatoriedad.
- `src/shared/ports.ts` define el contrato del repositorio. El adaptador D1 guarda cada agregado en un documento JSON por organizador y comprueba la revisión en la misma escritura.
- `src/index.ts` compone las dependencias y monta los adaptadores HTTP. Solo el servidor elige y persiste los ganadores de la ruleta.

## Pruebas y alcance

`npm test` ejecuta pruebas de integración con Miniflare y D1 temporal. `npm run check` valida los tipos.

Las sesiones locales expiran a los 30 días. En producción sigue pendiente definir la política de retención y conectar la interfaz.

POST y PUT de eventos aceptan `visibility` con `public` o `private`. Los eventos anteriores y las altas sin visibilidad son privados. Al pasar a privado se cierra el acceso por ID, incluso en directo. El enlace generado en Compartir es independiente y se puede revocar. Para retirar todo acceso devuelve el evento a privado y desactiva el enlace.

PUT /v1/me requiere username de 4 a 20 caracteres ASCII alfanuméricos o guiones bajos. La migración 0006 reserva los nombres sin distinguir mayúsculas. Los perfiles pendientes conservan su alias y completan el alta en el siguiente acceso. Firebase Auth gestiona los correos con una cuenta por correo.

/v1/invites ofrece invitaciones autenticadas por usuario o enlace de siete días. La aceptación vincula la cuenta al clan sin permisos de administración. DELETE /v1/invites/:clan/link invalida el enlace vigente.

El creador consulta GET /v1/invites/:clan/access y cancela o expulsa con DELETE en /pending/:id o /members/:id. Una expulsión impide volver con enlaces hasta que el creador envíe una nueva invitación personal. DELETE /v1/invites/:clan/leave permite salir voluntariamente.
