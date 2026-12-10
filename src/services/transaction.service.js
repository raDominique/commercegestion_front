import axiosInstance from './axios.config.js';

/**
 * Effectue un dépôt de stock (transfert de produit entre sites)
 * @param {Object} params - Paramètres du dépôt
 * @param {string} params.siteOrigineId - ID du site d'origine
 * @param {string} params.siteDestinationId - ID du site de destination
 * @param {string} params.productId - ID du produit
 * @param {number} params.quantite - Quantité à transférer
 * @param {number} params.prixUnitaire - Prix unitaire du produit
 * @param {string} [params.observations] - Observations facultatives
 * @param {string} token - Token d'authentification
 * @returns {Promise}
 */
export const depositStock = async (params, token) => {
    return axiosInstance.post(
        '/api/v1/transactions/deposit',
        {
            siteOrigineId: params.siteOrigineId,
            siteDestinationId: params.siteDestinationId,
            productId: params.productId,
            quantite: Number(params.quantite),
            detentaire: params.detentaire,
            ayant_droit: params.ayant_droit,
            prixUnitaire: Number(params.prixUnitaire),
            observations: params.observations || '',
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: '*/*',
            },
        }
    );
};

/**
 * Effectue un retour de stock à un membre (transfert de produit entre sites)
 * @param {Object} params - Paramètres du retour
 * @param {string} params.detentaire - ID du détentaire
 * @param {string} params.ayant_droit - ID de l'ayant droit
 * @param {string} params.productId - ID du produit
 * @param {string} params.siteOrigineId - ID du site d'origine
 * @param {string} params.siteDestinationId - ID du site de destination
 * @param {number} params.quantite - Quantité à transférer
 * @param {number} params.prixUnitaire - Prix unitaire du produit
 * @param {string} [params.observations] - Observations facultatives
 * @param {string} token - Token d'authentification
 * @returns {Promise}
 */
export const depositStockToAMember = async (params, token) => {
    return axiosInstance.post(
        '/api/v1/transactions/deposit',
        {
            detentaire: params.detentaire,
            ayant_droit: params.ayant_droit,
            productId: params.productId,
            siteOrigineId: params.siteOrigineId,
            siteDestinationId: params.siteDestinationId,
            quantite: Number(params.quantite),
            prixUnitaire: Number(params.prixUnitaire),
            observations: params.observations || '',
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: 'application/json',
            },
        }
    );
};

/**
 * Effectue un retour de stock à un membre (transfert de produit entre sites)
 * @param {Object} params - Paramètres du retour
 * @param {string} params.detentaire - ID du détentaire
 * @param {string} params.ayant_droit - ID de l'ayant droit
 * @param {string} params.productId - ID du produit
 * @param {string} params.siteOrigineId - ID du site d'origine
 * @param {string} params.siteDestinationId - ID du site de destination
 * @param {number} params.quantite - Quantité à transférer
 * @param {number} params.prixUnitaire - Prix unitaire du produit
 * @param {string} [params.observations] - Observations facultatives
 * @param {string} token - Token d'authentification
 * @returns {Promise}
 */
export const returnStockToAMember = async (params, token) => {
    return axiosInstance.post(
        '/api/v1/transactions/return',
        {
            detentaire: params.detentaire,
            ayant_droit: params.ayant_droit,
            productId: params.productId,
            siteOrigineId: params.siteOrigineId,
            siteDestinationId: params.siteDestinationId,
            quantite: Number(params.quantite),
            prixUnitaire: Number(params.prixUnitaire),
            observations: params.observations || '',
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: 'application/json',
            },
        }
    );
};

/**
 * Récupère la liste des transactions en attente (GET /transactions/pending/list)
 * @param {Object} params - Paramètres de la requête
 * @param {string} params.userId - ID de l'utilisateur (Manager/Admin qui doit approuver)
 * @param {number} [params.page] - Numéro de page (défaut: 1)
 * @param {number} [params.limit] - Nombre d'éléments par page (défaut: 10)
 * @param {string} token - Token d'authentification
 * @returns {Promise} - Résultat de l'API contenant la liste des transactions en attente
 */
