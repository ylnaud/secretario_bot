const sql = require('../lib/db');
const {
  validateTelegramInitData
} = require('../lib/telegram');
const {
  ensureSchema,
  getOrCreateUser
} = require('../database');
const {
  cleanText,
  parsePositiveIntegerId,
  isValidRecurrence,
  isValidTimeZone,
  parseIsoDate
} = require('../lib/validation');
const { createRateLimiter } = require('../lib/rate-limit');

/*
 * API de la Mini App.
 *
 * La identidad sale solo del initData firmado por Telegram.
 * Nunca se acepta un user_id enviado por el cliente: todas
 * las consultas usan el id interno de esa persona y filtran
 * además por user_id en cada fila que se toca.
 */

const limiter = createRateLimiter({ windowMs: 60000, max: 120 });

function json(res, status, data) {
  res.status(status).json(data);
}

function methodNotAllowed(res) {
  return json(res, 405, {
    ok: false,
    error: 'Método no permitido'
  });
}

function badRequest(res, error) {
  return json(res, 400, { ok: false, error });
}

function getPath(req) {
  const fromQuery = req.query && req.query.path;

  if (Array.isArray(fromQuery)) {
    return fromQuery.join('/');
  }

  if (typeof fromQuery === 'string') {
    return fromQuery;
  }

  const raw = req.url || '';
  const clean = raw.split('?')[0];

  return clean
    .replace(/^\/api\/?/, '')
    .replace(/^index\.js$/, '');
}

async function getTelegramUser(req) {
  const initData = req.headers['x-telegram-init-data'];

  if (!initData) {
    const error = new Error(
      'Telegram no ha enviado initData. Abre la app desde tu bot.'
    );
    error.status = 401;
    throw error;
  }

  return validateTelegramInitData(initData);
}

function bodyObject(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {};
}

function validOptionalText(value, maxLength) {
  if (value === undefined || value === null || value === '') return null;
  return cleanText(value, maxLength);
}

