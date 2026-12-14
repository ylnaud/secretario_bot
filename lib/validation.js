/*
 * Validaciones compartidas por el bot, la API y la Mini App.
 * Sin dependencias: también se puede probar de forma aislada.
 */

const DEFAULT_TIMEZONE =
  process.env.DEFAULT_TIMEZONE ||
  process.env.TIMEZONE ||
  'Atlantic/Canary';

function isValidTimeZone(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    Intl.DateTimeFormat('es-ES', { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
}

function normalizeTimeZone(value, fallback = DEFAULT_TIMEZONE) {
  if (isValidTimeZone(value)) return value.trim();
  return isValidTimeZone(fallback) ? fallback.trim() : 'Atlantic/Canary';
}

function cleanText(value, maxLength) {
  if (typeof value !== 'string') return null;
  const clean = value.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > maxLength) return null;
  return clean;
}

function parsePositiveIntegerId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isValidRecurrence(value) {
  return value === null || value === undefined ||
    ['daily', 'weekly', 'monthly'].includes(value);
}

function parseIsoDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

module.exports = {
  DEFAULT_TIMEZONE: normalizeTimeZone(DEFAULT_TIMEZONE),
  isValidTimeZone,
  normalizeTimeZone,
  cleanText,
  parsePositiveIntegerId,
  isValidRecurrence,
  parseIsoDate
};
