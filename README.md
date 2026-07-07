# A. Cost Tracker

Sistema interno de gestión de costos, pagos y liquidaciones para la agencia. Registra los pagos que ingresan, los costos fijos y gastos, quién recibe y quién paga cada cosa, y calcula automáticamente cuánto le tiene que transferir un socio al otro en cada corte.

## Cómo se usa

```bash
npm install        # solo la primera vez
npm run dev        # abre la app en http://localhost:5173
```

Para uso "producción" local (una sola terminal, sin hot-reload):

```bash
npm run build
npm start          # sirve la app en http://localhost:4141
```

## Conceptos

- **Clientes**: cada cliente tiene su fee, moneda, deducciones habituales, quién suele recibir el pago, fecha de inicio, mes de 1er cobro (mes vencido) y cadencia (mensual o cada N meses). El sistema genera el fee de cada cliente activo como un pago **"Por cobrar"** en los meses que le corresponden según su cadencia. Al darse de baja un cliente, se desactiva y deja de generar cobros.
- **Cotización EUR**: se configura globalmente en Configuración. Se aplica a los cobros y costos fijos que se generan de ahí en adelante; cada ítem guarda la cotización con la que se creó, y las liquidaciones muestran el TC usado por cada ítem en EUR.
- **Pagos**: ciclo mensual — *Por cobrar* (se generó el fee, la plata no entró) → *Por liquidar* (se registró la fecha de cobro) → *Liquidado* (entró en un corte). Al registrar el cobro se puede ajustar monto real, tipo de cambio, deducciones y quién lo recibió. También se pueden cargar pagos manuales fuera de los fees.
- **Costos fijos**: se definen una vez como plantilla; el sistema genera la instancia de cada mes automáticamente al abrir la app.
- **Gastos variables**: se cargan a mano cuando ocurren, indicando quién los pagó.
- **Liquidaciones**: cortes por mes. Se elige el mes a liquidar (preselecciona sus cobros y gastos; se pueden sumar ítems de otros meses) y el sistema calcula la ganancia neta, el reparto (50/50 por defecto, configurable) y **quién le transfiere cuánto a quién**, según lo que cada socio recibió en su cuenta y pagó de su bolsillo. Lo liquidado no entra en cortes futuros; lo no cobrado queda esperando su fecha de pago. Una liquidación se puede anular y sus ítems vuelven a pendiente.

## Datos

En local todo se guarda en `data/db.json` (no se sube al repo). Ese archivo **es** la base de datos: hacé copias de respaldo periódicas (basta con copiar el archivo).

## Deploy en Vercel

El repo está listo para Vercel: la API corre como serverless function (`api/index.js`) y el frontend se sirve desde el CDN (`vercel.json`).

1. En [vercel.com](https://vercel.com) → **Add New Project** → importar el repo `eugenio-nielsen/audiency-cost-tracker`. La configuración de build la toma de `vercel.json`, no hay que tocar nada.
2. **Storage**: en la pestaña *Storage* del proyecto → **Create Database** → *Upstash Redis* (plan free). Al conectarla al proyecto, Vercel crea solas las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`, que el servidor detecta automáticamente. Sin esto, el deploy no puede guardar datos.
3. **Contraseña**: en *Settings → Environment Variables* agregar `APP_PASSWORD` con la clave que quieran compartir entre los dos. La app la pide al entrar (queda guardada en el navegador). Sin esta variable la app queda abierta a cualquiera que tenga la URL.
4. Redeploy después de agregar las variables.

**Migrar los datos locales al deploy** (una sola vez):

```bash
curl -X POST https://TU-APP.vercel.app/api/import \
  -H "Content-Type: application/json" \
  -H "x-app-key: TU_PASSWORD" \
  --data-binary @data/db.json
```

## Estructura

- `server/app.js` — la API Express (todas las rutas)
- `server/index.js` — arranque local (puerto 4141, configurable con `API_PORT`)
- `api/index.js` — entrada serverless para Vercel
- `client/` — frontend React + Vite
- `shared/settle.js` — motor de cálculo de liquidaciones, compartido entre servidor y cliente
- `data/db.json` — base de datos local (se crea sola al primer uso); en Vercel se usa Upstash Redis
