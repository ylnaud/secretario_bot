<div align="center">

[English](README.md) · **Español**

# 📝 Secretario Bot

### Tus tareas, recordatorios y lista de la compra, dentro de Telegram.

[![Probar el bot](https://img.shields.io/badge/Telegram-Probar%20el%20bot-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/misecretariofacil_bot)
[![Estrellas en GitHub](https://img.shields.io/github/stars/ylnaud/secretario_bot?style=for-the-badge)](https://github.com/ylnaud/secretario_bot/stargazers)

**[▶ Probar @misecretariofacil_bot](https://t.me/misecretariofacil_bot)**

</div>

Secretario Bot es un secretario personal multiusuario para Telegram. Abre un chat privado, pulsa **Iniciar** y guarda tus propias tareas, recordatorios y lista de la compra sin crear otra cuenta ni otra contraseña. Cada persona ve solo sus datos.

> La documentación del proyecto está en inglés y español. La interfaz del bot está actualmente en español; una interfaz en inglés es una contribución bienvenida.

## ✨ Qué hace

- ✅ **Tareas** — crea, consulta y completa tareas pendientes.
- ⏰ **Recordatorios** — únicos o repetidos cada día, semana o mes.
- 🛒 **Lista de la compra** — separa las compras de las tareas diarias.
- 📱 **Mini App de Telegram** — gestiona tareas, recordatorios y compras con botones dentro de Telegram.
- 🌍 **Tu zona horaria** — las personas nuevas empiezan en `Atlantic/Canary` y pueden cambiarla con `/zona Europe/Madrid`.
- ☀️ **Resumen diario** — recibe tu día a la hora que elijas con `/resumen 8`; apágalo con `/resumen off`.
- 🔐 **Privado por diseño** — Telegram identifica a cada persona, los datos se separan por `telegram_id` y el bot no trabaja en grupos.
- 🛡️ **Límites antiabuso** — límites de mensajes, peticiones API y elementos pendientes protegen el servicio compartido.

## 🚀 Ejemplo rápido

1. Abre [@misecretariofacil_bot](https://t.me/misecretariofacil_bot) en un chat privado de Telegram.
2. Pulsa **Iniciar** o escribe `/start`.
3. Usa los botones **➕ Nueva tarea**, **📋 Mis tareas**, **⏰ Recordatorio** y **🛒 Compras**, o escribe de forma natural:

   ```text
   Mañana a las 9 llamar al banco
   ```

4. Abre la Mini App con **📱 Abrir app** cuando los botones sean más cómodos que el chat.

No hace falta otra contraseña: Telegram aporta la identidad y el servidor mantiene separados los datos de cada persona.

## 🧩 Cómo funciona

```text
Chat de Telegram ─┐
                  ├── Node.js + Telegraf ── PostgreSQL (Neon)
Mini App ─────────┘          │
                             └── recordatorios + resúmenes diarios
```

- **Ejecución:** Node.js
- **Framework del bot:** Telegraf
- **Base de datos:** PostgreSQL; el bot público usa actualmente Neon
- **Alojamiento:** Render para el bot, la API y la Mini App en un mismo proceso
- **Modelo de datos:** cada tarea, recordatorio, compra, zona horaria y ajuste de resumen pertenece a una sola persona de Telegram

## 🛠️ Ejecuta tu propia copia

Necesitas un token de bot de [@BotFather](https://t.me/BotFather) y una base de datos PostgreSQL.

```bash
npm install
cp .env.example .env
# Rellena BOT_TOKEN y DATABASE_URL en .env
npm run init-db
npm start
```

La configuración se lee de variables de entorno. Nunca subas valores reales a GitHub ni los pegues en un chat.

| Variable | Obligatoria | Para qué |
|---|---:|---|
| `BOT_TOKEN` | Sí | Token que entrega @BotFather |
| `DATABASE_URL` | Sí | PostgreSQL compartida por el bot, la API y la Mini App |
| `DEFAULT_TIMEZONE` | No | Zona inicial de usuarios nuevos; por defecto `Atlantic/Canary` |
| `ADMIN_ID` u `OWNER_ID` | No | Identifica a la persona administradora y ayuda a migrar datos antiguos; no bloquea a otras personas |
| `MINI_APP_URL` | No | URL HTTPS pública si la Mini App se sirve desde otro sitio |
| `REMINDER_INTERVAL_MS` | No | Cada cuánto se buscan recordatorios vencidos |
| `PORT` | No | Si existe, el mismo proceso sirve también la API y la Mini App |
| `TELEGRAM_INIT_DATA_MAX_AGE_SECONDS` | No | Caducidad del acceso de la Mini App; por defecto `86400` |

`TIMEZONE` se sigue aceptando como nombre antiguo de `DEFAULT_TIMEZONE`.

Solo un proceso puede leer los mensajes de Telegram del mismo bot. Para que los recordatorios lleguen a tiempo, ese proceso debe estar encendido 24/7.

### Guías de despliegue

- [TELEGRAM_SETUP.md](TELEGRAM_SETUP.md): crear el bot y conectar la Mini App.
- [RENDER.md](RENDER.md): desplegar juntos el bot, la API y la Mini App en Render.
- [TERMUX.md](TERMUX.md): ejecutarlo en Android con Termux.

> **Nota sobre el alojamiento gratuito:** el bot público funciona en el plan gratuito de Render, que puede dormirse tras un tiempo sin actividad. Si la primera respuesta tarda un poco, el servicio puede estar despertando; los recordatorios también pueden retrasarse mientras duerme.

## 🧪 Pruebas

```bash
npm test
```

Las pruebas usan un token falso y no necesitan base de datos.

## 🤝 Contribuir

Los issues y pull requests son bienvenidos, especialmente una interfaz del bot en inglés, una bienvenida más clara, mejoras de accesibilidad y pruebas. Mantén los secretos fuera de issues, commits y capturas.

Si Secretario Bot te ahorra una tarea o una compra olvidada, una ⭐ en GitHub ayuda a que otras personas lo descubran. ¡Gracias!