export const getPendingTransactionsList = async (params, token) => {
    return axiosInstance.get(
        '/api/v1/transactions/pending/list',
        {
            params: {
                userId: params.userId,
                page: params.page || 1,
                limit: params.limit || 10,
            },
            headers: {
                Authorization: `Bearer ${token}`,
                accept: 'application/json',
            },
        }
    );
};

/**
 * Récupère les détails d'une transaction (GET /api/v1/transactions/:transactionId)
 * @param {string} transactionId - ID de la transaction
 * @param {string} token - Token d'authentification
 * @returns {Promise} - Résultat de l'API contenant les détails de la transaction
 */
export const getTransactionById = async (transactionId, token) => {
    return axiosInstance.get(
        `/api/v1/transactions/${transactionId}`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
                accept: 'application/json',
            },
        }
    );
};

/**
 * Approuve une transaction en attente (PATCH /api/v1/transactions/:transactionId/approve)
 * @param {string} transactionId - ID de la transaction
 * @param {Object} params - Paramètres d'approbation
 * @param {string} [params.observations] - Observations facultatives
 * L'identité de l'approbateur est déterminée par le token; aucun identifiant n'est envoyé.
 * @param {string} token - Token d'authentification
 * @returns {Promise} - Résultat de l'API
 */
export const approveTransaction = async (transactionId, params, token) => {
    return axiosInstance.patch(
        `/api/v1/transactions/${transactionId}/approve`,
        { observations: params?.observations || '' },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: 'application/json',
            },
        }
    );
};

/**
 * Rejette une transaction en attente (PATCH /api/v1/transactions/:transactionId/reject)
 * @param {string} transactionId - ID de la transaction
 * @param {Object} params - Paramètres de rejet
 * @param {string} params.motifRejet - Motif du rejet
 * L'identité de l'approbateur est déterminée par le token; aucun identifiant n'est envoyé.
 * @param {string} token - Token d'authentification
 * @returns {Promise} - Résultat de l'API
 */
export const rejectTransaction = async (transactionId, params, token) => {
    return axiosInstance.patch(
        `/api/v1/transactions/${transactionId}/reject`,
        { motifRejet: params.motifRejet },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: 'application/json',
            },
        }
    );
};

/**
 * Initialise une transaction (POST /api/v1/transactions/initialization)
 * @param {Object} params - Paramètres de l'initialisation
 * @param {string} params.productId - ID du produit
 * @param {string} params.siteOrigineId - ID du site d'origine
 * @param {number} params.quantite - Quantité du produit
 * @param {number} params.prixUnitaire - Prix unitaire du produit
 * @param {string} [params.observations] - Observations facultatives
 * @param {string} token - Token d'authentification
 * @returns {Promise} - Résultat de l'API
 */
export const initializeTransaction = async (params, token) => {
    return axiosInstance.post(
        '/api/v1/transactions/initialization',
        {
            productId: params.productId,
            siteOrigineId: params.siteOrigineId,
            quantite: Number(params.quantite),
            prixUnitaire: Number(params.prixUnitaire),
            observations: params.observations || '',
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: 'application/json',
            },
        }
    );
};

/**
 * Crée une transaction de vente
 * POST /api/v1/transactions/vente
 * @param {Object} params - Paramètres de la vente
 * @param {string} params.vendeurId - ID du vendeur
 * @param {string} params.productId - ID du produit
 * @param {string} params.siteOrigineId - ID du site d'origine
 * @param {string} params.siteDestinationId - ID du site de destination
 * @param {number} params.quantite - Quantité
 * @param {string} params.contrepartieId - ID de la contrepartie (acheteur)
 * @param {number} params.rapportEchange - Rapport d'échange
 * @param {string} [params.observations] - Observations facultatives
 * @param {string} token - Token d'authentification
 * @returns {Promise}
 */
export const createVenteTransaction = async (params, token) => {
    return axiosInstance.post(
        '/api/v1/transactions/vente',
        {
            vendeurId: params.vendeurId,
            productId: params.productId,
            siteOrigineId: params.siteOrigineId,
            siteDestinationId: params.siteDestinationId,
            quantite: Number(params.quantite),
            contrepartieId: params.contrepartieId,
            rapportEchange: Number(params.rapportEchange),
            observations: params.observations || '',
        },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
                accept: '*/*',
            },
        }
    );
};

