import { useEffect, useRef, useState } from 'react';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Loader } from '../../components/ui/loader';
import { Input } from '../../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '../../components/ui/dialog';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import ActifsTable from '../../components/commons/ActifsTable';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { getUserByEmail, getUsers } from '../../services/user.service';
import { createVirementsDroitBulk } from '../../services/transaction.service';
import { getActifs } from '../../services/ledger.service';
import { getProfile } from '../../services/auth.service';
import { selectAllProduits } from '../../services/product.service';
import { getAccessToken } from '../../services/token.service';
import useDateFormat from '../../utils/useDateFormat.jsx';
import useScreenType from '../../utils/useScreenType';
import { UserAutocomplete } from '../../components/commons/UserAutocomplete';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';
import { getQuantityStepString } from '../../utils/productPrecision.js';

const VirementDroit = () => {
  usePageTitle('Virement de droit');
  const { user } = useAuth();
  const { isDesktop } = useScreenType();

  const [form, setForm] = useState({ quantite: '', observations: '' });

  const [virerModalOpen, setVirerModalOpen] = useState(false);
  const [selectedActifForVirement, setSelectedActifForVirement] = useState(null);

  const [recipientCode, setRecipientCode] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [recipientLookupLoading, setRecipientLookupLoading] = useState(false);
  const [recipientNotFound, setRecipientNotFound] = useState(false);
  const [recipientSearchMode, setRecipientSearchMode] = useState('id');
  const recipientSearchCodeRef = useRef('');
  const [loadingVirement, setLoadingVirement] = useState(false);
  // Conservés uniquement pendant la transition d'interface : le nouveau
  // contrat n'envoie ni site ni détenteur choisi par l'utilisateur.
  const [usersOptions] = useState([]);
  const [detenteurSearch, setDetenteurSearch] = useState('');
  const [, setSelectedDetenteur] = useState(null);
  const [recipientSites] = useState([]);
  const [loadingRecipientSites] = useState(false);
  const [, setSelectedRecipientSite] = useState(null);
  const [siteSearch, setSiteSearch] = useState('');
  const [siteOpen, setSiteOpen] = useState(false);
  const [siteHighlighted, setSiteHighlighted] = useState(0);
  const filteredSites = recipientSites.filter((site) => (
    (site?.siteName || '').toLowerCase().includes(siteSearch.toLowerCase())
  ));

  const dateFormat = useDateFormat();

  const [actifs, setActifs] = useState([]);
  const [loadingActifs, setLoadingActifs] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);

  // Filtres
  const [filterSearch, setFilterSearch] = useState('');
  const [productDecimals, setProductDecimals] = useState({});

  useEffect(() => {
    selectAllProduits({ limit: 500 }).then((response) => {
      const products = Array.isArray(response?.data) ? response.data : Array.isArray(response) ? response : [];
      setProductDecimals(Object.fromEntries(products.map((product) => [String(product._id || product.id), Number(product.decimales ?? 6)])));
    }).catch(() => setProductDecimals({}));
  }, []);

  const fetchActifs = async () => {
    try {
      setLoadingActifs(true);
      let userId = String(user?._id || user?.id || user?.sub || user?.userId || '');
      if (!userId) {
        const profile = await getProfile();
        userId = String(profile?._id || profile?.id || '');
      }
      if (!userId) throw new Error('Identifiant utilisateur introuvable');

      const response = await getActifs(userId, {
        page,
        limit,
        search: filterSearch,
        group: true,
      });
      const body = response?.data || response;
      const rawList = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
      const actifsList = rawList.map((item) => {
        const productId = String(item.productId?._id || item.productId?.id || item.productId || '');
        return {
          ...item,
          id: item.id || item._id,
          _id: item.id || item._id,
          productId,
          productName: item.productName || item.productId?.productName || '-',
          productCode: item.productCode || item.productId?.codeCPC || '',
          productImage: item.productImage || item.productId?.productImage || null,
          decimales: Number(item.decimales ?? productDecimals[productId] ?? item.productId?.decimales ?? 6),
          depot: item.depot || item.siteDestinationId?.siteName || item.siteOrigineId?.siteName || '-',
          depotAdresse: item.depotAdresse || item.siteDestinationId?.siteAddress || item.siteOrigineId?.siteAddress || '-',
          quantiteDetenue: item.quantiteDetenue ?? item.quantite ?? 0,
          quantiteMaxTransferable: item.quantiteMaxTransferable ?? item.quantiteRestantAVirer ?? item.quantiteDisponible ?? item.quantite ?? 0,
          quantiteRestantAVirer: item.quantiteRestantAVirer ?? item.quantiteMaxTransferable ?? item.quantiteDisponible ?? item.quantite ?? 0,
          quantite: item.quantiteDetenue ?? item.quantite ?? 0,
          status: item.statut || item.status,
          detentaire: item.detentaire || item.detentaireId,
          detentaireId: item.detentaireId || item.detentaire?._id || item.detentaire?.id,
          ayant_droit: item.ayantDroitId || item.ayant_droit?._id || item.ayant_droit?.id || item.ayant_droit,
          ayantDroit: item.ayantDroit,
          dateCreation: item.dateCreation || item.createdAt,
          depotId: item.depotId || item.siteDestinationId?._id || item.siteOrigineId?._id,
        };
      });
      setActifs(actifsList);
      const responsePages = Number(body?.totalPages ?? body?.pagination?.totalPages ?? body?.pages);
      const messagePages = Number(body?.message?.match(/page\s+\d+\s*\/\s*(\d+)/i)?.[1]);
      const pageCount = Number.isFinite(responsePages) && responsePages > 0 ? responsePages : messagePages;
      const estimatedTotal = pageCount > 0
        ? (pageCount - 1) * limit + rawList.length
        : rawList.length >= limit ? page * limit + 1 : (page - 1) * limit + rawList.length;
      const totalCount = Number(body?.total ?? body?.pagination?.total ?? body?.meta?.total ?? estimatedTotal);
      setTotal(Number.isFinite(totalCount) ? totalCount : 0);
    } catch (err) {
      console.error('Erreur fetchActifs:', err);
      setActifs([]);
      setTotal(0);
    } finally {
      setLoadingActifs(false);
    }
  };

  useEffect(() => { fetchActifs(); }, [page, limit, filterSearch, productDecimals, user]);

  const resolveRecipientByCode = async (code) => {
    setRecipientLookupLoading(true);
    try {
      const res = await getUsers({ search: code, limit: 10 });
      const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      return list.find(member => member?.userId === code) || list[0] || null;
    } catch (err) {
      console.error('Erreur lors de la recherche du bénéficiaire:', err);
      return null;
    } finally {
      setRecipientLookupLoading(false);
    }
  };

  const resolveRecipientByEmail = async (email) => {
    setRecipientLookupLoading(true);
    try {
      return await getUserByEmail(email);
    } catch (err) {
      console.error('Erreur lors de la recherche du bénéficiaire par e-mail:', err);
      return null;
    } finally {
      setRecipientLookupLoading(false);
    }
  };

  const handleOpenVirementFromActif = (actif) => {
    if (actif?.status && String(actif.status).toUpperCase() !== 'APPROVED') {
      toast.error('Le dépôt de référence doit être approuvé.');
      return;
    }
    const currentUserId = String(user?._id ?? user?.id ?? user?.sub ?? user?.userId ?? '');
    const rightsHolderId = typeof actif?.ayant_droit === 'object'
      ? actif.ayant_droit?._id || actif.ayant_droit?.id
      : actif?.ayant_droit;
    if (currentUserId && rightsHolderId && currentUserId !== String(rightsHolderId)) {
      toast.error('Seul l’ayant droit actuel peut initier ce virement.');
      return;
    }
    setSelectedActifForVirement(actif);
    setForm({ quantite: '', observations: '' });
    setSelectedRecipient(null);
    setRecipientCode('');
    setRecipientName('');
    setRecipientNotFound(false);
    recipientSearchCodeRef.current = '';
    setVirerModalOpen(true);
  };

  const handleConfirmVirement = async () => {
    if (!selectedRecipient || !selectedActifForVirement) {
      toast.error('Veuillez sélectionner un bénéficiaire');
      return;
    }
    try {
      setLoadingVirement(true);
      const token = getAccessToken() || localStorage.getItem('token');
      if (!token) {
        toast.error("Token d'authentification manquant");
        setLoadingVirement(false);
        return;
      }

      const actif = selectedActifForVirement;

      const productId = (actif?.productId && (actif.productId._id || actif.productId)) || actif?.id || '';
      if (!productId) {
        toast.error('Produit introuvable pour cet actif');
        setLoadingVirement(false);
        return;
      }

      const detentaireId = actif?.detentaireId || (typeof actif?.detentaire === 'object'
        ? actif.detentaire?._id || actif.detentaire?.id
        : actif?.detentaire);
      if (!detentaireId) {
        toast.error('Détenteur introuvable pour ce dépôt');
        setLoadingVirement(false);
        return;
      }

      const siteId = actif?.depotId;
      if (!siteId) {
        toast.error('Site du dépôt introuvable pour cet actif');
        setLoadingVirement(false);
        return;
      }

      const quantiteVal = Number(form.quantite);
      if (!Number.isFinite(quantiteVal) || quantiteVal <= 0) {
        toast.error('Quantité invalide');
        setLoadingVirement(false);
        return;
      }
      const quantiteMaxTransferable = Number(actif?.quantiteMaxTransferable);
      if (actif?.quantiteMaxTransferable != null && (!Number.isFinite(quantiteMaxTransferable) || quantiteVal > quantiteMaxTransferable)) {
        toast.error('Quantité supérieure à la quantité virable de ce dépôt');
        setLoadingVirement(false);
        return;
      }

      const sourceAyantDroitId = String(
        user?._id
        || user?.id
        || user?.sub
        || user?.userId
        || actif?.ayant_droit?._id
        || actif?.ayant_droit?.id
        || actif?.ayant_droit
        || ''
      );
      const destinationAyantDroitId = selectedRecipient._id || selectedRecipient.id || selectedRecipient;
      if (sourceAyantDroitId === String(destinationAyantDroitId)) {
        toast.error('Le bénéficiaire doit être différent de l’ayant droit actuel.');
        return;
      }

      const result = await createVirementsDroitBulk([{
        beneficiaryId: destinationAyantDroitId,
        detentaireId,
        productId,
        siteId,
        quantite: quantiteVal,
        ...(form.observations.trim() ? { observations: form.observations.trim() } : {}),
      }], token);
      const reliquat = Math.max(0, quantiteMaxTransferable - quantiteVal);
      const errors = Array.isArray(result?.errors) ? result.errors : [];
      if (result?.status === 'success') toast.success(result?.message || `Virement de droit envoyé et en attente d'approbation. Quantité : ${quantiteVal}; reliquat estimé : ${reliquat}.`);
      else if (result?.status === 'partial_success') { toast.warning(result?.message || `${errors.length} échec(s)`); errors.slice(0,3).forEach((e) => toast.error(e?.reason || 'Échec')); }
      else { toast.error(result?.message || 'Erreur lors du virement de droit'); errors.slice(0,3).forEach((e) => toast.error(e?.reason || 'Échec')); }
      setVirerModalOpen(false);
      setSelectedActifForVirement(null);
      setSelectedRecipient(null);
      setRecipientCode('');
      setRecipientName('');
      setRecipientNotFound(false);
      recipientSearchCodeRef.current = '';
      setForm({ quantite: '', observations: '' });
      await fetchActifs();
    } catch (err) {
      console.error('Erreur lors du virement :', err);
      toast.error(getTransactionErrorMessage(err, 'Erreur lors du virement de droit'));
    } finally {
      setLoadingVirement(false);
    }
  };

  const actif = selectedActifForVirement;
  const productId = actif?.productId?._id || actif?.productId || actif?.id || '';
  const quantity = Number(form.quantite);
  const quantiteMaxTransferable = Number(actif?.quantiteMaxTransferable);
  const reliquatAfterSaisie = Number.isFinite(quantiteMaxTransferable)
    ? Math.max(0, quantiteMaxTransferable - (Number.isFinite(quantity) ? quantity : 0))
    : null;
  const quantityIsValid = form.quantite !== ''
    && Number.isFinite(quantity)
    && quantity > 0
    && (actif?.quantiteMaxTransferable == null || (Number.isFinite(quantiteMaxTransferable) && quantity <= quantiteMaxTransferable));
  const isVirementFormValid = Boolean(
    selectedRecipient
    && productId
    && quantityIsValid
    && !recipientLookupLoading
  );

  return (
    <div className="px-4 md:px-6 mx-auto">
      {user && user.userValidated === false ? (
        <UserNotValidatedBanner />
      ) : (
        <>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-2xl text-neutral-900 mb-2">Virement de droit</h1>
              <p className="text-sm text-neutral-600">Transfert du droit d'un actif à un bénéficiaire tiers</p>
            </div>
          </div>

          <Card className="border-neutral-200 bg-white">
            <div className="p-4 space-y-4">
              <div className="flex flex-wrap gap-4">
                <div className="flex-1 min-w-50">
                  <Input
                    placeholder="Rechercher par produit ou transaction..."
                    value={filterSearch}
                    onChange={e => { setFilterSearch(e.target.value); setPage(1); }}
                    className="border-neutral-300"
                  />
                </div>
              </div>
              <ActifsTable loading={loadingActifs} actifs={actifs} dateFormat={dateFormat} isDesktop={isDesktop} onVirerDroit={handleOpenVirementFromActif} />
              <PaginationControls
                page={page}
                total={total}
                limit={limit}
                loading={loadingActifs}
                onPageChange={setPage}
                onLimitChange={setLimit}
                showLimitSelector
                className="pt-2"
              />
            </div>
          </Card>

          <Dialog open={virerModalOpen} onOpenChange={(open) => {
            setVirerModalOpen(open);
            if (!open) {
              setSelectedActifForVirement(null);
              setSelectedRecipient(null);
              setRecipientCode('');
              setRecipientName('');
              setRecipientNotFound(false);
              recipientSearchCodeRef.current = '';
              setSelectedDetenteur(null);
              setDetenteurSearch('');
              setForm({ quantite: '', observations: '' });
            }
          }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>VIREMENT DE DROIT</DialogTitle>
                <DialogDescription>
                  Virement de droit auprès d'un bénéficiaire tiers
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">ID Transaction</label>
                  <Input disabled value="Généré automatiquement" className="border-neutral-300 bg-neutral-50 text-neutral-500" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Intitulé transaction</label>
                  <Input disabled value="VIREMENT DE DROIT" className="border-neutral-300 bg-neutral-50" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Bénéficiaire (Z) <span className="text-red-500 ml-0.5">*</span></label>
                  <div className={`rounded-md p-2 ${recipientNotFound ? 'border border-red-400 bg-red-50' : ''}`}>
                    <div className="grid grid-cols-1 gap-3">
                      <div>
                        <MemberIdLookupInput
                          placeholder="ID du membre (8 caractères) ou e-mail"
                          value={recipientCode}
                          emailLookupLoading={recipientLookupLoading}
                          searchMode={recipientSearchMode}
                          onSearchModeChange={setRecipientSearchMode}
                          onSearch={(value, mode) => {
                            const searchValue = String(value || '').trim();
                            if (mode === 'email') {
                              const search = searchValue.toLowerCase();
                              recipientSearchCodeRef.current = search;
                              setSelectedRecipient(null);
                              setRecipientName('');
                              setRecipientNotFound(false);
                              resolveRecipientByEmail(search).then(found => {
                                if (recipientSearchCodeRef.current !== search) return;
                                if (!found) {
                                  setRecipientNotFound(true);
                                  return;
                                }
                                const name = ([found.userName, found.userFirstname].filter(Boolean).join(' ') || found.userNickName || found.name || '');
                                setSelectedRecipient(found);
                                setRecipientName(name);
                              });
                              return;
                            }
                            const code = searchValue.toUpperCase();
                            if (code.length !== 8) return;
                            recipientSearchCodeRef.current = code;
                            setRecipientCode(code);
                            setSelectedRecipient(null);
                            setRecipientName('');
                            setRecipientNotFound(false);
                            resolveRecipientByCode(code).then(found => {
                              if (recipientSearchCodeRef.current !== code) return;
                              if (!found) {
                                setRecipientNotFound(true);
                                return;
                              }
                              const name = ([found.userName, found.userFirstname].filter(Boolean).join(' ') || found.userNickName || found.name || '');
                              setSelectedRecipient(found);
                              setRecipientName(name);
                            });
                          }}
                          onChange={e => {
                            const rawValue = e.target.value;
                            const value = recipientSearchMode === 'email' ? rawValue : rawValue.toUpperCase();
                            const code = value.trim();
                            recipientSearchCodeRef.current = recipientSearchMode === 'email' ? code.toLowerCase() : code;
                            setRecipientCode(value);
                            setSelectedRecipient(null);
                            setRecipientName('');
                            setRecipientNotFound(false);
                          }}
                          className={`border-neutral-300 ${recipientNotFound ? 'border-red-400 bg-white' : ''}`}
                        />
                      </div>
                      <Input
                        placeholder={recipientNotFound ? 'Membre non trouvé' : 'Nom du bénéficiaire'}
                        value={recipientName}
                        readOnly
                        disabled={recipientLookupLoading}
                        className={`border-neutral-300 bg-neutral-100 text-neutral-700 ${recipientNotFound ? 'border-red-400 text-red-600' : ''}`}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        {recipientLookupLoading ? (
                          <span className="text-neutral-400">Recherche en cours...</span>
                        ) : recipientName ? (
                          <span className="text-emerald-600">Membre valide</span>
                        ) : recipientNotFound ? (
                          <span className="text-red-600">Membre invalide</span>
                        ) : recipientCode && !recipientCode.includes('@') && recipientCode.length !== 8 ? (
                          <span className="text-amber-600">Le code doit contenir exactement 8 caractères</span>
                        ) : (
                          <span className="text-neutral-500" />
                        )}
                        <span className="text-neutral-400">{recipientCode.includes('@') ? '' : `${recipientCode.length}/8`}</span>
                      </div>
                      {recipientNotFound && (
                        <p className="text-xs text-red-600">Aucun membre trouvé avec cet ID ou cette adresse e-mail.</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="hidden">
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Site du bénéficiaire (Z) <span className="text-red-500 ml-0.5">*</span></label>
                  <div className="relative">
                    <Input
                      placeholder={loadingRecipientSites ? 'Chargement...' : selectedRecipient ? 'Rechercher le site...' : 'Sélectionnez d\'abord le bénéficiaire'}
                      value={siteSearch}
                      onChange={(e) => { setSiteSearch(e.target.value); setSiteHighlighted(0); }}
                      onFocus={() => { setSiteOpen(true); setSiteHighlighted(0); }}
                      onBlur={() => setTimeout(() => setSiteOpen(false), 150)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') return setSiteOpen(false);
                        if (!siteOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                          setSiteOpen(true);
                          e.preventDefault();
                          return;
                        }
                        if (siteOpen) {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setSiteHighlighted(i => Math.min(i + 1, Math.max(filteredSites.length - 1, 0)));
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setSiteHighlighted(i => Math.max(i - 1, 0));
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            const site = filteredSites[siteHighlighted];
                            if (site) {
                              setSelectedRecipientSite(site);
                              setSiteSearch(site.siteName);
                              setSiteOpen(false);
                            }
                          }
                        }
                      }}
                      className="w-full border-neutral-300"
                      disabled={!selectedRecipient || loadingRecipientSites}
                    />
                    {siteOpen && filteredSites.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
                        {filteredSites.map((site, idx) => (
                          <button
                            type="button"
                            key={site._id}
                            onMouseEnter={() => setSiteHighlighted(idx)}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setSelectedRecipientSite(site); setSiteSearch(site.siteName); setSiteOpen(false); }}
                            className={`w-full text-left px-3 py-2 text-sm ${idx === siteHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
                          >
                            {site.siteName}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="hidden">
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Détenteur (Y) <span className="text-red-500 ml-0.5">*</span></label>
                  <UserAutocomplete
                    users={usersOptions}
                    value={detenteurSearch}
                    onChange={setDetenteurSearch}
                    onSelect={(user) => {
                      setSelectedDetenteur(user);
                      setDetenteurSearch(`${user.name || user.userName || user.userNickName || ''} - ${user.numeroMembre || user._id || ''}`);
                    }}
                    getSubLabel={(user) => `${user.numeroMembre || ''}`}
                    placeholder={usersOptions.length === 0 ? 'Chargement...' : 'Rechercher le détenteur...'}
                    className="w-full border-neutral-300"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Produit</label>
                  <Input disabled value={actif?.productName || '-'} className="border-neutral-300 bg-neutral-50" />
                </div>

                <p className="text-xs text-neutral-500">
                  Le détenteur et le site du dépôt de référence restent inchangés.
                </p>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Quantité <span className="text-red-500 ml-0.5">*</span></label>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min={0}
                      step={getQuantityStepString(actif)}
                      max={actif?.quantiteMaxTransferable ?? undefined}
                      value={form.quantite}
                      onChange={(e) => {
                        const rawValue = e.target.value;
                        if (rawValue === '') {
                          setForm(prev => ({ ...prev, quantite: '' }));
                          return;
                        }
                        const nextValue = Number(rawValue);
                        const max = Number(actif?.quantiteMaxTransferable);
                        setForm(prev => ({
                          ...prev,
                          quantite: Number.isFinite(max) ? String(Math.min(max, Math.max(0, nextValue))) : rawValue,
                        }));
                      }}
                      className="w-full border-neutral-300"
                    />
                    {actif?.quantiteMaxTransferable != null && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setForm(prev => ({ ...prev, quantite: String(actif.quantiteMaxTransferable) }))}
                        className="shrink-0"
                      >
                        Tout virer
                      </Button>
                    )}
                  </div>
                  {actif?.quantiteDetenue != null && (
                    <div className="text-xs text-neutral-500 mt-1">Détenu: {actif.quantiteDetenue}</div>
                  )}
                  {actif?.quantiteMaxTransferable != null && (
                    <div className="text-xs text-neutral-500 mt-1">Virable: {actif.quantiteMaxTransferable}</div>
                  )}
                  {reliquatAfterSaisie != null && (
                    <div className="text-xs text-neutral-500 mt-1">Reste à virer: {reliquatAfterSaisie}</div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Observations</label>
                  <Input
                    placeholder="Observations facultatives"
                    value={form.observations}
                    onChange={(e) => setForm(prev => ({ ...prev, observations: e.target.value }))}
                    className="border-neutral-300"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4">
                  <Button variant="outline" onClick={() => setVirerModalOpen(false)} className="w-full sm:w-auto">Annuler</Button>
                  <Button status={loadingVirement ? 'loading' : (isVirementFormValid ? 'active' : 'inactive')} onClick={handleConfirmVirement} disabled={!isVirementFormValid || loadingVirement} color="default" className="w-full sm:w-auto">
                    {loadingVirement && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Confirmer le virement
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
};

export default VirementDroit;
