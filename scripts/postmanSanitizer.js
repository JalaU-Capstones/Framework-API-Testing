function sanitizeIdentifiers(value) {
  return value
    .replace(/\b[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}\b/gi, '[REDACTED_ID]')
    .replace(/\b[a-f\d]{24,64}\b/gi, '[REDACTED_ID]');
}

function sanitizeId(value, idMap) {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeId(entry, idMap));
  }
  if (typeof value !== 'string') {
    return value;
  }
  if (!idMap.has(value)) {
    idMap.set(value, `mock-id-${idMap.size + 1}`);
  }
  return idMap.get(value);
}

function sanitizeBody(value, idMap = new Map()) {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeBody(entry, idMap));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => {
        if (/^(?:id(?:$|[A-Z_])|shortLink$)/i.test(key)) {
          return [key, sanitizeId(entry, idMap)];
        }
        if (
          /^(?:api[_-]?)?(?:key|token|secret|authorization|cookie|set-cookie|email|username|fullname|initials|aaid|aaemail|gravatarhash|avatarhash|avatarurl)$/i.test(
            key
          )
        ) {
          return [
            key,
            key.toLowerCase() === 'email'
              ? 'mock@example.invalid'
              : '[REDACTED]',
          ];
        }
        if (/^(?:url|shortUrl)$/i.test(key) && typeof entry === 'string') {
          return [
            key,
            entry.replace(
              /^(https?:\/\/trello\.com\/(?:b|c|u)\/)[^/?#]+/i,
              '$1[REDACTED]'
            ),
          ];
        }
        return [key, sanitizeBody(entry, idMap)];
      })
    );
  }
  if (typeof value === 'string') {
    return sanitizeIdentifiers(value);
  }
  return value;
}

function sanitizeText(value, secrets) {
  const sanitized = secrets.reduce((text, secret) => {
    if (!secret) return text;
    return text
      .split(secret)
      .join('[REDACTED]')
      .split(encodeURIComponent(secret))
      .join('[REDACTED]');
  }, value);
  return sanitizeIdentifiers(sanitized);
}

function isSensitiveName(value) {
  return /^(?:key|(?:x-[\w-]+-)?(?:api[-_]?key|api[-_]?token|token|authorization|cookie|set-cookie))$/i.test(
    value
  );
}

function sanitizeRequest(request, secrets) {
  const sanitize = (value, key = '') => {
    if (Array.isArray(value)) {
      return value.map((entry) => sanitize(entry, key));
    }
    if (value && typeof value === 'object') {
      const namedPair =
        typeof value.key === 'string' && Object.hasOwn(value, 'value');
      return Object.fromEntries(
        Object.entries(value).map(([childKey, entry]) => {
          if (childKey === 'key' && namedPair) {
            return [childKey, entry];
          }
          if (
            childKey === 'value' &&
            typeof value.key === 'string' &&
            isSensitiveName(value.key)
          ) {
            return [
              childKey,
              typeof entry === 'string' && entry.includes('{{')
                ? entry
                : '[REDACTED]',
            ];
          }
          return [childKey, sanitize(entry, childKey)];
        })
      );
    }
    if (typeof value !== 'string') {
      return value;
    }
    if (isSensitiveName(key)) {
      return value.includes('{{') ? value : '[REDACTED]';
    }
    return sanitizeText(value, secrets);
  };
  return sanitize(JSON.parse(JSON.stringify(request)));
}

module.exports = {
  sanitizeBody,
  sanitizeRequest,
  sanitizeText,
};
