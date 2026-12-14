const crypto = require('crypto');
const { parsePositiveIntegerId } = require('./validation');

/*
 * Validación del initData de la Mini App según Telegram:
 * HMAC con la clave derivada del token del bot, comparación
 * en tiempo constante y caducidad del auth_date para que un
 * initData capturado no sirva para siempre.
 */

function authError(message) {
  const error = new Error(message);
  error.status = 401;
  return error;
}

function validateTelegramInitData(initData) {
  if (!initData || typeof initData !== 'string') {
    throw authError('Falta Telegram initData');
  }
  if (initData.length > 8192) {
    throw authError('Telegram initData demasiado grande');
  }

  const botToken = process.env.BOT_TOKEN;
  if (!botToken) {
    throw new Error('BOT_TOKEN no está configurado');
  }

  const params = new URLSearchParams(initData);
  const receivedHash = params.get('hash');

  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
    throw authError('Telegram hash inexistente o inválido');
  }

  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const valid = crypto.timingSafeEqual(
    Buffer.from(calculatedHash),
    Buffer.from(receivedHash.toLowerCase())
  );

  if (!valid) {
    throw authError('Telegram initData inválido');
  }

  const authDate = Number(params.get('auth_date'));
  const maxAgeSeconds =
    Number(process.env.TELEGRAM_INIT_DATA_MAX_AGE_SECONDS) || 86400;
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (
    !Number.isFinite(authDate) ||
    authDate > nowSeconds + 300 ||
    nowSeconds - authDate > maxAgeSeconds
  ) {
    throw authError('Telegram initData caducado. Reabre la app desde el bot.');
  }

  let user;
  try {
    user = JSON.parse(params.get('user') || '');
  } catch {
    throw authError('Usuario de Telegram inexistente');
  }

  if (!user || !parsePositiveIntegerId(user.id) || user.is_bot) {
    throw authError('Usuario de Telegram inválido');
  }

  return user;
}

module.exports = { validateTelegramInitData };
