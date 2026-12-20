import { useEffect, useMemo, useRef, useState } from 'react';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Loader } from '../../components/ui/loader';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '../../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '../../components/ui/table';
import { Badge } from '../../components/ui/badge';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { getUserByEmail, getUserById } from '../../services/user.service';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';
import { getSitesByUser } from '../../services/site.service';
import { getQuantiteVendableBySite } from '../../services/actifs.service';
import { selectAllProduits } from '../../services/product.service';
import { getDefaultPrices, findDefaultPrice } from '../../services/defaultPrice.service';
import { createExchangePublication, getExchangeOffers, getMyExchangeOffers, cancelExchangeOffer, cancelExchangePublication, buyExchangeOffer } from '../../services/exchange.service';
import { getMyDepositsAtOthers } from '../../services/transaction.service';
import { getAccessToken } from '../../services/token.service';
import { formatThousands } from '../../utils/formatNumber.js';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';
import { getProductDecimals, getQuantityStepString } from '../../utils/productPrecision.js';

const initialOfferForm = {
  detenteurAId: '',
  depotAId: '',
  productAId: '',
  quantiteA: '',
  productBId: '',
  tauxEchange: '',
  acceptedDetenteurBIds: [],
};

const initialFilters = {
  productAId: 'all',
  productBId: 'all',
  detentaireAId: 'all',
  acceptedDetenteurBId: 'all',
  minTaux: '',
  maxTaux: '',
  vendeurId: '',
  sort: 'recent',
};

const productSelectContentClassName = 'w-[var(--radix-select-trigger-width)] min-w-0 max-w-[var(--radix-select-trigger-width)]';
const productSelectItemClassName = 'overflow-hidden';

const asArray = (value) => {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.data?.data)) return value.data.data;
  return [];
};

const unwrapUser = (value) => value?.user || value?.data?.user || value?.data?.data || value?.data || value;

const getId = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value._id || value.id || '';
};

const productLabel = (value) => {
  if (!value) return '-';
  if (typeof value === 'string') return value;
  return value.productName || value.name || value.label || value.codeCPC || value._id || '-';
};

const userLabel = (value) => {
  if (!value) return '-';
  if (typeof value === 'string') return value;
  const name = value.name || value.userNickName || value.userName || value.email || value._id || '-';
  const memberNumber = value.numeroMembre || value.memberNumber;
  return memberNumber ? `${name} - ${memberNumber}` : name;
};

const siteLabel = (value) => {
  if (!value) return '-';
  if (typeof value === 'string') return value;
  return value.siteName || value.name || value.siteAddress || value._id || '-';
};

