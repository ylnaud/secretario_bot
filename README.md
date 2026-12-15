<div align="center">

**English** · [Español](README.es.md)

# 📝 Secretario Bot

### Your tasks, reminders and shopping list — right inside Telegram.

[![Try the bot](https://img.shields.io/badge/Telegram-Try%20the%20bot-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/misecretariofacil_bot)
[![GitHub stars](https://img.shields.io/github/stars/ylnaud/secretario_bot?style=for-the-badge)](https://github.com/ylnaud/secretario_bot/stargazers)

**[▶ Try @misecretariofacil_bot](https://t.me/misecretariofacil_bot)**

</div>

Secretario Bot is a multi-user personal secretary for Telegram. Open a private chat, tap **Start**, and keep your own tasks, reminders and shopping list without creating another account or password. Each person sees only their own data.

> The project documentation is available in English and Spanish. The bot interface is currently in Spanish; an English interface is a welcome contribution.

## ✨ What it does

- ✅ **Tasks** — create, view and complete pending tasks.
- ⏰ **Reminders** — one-off or repeating daily, weekly or monthly.
- 🛒 **Shopping list** — keep purchases separate from everyday tasks.
- 📱 **Telegram Mini App** — manage tasks, reminders and shopping with buttons inside Telegram.
- 🌍 **Your own time zone** — new users start in `Atlantic/Canary` and can change it with `/zona Europe/Madrid`.
- ☀️ **Daily summary** — receive your day at the hour you choose with `/resumen 8`; turn it off with `/resumen off`.
- 🔐 **Private by design** — Telegram identifies each person, data is separated by `telegram_id`, and the bot does not work in groups.
- 🛡️ **Anti-abuse limits** — message, API and pending-item limits protect the shared service.

## 🚀 Quick example

1. Open [@misecretariofacil_bot](https://t.me/misecretariofacil_bot) in a private Telegram chat.
2. Tap **Start** or send `/start`.
3. Use the buttons **➕ Nueva tarea**, **📋 Mis tareas**, **⏰ Recordatorio** and **🛒 Compras**, or write naturally in Spanish:

   ```text
   Mañana a las 9 llamar al banco
   ```

4. Open the Mini App with **📱 Abrir app** whenever buttons are easier than chat.

No extra password is needed: Telegram provides the identity and the server keeps every user's records separate.

## 🧩 How it works

```text
Telegram chat ─┐
               ├── Node.js + Telegraf ── PostgreSQL (Neon)
Mini App ──────┘          │
                          └── reminders + daily summaries
```

- **Runtime:** Node.js
- **Bot framework:** Telegraf
- **Database:** PostgreSQL, currently hosted on Neon for the public bot
- **Hosting:** Render for the bot, API and Mini App in one process
- **Data model:** every task, reminder, shopping item, time zone and summary setting belongs to one Telegram user

## 🛠️ Run your own copy

You need a bot token from [@BotFather](https://t.me/BotFather) and a PostgreSQL database.

```bash
npm install
cp .env.example .env
# Fill in BOT_TOKEN and DATABASE_URL in .env
npm run init-db
npm start
```

Configuration is read from environment variables. Never commit real values or paste them into a chat.

| Variable | Required | Purpose |
|---|---:|---|
| `BOT_TOKEN` | Yes | Token issued by @BotFather |
| `DATABASE_URL` | Yes | PostgreSQL shared by the bot, API and Mini App |
| `DEFAULT_TIMEZONE` | No | Initial time zone for new users; defaults to `Atlantic/Canary` |
| `ADMIN_ID` or `OWNER_ID` | No | Identifies the administrator and helps migrate older data; it does not block other users |
| `MINI_APP_URL` | No | Public HTTPS URL when the Mini App is served elsewhere |
| `REMINDER_INTERVAL_MS` | No | How often due reminders are checked |
| `PORT` | No | When set, the same process also serves the API and Mini App |
| `TELEGRAM_INIT_DATA_MAX_AGE_SECONDS` | No | Mini App authentication lifetime; defaults to `86400` |

`TIMEZONE` is still accepted as the older name for `DEFAULT_TIMEZONE`.

Only one process may poll Telegram for the same bot. For reminders to arrive on time, that process needs to stay online 24/7.

### Deployment guides

- [TELEGRAM_SETUP.md](TELEGRAM_SETUP.md) — create the bot and connect the Mini App.
- [RENDER.md](RENDER.md) — deploy the bot, API and Mini App together on Render.
- [TERMUX.md](TERMUX.md) — run it on Android with Termux.

> **Free-hosting note:** the public bot runs on Render's free tier, which can sleep after inactivity. If the first reply takes a little while, the service may be waking up; reminders can also be delayed while it sleeps.

## 🧪 Tests

```bash
npm test
```

The test suite uses a fake token and does not need a database.

## 🤝 Contributing

Issues and pull requests are welcome — especially an English bot interface, clearer onboarding, accessibility improvements and tests. Please keep secrets out of issues, commits and screenshots.

If Secretario Bot saves you a forgotten task or a forgotten purchase, a ⭐ on GitHub helps other people discover it. Thank you!
