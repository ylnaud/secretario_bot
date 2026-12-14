/*
 * Limitador sencillo en memoria, por usuario.
 * En un despliegue con varias instancias cada una cuenta por
 * separado; aun así frena el abuso accidental y el spam básico.
 */

function createRateLimiter({ windowMs = 60000, max = 60 } = {}) {
  const hits = new Map();

  function prune(now) {
    if (hits.size < 10000) return;
    for (const [key, times] of hits) {
      const recent = times.filter(time => now - time < windowMs);
      if (recent.length) hits.set(key, recent);
      else hits.delete(key);
    }
  }

  function check(key, now = Date.now()) {
    if (key === null || key === undefined) return false;
    prune(now);
    const recent = (hits.get(key) || []).filter(
      time => now - time < windowMs
    );
    if (recent.length >= max) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    return true;
  }

  return { check, size: () => hits.size };
}

module.exports = { createRateLimiter };