const EchangeActifs = () => {
  usePageTitle("Échange d'actifs");
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [detenteurSites, setDetenteurSites] = useState([]);
  const [siteActifs, setSiteActifs] = useState([]);

  const [offerForm, setOfferForm] = useState(initialOfferForm);
  const offerFormRef = useRef(offerForm);
  const prefillRequestRef = useRef(0);
  offerFormRef.current = offerForm;
  const [creating, setCreating] = useState(false);
  const [loadingLookups, setLoadingLookups] = useState(false);
  const [loadingSites, setLoadingSites] = useState(false);
  const [loadingActifs, setLoadingActifs] = useState(false);

  // Saisie des détenteurs Y acceptés par ID (style parrain)
  const [acceptedDetenteurCode, setAcceptedDetenteurCode] = useState('');
  const [acceptedDetenteurName, setAcceptedDetenteurName] = useState('');
  const [acceptedDetenteurSearchMode, setAcceptedDetenteurSearchMode] = useState('id');
  const [resolvedAcceptedDetenteur, setResolvedAcceptedDetenteur] = useState(null);
  const [acceptedDetenteurLookupLoading, setAcceptedDetenteurLookupLoading] = useState(false);
  const [acceptedDetenteurNotFound, setAcceptedDetenteurNotFound] = useState(false);
  const [acceptedDetenteurMembers, setAcceptedDetenteurMembers] = useState([]);
  const acceptedDetenteurSearchRef = useRef('');

  const [detenteurWCode, setDetenteurWCode] = useState('');
  const [detenteurWName, setDetenteurWName] = useState('');
  const [detenteurWSearchMode, setDetenteurWSearchMode] = useState('id');
  const [resolvedDetenteurW, setResolvedDetenteurW] = useState(null);
  const [detenteurWLookupLoading, setDetenteurWLookupLoading] = useState(false);
  const [detenteurWNotFound, setDetenteurWNotFound] = useState(false);
  const detenteurWSearchRef = useRef('');

  const [filters, setFilters] = useState(initialFilters);
  const [offers, setOffers] = useState([]);
  const [offersTotal, setOffersTotal] = useState(0);
  const [offersPage, setOffersPage] = useState(1);
  const [offersLimit, setOffersLimit] = useState(20);
  const [loadingOffers, setLoadingOffers] = useState(false);

  const [buyDialogOpen, setBuyDialogOpen] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [buyQuantity, setBuyQuantity] = useState('');
  const [buying, setBuying] = useState(false);
  const [draftOfferLines, setDraftOfferLines] = useState([]);
  const [paymentSites, setPaymentSites] = useState([]);
  const [paymentSiteId, setPaymentSiteId] = useState('');
  const [loadingAcceptedSites, setLoadingAcceptedSites] = useState(false);
  const [acceptedPaymentLocations, setAcceptedPaymentLocations] = useState([]);
  const [mineOffers, setMineOffers] = useState([]);
  const [mineStatus, setMineStatus] = useState('all');
  const [loadingMine, setLoadingMine] = useState(false);
  const [removingOfferId, setRemovingOfferId] = useState(null);
  const [removingPublicationId, setRemovingPublicationId] = useState(null);
  const [buyerPaymentOptions, setBuyerPaymentOptions] = useState([]);
  const [selectedBuyerPayment, setSelectedBuyerPayment] = useState('');

  const productOptions = useMemo(() => products.map((product) => ({
    id: getId(product),
    label: productLabel(product),
    decimales: Number(product.decimales ?? 6),
  })).filter((product) => product.id), [products]);

  const detenteurSiteOptions = useMemo(() => detenteurSites.map((site) => ({
    id: getId(site),
    label: siteLabel(site),
  })).filter((site) => site.id), [detenteurSites]);

  const actifOptions = useMemo(() => siteActifs.map((actif) => {
    const product = actif.productId || actif.produit || actif.product || {};
    const id = getId(product) || actif.productId || actif.id || actif._id;
    return {
      id,
      label: actif.productName || productLabel(product),
      quantite: actif.quantite,
      decimales: Number(product?.decimales ?? actif?.decimales ?? 6),
    };
  }).filter((actif) => actif.id), [siteActifs]);

  const selectedProductA = actifOptions.find((actif) => actif.id === offerForm.productAId);

  const loadLookups = async () => {
    try {
      setLoadingLookups(true);
      const productsRes = await selectAllProduits({ limit: 500 });
      setProducts(asArray(productsRes));
    } catch (err) {
      console.error('Erreur chargement référentiels échange:', err);
      toast.error('Erreur lors du chargement des référentiels');
    } finally {
      setLoadingLookups(false);
    }
  };

  const loadDetenteurSites = async (detenteurId) => {
    if (!detenteurId) {
      setDetenteurSites([]);
      setSiteActifs([]);
      return;
    }
    try {
      setLoadingSites(true);
      const res = await getSitesByUser(detenteurId);
      setDetenteurSites(asArray(res));
      setSiteActifs([]);
    } catch (err) {
      console.error('Erreur chargement sites détenteur:', err);
      setDetenteurSites([]);
      toast.error('Erreur lors du chargement des dépôts');
    } finally {
      setLoadingSites(false);
    }
  };

  const loadAcceptedDetenteurSites = async (detenteurId) => {
    setPaymentSiteId('');
    if (!detenteurId) {
      setPaymentSites([]);
      return;
    }
    try {
      setLoadingAcceptedSites(true);
      const result = await getSitesByUser(detenteurId);
      setPaymentSites(asArray(result));
    } catch {
      setPaymentSites([]);
      toast.error('Impossible de charger les sites de ce détenteur');
    } finally {
      setLoadingAcceptedSites(false);
    }
  };

  const loadSiteActifs = async (siteId) => {
    if (!siteId) {
      setSiteActifs([]);
      return;
    }
    try {
      setLoadingActifs(true);
      const res = await getQuantiteVendableBySite(siteId);
      setSiteActifs(asArray(res));
    } catch (err) {
      console.error('Erreur chargement actifs dépôt:', err);
      setSiteActifs([]);
      toast.error('Erreur lors du chargement des produits du dépôt');
    } finally {
      setLoadingActifs(false);
    }
  };

  const buildOfferParams = (pageOverride = offersPage) => ({
    page: pageOverride,
    limit: offersLimit,
    ...(filters.productAId !== 'all' ? { productAId: filters.productAId } : {}),
    ...(filters.productBId !== 'all' ? { productBId: filters.productBId } : {}),
    ...(filters.detentaireAId && filters.detentaireAId !== 'all' ? { detentaireAId: filters.detentaireAId } : {}),
    ...(filters.acceptedDetenteurBId && filters.acceptedDetenteurBId !== 'all' ? { acceptedDetenteurBId: filters.acceptedDetenteurBId } : {}),
    ...(filters.minTaux !== '' ? { minTaux: filters.minTaux } : {}),
    ...(filters.maxTaux !== '' ? { maxTaux: filters.maxTaux } : {}),
    ...(filters.vendeurId ? { vendeurId: filters.vendeurId } : {}),
    sort: filters.sort || 'recent',
  });

  const loadOffers = async (pageOverride) => {
    try {
      setLoadingOffers(true);
      const token = getAccessToken();
      const res = await getExchangeOffers(buildOfferParams(pageOverride), token);
      setOffers(asArray(res));
      setOffersTotal(res?.total ?? res?.data?.total ?? asArray(res).length);
    } catch (err) {
      console.error('Erreur chargement offres échange:', err);
      setOffers([]);
      setOffersTotal(0);
      toast.error(err?.response?.data?.message || 'Erreur lors du chargement des offres');
    } finally {
      setLoadingOffers(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    const requestId = prefillRequestRef.current + 1;
    prefillRequestRef.current = requestId;
    const { detenteurAId, depotAId, productAId } = offerForm;
    const token = getAccessToken();
    if (!token || !detenteurAId || !depotAId || !productAId) return undefined;

    let active = true;
    const productBAtStart = offerFormRef.current.productBId;
    const tauxAtStart = offerFormRef.current.tauxEchange;
    getDefaultPrices({ productId: productAId, detentaireId: detenteurAId, siteId: depotAId }, token)
      .then((response) => {
        if (!active || prefillRequestRef.current !== requestId) return;
        const price = findDefaultPrice(response, { productId: productAId, detentaireId: detenteurAId, siteId: depotAId });
        if (!price) return;
        const counterProductId = getId(price.counterProductId);
        setOfferForm((previous) => {
          const updates = {};
          if (counterProductId && previous.productBId === productBAtStart) {
            updates.productBId = counterProductId;
          }
          if (price.rate !== undefined && price.rate !== null && previous.tauxEchange === tauxAtStart) {
            updates.tauxEchange = String(price.rate);
          }
          return Object.keys(updates).length > 0 ? { ...previous, ...updates } : previous;
        });
      })
      .catch((error) => {
        console.error('Impossible de charger le prix par défaut:', error);
      });

    return () => { active = false; };
  }, [offerForm.detenteurAId, offerForm.depotAId, offerForm.productAId]);

  useEffect(() => {
    loadOffers();
  }, [offersPage, offersLimit]);

  useEffect(() => {
    loadMineOffers(mineStatus);
  }, [mineStatus]);

  const loadMineOffers = async (status = mineStatus) => {
    setLoadingMine(true);
    try {
      const result = await getMyExchangeOffers({ statut: status, page: 1, limit: 100 }, getAccessToken());
      setMineOffers(asArray(result));
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de charger vos offres');
      setMineOffers([]);
    } finally {
      setLoadingMine(false);
    }
  };

  const stageOfferLine = () => {
    if (!offerForm.detenteurAId || !offerForm.depotAId || !offerForm.productAId || !offerForm.quantiteA || !offerForm.productBId || !offerForm.tauxEchange) {
      toast.error('Complétez la ligne avant de l’ajouter à la publication');
      return;
    }
    if (draftOfferLines.length >= 19) return toast.error('Une publication est limitée à 20 lignes');
    setDraftOfferLines((lines) => [...lines, {
      productAId: offerForm.productAId,
      quantiteA: Number(offerForm.quantiteA),
      detentaireAId: offerForm.detenteurAId,
      depotAId: offerForm.depotAId,
      productBId: offerForm.productBId,
      tauxEchange: Number(offerForm.tauxEchange),
    }]);
    setOfferForm((prev) => ({ ...prev, detenteurAId: '', depotAId: '', productAId: '', quantiteA: '', productBId: '', tauxEchange: '' }));
    setDetenteurSites([]);
    setSiteActifs([]);
    setDetenteurWCode('');
    setDetenteurWName('');
    setResolvedDetenteurW(null);
  };

  const addAcceptedDetenteur = () => {
    if (!resolvedAcceptedDetenteur) return toast.error('Validez un détenteur avant de l’ajouter');
    const id = getId(resolvedAcceptedDetenteur);
    if (!id) return toast.error('Impossible de résoudre l’ID du détenteur');

    if (paymentSiteId) {
      const alreadyAdded = acceptedPaymentLocations.some((location) => location.detenteurId === id && location.siteId === paymentSiteId);
      if (alreadyAdded) return toast.error('Ce détenteur et ce site sont déjà ajoutés');
      setOfferForm((prev) => ({ ...prev, acceptedDetenteurBIds: prev.acceptedDetenteurBIds.filter((holderId) => holderId !== id) }));
      setAcceptedPaymentLocations((current) => [...current, { detenteurId: id, siteId: paymentSiteId }]);
    } else {
      if (offerForm.acceptedDetenteurBIds.includes(id)) return toast.error('Ce détenteur est déjà ajouté');
      setAcceptedPaymentLocations((current) => current.filter((location) => location.detenteurId !== id));
      setOfferForm((prev) => ({ ...prev, acceptedDetenteurBIds: [...prev.acceptedDetenteurBIds, id] }));
    }
    setAcceptedDetenteurMembers((current) => current.some((member) => getId(member) === id) ? current : [...current, resolvedAcceptedDetenteur]);
    setAcceptedDetenteurCode('');
    setAcceptedDetenteurName('');
    setResolvedAcceptedDetenteur(null);
    setAcceptedDetenteurNotFound(false);
    acceptedDetenteurSearchRef.current = '';
    setPaymentSiteId('');
    setPaymentSites([]);
  };

  const openBuyDialog = async (offer) => {
    setSelectedOffer(offer);
    setBuyQuantity('');
    setSelectedBuyerPayment('');
    setBuyerPaymentOptions([]);
    setBuyDialogOpen(true);
    try {
      const productBId = getId(offer.productBId || offer.productB);
      const response = await getMyDepositsAtOthers({ page: 1, limit: 100, productId: productBId }, getAccessToken());
      const deposits = asArray(response?.data || response);
      const exactLocations = offer.acceptedPaymentLocations || [];
      const acceptedHolderIds = (offer.acceptedDetenteurBIds || offer.acceptedDetenteursB || offer.acceptedDetenteurs || []).map(getId);
      const options = deposits.filter((deposit) => {
        const holderId = getId(deposit.detentaireId || deposit.detentaire || deposit.detenteurId);
        const siteId = getId(deposit.siteDestinationId || deposit.siteId || deposit.depotId);
        const available = Number(deposit.quantiteDisponible ?? deposit.quantiteMaxTransferable ?? deposit.quantiteDetenue ?? deposit.quantite ?? 0);
        if (available <= 0 || (deposit.status && deposit.status !== 'APPROVED')) return false;
        if (exactLocations.length || acceptedHolderIds.length) {
          return exactLocations.some((place) => getId(place.detenteurId) === holderId && getId(place.siteId) === siteId)
            || acceptedHolderIds.includes(holderId);
        }
        return holderId === getId(offer.detentaireAId || offer.detenteurA);
      }).map((deposit) => ({
        detenteurId: getId(deposit.detentaireId || deposit.detentaire || deposit.detenteurId),
        siteId: getId(deposit.siteDestinationId || deposit.siteId || deposit.depotId),
        label: `${userLabel(deposit.detentaireId || deposit.detentaire || deposit.detenteurId)} — ${siteLabel(deposit.siteDestinationId || deposit.siteId || deposit.depotId)}`,
      }));
      setBuyerPaymentOptions(options.filter((option, index) => options.findIndex((other) => other.detenteurId === option.detenteurId && other.siteId === option.siteId) === index));
    } catch {
      setBuyerPaymentOptions([]);
    }
  };

  const handleSubmitOffer = async (event) => {
    event.preventDefault();
    const currentLine = {
      productAId: offerForm.productAId,
      quantiteA: Number(offerForm.quantiteA),
      detentaireAId: offerForm.detenteurAId,
      depotAId: offerForm.depotAId,
      productBId: offerForm.productBId,
      tauxEchange: Number(offerForm.tauxEchange),
    };
    const hasCurrentLine = Boolean(currentLine.productAId && offerForm.quantiteA && currentLine.detentaireAId && currentLine.depotAId && currentLine.productBId && offerForm.tauxEchange);
    if (!hasCurrentLine && draftOfferLines.length === 0) {
      toast.error('Veuillez remplir tous les champs obligatoires');
      return;
    }
    if (hasCurrentLine && (!Number.isFinite(currentLine.quantiteA) || currentLine.quantiteA <= 0)) {
      toast.error('Veuillez saisir une quantité supérieure à 0');
      return;
    }

    try {
      setCreating(true);
      const token = getAccessToken();
      if (!token) {
        toast.error('Authentification requise');
        return;
      }

      const publication = await createExchangePublication({
        lignes: [...draftOfferLines, ...(hasCurrentLine ? [currentLine] : [])],
        acceptedPaymentLocations,
        acceptedDetenteurBIds: offerForm.acceptedDetenteurBIds,
      }, token);

      toast.success(publication?.message || `${draftOfferLines.length + (hasCurrentLine ? 1 : 0)} offre(s) publiée(s)`);
      setOfferForm(initialOfferForm);
      setDraftOfferLines([]);
      setAcceptedPaymentLocations([]);
      setDetenteurSites([]);
      setSiteActifs([]);
      setAcceptedDetenteurMembers([]);
      setAcceptedDetenteurCode('');
      setAcceptedDetenteurName('');
      setResolvedAcceptedDetenteur(null);
      setAcceptedDetenteurNotFound(false);
      acceptedDetenteurSearchRef.current = '';
      setAcceptedPaymentLocations([]);
      setPaymentSites([]);
      setPaymentSiteId('');
      setDetenteurWCode('');
      setDetenteurWName('');
      setResolvedDetenteurW(null);
      setDetenteurWNotFound(false);
      detenteurWSearchRef.current = '';
      setOffersPage(1);
      await loadOffers(1);
      await loadMineOffers('all');
    } catch (err) {
      console.error("Erreur création offre d'échange:", err);
      toast.error(err?.response?.data?.message || "Erreur lors de la création de l'offre");
    } finally {
      setCreating(false);
    }
  };

  const handleFilterSubmit = (event) => {
    event.preventDefault();
    setOffersPage(1);
    loadOffers(1);
  };

  const handleBuyOffer = async () => {
    if (!selectedOffer || !buyQuantity) {
      toast.error('Veuillez saisir la quantité à acheter');
      return;
    }
    if (!Number.isFinite(Number(buyQuantity)) || Number(buyQuantity) <= 0) {
      toast.error('Veuillez saisir une quantité supérieure à 0');
      return;
    }

    try {
      setBuying(true);
      const token = getAccessToken();
      if (!token) {
        toast.error('Authentification requise');
        return;
      }

      const selectedLocation = buyerPaymentOptions.find((location) => `${location.detenteurId}|${location.siteId}` === selectedBuyerPayment);
      const response = await buyExchangeOffer(getId(selectedOffer), {
        quantiteA: Number(buyQuantity),
        ...(selectedLocation ? { detentaireBId: selectedLocation.detenteurId, depotBId: selectedLocation.siteId } : {}),
      }, token);
      toast.success(response?.message || 'Achat effectué.');
      setBuyDialogOpen(false);
      setSelectedOffer(null);
      setBuyQuantity('');
      await loadOffers();
      await loadMineOffers(mineStatus);
    } catch (err) {
      console.error("Erreur achat offre d'échange:", err);
      toast.error(getTransactionErrorMessage(err, "Erreur lors de l'achat"));
    } finally {
      setBuying(false);
    }
  };

  const handleRemoveOffer = async (offer) => {
    const id = getId(offer);
    setRemovingOfferId(id);
    try {
      await cancelExchangeOffer(id, getAccessToken());
      toast.success('Offre retirée et quantité libérée');
      await loadMineOffers(mineStatus);
      await loadOffers();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de retirer cette offre');
    } finally {
      setRemovingOfferId(null);
    }
  };

  const handleRemovePublication = async (publicationId) => {
    setRemovingPublicationId(publicationId);
    try {
      await cancelExchangePublication(publicationId, getAccessToken());
      toast.success('Publication retirée');
      await loadMineOffers(mineStatus);
      await loadOffers();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de retirer cette publication');
    } finally {
      setRemovingPublicationId(null);
    }
  };

  // Recherche à la demande d'un détenteur Y non présent dans la map locale
  const resolveAcceptedDetenteurByCode = async (code) => {
    setAcceptedDetenteurLookupLoading(true);
    try {
      const member = unwrapUser(await getUserById(code));
      if (acceptedDetenteurSearchRef.current !== code) return;
      if (!member || !getId(member)) {
        setAcceptedDetenteurNotFound(true);
        setResolvedAcceptedDetenteur(null);
        setAcceptedDetenteurName('');
        return;
      }
      setResolvedAcceptedDetenteur(member);
      setAcceptedDetenteurName(userLabel(member));
      await loadAcceptedDetenteurSites(getId(member));
    } catch (err) {
      console.error('Erreur lors de la recherche du détenteur Y:', err);
      if (acceptedDetenteurSearchRef.current === code) {
        setAcceptedDetenteurNotFound(true);
        setResolvedAcceptedDetenteur(null);
        setAcceptedDetenteurName('');
      }
    } finally {
      setAcceptedDetenteurLookupLoading(false);
    }
  };

  const resolveDetenteurWByCode = async (code) => {
    setDetenteurWLookupLoading(true);
    try {
      const member = unwrapUser(await getUserById(code));
      if (detenteurWSearchRef.current !== code) return;
      if (!member || !getId(member)) {
        setDetenteurWNotFound(true);
        setResolvedDetenteurW(null);
        setDetenteurWName('');
        return;
      }
      setResolvedDetenteurW(member);
      setDetenteurWName(userLabel(member));
      setOfferForm((prev) => ({ ...prev, detenteurAId: getId(member) }));
      loadDetenteurSites(getId(member));
    } catch (err) {
      console.error('Erreur lors de la recherche du détenteur W:', err);
      if (detenteurWSearchRef.current === code) {
        setDetenteurWNotFound(true);
        setResolvedDetenteurW(null);
        setDetenteurWName('');
      }
    } finally {
      setDetenteurWLookupLoading(false);
    }
  };

  const resolveAcceptedDetenteurByEmail = async (email) => {
    setAcceptedDetenteurLookupLoading(true);
    try {
      const member = await getUserByEmail(email);
      if (acceptedDetenteurSearchRef.current !== email) return;
      if (!member || !getId(member)) {
        setAcceptedDetenteurNotFound(true);
        setResolvedAcceptedDetenteur(null);
        setAcceptedDetenteurName('');
        return;
      }
      setResolvedAcceptedDetenteur(member);
      setAcceptedDetenteurName(userLabel(member));
      await loadAcceptedDetenteurSites(getId(member));
    } catch (err) {
      console.error('Erreur lors de la recherche du détenteur Y par e-mail:', err);
      if (acceptedDetenteurSearchRef.current === email) {
        setAcceptedDetenteurNotFound(true);
        setResolvedAcceptedDetenteur(null);
        setAcceptedDetenteurName('');
      }
    } finally {
      setAcceptedDetenteurLookupLoading(false);
    }
  };

  const resolveDetenteurWByEmail = async (email) => {
    setDetenteurWLookupLoading(true);
    try {
      const member = await getUserByEmail(email);
      if (detenteurWSearchRef.current !== email) return;
      if (!member || !getId(member)) {
        setDetenteurWNotFound(true);
        setResolvedDetenteurW(null);
        setDetenteurWName('');
        return;
      }
      setResolvedDetenteurW(member);
      setDetenteurWName(userLabel(member));
      setOfferForm((prev) => ({ ...prev, detenteurAId: getId(member) }));
      loadDetenteurSites(getId(member));
    } catch (err) {
      console.error('Erreur lors de la recherche du détenteur W par e-mail:', err);
      if (detenteurWSearchRef.current === email) {
        setDetenteurWNotFound(true);
        setResolvedDetenteurW(null);
        setDetenteurWName('');
      }
    } finally {
      setDetenteurWLookupLoading(false);
    }
  };

  const handleDetenteurWEmailSearch = (email) => {
    const search = email.trim().toLowerCase();
    detenteurWSearchRef.current = search;
    setDetenteurWNotFound(false);
    setResolvedDetenteurW(null);
    setDetenteurWName('');
    setOfferForm((prev) => ({ ...prev, detenteurAId: '', depotAId: '', productAId: '' }));
    setDetenteurSites([]);
    setSiteActifs([]);
    resolveDetenteurWByEmail(search);
  };

  const handleAcceptedDetenteurEmailSearch = (email) => {
    const search = email.trim().toLowerCase();
    acceptedDetenteurSearchRef.current = search;
    setAcceptedDetenteurNotFound(false);
    setResolvedAcceptedDetenteur(null);
    setAcceptedDetenteurName('');
    resolveAcceptedDetenteurByEmail(search);
  };

  const handleDetenteurWCodeChange = (event) => {
    const rawValue = event.target.value;
    const val = rawValue;
    const code = (val || '').trim();
    detenteurWSearchRef.current = code.includes('@') ? code.toLowerCase() : code;
    setDetenteurWNotFound(false);
    setResolvedDetenteurW(null);
    setDetenteurWName('');
    setDetenteurWCode(val);
    setOfferForm((prev) => ({ ...prev, detenteurAId: '', depotAId: '', productAId: '' }));
    setDetenteurSites([]);
    setSiteActifs([]);
  };

  const handleDetenteurWIdSearch = (value) => {
    const code = String(value || '').trim().toUpperCase();
    if (code.length !== 8) return;
    detenteurWSearchRef.current = code;
    setDetenteurWCode(code);
    setDetenteurWNotFound(false);
    setResolvedDetenteurW(null);
    setDetenteurWName('');
    setOfferForm((prev) => ({ ...prev, detenteurAId: '', depotAId: '', productAId: '' }));
    setDetenteurSites([]);
    setSiteActifs([]);
    resolveDetenteurWByCode(code);
  };

  const handleAcceptedDetenteurCodeChange = (event) => {
    const rawValue = event.target.value;
    const val = rawValue;
    const code = (val || '').trim();
    acceptedDetenteurSearchRef.current = code.includes('@') ? code.toLowerCase() : code;
    setAcceptedDetenteurNotFound(false);
    setResolvedAcceptedDetenteur(null);
    setAcceptedDetenteurName('');
    setAcceptedDetenteurCode(val);
    setPaymentSites([]);
    setPaymentSiteId('');
  };

  const handleAcceptedDetenteurIdSearch = (value) => {
    const code = String(value || '').trim().toUpperCase();
    if (code.length !== 8) return;
    acceptedDetenteurSearchRef.current = code;
    setAcceptedDetenteurCode(code);
    setAcceptedDetenteurNotFound(false);
    setResolvedAcceptedDetenteur(null);
    setAcceptedDetenteurName('');
    resolveAcceptedDetenteurByCode(code);
  };

  const removeAcceptedDetenteur = (id) => {
    setOfferForm((prev) => ({
      ...prev,
      acceptedDetenteurBIds: prev.acceptedDetenteurBIds.filter((detenteurId) => detenteurId !== id),
    }));
    setAcceptedPaymentLocations((items) => items.filter((item) => item.detenteurId !== id));
    setAcceptedDetenteurMembers((prev) => prev.filter((member) => getId(member) !== id));
  };

  const renderAcceptedDetenteurs = (offer) => {
    const accepted = offer.acceptedDetenteurBIds || offer.acceptedDetenteursB || offer.acceptedDetenteurs || [];
    const list = Array.isArray(accepted) ? accepted : [];
    if (list.length === 0) return '-';
    return (
      <div className="flex flex-wrap gap-1">
        {list.map((detenteur) => (
          <Badge key={getId(detenteur) || detenteur} variant="secondary">
            {userLabel(detenteur)}
          </Badge>
        ))}
      </div>
    );
  };

  const renderAcceptedPaymentLocations = (offer) => {
    const locations = Array.isArray(offer.acceptedPaymentLocations) ? offer.acceptedPaymentLocations : [];
    if (!locations.length) return null;
    return <div className="mt-2 flex flex-wrap gap-1">{locations.map((location, index) => <Badge key={`${getId(location.detenteurId)}-${getId(location.siteId)}-${index}`} variant="outline" className="text-xs">{userLabel(location.detenteurId)} · {siteLabel(location.siteId)}</Badge>)}</div>;
  };

  const selectedOfferProductA = products.find((product) => getId(product) === getId(selectedOffer?.productAId || selectedOffer?.productA)) || selectedOffer?.productAId || selectedOffer?.productA;
  const selectedOfferProductB = products.find((product) => getId(product) === getId(selectedOffer?.productBId || selectedOffer?.productB)) || selectedOffer?.productBId || selectedOffer?.productB;
  const previewPrice = selectedOffer && buyQuantity
    ? Math.round(Number(buyQuantity) * Number(selectedOffer.tauxEchange || 0) * (10 ** getProductDecimals(selectedOfferProductB))) / (10 ** getProductDecimals(selectedOfferProductB))
    : null;

  if (user && user.userValidated === false) {
    return (
      <div className="px-4 sm:px-6 mx-auto">
        <UserNotValidatedBanner />
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 mx-auto">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl text-neutral-900 mb-2">Échange d'actifs</h1>
          <p className="text-sm text-neutral-600">Vente de vos actifs et produits proposés par les autres membres</p>
        </div>
      </div>

      <Tabs defaultValue="create">
        <TabsList>
          <TabsTrigger value="create">Mise en vente</TabsTrigger>
          <TabsTrigger value="offers">Produits à vendre</TabsTrigger>
          <TabsTrigger value="mine">Mes offres</TabsTrigger>
        </TabsList>

        <TabsContent value="create" className="space-y-6">
          <form onSubmit={handleSubmitOffer} className="space-y-6">
            {draftOfferLines.length > 0 && (
              <Card className="border-violet-200 bg-violet-50/50 p-4">
                <div className="font-medium text-violet-900">Lignes en préparation ({draftOfferLines.length}/20)</div>
                <div className="mt-3 space-y-2">
                  {draftOfferLines.map((line, index) => (
                    <div key={`${line.productAId}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded bg-white p-2 text-sm">
                      <span>{productLabel(products.find((product) => getId(product) === line.productAId))} · {formatThousands(line.quantiteA)} → {productLabel(products.find((product) => getId(product) === line.productBId))} · taux {formatThousands(line.tauxEchange)}</span>
                      <Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={() => setDraftOfferLines((lines) => lines.filter((_, rowIndex) => rowIndex !== index))}>Retirer</Button>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="detenteurAId" required>Détenteur W</Label>
                  <div className="space-y-2">
                    <div className="space-y-2">
                      <MemberIdLookupInput
                        id="detenteurAId"
                        placeholder="ID du détenteur W (8 caractères) ou e-mail"
                        value={detenteurWCode}
                        emailLookupLoading={detenteurWLookupLoading}
                        searchMode={detenteurWSearchMode}
                        onSearchModeChange={setDetenteurWSearchMode}
                        onSearch={(value, mode) => {
                          if (mode === 'email') {
                            handleDetenteurWEmailSearch(String(value || '').trim());
                            return;
                          }
                          handleDetenteurWIdSearch(value);
                        }}
                        onChange={handleDetenteurWCodeChange}
                        className={`bg-white ${detenteurWNotFound ? 'border-red-400' : ''}`}
                      />
                      <div className="relative">
                        <Input
                          placeholder={detenteurWNotFound ? 'Membre non trouvé' : 'Nom du détenteur W'}
                          value={detenteurWName}
                          readOnly
                          disabled={detenteurWLookupLoading}
                          className={`bg-neutral-100 text-neutral-700 pr-9 ${detenteurWNotFound ? 'border-red-400 text-red-600' : 'border-neutral-300'}`}
                        />
                        {detenteurWLookupLoading && (
                          <Loader size="sm" className="absolute right-2.5 top-1/2 -translate-y-1/2 border-neutral-400 border-t-transparent shrink-0" />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      {detenteurWLookupLoading ? (
                        <span className="text-neutral-400" />
                      ) : resolvedDetenteurW ? (
                        <span className="text-emerald-600">Membre valide</span>
                      ) : detenteurWNotFound ? (
                        <span className="text-red-600">Membre invalide</span>
                      ) : (detenteurWCode && !detenteurWCode.includes('@') && detenteurWCode.length !== 8) ? (
                        <span className="text-amber-600">L'ID doit contenir exactement 8 caractères</span>
                      ) : (
                        <span className="text-neutral-500" />
                      )}
                      <span className="text-neutral-400">{detenteurWCode.includes('@') ? '' : `${detenteurWCode.length}/8`}</span>
                    </div>
                    {detenteurWNotFound && (
                      <p className="text-xs text-red-600">Aucun membre trouvé avec cet ID ou cette adresse e-mail.</p>
                    )}
                  </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="depotAId" required>Dépôt</Label>
                <Select
                  value={offerForm.depotAId}
                  onValueChange={(value) => {
                    setOfferForm((prev) => ({ ...prev, depotAId: value, productAId: '' }));
                    loadSiteActifs(value);
                  }}
                  disabled={!offerForm.detenteurAId || loadingSites}
                >
                  <SelectTrigger id="depotAId" className="bg-white">
                    <SelectValue placeholder={offerForm.detenteurAId ? 'Sélectionner le dépôt' : "Choisissez d'abord le dépôt du détenteur"} />
                  </SelectTrigger>
                  <SelectContent>
                    {detenteurSiteOptions.map((site) => (
                      <SelectItem key={site.id} value={site.id}>
                        {site.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid min-w-0 gap-2">
                <Label htmlFor="productAId" required>Produit A vendu {selectedProductA?.quantite != null && (
                  <div className="text-xs text-neutral-500">Disponible: {formatThousands(selectedProductA.quantite)}</div>
                )}</Label>
                <Select
                  value={offerForm.productAId}
                  onValueChange={(value) => setOfferForm((prev) => ({ ...prev, productAId: value }))}
                  disabled={!offerForm.depotAId || loadingActifs}
                >
                  <SelectTrigger id="productAId" className="bg-white min-w-0 max-w-full">
                    <SelectValue placeholder={offerForm.depotAId ? 'Sélectionner le produit A' : "Choisissez d'abord le dépôt"} />
                  </SelectTrigger>
                  <SelectContent className={productSelectContentClassName}>
                    {actifOptions.map((actif) => (
                      <SelectItem key={actif.id} value={actif.id} className={productSelectItemClassName}>
                        {actif.label}{actif.quantite != null ? ` - Qté: ${formatThousands(actif.quantite)}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

              </div>

              <div className="grid gap-2">
                <Label htmlFor="quantiteA" required>Quantité de produit A</Label>
                <Input
                  id="quantiteA"
                  type="number"
                  min="0"
                  step={getQuantityStepString(selectedProductA)}
                  max={selectedProductA?.quantite ?? undefined}
                  value={offerForm.quantiteA}
                  onChange={(event) => setOfferForm((prev) => ({ ...prev, quantiteA: event.target.value }))}
                  className="bg-white"
                />
              </div>

              <div className="grid min-w-0 gap-2">
                <Label htmlFor="productBId" required>Produit B de contrepartie</Label>
                <Select
                  value={offerForm.productBId}
                  onValueChange={(value) => setOfferForm((prev) => ({ ...prev, productBId: value }))}
                  disabled={loadingLookups}
                >
                  <SelectTrigger id="productBId" className="bg-white min-w-0 max-w-full">
                    <SelectValue placeholder="Sélectionner le produit B" />
                  </SelectTrigger>
                  <SelectContent className={productSelectContentClassName}>
                    {productOptions.map((product) => (
                      <SelectItem key={product.id} value={product.id} className={productSelectItemClassName}>
                        {product.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="tauxEchange" required>Taux d'échange</Label>
                <Input
                  id="tauxEchange"
                  type="number"
                  min="0"
                  step="0.0001"
                  value={offerForm.tauxEchange}
                  onChange={(event) => setOfferForm((prev) => ({ ...prev, tauxEchange: event.target.value }))}
                  placeholder="Quantité de B pour 1 unité de A"
                  className="bg-white"
                />
              </div>
            </div>

            <Card className="border-neutral-200 bg-white">
              <div className="space-y-3 p-4">
                <div>
                  <Label>Détenteurs de contrepartie acceptés</Label>
                  <p className="mt-1 text-xs text-neutral-500">Validez un membre. Sans site choisi, le détenteur est accepté sur tous ses dépôts.</p>
                </div>
                <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(180px,0.45fr)_auto]">
                  <MemberIdLookupInput
                    placeholder="ID membre (8 caractères) ou e-mail"
                    value={acceptedDetenteurCode}
                    emailLookupLoading={acceptedDetenteurLookupLoading || loadingAcceptedSites}
                    searchMode={acceptedDetenteurSearchMode}
                    onSearchModeChange={(mode) => {
                      setAcceptedDetenteurSearchMode(mode);
                      setAcceptedDetenteurCode('');
                      setResolvedAcceptedDetenteur(null);
                      setAcceptedDetenteurName('');
                      setAcceptedDetenteurNotFound(false);
                      setPaymentSites([]);
                      setPaymentSiteId('');
                      acceptedDetenteurSearchRef.current = '';
                    }}
                    onSearch={(value, mode) => {
                      if (mode === 'email') {
                        handleAcceptedDetenteurEmailSearch(String(value || '').trim());
                        return;
                      }
                      handleAcceptedDetenteurIdSearch(value);
                    }}
                    onChange={handleAcceptedDetenteurCodeChange}
                    searchLabel="Valider comme membre"
                    className={`bg-white ${acceptedDetenteurNotFound ? 'border-red-400' : ''}`}
                  />
                  <Select value={paymentSiteId || '__no_site__'} onValueChange={(value) => setPaymentSiteId(value === '__no_site__' ? '' : value)} disabled={!resolvedAcceptedDetenteur || loadingAcceptedSites}>
                    <SelectTrigger className="bg-white"><SelectValue placeholder="Site (facultatif)" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__no_site__">Tous les dépôts</SelectItem>
                      {paymentSites.map((site) => <SelectItem key={getId(site)} value={getId(site)}>{siteLabel(site)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button type="button" color="default" disabled={!resolvedAcceptedDetenteur || acceptedDetenteurLookupLoading || loadingAcceptedSites} onClick={addAcceptedDetenteur}>
                    Ajouter
                  </Button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  {acceptedDetenteurLookupLoading || loadingAcceptedSites ? <span className="text-neutral-500">Validation du membre et chargement des sites…</span> : resolvedAcceptedDetenteur ? (
                    <span className="text-emerald-600">Membre valide : {acceptedDetenteurName}</span>
                  ) : acceptedDetenteurNotFound ? <span className="text-red-600">Membre introuvable</span> : acceptedDetenteurCode && !acceptedDetenteurCode.includes('@') && acceptedDetenteurCode.length !== 8 ? (
                    <span className="text-amber-600">L'ID doit contenir exactement 8 caractères</span>
                  ) : <span />}
                  <span className="text-neutral-400">{acceptedDetenteurCode.includes('@') ? '' : `${acceptedDetenteurCode.length}/8`}</span>
                </div>
                {acceptedDetenteurNotFound && <p className="text-xs text-red-600">Aucun membre trouvé avec cet ID ou cette adresse e-mail.</p>}

                {(offerForm.acceptedDetenteurBIds.length > 0 || acceptedPaymentLocations.length > 0) && (
                  <div className="flex flex-wrap gap-2 border-t border-neutral-200 pt-3">
                    {offerForm.acceptedDetenteurBIds.map((id) => {
                      const member = acceptedDetenteurMembers.find((item) => getId(item) === id);
                      return <Badge key={id} variant="secondary" className="gap-1">
                        {userLabel(member || id)} · Tous les dépôts
                        <button type="button" className="ml-1" onClick={() => removeAcceptedDetenteur(id)} aria-label="Retirer le détenteur accepté">×</button>
                      </Badge>;
                    })}
                    {acceptedPaymentLocations.map((location) => {
                      const member = acceptedDetenteurMembers.find((item) => getId(item) === location.detenteurId);
                      return <Badge key={`${location.detenteurId}-${location.siteId}`} variant="outline" className="gap-1">
                        {userLabel(member || location.detenteurId)} · {siteLabel(paymentSites.find((site) => getId(site) === location.siteId) || location.siteId)}
                        <button type="button" className="ml-1" onClick={() => setAcceptedPaymentLocations((items) => items.filter((item) => item.detenteurId !== location.detenteurId || item.siteId !== location.siteId))} aria-label="Retirer le site accepté">×</button>
                      </Badge>;
                    })}
                  </div>
                )}
              </div>
            </Card>

            <div className="flex flex-col sm:flex-row justify-end gap-2">
              <Button type="button" variant="outline" disabled={draftOfferLines.length >= 19 || creating} onClick={stageOfferLine}>Ajouter une ligne ({draftOfferLines.length}/20)</Button>
              <Button type="submit" status={creating ? 'loading' : 'active'} color="default" disabled={creating} className="w-full sm:w-auto">
                {creating && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Publier {draftOfferLines.length + (offerForm.productAId ? 1 : 0)} ligne(s)
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="offers" className="space-y-6">
          <form onSubmit={handleFilterSubmit} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4 mb-6">
            <Select value={filters.productAId} onValueChange={(value) => setFilters((prev) => ({ ...prev, productAId: value }))}>
              <SelectTrigger className="bg-white min-w-0 max-w-full"><SelectValue placeholder="Produit A" /></SelectTrigger>
              <SelectContent className={productSelectContentClassName}>
                <SelectItem value="all" className={productSelectItemClassName}>Tous les produits A</SelectItem>
                {productOptions.map((product) => (
                  <SelectItem key={product.id} value={product.id} className={productSelectItemClassName}>{product.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filters.productBId} onValueChange={(value) => setFilters((prev) => ({ ...prev, productBId: value }))}>
              <SelectTrigger className="bg-white min-w-0 max-w-full"><SelectValue placeholder="Produit B" /></SelectTrigger>
              <SelectContent className={productSelectContentClassName}>
                <SelectItem value="all" className={productSelectItemClassName}>Toutes les contreparties</SelectItem>
                {productOptions.map((product) => (
                  <SelectItem key={product.id} value={product.id} className={productSelectItemClassName}>{product.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              placeholder="ID du détenteur W"
              value={filters.detentaireAId === 'all' ? '' : filters.detentaireAId}
              onChange={(event) => setFilters((prev) => ({ ...prev, detentaireAId: event.target.value || 'all' }))}
              className="bg-white"
            />

            <Input
              placeholder="ID du détenteur accepté"
              value={filters.acceptedDetenteurBId === 'all' ? '' : filters.acceptedDetenteurBId}
              onChange={(event) => setFilters((prev) => ({ ...prev, acceptedDetenteurBId: event.target.value || 'all' }))}
              className="bg-white"
            />

            <Input
              type="number"
              min="0"
              step="0.0001"
              placeholder="Taux min"
              value={filters.minTaux}
              onChange={(event) => setFilters((prev) => ({ ...prev, minTaux: event.target.value }))}
              className="bg-white"
            />

            <div className="flex flex-col sm:flex-row gap-2 sm:col-span-2 xl:col-span-1">
              <Input
                type="number"
                min="0"
                step="0.0001"
                placeholder="Taux max"
                value={filters.maxTaux}
                onChange={(event) => setFilters((prev) => ({ ...prev, maxTaux: event.target.value }))}
                className="bg-white"
              />
              <Button type="submit" status={loadingOffers ? 'loading' : 'active'} color="default" disabled={loadingOffers} className="w-full sm:w-auto">
                {loadingOffers && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Filtrer
              </Button>
            </div>
            <Input placeholder="ID du vendeur" value={filters.vendeurId} onChange={(event) => setFilters((prev) => ({ ...prev, vendeurId: event.target.value }))} className="bg-white" />
            <Select value={filters.sort} onValueChange={(value) => setFilters((prev) => ({ ...prev, sort: value }))}>
              <SelectTrigger className="bg-white"><SelectValue placeholder="Trier les offres" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Plus récentes</SelectItem>
                <SelectItem value="taux_asc">Taux croissant</SelectItem>
                <SelectItem value="taux_desc">Taux décroissant</SelectItem>
              </SelectContent>
            </Select>
          </form>

          {loadingOffers ? (
            <div className="py-12 flex justify-center"><Loader message="Chargement..." /></div>
          ) : offers.length === 0 ? (
            <div className="text-center text-neutral-400 py-12">Aucune offre d'échange trouvée</div>
          ) : (
            <>
              <div className="hidden lg:block">
                <Table className="min-w-245 table-auto">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produit A</TableHead>
                      <TableHead>Qté A</TableHead>
                      <TableHead>Produit B</TableHead>
                      <TableHead>Taux</TableHead>
                      <TableHead>Détenteur W</TableHead>
                      <TableHead>Détenteurs de contrepartie acceptés</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {offers.map((offer) => (
                      <TableRow key={getId(offer)}>
                        <TableCell className="font-medium text-neutral-900">{productLabel(offer.productAId || offer.productA)}</TableCell>
                        <TableCell>{offer.quantiteA != null ? formatThousands(offer.quantiteA) : '-'}</TableCell>
                        <TableCell>{productLabel(offer.productBId || offer.productB)}</TableCell>
                        <TableCell>{offer.tauxEchange != null ? formatThousands(offer.tauxEchange) : '-'}</TableCell>
                        <TableCell>{userLabel(offer.detentaireAId || offer.detenteurA || offer.detentaireA)}</TableCell>
                        <TableCell><div>{renderAcceptedDetenteurs(offer)}</div>{renderAcceptedPaymentLocations(offer)}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            color="default"
                            onClick={() => openBuyDialog(offer)}
                          >
                            Acheter
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:hidden">
                {offers.map((offer) => (
                  <Card key={getId(offer)} className="border-neutral-200 bg-white">
                    <div className="p-4 space-y-4">
                      <div>
                        <div className="text-xs text-neutral-500">Produit A</div>
                        <div className="font-medium text-neutral-900 wrap-break-word">{productLabel(offer.productAId || offer.productA)}</div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div>
                          <div className="text-xs text-neutral-500">Quantité A</div>
                          <div className="text-neutral-900">{offer.quantiteA != null ? formatThousands(offer.quantiteA) : '-'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-neutral-500">Taux</div>
                          <div className="text-neutral-900">{offer.tauxEchange != null ? formatThousands(offer.tauxEchange) : '-'}</div>
                        </div>
                      </div>
                      <div className="text-sm">
                        <div className="text-xs text-neutral-500">Produit B</div>
                        <div className="text-neutral-900 wrap-break-word">{productLabel(offer.productBId || offer.productB)}</div>
                      </div>
                      <div className="text-sm">
                        <div className="text-xs text-neutral-500">Détenteur W</div>
                        <div className="text-neutral-900 wrap-break-word">{userLabel(offer.detentaireAId || offer.detenteurA || offer.detentaireA)}</div>
                      </div>
                      <div className="text-sm">
                        <div className="text-xs text-neutral-500 mb-1">Détenteurs de contrepartie acceptés</div>
                        {renderAcceptedDetenteurs(offer)}
                        {renderAcceptedPaymentLocations(offer)}
                      </div>
                      <Button
                        color="default"
                        className="w-full"
                        onClick={() => openBuyDialog(offer)}
                      >
                        Acheter
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}

          <PaginationControls
            page={offersPage}
            total={offersTotal}
            limit={offersLimit}
            loading={loadingOffers}
            onPageChange={setOffersPage}
            onLimitChange={setOffersLimit}
            showLimitSelector
            className="mt-6"
          />
        </TabsContent>

        <TabsContent value="mine" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-neutral-900">Mes publications</h2>
              <p className="text-sm text-neutral-600">Les quantités publiées sont réservées jusqu’à l’achat ou au retrait de l’offre.</p>
            </div>
            <div className="flex gap-2">
              <Select value={mineStatus} onValueChange={setMineStatus}>
                <SelectTrigger className="w-40 bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes</SelectItem>
                  <SelectItem value="active">Actives</SelectItem>
                  <SelectItem value="inactive">Inactives</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" disabled={loadingMine} onClick={() => loadMineOffers(mineStatus)}>Actualiser</Button>
            </div>
          </div>
          {loadingMine ? <div className="py-10 flex justify-center"><Loader message="Chargement de vos offres…" /></div> : mineOffers.length === 0 ? (
            <Card className="p-8 text-center text-neutral-500">Aucune offre dans cette catégorie.</Card>
          ) : (
            <div className="space-y-3">
              {mineOffers.map((offer, index) => {
                const publicationId = getId(offer.publicationId);
                const active = !offer.cancelledAt && Number(offer.quantiteA || 0) > 0;
                const firstInPublication = publicationId && mineOffers.findIndex((item) => getId(item.publicationId) === publicationId) === index;
                return <Card key={getId(offer)} className="p-4 border-neutral-200 bg-white">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-900">{productLabel(offer.productAId || offer.productA)} → {productLabel(offer.productBId || offer.productB)}</div>
                      <div className="mt-1 text-sm text-neutral-600">Quantité restante : {formatThousands(offer.quantiteA ?? 0)} · Taux : {formatThousands(offer.tauxEchange ?? 0)}</div>
                      {offer.publicationId && <div className="mt-1 text-xs text-neutral-500">Publication : {publicationId}</div>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-neutral-100 text-neutral-600 border-neutral-200'}>{active ? 'Active' : offer.cancelledAt ? 'Retirée' : 'Épuisée'}</Badge>
                      {active && <Button size="sm" variant="outline" disabled={removingOfferId === getId(offer)} onClick={() => handleRemoveOffer(offer)}>{removingOfferId === getId(offer) ? 'Retrait…' : 'Retirer cette offre'}</Button>}
                      {active && firstInPublication && <Button size="sm" variant="destructive" disabled={removingPublicationId === publicationId} onClick={() => handleRemovePublication(publicationId)}>{removingPublicationId === publicationId ? 'Retrait…' : 'Retirer toute la publication'}</Button>}
                    </div>
                  </div>
                </Card>;
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={buyDialogOpen} onOpenChange={setBuyDialogOpen}>
        <DialogContent className="max-w-[calc(100vw-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Acheter l'offre d'échange</DialogTitle>
            <DialogDescription>
              Saisissez la quantité de produit A à acheter. La contrepartie sera vérifiée par le backend.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="min-w-0 wrap-break-word"><span className="font-bold">Produit A:</span> {productLabel(selectedOffer?.productAId || selectedOffer?.productA)}</div>
              <div className="min-w-0 wrap-break-word"><span className="font-bold">Produit B:</span> {productLabel(selectedOffer?.productBId || selectedOffer?.productB)}</div>
              <div><span className="font-bold">Taux:</span> {selectedOffer?.tauxEchange != null ? formatThousands(selectedOffer.tauxEchange) : '-'}</div>
              <div><span className="font-bold">Disponible:</span> {selectedOffer?.quantiteA != null ? formatThousands(selectedOffer.quantiteA) : '-'}</div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="buyQuantity" required>Quantité à acheter</Label>
              <Input
                id="buyQuantity"
                type="number"
                min="0"
                step={getQuantityStepString(selectedOfferProductA)}
                max={selectedOffer?.quantiteA ?? undefined}
                value={buyQuantity}
                onChange={(event) => setBuyQuantity(event.target.value)}
                className="bg-white"
              />
            </div>
            {buyerPaymentOptions.length > 0 ? (
              <div className="grid gap-2">
                <Label htmlFor="buyerPaymentLocation">Lieu de paiement du produit B</Label>
                <Select value={selectedBuyerPayment} onValueChange={setSelectedBuyerPayment}>
                  <SelectTrigger id="buyerPaymentLocation" className="bg-white"><SelectValue placeholder="Laisser le système choisir" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="automatic">Choisir automatiquement</SelectItem>
                    {buyerPaymentOptions.map((place) => <SelectItem key={`${place.detenteurId}|${place.siteId}`} value={`${place.detenteurId}|${place.siteId}`}>{place.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : <p className="text-xs text-neutral-500">Le lieu de paiement sera choisi automatiquement parmi les lieux acceptés où votre solde est disponible.</p>}
            {previewPrice != null && <p className="text-sm text-neutral-600">Contrepartie estimée : {formatThousands(previewPrice)} {productLabel(selectedOffer.productBId || selectedOffer.productB)}</p>}
          </div>

          <DialogFooter className="flex-col-reverse sm:flex-row">
            <Button variant="outline" status="inactive" onClick={() => setBuyDialogOpen(false)} className="w-full sm:w-auto">Annuler</Button>
            <Button status={buying ? 'loading' : 'active'} color="default" disabled={buying} onClick={handleBuyOffer} className="w-full sm:w-auto">
              {buying && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Valider l'achat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EchangeActifs;
