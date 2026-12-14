/*
 * BASE DE DATOS MULTIUSUARIO (PostgreSQL / Neon)
 *
 * Cada persona de Telegram tiene su fila en users, localizada
 * por telegram_id. Todas las tareas, compras y ajustes llevan
 * user_id y todas las consultas de una persona filtran por él:
 * conocer el id numérico de una tarea ajena no permite verla,
 * completarla ni borrarla.
 *
 * OWNER_ID ya no bloquea el uso. Si sigue configurado, solo
 * identifica opcionalmente a la persona administradora y sirve
 * para la migración antigua de datos locales.
 */

const sql = require('./lib/db');
const tiempo = require('./tiempo');
const {
    DEFAULT_TIMEZONE,
    normalizeTimeZone,
    cleanText,
    parsePositiveIntegerId,
    isValidRecurrence,
    parseIsoDate
} = require('./lib/validation');

const ADMIN_ID =
    process.env.ADMIN_ID || process.env.OWNER_ID || '';

const MAX_PENDING_TASKS =
    Number(process.env.MAX_PENDING_TASKS_PER_USER) || 200;
const MAX_PENDING_SHOPPING =
    Number(process.env.MAX_PENDING_SHOPPING_PER_USER) || 200;

let schemaPromise = null;

/*
====================================================
ESQUEMA
====================================================

Se aplica al arrancar para que un despliegue nuevo no dependa
de acordarse de ejecutar init-db. Todo es IF NOT EXISTS y no
borra datos. db/schema.sql contiene el mismo esquema para
quien prefiera aplicarlo a mano.
*/

async function ensureSchema() {

    if (!schemaPromise) {

        schemaPromise = (async () => {

            await sql`
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    telegram_id VARCHAR(64) NOT NULL UNIQUE,
                    first_name VARCHAR(100),
                    last_name VARCHAR(100),
                    username VARCHAR(100),
                    summary_hour INTEGER,
                    summary_sent_on DATE,
                    timezone TEXT NOT NULL DEFAULT 'Atlantic/Canary',
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `;

            await sql`
                CREATE TABLE IF NOT EXISTS tasks (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL
                        REFERENCES users(id) ON DELETE CASCADE,
                    title TEXT NOT NULL,
                    description TEXT,
                    due_at TIMESTAMPTZ,
                    completed BOOLEAN NOT NULL DEFAULT FALSE,
                    notified BOOLEAN NOT NULL DEFAULT FALSE,
                    recurrence VARCHAR(20),
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `;

            await sql`
                CREATE TABLE IF NOT EXISTS shopping_items (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL
                        REFERENCES users(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    completed BOOLEAN NOT NULL DEFAULT FALSE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `;

            await sql`
                CREATE TABLE IF NOT EXISTS reminders (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL
                        REFERENCES users(id) ON DELETE CASCADE,
                    title TEXT NOT NULL,
                    reminder_at TIMESTAMPTZ NOT NULL,
                    notified BOOLEAN NOT NULL DEFAULT FALSE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                )
            `;

            await sql`
                ALTER TABLE tasks
                ADD COLUMN IF NOT EXISTS recurrence VARCHAR(20)
            `;

            await sql`
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS summary_hour INTEGER
            `;

            await sql`
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS summary_sent_on DATE
            `;

            await sql`
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS timezone TEXT
                NOT NULL DEFAULT 'Atlantic/Canary'
            `;

            await sql`
                UPDATE users
                SET timezone = 'Atlantic/Canary'
                WHERE timezone IS NULL OR timezone = ''
            `;

            await sql`
                CREATE INDEX IF NOT EXISTS tasks_user_pending_due_idx
                ON tasks(user_id, completed, due_at)
            `;

            await sql`
                CREATE INDEX IF NOT EXISTS tasks_due_pending_idx
                ON tasks(completed, notified, due_at)
            `;

            await sql`
                CREATE INDEX IF NOT EXISTS shopping_user_pending_idx
                ON shopping_items(user_id, completed)
            `;

            await sql`
                CREATE INDEX IF NOT EXISTS users_summary_hour_idx
                ON users(summary_hour)
            `;
        })().catch(error => {
            schemaPromise = null;
            throw error;
        });
    }

    return schemaPromise;
}

/*
====================================================
USUARIOS
====================================================
*/

function normalizeUser(row) {

    if (!row) return null;

    return {
        ...row,
        id: Number(row.id),
        telegram_id: String(row.telegram_id),
        telegramId: String(row.telegram_id),
        timezone: normalizeTimeZone(row.timezone, DEFAULT_TIMEZONE),
        summary_hour:
            row.summary_hour === null || row.summary_hour === undefined
                ? null
                : Number(row.summary_hour),
        summary_sent_on: row.summary_sent_on
            ? new Date(row.summary_sent_on).toISOString().slice(0, 10)
            : null
    };
}

