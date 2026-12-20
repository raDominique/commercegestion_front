import axiosInstance from './axios.config.js';

const requestConfig = (token) => ({
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export const getCustodyRelationships = async (params = {}, token) => {
  const response = await axiosInstance.get('/api/v1/custody-relationships', {
    params,
    ...requestConfig(token),
  });
  return response.data;
};

export const createCustodyRelationship = async (payload, token) => {
  const response = await axiosInstance.post('/api/v1/custody-relationships', payload, requestConfig(token));
  return response.data;
};

export const getDepositorProfile = async (relationshipId, token) => {
  const response = await axiosInstance.get(
    `/api/v1/custody-relationships/${relationshipId}/depositor-profile`,
    requestConfig(token),
  );
  return response.data;
};

export const acceptCustodyRelationship = async (relationshipId, token) => {
  const response = await axiosInstance.patch(
    `/api/v1/custody-relationships/${relationshipId}/accept`,
    {},
    requestConfig(token),
  );
  return response.data;
};

export const rejectCustodyRelationship = async (relationshipId, motif, token) => {
  const payload = motif && String(motif).trim() ? { motif: String(motif).trim() } : {};
  const response = await axiosInstance.patch(
    `/api/v1/custody-relationships/${relationshipId}/reject`,
    payload,
    requestConfig(token),
  );
  return response.data;
};

export const cancelCustodyRelationship = async (relationshipId, token) => {
  const response = await axiosInstance.patch(
    `/api/v1/custody-relationships/${relationshipId}/cancel`,
    {},
    requestConfig(token),
  );
  return response.data;
};

export const terminateCustodyRelationship = async (relationshipId, motif, token) => {
  const payload = motif && String(motif).trim() ? { motif: String(motif).trim() } : {};
  const response = await axiosInstance.patch(
    `/api/v1/custody-relationships/${relationshipId}/terminate`,
    payload,
    requestConfig(token),
  );
  return response.data;
};
