import axiosInstance from './axios.config.js';

const requestConfig = (token) => ({
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export const getForms = async (token) => {
  const response = await axiosInstance.get('/api/v1/forms', requestConfig(token));
  return response.data;
};

export const createMandate = async (payload, token) => {
  const response = await axiosInstance.post('/api/v1/mandates', payload, requestConfig(token));
  return response.data;
};

export const getMandates = async (params = {}, token) => {
  const response = await axiosInstance.get('/api/v1/mandates', {
    params,
    ...requestConfig(token),
  });
  return response.data;
};

export const getMandateNotifications = async (token) => {
  const response = await axiosInstance.get('/api/v1/mandates/notifications', requestConfig(token));
  return response.data;
};

export const activateMandate = async (mandateId, token) => {
  const response = await axiosInstance.patch(`/api/v1/mandates/${mandateId}/activate`, {}, requestConfig(token));
  return response.data;
};

export const suspendMandate = async (mandateId, token) => {
  const response = await axiosInstance.patch(`/api/v1/mandates/${mandateId}/suspend`, {}, requestConfig(token));
  return response.data;
};

export const revokeMandate = async (mandateId, token) => {
  const response = await axiosInstance.patch(`/api/v1/mandates/${mandateId}/revoke`, {}, requestConfig(token));
  return response.data;
};