async function getOrCreateUser(telegramUser) {

    await ensureSchema();

    const telegramId =
        parsePositiveIntegerId(telegramUser && telegramUser.id);

    if (!telegramId) {
        const error = new Error('Usuario de Telegram inválido');
        error.status = 401;
        throw error;
    }

    const firstName =
        String(telegramUser.first_name || '').slice(0, 100);
    const lastName =
        String(telegramUser.last_name || '').slice(0, 100);
    const username = telegramUser.username
        ? String(telegramUser.username).slice(0, 100)
        : null;

    const rows = await sql`
        INSERT INTO users (
            telegram_id,
            first_name,
            last_name,
            username,
            timezone
        )
        VALUES (
            ${String(telegramId)},
            ${firstName},
            ${lastName},
            ${username},
            ${DEFAULT_TIMEZONE}
        )
        ON CONFLICT (telegram_id)
        DO UPDATE SET
            first_name = COALESCE(
                NULLIF(EXCLUDED.first_name, ''),
                users.first_name
            ),
            last_name = COALESCE(
                NULLIF(EXCLUDED.last_name, ''),
                users.last_name
            ),
            username = COALESCE(EXCLUDED.username, users.username),
            updated_at = NOW()
        RETURNING *
    `;

    return normalizeUser(rows[0]);
}

/*
   Compatibilidad con la migración antigua: devuelve la fila
   de la persona administradora si ADMIN_ID/OWNER_ID existe.
   Ya no se usa para decidir quién puede usar el bot.
*/

async function getOwnerUserId() {

    if (!ADMIN_ID) {
        throw new Error(
            'ADMIN_ID/OWNER_ID no está configurado para la migración'
        );
    }

    const user = await getOrCreateUser({ id: ADMIN_ID });
    return user.id;
}

function assertUserId(userId) {

    const id = parsePositiveIntegerId(userId);

    if (!id) {
        throw new Error('Falta el usuario propietario de los datos');
    }

    return id;
}

function limitError(message) {

    const error = new Error(message);
    error.code = 'LIMIT';
    error.status = 429;
    return error;
}

/*
====================================================
TRADUCCIÓN DE FILAS
====================================================
*/

function toTask(row) {

    return {
        id: Number(row.id),
        user_id: Number(row.user_id),
        telegram_id: row.telegram_id ? String(row.telegram_id) : null,
        timezone: normalizeTimeZone(row.timezone, DEFAULT_TIMEZONE),
        text: row.title,
        title: row.title,
        description: row.description || null,
        due_at: row.due_at,
        done: row.completed,
        completed: row.completed,
        notified: row.notified,
        recurrence: row.recurrence,
        created_at: row.created_at
    };
}

function toShopping(row) {

    return {
        id: Number(row.id),
        user_id: Number(row.user_id),
        item: row.name,
        name: row.name,
        done: row.completed,
        completed: row.completed,
        created_at: row.created_at
    };
}

/*
====================================================
TAREAS
====================================================
*/

async function addTask(userId, text, dueAt = null, recurrence = null, options = {}) {

    const ownerId = assertUserId(userId);
    const clean = cleanText(text, 500);
    const dueDate = parseIsoDate(dueAt);

    if (!clean) {
        throw new Error('La tarea debe tener entre 1 y 500 caracteres');
    }

    if (!isValidRecurrence(recurrence)) {
        throw new Error('La repetición debe ser daily, weekly o monthly');
    }

    if (dueDate === undefined) {
        throw new Error('La fecha de la tarea no es válida');
    }

    if (recurrence && !dueDate) {
        throw new Error('Una tarea que se repite necesita fecha');
    }

    const dueIso = dueDate ? dueDate.toISOString() : null;
    const limit = options.bypassLimit
        ? Number.MAX_SAFE_INTEGER
        : MAX_PENDING_TASKS;

    const rows = await sql`
        INSERT INTO tasks (user_id, title, due_at, recurrence)
        SELECT ${ownerId}, ${clean}, ${dueIso}, ${recurrence}
        WHERE (
            SELECT COUNT(*)
            FROM tasks
            WHERE user_id = ${ownerId}
              AND completed = FALSE
        ) < ${limit}
        RETURNING *
    `;

    if (!rows.length) {
        throw limitError(
            `Has llegado al límite de ${MAX_PENDING_TASKS} tareas pendientes. ` +
            'Completa o borra alguna para añadir más.'
        );
    }

    return toTask(rows[0]);
}