/**
 * Effectue un virement de droit auprès d'un bénéficiaire tiers
 * POST /api/v1/transactions/virement-droit
 * @param {Object} params - Paramètres du virement
 * @param {string} params.beneficiaryId - ID du bénéficiaire (Z)
 * @param {string} params.detentaireId - ID du détenteur (Y)
 * @param {string} params.productId - ID du produit
 * @param {string} params.siteId - ID du site de destination du dépôt (siteDestinationId._id)
 * @param {number} params.quantite - Quantité à transférer
 * @param {string} [params.observations] - Observations facultatives
 * @param {string} token - Token d'authentification
 * @returns {Promise}
 */
export const virementDroit = async (params, token) => {
  const response = await axiosInstance.post(
    '/api/v1/transactions/virement-droit',
    {
      beneficiaryId: params.beneficiaryId,
      detentaireId: params.detentaireId,
      productId: params.productId,
      siteId: params.siteId,
      quantite: Number(params.quantite),
      ...(params.observations ? { observations: params.observations } : {}),
    },
    {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
        accept: '*/*',
      },
    }
  );
  return response.data;
};

/**
 * Récupère les sources disponibles pour un virement de droit.
 * GET /api/v1/transactions/virement-droit/sources
 */
export const getVirementDroitSources = async (params = {}, token) => {
  const response = await axiosInstance.get('/api/v1/transactions/virement-droit/sources', {
    params: {
      page: params.page ?? 1,
      limit: params.limit ?? 10,
      ...(params.search ? { search: params.search } : {}),
    },
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: 'application/json',
    },
  });
  return response.data;
};

/** POST /api/v1/transactions/echange-prive */
export const createPrivateExchange = async (payload, token) => {
  const response = await axiosInstance.post('/api/v1/transactions/echange-prive', payload, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });
  return response.data;
};

/** POST /api/v1/transactions/echange-prive/bulk */
export const createPrivateExchangesBulk = async (items, token) => {
  const normalized = Array.isArray(items) ? items.map((item) => ({
    ...item,
    quantiteA: Number(item.quantiteA),
    rapportEchange: Number(item.rapportEchange),
  })) : [];
  if (normalized.length === 0) throw new Error('items est requis');
  if (normalized.length > 100) throw new Error('Maximum 100 éléments par requête');
  const response = await axiosInstance.post('/api/v1/transactions/echange-prive/bulk', { items: normalized }, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  });
  return response.data;
};

/**
 * Récupère les transactions d'un utilisateur (GET /api/v1/transactions/user/:userId)
 * @param {string} userId - ID de l'utilisateur
 * @param {Object} [params] - Paramètres de la requête
 * @param {number} [params.page] - Numéro de page (défaut: 1)
 * @param {number} [params.limit] - Nombre d'éléments par page (défaut: 10)
 * @param {string} [params.status] - Filtrer par statut: PENDING, APPROVED, REJECTED (optionnel)
 * @param {string} [params.type] - Filtrer par type (optionnel)
 * @param {string} token - Token d'authentification
 * @returns {Promise} - Résultat de l'API contenant la liste des transactions
 */
/**
 * Récupère les dépôts effectués chez d'autres membres (GET /api/v1/transactions/deposit-at-others/me)
 * @param {Object} [params] - Paramètres de filtrage
 * @param {number} [params.page] - Numéro de page (défaut: 1)
 * @param {number} [params.limit] - Nombre d'éléments par page (défaut: 10)
 * @param {string} [params.search] - Recherche par nom de produit ou numéro de transaction
 * @param {string} [params.siteId] - Filtrer par site (ID du site d'origine ou de destination)
 * @param {string} [params.productId] - Filtrer par produit
 * @param {string} [params.detentaireId] - Filtrer par détenteur
 * @param {string} token - Token d'authentification
 * @returns {Promise}
 */
