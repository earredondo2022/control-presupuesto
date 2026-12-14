# Mi Presupuesto

PWA personal para iPhone y Android que registra gastos e ingresos **hablando**: *"ayer gasté 20 mil en la feria con la scotia"*, *"hoy cobré mi sueldo"*, *"se cobró el hipotecario 1505"*.

Los datos quedan **solo en el teléfono** (`localStorage`). GitHub Pages solo sirve la app; no hay servidor ni base de datos.

- **App:** https://earredondo2022.github.io/control-presupuesto/

## Tecnologías utilizadas

- **Lenguaje:** TypeScript 5.
- **Framework:** Next.js 15.5 con exportación estática (`output: "export"`) y React 19.1.
- **Estilos:** Tailwind CSS 4.
- **Datos:** `localStorage` del navegador. No hay base de datos ni servidor.
- **Voz:** reconocimiento de voz del navegador (Web Speech API) en Android y el dictado del teclado en iPhone.
- **PWA:** manifiesto de Next (`src/app/manifest.ts`) y service worker propio (`public/sw.js`).
- **Bloqueo con Face ID:** WebAuthn del navegador con una llave de acceso (passkey) del teléfono (`src/lib/bloqueo.ts`). No usa servidor ni servicios externos.
- **Hosting y despliegue:** GitHub Pages, publicado con GitHub Actions (Node 22 en la compilación). Las pruebas corren antes de publicar.
- **Pruebas:** Vitest 5 (pruebas unitarias de `src/lib`).
- **Desarrollo:** Node 24 en local, npm y ESLint 9 (`eslint-config-next`).

## Servicios y costos

Todo usa planes gratuitos y nada puede generar cobros:

| Servicio | Plan | Límite del plan gratis | Si se supera |
|---|---|---|---|
| GitHub (repositorio público) | Free | — | — |
| GitHub Actions | Free | Minutos ilimitados en repositorios públicos | — |
| GitHub Pages | Free | Sitio de hasta 1 GB y unos 100 GB de transferencia al mes (límite blando) | GitHub avisa por correo o limita el sitio; no cobra |

## Cómo funciona

1. Dictas la frase. En iPhone, el botón 🎤 abre el teclado para usar su micrófono (el reconocimiento de voz del navegador se cuelga en la app instalada); en Android usa el reconocimiento del navegador y se corta solo a los 12 segundos.
2. El **intérprete por reglas** (`src/lib/interpretar-reglas.ts`) la convierte en un movimiento en el mismo teléfono, sin internet, usando las palabras clave que defines en Ajustes:
   - palabras de ingreso (suman) y de gasto (restan); si aparecen ambas, gana gasto
   - apodos de cada banco ("la scotia", "cuenta rut")
   - palabras por categoría, por hijos y por compromiso
   - fechas (`src/lib/fechas.ts`): hoy, ayer, anteayer, hace 3 días, el lunes, el 28, el 28 de noviembre, 28/11… nunca a futuro
3. Revisas la tarjeta de confirmación (muestra si suma o resta y la fecha entendida), corriges si hace falta y guardas.

Patrón recomendado: **cuándo + gasté/cobré + monto + en qué + qué cuenta**.

**Traspasos entre tus cuentas**: *"pasé 300 mil de la scotia al bci"*, *"transferí 400 mil al bci"*. Mueven plata de un banco a otro sin cambiar el total; no cuentan como gasto ni ingreso. Si se nombra un solo banco como origen (*"transferí 20 mil de banco de chile a Daniela"*), es un gasto a otra persona.

## Pestañas

- **Registrar**: dictado y confirmación.
- **Calendario**: días con ingresos y gastos, detalle del día, saldo por banco (con sus movimientos del mes) y gastos por categoría (con total de hijos).
- **Proyección**: mes a mes, compromisos pagados / pendientes / sin registrar / proyectados, gastos variables agrupados (se despliegan uno a uno), sobrante del mes, saldo estimado al cierre y tabla completa tipo planilla.
- **Ajustes**: bancos (con el saldo de hoy y cuadre de diferencias), palabras clave, hijos, categorías, compromisos, respaldo y bloqueo con Face ID.

**Fijo o variable al registrar**: en la tarjeta de confirmación, la casilla *Se repite todos los meses* crea un compromiso nuevo (con cuotas opcionales: *"cuota 3 de 24"*). Se marca sola con *"todos los meses"*, *"mensual"*, *"en 12 cuotas"*. Con *"de 300.000 en 6 cuotas"* el monto se toma como total y se divide; con *"12 cuotas de 45 mil"* es lo que se paga por cuota.

**Montos que cambian (UF)**: el ✎ junto al monto de un compromiso no pagado (pendientes del mes, cuadro del mes en Proyección o una celda de la tabla completa) cambia el monto de ese mes; con *Usar también para los meses siguientes* pasa a ser el nuevo monto habitual desde ese mes, y los meses anteriores conservan el suyo. Un pago ya registrado se corrige desde su detalle (*Cambiar monto*).