function nextOccurrence(dueAt, recurrence, timezone) {

    const pared =
        tiempo.aPared(new Date(dueAt), timezone);

    if (recurrence === 'daily') {
        return tiempo.aInstante(tiempo.sumarDias(pared, 1), timezone);
    }

    if (recurrence === 'weekly') {
        return tiempo.aInstante(tiempo.sumarDias(pared, 7), timezone);
    }

    if (recurrence === 'monthly') {
        return tiempo.aInstante(tiempo.sumarMeses(pared, 1), timezone);
    }

    return null;
}

async function scheduleNext(task) {

    if (!task.recurrence || !task.due_at) {
        return null;
    }

    const next =
        nextOccurrence(task.due_at, task.recurrence, task.timezone);

    if (!next) {
        return null;
    }

    return addTask(
        task.user_id,
        task.text,
        next.toISOString(),
        task.recurrence,
        { bypassLimit: true }
    );
}

async function stopRecurrence(userId, id) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        UPDATE tasks
        SET recurrence = NULL, updated_at = NOW()
        WHERE id = ${Number(id)} AND user_id = ${ownerId}
        RETURNING id
    `;

    return rows.length > 0;
}

async function getPendingTasks(userId, limit = 100) {

    const ownerId = assertUserId(userId);
    const safeLimit =
        Math.min(Math.max(Number(limit) || 100, 1), 500);

    const rows = await sql`
        SELECT *
        FROM tasks
        WHERE
            user_id = ${ownerId}
            AND completed = FALSE
        ORDER BY
            due_at ASC NULLS LAST,
            id DESC
        LIMIT ${safeLimit}::int
    `;

    return rows.map(toTask);
}

/*
   Recordatorios vencidos de todas las personas. Cada fila
   lleva telegram_id y timezone para avisar a quien toca y
   mostrarle su hora, no la del servidor ni la de otra persona.
*/

async function getDueTasks(limit = 100) {

    await ensureSchema();

    const safeLimit =
        Math.min(Math.max(Number(limit) || 100, 1), 500);

    const rows = await sql`
        SELECT
            tasks.*,
            users.telegram_id,
            users.timezone
        FROM tasks
        JOIN users ON users.id = tasks.user_id
        WHERE
            tasks.completed = FALSE
            AND tasks.notified = FALSE
            AND tasks.due_at IS NOT NULL
            AND tasks.due_at <= NOW()
        ORDER BY tasks.due_at ASC
        LIMIT ${safeLimit}::int
    `;

    return rows.map(toTask);
}

/*
   Reclamar un aviso antes de enviarlo evita duplicados si
   hubiera dos procesos. Si el envío falla, se desmarca.
*/

async function setNotified(userId, id, notified = true) {

    const ownerId = assertUserId(userId);

    const rows = notified
        ? await sql`
            UPDATE tasks
            SET notified = TRUE, updated_at = NOW()
            WHERE id = ${Number(id)}
              AND user_id = ${ownerId}
              AND notified = FALSE
            RETURNING id
          `
        : await sql`
            UPDATE tasks
            SET notified = FALSE, updated_at = NOW()
            WHERE id = ${Number(id)}
              AND user_id = ${ownerId}
            RETURNING id
          `;

    return rows.length > 0;
}

async function markNotified(userId, id) {
    return setNotified(userId, id, true);
}

async function completeTask(userId, id) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        UPDATE tasks
        SET completed = TRUE, updated_at = NOW()
        WHERE id = ${Number(id)} AND user_id = ${ownerId}
        RETURNING id
    `;

    return rows.length > 0;
}

async function deleteTask(userId, id) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        DELETE FROM tasks
        WHERE id = ${Number(id)} AND user_id = ${ownerId}
        RETURNING id
    `;

    return rows.length > 0;
}

/*
====================================================
COMPRAS
====================================================
*/

async function addShopping(userId, item) {

    const ownerId = assertUserId(userId);
    const clean = cleanText(item, 200);

    if (!clean) {
        throw new Error('La compra debe tener entre 1 y 200 caracteres');
    }

    const rows = await sql`
        INSERT INTO shopping_items (user_id, name)
        SELECT ${ownerId}, ${clean}
        WHERE (
            SELECT COUNT(*)
            FROM shopping_items
            WHERE user_id = ${ownerId}
              AND completed = FALSE
        ) < ${MAX_PENDING_SHOPPING}
        RETURNING *
    `;

    if (!rows.length) {
        throw limitError(
            `Has llegado al límite de ${MAX_PENDING_SHOPPING} compras pendientes.`
        );
    }

    return toShopping(rows[0]);
}

async function getShopping(userId, limit = 100) {

    const ownerId = assertUserId(userId);
    const safeLimit =
        Math.min(Math.max(Number(limit) || 100, 1), 500);

    const rows = await sql`
        SELECT *
        FROM shopping_items
        WHERE
            user_id = ${ownerId}
            AND completed = FALSE
        ORDER BY created_at DESC
        LIMIT ${safeLimit}::int
    `;

    return rows.map(toShopping);
}

async function completeShopping(userId, id) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        UPDATE shopping_items
        SET completed = TRUE, updated_at = NOW()
        WHERE id = ${Number(id)} AND user_id = ${ownerId}
        RETURNING id
    `;

    return rows.length > 0;
}

