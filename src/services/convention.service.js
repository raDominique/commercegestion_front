import axiosInstance from './axios.config.js';

const requestConfig = (token) => ({
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export const getMyConventions = async (params = {}, token) => {
  const response = await axiosInstance.get('/api/v1/conventions/mine', { params, ...requestConfig(token) });
  return response.data;
};

export const getConventionsToSign = async (token) => {
  const response = await axiosInstance.get('/api/v1/conventions/to-sign', requestConfig(token));
  return response.data;
};

export const getConventionById = async (id, token) => {
  const response = await axiosInstance.get(`/api/v1/conventions/${id}`, requestConfig(token));
  return response.data;
};

export const createConvention = async (payload, token) => {
  const response = await axiosInstance.post('/api/v1/conventions', payload, requestConfig(token));
  return response.data;
};

export const signConvention = async (id, token) => {
  const response = await axiosInstance.patch(`/api/v1/conventions/${id}/sign`, {}, requestConfig(token));
  return response.data;
};

export const refuseConvention = async (id, motif, token) => {
  const response = await axiosInstance.patch(`/api/v1/conventions/${id}/refuse`, { ...(motif ? { motif } : {}) }, requestConfig(token));
  return response.data;
};

export const cancelConvention = async (id, motif, token) => {
  const response = await axiosInstance.patch(`/api/v1/conventions/${id}/cancel`, { ...(motif ? { motif } : {}) }, requestConfig(token));
  return response.data;
};

export const executeConventionEcheance = async (id, echeanceId, token) => {
  const response = await axiosInstance.post(`/api/v1/conventions/${id}/echeances/${echeanceId}/execute`, {}, requestConfig(token));
  return response.data;
};
