const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

process.env.BOT_TOKEN = '123456:token-de-prueba-no-real';

const {
  isValidTimeZone,
  normalizeTimeZone,
  cleanText,
  parsePositiveIntegerId,
  isValidRecurrence,
  parseIsoDate
} = require('../lib/validation');
const { createRateLimiter } = require('../lib/rate-limit');
const { validateTelegramInitData } = require('../lib/telegram');
const tiempo = require('../tiempo');

function initData(user, authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: 'prueba',
    user: JSON.stringify(user)
  });
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secret = crypto
    .createHmac('sha256', 'WebAppData')
    .update(process.env.BOT_TOKEN)
    .digest();
  const hash = crypto
    .createHmac('sha256', secret)
    .update(dataCheckString)
    .digest('hex');
  params.set('hash', hash);
  return params.toString();
}

test('zonas horarias válidas e inválidas', () => {
  assert.equal(isValidTimeZone('Atlantic/Canary'), true);
  assert.equal(isValidTimeZone('Europe/Madrid'), true);
  assert.equal(isValidTimeZone('Marte/Olimpo'), false);
  assert.equal(normalizeTimeZone('no-es-zona'), 'Atlantic/Canary');
});

test('la misma hora de pared cae en instantes distintos por zona', () => {
  const pared = { year: 2026, month: 1, day: 15, hour: 9, minute: 0 };
  const canarias = tiempo.aInstante(pared, 'Atlantic/Canary');
  const madrid = tiempo.aInstante(pared, 'Europe/Madrid');
  assert.equal(canarias.getTime() - madrid.getTime(), 60 * 60 * 1000);
  assert.deepEqual(tiempo.aPared(madrid, 'Europe/Madrid'), pared);
});

test('validación de textos, ids, repeticiones y fechas', () => {
  assert.equal(cleanText('  comprar   leche ', 200), 'comprar leche');
  assert.equal(cleanText('x'.repeat(201), 200), null);
  assert.equal(parsePositiveIntegerId('42'), 42);
  assert.equal(parsePositiveIntegerId('-1'), null);
  assert.equal(parsePositiveIntegerId('1.5'), null);
  assert.equal(isValidRecurrence('weekly'), true);
  assert.equal(isValidRecurrence('yearly'), false);
  assert.equal(parseIsoDate('no-es-fecha'), undefined);
  assert.equal(parseIsoDate(null), null);
});

test('rate limit separa usuarios', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 2 });
  assert.equal(limiter.check('ana', 1000), true);
  assert.equal(limiter.check('ana', 2000), true);
  assert.equal(limiter.check('ana', 3000), false);
  assert.equal(limiter.check('luis', 3000), true);
  assert.equal(limiter.check('ana', 62000), true);
});

test('initData válido identifica solo a su usuario', () => {
  const user = validateTelegramInitData(
    initData({ id: 111, first_name: 'Ana' })
  );
  assert.equal(user.id, 111);
});

test('initData manipulado o caducado se rechaza', () => {
  const bueno = initData({ id: 111, first_name: 'Ana' });
  const manipulado = bueno.replace('Ana', 'Eva');
  assert.throws(() => validateTelegramInitData(manipulado), /inválido/);

  const caducado = initData(
    { id: 111 },
    Math.floor(Date.now() / 1000) - 90000
  );
  assert.throws(() => validateTelegramInitData(caducado), /caducado/);
});

test('todos los JavaScript del proyecto compilan', () => {
  const root = path.join(__dirname, '..');
  const files = [
    'bot.js', 'database.js', 'server.js', 'tiempo.js',
    'api/index.js', 'lib/db.js', 'lib/telegram.js',
    'lib/validation.js', 'lib/rate-limit.js',
    'miniapp/app.js', 'scripts/init-db.js',
    'scripts/migrate-json-to-pg.js'
  ];
  for (const file of files) {
    const code = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotThrow(
      () => new vm.Script(code, { filename: file }),
      file
    );
  }
});

test('el bot ya no bloquea por OWNER_ID y filtra por usuario', () => {
  const root = path.join(__dirname, '..');
  const bot = fs.readFileSync(path.join(root, 'bot.js'), 'utf8');
  const database = fs.readFileSync(path.join(root, 'database.js'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'api/index.js'), 'utf8');

  assert.equal(bot.includes('Este secretario es privado'), false);
  assert.equal(bot.includes('getOrCreateUser(ctx.from)'), true);
  assert.equal(bot.includes('sendMessage(\n                    OWNER_ID'), false);
  assert.equal(database.includes('WHERE id = ${Number(id)} AND user_id = ${userId}'), true);
  assert.equal(api.includes('AND user_id = ${user.id}'), true);
});