async function deleteShopping(userId, id) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        DELETE FROM shopping_items
        WHERE id = ${Number(id)} AND user_id = ${ownerId}
        RETURNING id
    `;

    return rows.length > 0;
}

/*
====================================================
AJUSTES POR USUARIO
====================================================
*/

async function getSummaryConfig(userId) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        SELECT *
        FROM users
        WHERE id = ${ownerId}
    `;

    const user = normalizeUser(rows[0]);

    return {
        hour: user ? user.summary_hour : null,
        sentOn: user ? user.summary_sent_on : null,
        timezone: user ? user.timezone : DEFAULT_TIMEZONE
    };
}

async function setSummaryHour(userId, hour) {

    const ownerId = assertUserId(userId);

    await sql`
        UPDATE users
        SET summary_hour = ${hour}, updated_at = NOW()
        WHERE id = ${ownerId}
    `;
}

async function setUserTimezone(userId, timezone) {

    const ownerId = assertUserId(userId);
    const zone = normalizeTimeZone(timezone, null);

    if (!zone || zone !== timezone) {
        throw new Error('Zona horaria no válida');
    }

    const rows = await sql`
        UPDATE users
        SET timezone = ${zone}, updated_at = NOW()
        WHERE id = ${ownerId}
        RETURNING *
    `;

    return normalizeUser(rows[0]);
}

async function markSummarySent(userId, day) {

    const ownerId = assertUserId(userId);

    await sql`
        UPDATE users
        SET summary_sent_on = ${day}, updated_at = NOW()
        WHERE id = ${ownerId}
    `;
}

async function claimSummary(userId, day) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        UPDATE users
        SET summary_sent_on = ${day}, updated_at = NOW()
        WHERE id = ${ownerId}
          AND summary_sent_on IS DISTINCT FROM ${day}
        RETURNING id
    `;

    return rows.length > 0;
}

async function revertSummarySent(userId, previousDay) {

    const ownerId = assertUserId(userId);

    await sql`
        UPDATE users
        SET summary_sent_on = ${previousDay}, updated_at = NOW()
        WHERE id = ${ownerId}
    `;
}

async function getSummaryUsers(limit = 1000) {

    await ensureSchema();

    const safeLimit =
        Math.min(Math.max(Number(limit) || 1000, 1), 5000);

    const rows = await sql`
        SELECT *
        FROM users
        WHERE summary_hour IS NOT NULL
        ORDER BY id ASC
        LIMIT ${safeLimit}::int
    `;

    return rows.map(normalizeUser);
}

/*
====================================================
ESTADÍSTICAS
====================================================
*/

async function getStats(userId) {

    const ownerId = assertUserId(userId);

    const rows = await sql`
        SELECT
            (SELECT COUNT(*) FROM tasks
             WHERE user_id = ${ownerId}) AS total_tasks,

            (SELECT COUNT(*) FROM tasks
             WHERE user_id = ${ownerId}
             AND completed = FALSE) AS pending_tasks,

            (SELECT COUNT(*) FROM tasks
             WHERE user_id = ${ownerId}
             AND completed = TRUE) AS completed_tasks,

            (SELECT COUNT(*) FROM shopping_items
             WHERE user_id = ${ownerId}
             AND completed = FALSE) AS pending_shopping
    `;

    const row = rows[0];

    return {
        totalTasks: Number(row.total_tasks),
        pendingTasks: Number(row.pending_tasks),
        completedTasks: Number(row.completed_tasks),
        pendingShopping: Number(row.pending_shopping)
    };
}

module.exports = {
    ensureSchema,
    getOrCreateUser,
    getOwnerUserId,
    normalizeUser,
    addTask,
    nextOccurrence,
    scheduleNext,
    stopRecurrence,
    getPendingTasks,
    getDueTasks,
    setNotified,
    markNotified,
    completeTask,
    deleteTask,
    addShopping,
    getShopping,
    completeShopping,
    deleteShopping,
    getSummaryConfig,
    setSummaryHour,
    setUserTimezone,
    markSummarySent,
    claimSummary,
    revertSummarySent,
    getSummaryUsers,
    getStats,
    MAX_PENDING_TASKS,
    MAX_PENDING_SHOPPING
};
