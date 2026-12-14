# Guía de Telegram: bot multiusuario + Mini App

## Cómo funciona

```
Persona en Telegram (chat privado)
        │
        ├── Bot: botones, tareas, compras y recordatorios
        │
        └── Mini App: la misma cuenta, con pantalla táctil
                        │
                   API con initData firmado
                        │
              PostgreSQL, datos por telegram_id
```

Cualquier persona puede pulsar **Iniciar**. Su cuenta se crea
sola la primera vez y sus tareas quedan separadas de las de
las demás. No hay contraseña ni lista de personas permitidas.

El `@usuario` real del bot no está en este repositorio. Para
verlo o cambiarlo: Telegram → **@BotFather** → `/mybots` →
elige el bot.

## 1. Crear o revisar el bot

1. Abre **@BotFather** en Telegram.
2. Para uno nuevo escribe `/newbot` y elige nombre y `@usuario`.
3. Guarda el token en un sitio seguro. Será `BOT_TOKEN`.
4. No pegues el token en GitHub, en un chat ni en capturas.

Si el bot ya existe, entra en `/mybots` y revisa su nombre,
`@usuario` y botón de menú. No hace falta crear otro.

## 2. Base de datos

Crea una PostgreSQL, por ejemplo en Neon, y guarda su cadena
de conexión como `DATABASE_URL`. Bot, API y Mini App deben
usar exactamente la misma base para ver los mismos datos.

```bash
npm install
cp .env.example .env
# Rellena BOT_TOKEN y DATABASE_URL
npm run init-db
```

`OWNER_ID` ya no es obligatorio. Si lo dejas configurado,
solo marca a la persona administradora y permite migrar sus
datos locales antiguos; no impide que otras personas lo usen.

## 3. Arrancar el bot

```bash
npm start
```

Debe quedar encendido 24/7 para enviar recordatorios y el
resumen diario. Solo un proceso puede leer mensajes del bot;
si hay dos, Telegram devuelve errores 409.

## 4. Mini App

La forma más simple es servir bot, API y Mini App desde el
mismo proceso con `PORT`, como en Render. La URL pública debe
ser HTTPS.

En @BotFather:

1. `/mybots`
2. Elige el bot.
3. **Bot Settings → Menu Button**.
4. Texto: `Abrir Secretario`.
5. URL: la dirección HTTPS pública del servicio.

Si la Mini App vive en otro sitio, configura `MINI_APP_URL`
con esa URL HTTPS y usa la misma `DATABASE_URL` y el mismo
`BOT_TOKEN` en la API, porque el `initData` se valida con el
token del bot.

## 5. Probar con dos personas

1. Persona A: `/start`, crea una tarea y un recordatorio.
2. Persona B: `/start` desde otra cuenta de Telegram.
3. B no debe ver la tarea de A.
4. B crea su propia compra.
5. Cada recordatorio debe llegar solo a su dueño.
6. Prueba `/zona Europe/Madrid` y `/resumen 8` en una cuenta.

## Comandos

```
/start              Crear la cuenta y ver el menú
/help               Ayuda
/app                Botón de la Mini App
/zona               Ver tu zona horaria
/zona Europe/Madrid Cambiar tu zona horaria
/resumen            Ver el resumen ahora
/resumen 8          Recibirlo cada día a las 8
/resumen off        Apagar el resumen diario
/id                 Tu ID numérico de Telegram
```

## Problemas frecuentes

- **No responde:** revisa que el proceso esté encendido y que
  no haya otro proceso con el mismo bot.
- **La Mini App dice que la abras desde el bot:** el
  `initData` falta, caducó o el `BOT_TOKEN` de la API no es
  el del bot.
- **No llegan recordatorios:** el servidor estaba dormido o
  apagado. Al despertar, los vencidos se envían.
- **La hora sale cambiada:** cada persona puede fijar la suya
  con `/zona Ciudad/Zona`, por ejemplo `/zona America/Havana`.
