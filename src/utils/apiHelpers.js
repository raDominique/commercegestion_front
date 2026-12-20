/**
 * Petits utilitaires de normalisation des réponses et erreurs API.
 */

export const unwrapApiData = (value) => {
  let current = value;
  for (let depth = 0; depth < 6; depth += 1) {
    if (current && !Array.isArray(current) && typeof current === 'object') {
      if (Array.isArray(current.data)) return current.data;
      if (current.data && typeof current.data === 'object') {
        current = current.data;
        continue;
      }
    }
    break;
  }
  return current;
};

export const asArray = (value) => {
  const unwrapped = unwrapApiData(value);
  if (Array.isArray(unwrapped)) return unwrapped;
  if (Array.isArray(unwrapped?.items)) return unwrapped.items;
  if (Array.isArray(unwrapped?.results)) return unwrapped.results;
  return [];
};

export const getId = (value) => {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'object') {
    const id = value._id || value.id || value.userId || value.mandateId;
    return id ? String(id) : '';
  }
  return '';
};

export const getMemberLabel = (value, fallback = '—') => {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  const fullName = [value.userName, value.userFirstname].filter(Boolean).join(' ').trim();
  return fullName
    || value.userNickName
    || value.name
    || value.userEmail
    || value.email
    || value.userId
    || value._id
    || fallback;
};

export const getMemberEmail = (value) => {
  if (!value || typeof value !== 'object') return '';
  return value.userEmail || value.email || '';
};

export const getProductLabel = (value, fallback = '—') => {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value.productName || value.name || value.label || value.codeCPC || value._id || fallback;
};

export const getSiteLabel = (value, fallback = '—') => {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return value.siteName || value.name || value.siteAddress || value._id || fallback;
};

export const isProductValidated = (product) => {
  if (!product || typeof product !== 'object') return false;
  const flags = [
    product.validation,
    product.isValidated,
    product.isValid,
    product.productValidation,
    product.validated,
  ].filter((flag) => typeof flag === 'boolean');
  if (flags.length > 0) return flags.some(Boolean);
  // Si l'API ne renvoie aucun drapeau, on suppose que la liste ne contient que des produits exploitables.
  return true;
};

const findBackendMessage = (value, depth = 0) => {
  if (depth > 5 || value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (Array.isArray(value)) {
    const messages = value.map((item) => findBackendMessage(item, depth + 1)).filter(Boolean);
    return messages.length > 0 ? messages.join(', ') : null;
  }
  if (typeof value !== 'object') return null;

  for (const key of ['message', 'messages', 'error', 'errors', 'detail']) {
    if (value[key] !== undefined && value[key] !== null) {
      const message = findBackendMessage(value[key], depth + 1);
      if (message) return message;
    }
  }

  for (const key of ['data', 'response']) {
    if (value[key] !== undefined && value[key] !== null) {
      const message = findBackendMessage(value[key], depth + 1);
      if (message) return message;
    }
  }

  return null;
};

export const getApiErrorMessage = (error, fallback = 'Une erreur est survenue.') => {
  const backendMessage = findBackendMessage(error?.response?.data);
  if (backendMessage) return backendMessage;
  if (error?.message && !error?.response) return error.message;
  return fallback;
};

export const getApiErrorStatus = (error) => Number(error?.response?.status || 0);

const findBackendCode = (value, depth = 0) => {
  if (depth > 5 || value === null || value === undefined || typeof value !== 'object') return '';
  if (Array.isArray(value)) {
    for (const item of value) {
      const code = findBackendCode(item, depth + 1);
      if (code) return code;
    }
    return '';
  }
  if (typeof value.code === 'string' && value.code.trim()) return value.code.trim();
  for (const key of ['data', 'error', 'response']) {
    if (value[key] !== undefined && value[key] !== null) {
      const code = findBackendCode(value[key], depth + 1);
      if (code) return code;
    }
  }
  return '';
};

export const getApiErrorCode = (error) => {
  return findBackendCode(error?.response?.data) || findBackendCode(error?.response) || findBackendCode(error);
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
};

export const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('fr-FR');
};