module.exports = async function handler(req, res) {
  try {
    const path = getPath(req);

    if (path === '' || path === 'health') {
      return json(res, 200, {
        ok: true,
        service: 'secretario-api',
        path: path || '(raíz)',
        time: new Date().toISOString()
      });
    }

    await ensureSchema();

    const telegramUser = await getTelegramUser(req);

    if (!limiter.check(String(telegramUser.id))) {
      return json(res, 429, {
        ok: false,
        error: 'Demasiadas peticiones. Espera un minuto.'
      });
    }

    const user = await getOrCreateUser(telegramUser);
    const body = bodyObject(req);

    /*
     * TAREAS
     */

    if (path === 'tasks') {
      if (req.method === 'GET') {
        const rows = await sql`
          SELECT *
          FROM tasks
          WHERE user_id = ${user.id}
          ORDER BY
            completed ASC,
            due_at ASC NULLS LAST,
            created_at DESC
          LIMIT 500
        `;

        return json(res, 200, { ok: true, tasks: rows });
      }

      if (req.method === 'POST') {
        const title = cleanText(body.title, 500);
        const description = validOptionalText(body.description, 2000);
        const dueDate = parseIsoDate(body.due_at);
        const recurrence = body.recurrence || null;

        if (!title) {
          return badRequest(
            res,
            'El título debe tener entre 1 y 500 caracteres'
          );
        }

        if (body.description && !description) {
          return badRequest(res, 'La descripción es demasiado larga');
        }

        if (dueDate === undefined) {
          return badRequest(res, 'La fecha no es válida');
        }

        if (!isValidRecurrence(recurrence)) {
          return badRequest(
            res,
            'La repetición debe ser daily, weekly o monthly'
          );
        }

        if (recurrence && !dueDate) {
          return badRequest(
            res,
            'Una tarea que se repite necesita fecha'
          );
        }

        const rows = await sql`
          INSERT INTO tasks (
            user_id,
            title,
            description,
            due_at,
            recurrence
          )
          SELECT
            ${user.id},
            ${title},
            ${description},
            ${dueDate ? dueDate.toISOString() : null},
            ${recurrence}
          WHERE (
            SELECT COUNT(*)
            FROM tasks
            WHERE user_id = ${user.id}
              AND completed = FALSE
          ) < 200
          RETURNING *
        `;

        if (!rows.length) {
          return json(res, 429, {
            ok: false,
            error: 'Has llegado al límite de 200 tareas pendientes'
          });
        }

        return json(res, 201, { ok: true, task: rows[0] });
      }

      return methodNotAllowed(res);
    }

    if (path.startsWith('tasks/')) {
      const id = parsePositiveIntegerId(path.split('/')[1]);

      if (!id) {
        return badRequest(res, 'ID inválido');
      }

      if (req.method === 'PUT') {
        const hasTitle = body.title !== undefined;
        const hasDescription = body.description !== undefined;
        const hasDueAt = body.due_at !== undefined;
        const hasCompleted = body.completed !== undefined;
        const hasRecurrence = body.recurrence !== undefined;

        const title = hasTitle ? cleanText(body.title, 500) : null;
        const description = hasDescription
          ? validOptionalText(body.description, 2000)
          : null;
        const dueDate = hasDueAt ? parseIsoDate(body.due_at) : null;
        const recurrence = hasRecurrence ? body.recurrence : null;

        if (hasTitle && !title) {
          return badRequest(
            res,
            'El título debe tener entre 1 y 500 caracteres'
          );
        }

        if (hasDescription && body.description && !description) {
          return badRequest(res, 'La descripción es demasiado larga');
        }

        if (hasDueAt && dueDate === undefined) {
          return badRequest(res, 'La fecha no es válida');
        }

        if (hasCompleted && typeof body.completed !== 'boolean') {
          return badRequest(res, 'completed debe ser true o false');
        }

        if (hasRecurrence && !isValidRecurrence(recurrence)) {
          return badRequest(
            res,
            'La repetición debe ser daily, weekly o monthly'
          );
        }

        /*
         * Los booleanos has* distinguen "no tocar" de "poner
         * null". Así completar una tarea ya no borra su fecha
         * y recurrence:null sigue significando dejar de repetir.
         */
        const rows = await sql`
          UPDATE tasks
          SET
            title = CASE WHEN ${hasTitle}::boolean
              THEN ${title} ELSE title END,
            description = CASE WHEN ${hasDescription}::boolean
              THEN ${description} ELSE description END,
            due_at = CASE WHEN ${hasDueAt}::boolean
              THEN ${dueDate ? dueDate.toISOString() : null}::timestamptz
              ELSE due_at END,
            completed = CASE WHEN ${hasCompleted}::boolean
              THEN ${hasCompleted ? body.completed : false}
              ELSE completed END,
            recurrence = CASE WHEN ${hasRecurrence}::boolean
              THEN ${recurrence} ELSE recurrence END,
            updated_at = NOW()
          WHERE
            id = ${id}
            AND user_id = ${user.id}
          RETURNING *
        `;

        if (!rows.length) {
          return json(res, 404, {
            ok: false,
            error: 'Tarea no encontrada'
          });
        }

        return json(res, 200, { ok: true, task: rows[0] });
      }

      if (req.method === 'DELETE') {
        const rows = await sql`
          DELETE FROM tasks
          WHERE
            id = ${id}
            AND user_id = ${user.id}
          RETURNING id
        `;

        if (!rows.length) {
          return json(res, 404, {
            ok: false,
            error: 'Tarea no encontrada'
          });
        }

        return json(res, 200, { ok: true });
      }

      return methodNotAllowed(res);
    }

    /*
     * AJUSTES: resumen diario y zona horaria de esta persona
     */

    if (path === 'settings') {
      if (req.method === 'GET') {
        return json(res, 200, {
          ok: true,
          settings: {
            summary_hour: user.summary_hour,
            timezone: user.timezone
          }
        });
      }

      if (req.method === 'PUT') {
        let summaryHour = user.summary_hour;
        let timezone = user.timezone;

        if (body.summary_hour !== undefined) {
          const apagar =
            body.summary_hour === null || body.summary_hour === '';
          summaryHour = apagar ? null : Number(body.summary_hour);

          if (
            !apagar &&
            (!Number.isInteger(summaryHour) ||
              summaryHour < 0 ||
              summaryHour > 23)
          ) {
            return badRequest(
              res,
              'La hora debe estar entre 0 y 23'
            );
          }
        }

        if (body.timezone !== undefined) {
          if (!isValidTimeZone(body.timezone)) {
            return badRequest(res, 'Zona horaria no válida');
          }
          timezone = body.timezone.trim();
        }

        await sql`
          UPDATE users
          SET
            summary_hour = ${summaryHour},
            timezone = ${timezone},
            updated_at = NOW()
          WHERE id = ${user.id}
        `;

        return json(res, 200, {
          ok: true,
          settings: {
            summary_hour: summaryHour,
            timezone
          }
        });
      }

      return methodNotAllowed(res);
    }

    /*
     * RECORDATORIOS (tabla antigua; el bot avisa desde tasks)
     */

    if (path === 'reminders') {
      if (req.method === 'GET') {
        const rows = await sql`
          SELECT *
          FROM reminders
          WHERE user_id = ${user.id}
          ORDER BY reminder_at ASC
          LIMIT 500
        `;

        return json(res, 200, { ok: true, reminders: rows });
      }

      if (req.method === 'POST') {
        const title = cleanText(body.title, 500);
        const reminderDate = parseIsoDate(body.reminder_at);

        if (!title || !reminderDate) {
          return badRequest(
            res,
            'Título y fecha válida son obligatorios'
          );
        }

        const rows = await sql`
          INSERT INTO reminders (
            user_id,
            title,
            reminder_at
          )
          SELECT
            ${user.id},
            ${title},
            ${reminderDate.toISOString()}
          WHERE (
            SELECT COUNT(*)
            FROM reminders
            WHERE user_id = ${user.id}
              AND notified = FALSE
          ) < 200
          RETURNING *
        `;

        if (!rows.length) {
          return json(res, 429, {
            ok: false,
            error: 'Has llegado al límite de recordatorios pendientes'
          });
        }

        return json(res, 201, { ok: true, reminder: rows[0] });
      }

      return methodNotAllowed(res);
    }

    if (path.startsWith('reminders/')) {
      const id = parsePositiveIntegerId(path.split('/')[1]);

      if (!id) {
        return badRequest(res, 'ID inválido');
      }

      if (req.method === 'DELETE') {
        const rows = await sql`
          DELETE FROM reminders
          WHERE
            id = ${id}
            AND user_id = ${user.id}
          RETURNING id
        `;

        if (!rows.length) {
          return json(res, 404, {
            ok: false,
            error: 'Recordatorio no encontrado'
          });
        }

        return json(res, 200, { ok: true });
      }

      return methodNotAllowed(res);
    }

    /*
     * COMPRAS
     */

    if (path === 'shopping') {
      if (req.method === 'GET') {
        const rows = await sql`
          SELECT *
          FROM shopping_items
          WHERE user_id = ${user.id}
          ORDER BY
            completed ASC,
            created_at DESC
          LIMIT 500
        `;

        return json(res, 200, { ok: true, shopping: rows });
      }

      if (req.method === 'POST') {
        const name = cleanText(body.name, 200);

        if (!name) {
          return badRequest(
            res,
            'El producto debe tener entre 1 y 200 caracteres'
          );
        }

        const rows = await sql`
          INSERT INTO shopping_items (
            user_id,
            name
          )
          SELECT ${user.id}, ${name}
          WHERE (
            SELECT COUNT(*)
            FROM shopping_items
            WHERE user_id = ${user.id}
              AND completed = FALSE
          ) < 200
          RETURNING *
        `;

        if (!rows.length) {
          return json(res, 429, {
            ok: false,
            error: 'Has llegado al límite de 200 compras pendientes'
          });
        }

        return json(res, 201, { ok: true, item: rows[0] });
      }

      return methodNotAllowed(res);
    }

    if (path.startsWith('shopping/')) {
      const id = parsePositiveIntegerId(path.split('/')[1]);

      if (!id) {
        return badRequest(res, 'ID inválido');
      }

      if (req.method === 'PUT') {
        const hasName = body.name !== undefined;
        const hasCompleted = body.completed !== undefined;
        const name = hasName ? cleanText(body.name, 200) : null;

        if (hasName && !name) {
          return badRequest(
            res,
            'El producto debe tener entre 1 y 200 caracteres'
          );
        }

        if (hasCompleted && typeof body.completed !== 'boolean') {
          return badRequest(res, 'completed debe ser true o false');
        }

        const rows = await sql`
          UPDATE shopping_items
          SET
            name = CASE WHEN ${hasName}::boolean
              THEN ${name} ELSE name END,
            completed = CASE WHEN ${hasCompleted}::boolean
              THEN ${hasCompleted ? body.completed : false}
              ELSE completed END,
            updated_at = NOW()
          WHERE
            id = ${id}
            AND user_id = ${user.id}
          RETURNING *
        `;

        if (!rows.length) {
          return json(res, 404, {
            ok: false,
            error: 'Producto no encontrado'
          });
        }

        return json(res, 200, { ok: true, item: rows[0] });
      }

      if (req.method === 'DELETE') {
        const rows = await sql`
          DELETE FROM shopping_items
          WHERE
            id = ${id}
            AND user_id = ${user.id}
          RETURNING id
        `;

        if (!rows.length) {
          return json(res, 404, {
            ok: false,
            error: 'Producto no encontrado'
          });
        }

        return json(res, 200, { ok: true });
      }

      return methodNotAllowed(res);
    }

    return json(res, 404, {
      ok: false,
      error: 'Ruta API no encontrada'
    });
  } catch (error) {
    const status = error.status || 500;

    if (status === 500) {
      console.error(error);
    } else {
      console.warn(`${status}: ${error.message}`);
    }

    return json(res, status, {
      ok: false,
      error: status === 500
        ? 'Error interno'
        : error.message || 'Error interno'
    });
  }
};