**Terminar un compromiso**: en Ajustes → Compromisos (*Dar por terminado*: último pago este mes o ya no se paga desde este mes) o desde un pendiente (*Ya no se paga*). Los terminados quedan aparte con su historial y se pueden reactivar.

**Compromisos**: pagos e ingresos fijos (dividendos, créditos en cuotas, servicios, sueldo, arriendos). Cada uno tiene día de pago o fecha variable, cuenta, frecuencia (mensual, ciertos meses, una vez), desde/hasta, pausa, cuotas (avanzan solas) y la opción de contarlo para el mes siguiente.

**Movimientos por banco**: en Calendario → *Saldo por banco*, al tocar un banco se despliegan sus ingresos, gastos y traspasos del mes que se está viendo, ordenados por fecha (el botón ⇅ cambia entre más recientes o más antiguos primero). Cada movimiento muestra con su signo si entró (+) o salió (−) de ese banco y el saldo que quedó después; un traspaso suma en el banco que lo recibe y resta en el que lo envía. Arriba va el saldo al iniciar el mes y abajo lo que entró, lo que salió y el saldo final. Con ‹ › se cambia de mes.

**Cuadre de saldo**: al corregir el saldo de un banco, la diferencia con lo esperado se puede registrar como "gasto sin detalle", para que quede visible en Gastos variables.

**Bloqueo con Face ID**: en Ajustes → *Bloqueo con Face ID* → *Activar*. Se crea una llave de acceso de este sitio ("Bloqueo de Mi Presupuesto") en la app Contraseñas del iPhone. Desde ahí la app pide Face ID al abrirla y al volver a ella después de 1 minuto en segundo plano. Para desactivarlo también hay que identificarse. Es una barrera para quien tome el teléfono desbloqueado: los datos siguen guardados sin cifrar, y la llave no viaja en el respaldo (es de cada teléfono). En Android usa la huella o el bloqueo de pantalla.

**Si falla Face ID**, el código es el mismo con el que se desbloquea el iPhone (la app no tiene código propio):

1. El iPhone vuelve a intentar con Face ID.
2. Si falla otra vez, ofrece **ingresar el código**: se escribe el código del iPhone y la app se desbloquea.
3. Si se toca *Cancelar*, la app muestra "Se canceló o no se pudo verificar"; basta tocar **Desbloquear con Face ID** de nuevo.
4. Si se borró la llave en Contraseñas, el desbloqueo falla siempre: en la pantalla de bloqueo, *¿Borraste la llave de acceso en Contraseñas? Crear una nueva* crea otra (pide Face ID o el código del iPhone).

El código lo verifica el iPhone; la app nunca lo ve ni lo guarda. Si se cambia el código del iPhone, la app usa el nuevo sin hacer nada.

## Respaldo

**Ajustes → Respaldo**: *Descargar* guarda un archivo `presupuesto-AAAA-MM-DD.json` con todo (configuración y movimientos); *Restaurar* lo carga y reemplaza lo que hay en el teléfono. Sirve para pasar los datos a otro teléfono o recuperarlos.

## Desarrollo

```powershell
npm install
npm run dev
```

Abre http://localhost:3000.

## Pruebas

```powershell
npm test
```

Corre las pruebas unitarias con Vitest (`src/lib/*.test.ts`): saldos y movimientos por banco, fechas dichas, intérprete por reglas y compromisos (cuotas, estados y proyección). No necesitan internet, navegador ni cuentas. `npm run test:watch` las vuelve a correr al guardar. Se corren antes de cada commit y también en GitHub Actions antes de publicar: si una falla, no se publica.

## Publicación (GitHub Pages)

Cada `push` a `main` ejecuta `.github/workflows/publicar.yml`: corre las pruebas, compila el sitio estático (`next build` → `out/`) y lo publica en GitHub Pages bajo `/control-presupuesto/`.

Configuración única en GitHub: **Settings → Pages → Source: GitHub Actions**.

## Datos personales

La carpeta `datos-personales/` (planilla, script de importación y respaldos) está excluida de git y **nunca** se sube.

## Estructura

- `src/app/page.tsx` y `src/components/`: pantallas
- `src/lib/interpretar-reglas.ts` y `src/lib/fechas.ts`: intérprete por reglas
- `src/lib/compromisos.ts`: cuotas, frecuencias y proyección mensual
- `src/lib/saldos.ts`: saldos y movimientos por banco (cartola del mes)
- `src/lib/*.test.ts` y `vitest.config.mts`: pruebas unitarias
- `src/lib/almacen.ts`: almacenamiento local y respaldo
- `src/lib/bloqueo.ts` y `src/components/Bloqueo.tsx`: bloqueo con Face ID (WebAuthn)
- `src/lib/tipos.ts`: modelo de datos y configuración inicial
- `src/app/manifest.ts`, `public/sw.js`, `public/icon-*.png`: PWA
