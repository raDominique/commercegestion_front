import axiosInstance from './axios.config.js';
import { getId, unwrapApiData } from '../utils/apiHelpers.js';

const requestConfig = (token, onBehalfOf) => ({
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(onBehalfOf ? { 'X-On-Behalf-Of': onBehalfOf } : {}),
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export const getDefaultPrices = async (params = {}, token, onBehalfOf) => {
  const response = await axiosInstance.get('/api/v1/default-prices', {
    params,
    ...requestConfig(token, onBehalfOf),
  });
  return response.data;
};

export const upsertDefaultPrice = async (payload, token, onBehalfOf) => {
  const response = await axiosInstance.put('/api/v1/default-prices', payload, requestConfig(token, onBehalfOf));
  return response.data;
};

export const deleteDefaultPrice = async (priceId, token, onBehalfOf) => {
  const response = await axiosInstance.delete(
    `/api/v1/default-prices/${priceId}`,
    requestConfig(token, onBehalfOf),
  );
  return response.data;
};

export const normalizeDefaultPriceList = (response) => {
  const unwrapped = unwrapApiData(response);
  if (Array.isArray(unwrapped)) return unwrapped;
  if (unwrapped && typeof unwrapped === 'object') {
    const nested = unwrapped.defaultPrices || unwrapped.prices || unwrapped.items || unwrapped.results;
    if (Array.isArray(nested)) return nested;
    if (unwrapped._id || unwrapped.id || unwrapped.productId) return [unwrapped];
  }
  return [];
};

export const findDefaultPrice = (response, { productId, detentaireId, siteId } = {}) => {
  const list = normalizeDefaultPriceList(response);
  const matches = (item, fields, expected) => {
    if (!expected) return true;
    return fields.some((field) => getId(item?.[field]) === String(expected));
  };

  return list.find((item) => (
    item
    && typeof item === 'object'
    && matches(item, ['productId'], productId)
    && matches(item, ['detentaireId', 'detenteurId'], detentaireId)
    && matches(item, ['siteId'], siteId)
  )) || null;
};
