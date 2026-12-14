# Secretario Personal para Telegram

Secretario multiusuario para Telegram: cualquier persona puede
abrir el bot en un chat privado, pulsar **Iniciar** y guardar
sus propias tareas, compras y recordatorios. Cada persona ve
solo sus datos.

También incluye una Mini App dentro de Telegram para ver y
crear tareas, recordatorios y compras con botones.

## Cómo lo usa una persona

1. Busca el bot en Telegram y abre un chat privado.
2. Pulsa **Iniciar** o escribe `/start`.
3. Usa los botones **Nueva tarea**, **Mis tareas**,
   **Recordatorio** y **Compras**, o escribe algo como
   `Mañana a las 9 llamar al banco`.
4. Si quiere, abre la Mini App con **📱 Abrir app**.
5. Con `/zona Europe/Madrid` puede cambiar su zona horaria.
   Por defecto se usa `Atlantic/Canary`.
6. Con `/resumen 8` recibe cada día a las 8, en su zona, un
   resumen de tareas y compras. `/resumen off` lo apaga.

No hace falta crear contraseña: Telegram identifica a cada
persona y el servidor guarda sus datos separados por su
`telegram_id`. Por privacidad, el bot no trabaja en grupos.

> El nombre `@usuario` real del bot no está guardado en este
> repositorio. Se consulta en Telegram, en **@BotFather →
> `/mybots`**, eligiendo el bot.

## Qué guarda

- Tareas pendientes y completadas.
- Recordatorios únicos o repetidos cada día, semana o mes.
- Lista de compras.
- Hora del resumen diario y zona horaria de cada persona.

Límites antiabuso por defecto: 20 mensajes por minuto en el
bot, 120 peticiones por minuto en la API, 200 tareas pendientes
y 200 compras pendientes por persona.

## Variables necesarias

Copia `.env.example` a `.env` para desarrollo local o rellena
las variables en el panel del servidor. Nunca subas valores
reales a GitHub ni los pegues en un chat.

| Variable | Obligatoria | Para qué |
|---|---:|---|
| `BOT_TOKEN` | Sí | Token que da @BotFather al crear el bot |
| `DATABASE_URL` | Sí | PostgreSQL compartida por bot, API y Mini App |
| `DEFAULT_TIMEZONE` | No | Zona inicial de usuarios nuevos; por defecto `Atlantic/Canary` |
| `ADMIN_ID` u `OWNER_ID` | No | Solo identifica a la persona administradora y ayuda a migrar datos antiguos; ya no bloquea el uso |
| `MINI_APP_URL` | No | URL HTTPS pública de la Mini App si no se sirve desde el mismo proceso |
| `REMINDER_INTERVAL_MS` | No | Cada cuánto se buscan recordatorios vencidos |
| `PORT` | No | Si existe, el proceso sirve también Mini App y API |
| `TELEGRAM_INIT_DATA_MAX_AGE_SECONDS` | No | Caducidad del acceso de la Mini App; por defecto 86400 |

`TIMEZONE` se sigue aceptando como nombre antiguo de
`DEFAULT_TIMEZONE`.

## Ponerlo en marcha

```bash
npm install
cp .env.example .env
# Rellena BOT_TOKEN y DATABASE_URL en .env
npm run init-db
npm start
```

El bot también crea/actualiza las columnas que necesita al
arrancar, sin borrar datos existentes.

Para que los recordatorios lleguen siempre, el proceso debe
estar encendido 24/7 en un servidor o en un móvil con Termux.
Solo puede haber un proceso leyendo mensajes del mismo bot.

Guías:

- [TELEGRAM_SETUP.md](TELEGRAM_SETUP.md): crear el bot y conectar la Mini App.
- [RENDER.md](RENDER.md): desplegar bot, API y Mini App juntos.
- [TERMUX.md](TERMUX.md): ejecutarlo en Android.

## Pruebas

```bash
npm test
```

Las pruebas usan un token falso y no necesitan base de datos.