export const getMyDepositsAtOthers = async (params = {}, token) => {
  const { page = 1, limit = 10, search, siteId, productId, detentaireId } = params;
  return axiosInstance.get(
    '/api/v1/transactions/deposit-at-others/me',
    {
      params: {
        page,
        limit,
        ...(search ? { search } : {}),
        ...(siteId ? { siteId } : {}),
        ...(productId ? { productId } : {}),
        ...(detentaireId ? { detentaireId } : {}),
      },
      headers: {
        Authorization: `Bearer ${token}`,
        accept: '*/*',
      },
    }
  );
};

export const getUserTransactions = async (userId, params = {}, token) => {
    const { page = 1, limit = 10, status, type, ...rest } = params || {};
    const query = {
        page,
        limit,
        ...(status ? { status } : {}),
        ...(type ? { type } : {}),
        ...rest,
    };

    return axiosInstance.get(
        `/api/v1/transactions/user/${userId}`,
        {
            params: query,
            headers: {
                Authorization: `Bearer ${token}`,
                accept: 'application/json',
            },
        }
    );
};
/* bulk transaction helpers appended */
export const createDepositsBulk = async (items, token) => {
    const normalized = Array.isArray(items) ? items : [];
    if (normalized.length === 0) throw new Error('items est requis');
    if (normalized.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.post('/api/v1/transactions/deposit/bulk', { items: normalized }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const createReturnsBulk = async (items, token) => {
    const normalized = Array.isArray(items) ? items : [];
    if (normalized.length === 0) throw new Error('items est requis');
    if (normalized.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.post('/api/v1/transactions/return/bulk', { items: normalized }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const createInitializationsBulk = async (items, token) => {
    const normalized = Array.isArray(items) ? items.map((item) => ({
        ...item,
        quantite: Number(item?.quantite),
        ...(item?.prixUnitaire != null ? { prixUnitaire: Number(item.prixUnitaire) } : {}),
    })) : [];
    if (normalized.length === 0) throw new Error('items est requis');
    if (normalized.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.post('/api/v1/transactions/initialization/bulk', { items: normalized }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const createVirementsDroitBulk = async (items, token) => {
    const normalized = Array.isArray(items) ? items : [];
    if (normalized.length === 0) throw new Error('items est requis');
    if (normalized.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.post('/api/v1/transactions/virement-droit/bulk', { items: normalized }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const createVentesBulk = async (items, token) => {
    const normalized = Array.isArray(items) ? items : [];
    if (normalized.length === 0) throw new Error('items est requis');
    if (normalized.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.post('/api/v1/transactions/vente/bulk', { items: normalized }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const approveTransactionsBulk = async (ids, observations, token) => {
    const uniqueIds = Array.isArray(ids) ? [...new Set(ids.filter(Boolean))] : [];
    if (uniqueIds.length === 0) throw new Error('ids est requis');
    if (uniqueIds.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.patch('/api/v1/transactions/approve/bulk', { ids: uniqueIds, observations }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const rejectTransactionsBulk = async (ids, motifRejet, token) => {
    const uniqueIds = Array.isArray(ids) ? [...new Set(ids.filter(Boolean))] : [];
    if (uniqueIds.length === 0) throw new Error('ids est requis');
    if (uniqueIds.length > 100) throw new Error('Maximum 100 elements par requete');
    const res = await axiosInstance.patch('/api/v1/transactions/reject/bulk', { ids: uniqueIds, motifRejet }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const cancelTransaction = async (transactionId, motif = '', token) => {
    const res = await axiosInstance.patch(`/api/v1/transactions/${transactionId}/cancel`, { motif }, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};

export const confirmTransactionReception = async (transactionId, token) => {
    const res = await axiosInstance.patch(`/api/v1/transactions/${transactionId}/confirm-reception`, {}, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return res.data;
};
export const getWithdrawable = async (detentaireId, filters = {}, token) => {
    const params = { detentaireId, ...filters };
    const response = await axiosInstance.get('/api/v1/transactions/return/withdrawable', {
        params,
        headers: { Authorization: token ? `Bearer ${token}` : undefined, accept: 'application/json' },
    });
    return response.data;
};

export const withdrawAll = async (body, token) => {
    const response = await axiosInstance.post('/api/v1/transactions/return/all', body, {
        headers: { Authorization: token ? `Bearer ${token}` : undefined, 'Content-Type': 'application/json', accept: 'application/json' },
    });
    return response.data;
};
