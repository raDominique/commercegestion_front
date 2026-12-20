import { useEffect, useMemo, useRef, useState } from 'react';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '../../components/ui/select';
import { toast } from 'sonner';
import { createPrivateExchange, createPrivateExchangesBulk } from '../../services/transaction.service';
import { getDefaultPrices, findDefaultPrice } from '../../services/defaultPrice.service';
import { getUserByEmail, getUserById } from '../../services/user.service';
import { getSitesByUser } from '../../services/site.service';
import { getQuantiteVendableBySite } from '../../services/actifs.service';
import { selectAllProduits } from '../../services/product.service';
import { getAccessToken } from '../../services/token.service';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import { Loader } from '../../components/ui/loader';
import { formatThousands } from '../../utils/formatNumber';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';
import { getQuantityStepString } from '../../utils/productPrecision.js';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';

const getId = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return String(value._id || value.id || '');
};

const unwrapMember = (response) => response?.user || response?.data?.user || response?.data?.data || response?.data || response;
const asArray = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};
const memberName = (member) => [member?.userName, member?.userFirstname].filter(Boolean).join(' ')
  || member?.userNickName || member?.name || member?.userEmail || member?.email || 'Membre';
const siteName = (site) => site?.siteName || site?.name || site?.siteAddress || 'Dépôt';

const productsForSite = (response) => asArray(response).map((asset) => {
  const product = asset.productId || asset.produit || asset.product || {};
  const id = getId(product) || (typeof asset.productId === 'string' ? asset.productId : '') || getId(asset);
  return {
    id,
    product,
    label: asset.productName || product.productName || product.name || 'Produit',
    quantity: Number(asset.quantiteDisponible ?? asset.quantite ?? 0),
    decimals: Number(product.decimales ?? asset.decimales ?? 6),
  };
}).filter((product) => product.id);

const productsFromCatalog = (response) => asArray(response).map((product) => ({
  id: getId(product),
  product,
  label: product.productName || product.name || product.codeCPC || 'Produit',
  quantity: null,
  decimals: Number(product.decimales ?? 6),
})).filter((product) => product.id);

const roundedQuantityB = (quantityA, ratio, decimals) => {
  const precision = Number.isFinite(decimals) ? Math.min(Math.max(decimals, 0), 12) : 6;
  const multiplier = 10 ** precision;
  return Math.round((quantityA * ratio + Number.EPSILON) * multiplier) / multiplier;
};

const AchatVente = () => {
  usePageTitle('Achat / Vente');
  const { user, getProfile } = useAuth();
  const [saving, setSaving] = useState(false);
  const [currentMember, setCurrentMember] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [counterpartyInput, setCounterpartyInput] = useState('');
  const [counterpartyMode, setCounterpartyMode] = useState('id');
  const [counterparty, setCounterparty] = useState(null);
  const [counterpartyNotFound, setCounterpartyNotFound] = useState(false);
  const [counterpartyLookupLoading, setCounterpartyLookupLoading] = useState(false);
  const counterpartyLookupKey = useRef('');

  const [holderAChoice, setHolderAChoice] = useState('self');
  const [holderBChoice, setHolderBChoice] = useState('counterparty');
  const [sitesA, setSitesA] = useState([]);
  const [sitesB, setSitesB] = useState([]);
  const [loadingSitesA, setLoadingSitesA] = useState(false);
  const [loadingSitesB, setLoadingSitesB] = useState(false);
  const [siteAId, setSiteAId] = useState('');
  const [siteBId, setSiteBId] = useState('');
  const [productsA, setProductsA] = useState([]);
  const [productsB, setProductsB] = useState([]);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [loadingProductsA, setLoadingProductsA] = useState(false);
  const [loadingProductsB, setLoadingProductsB] = useState(true);
  const [productAId, setProductAId] = useState('');
  const [productBId, setProductBId] = useState('');
  const [quantityA, setQuantityA] = useState('');
  const [exchangeRatio, setExchangeRatio] = useState('');
  const [observations, setObservations] = useState('');
  const [draftItems, setDraftItems] = useState([]);
  const productBIdRef = useRef(productBId);
  const exchangeRatioRef = useRef(exchangeRatio);
  const prefillRequestRef = useRef(0);
  productBIdRef.current = productBId;
  exchangeRatioRef.current = exchangeRatio;

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      setProfileLoading(true);
      try {
        const profile = await getProfile();
        if (active) setCurrentMember(unwrapMember(profile));
      } catch (error) {
        console.error('Impossible de charger le profil du membre connecté:', error);
        if (active && user) setCurrentMember(user);
      } finally {
        if (active) setProfileLoading(false);
      }
    };
    if (user) loadProfile();
    else {
      setCurrentMember(null);
      setProfileLoading(false);
    }
    return () => { active = false; };
  }, [getProfile, user]);

  const holderA = holderAChoice === 'self' ? currentMember : counterparty;
  const holderB = holderBChoice === 'self' ? currentMember : counterparty;
  const holderAId = getId(holderA);
  const holderBId = getId(holderB);

  useEffect(() => {
    let active = true;
    setSiteAId('');
    setSitesA([]);
    setProductsA([]);
    setProductAId('');
    setQuantityA('');
    if (!holderAId) return undefined;
    setLoadingSitesA(true);
    getSitesByUser(holderAId).then((response) => {
      if (active) setSitesA(asArray(response));
    }).catch((error) => {
      console.error('Impossible de charger les sites du détenteur du produit A:', error);
      if (active) toast.error('Impossible de charger les dépôts du vendeur');
    }).finally(() => { if (active) setLoadingSitesA(false); });
    return () => { active = false; };
  }, [holderAId]);

  useEffect(() => {
    let active = true;
    setLoadingProductsB(true);
    selectAllProduits({ limit: 500 }).then((response) => {
      if (active) setCatalogProducts(productsFromCatalog(response));
    }).catch((error) => {
      console.error('Impossible de charger le catalogue des produits:', error);
      if (active) toast.error('Impossible de charger le catalogue des produits');
    }).finally(() => {
      if (active) setLoadingProductsB(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setSiteBId('');
    setSitesB([]);
    setProductsB(catalogProducts);
    setProductBId('');
    if (!holderBId) return undefined;
    setLoadingSitesB(true);
    getSitesByUser(holderBId).then((response) => {
      if (active) setSitesB(asArray(response));
    }).catch((error) => {
      console.error('Impossible de charger les sites du détenteur du produit B:', error);
      if (active) toast.error('Impossible de charger les dépôts de l’acheteur');
    }).finally(() => { if (active) setLoadingSitesB(false); });
    return () => { active = false; };
  }, [holderBId, catalogProducts]);

  useEffect(() => {
    let active = true;
    setProductsA([]);
    setProductAId('');
    setQuantityA('');
    if (!siteAId) return undefined;
    setLoadingProductsA(true);
    getQuantiteVendableBySite(siteAId).then((response) => {
      if (active) setProductsA(productsForSite(response));
    }).catch((error) => {
      console.error('Impossible de charger les produits du vendeur:', error);
      if (active) toast.error('Impossible de charger les produits du dépôt du vendeur');
    }).finally(() => { if (active) setLoadingProductsA(false); });
    return () => { active = false; };
  }, [siteAId]);

  useEffect(() => {
    const requestId = prefillRequestRef.current + 1;
    prefillRequestRef.current = requestId;
    const token = getAccessToken();
    if (!token || !holderAId || !siteAId || !productAId) return undefined;

    let active = true;
    const productBAtStart = productBIdRef.current;
    const ratioAtStart = exchangeRatioRef.current;
    getDefaultPrices({ productId: productAId, detentaireId: holderAId, siteId: siteAId }, token)
      .then((response) => {
        if (!active || prefillRequestRef.current !== requestId) return;
        const price = findDefaultPrice(response, { productId: productAId, detentaireId: holderAId, siteId: siteAId });
        if (!price) return;
        const counterProductId = getId(price.counterProductId);
        if (counterProductId && productBIdRef.current === productBAtStart) {
          setProductBId(counterProductId);
        }
        if (price.rate !== undefined && price.rate !== null && exchangeRatioRef.current === ratioAtStart) {
          setExchangeRatio(String(price.rate));
        }
      })
      .catch((error) => {
        console.error('Impossible de charger le prix par défaut:', error);
      });

    return () => { active = false; };
  }, [holderAId, siteAId, productAId]);

  const selectedProductA = useMemo(() => productsA.find((product) => product.id === productAId), [productsA, productAId]);
  const selectedProductB = useMemo(() => productsB.find((product) => product.id === productBId), [productsB, productBId]);
  const quantityB = quantityA && exchangeRatio && Number.isFinite(Number(quantityA) * Number(exchangeRatio))
    ? roundedQuantityB(Number(quantityA), Number(exchangeRatio), selectedProductB?.decimals ?? 6)
    : null;

  const applyCounterparty = (member) => {
    const normalizedMember = unwrapMember(member);
    const memberId = getId(normalizedMember);
    if (!normalizedMember || !memberId) {
      setCounterparty(null);
      setCounterpartyNotFound(true);
      return;
    }
    if (memberId === getId(currentMember)) {
      setCounterparty(null);
      setCounterpartyNotFound(false);
      toast.error('La contrepartie doit être différente du membre connecté.');
      return;
    }
    setCounterparty(normalizedMember);
    setCounterpartyNotFound(false);
    setHolderBChoice('counterparty');
  };

  const lookupCounterparty = async (value, mode) => {
    const raw = String(value || '').trim();
    const key = mode === 'email' ? raw.toLowerCase() : raw.toUpperCase();
    if (!key) return;
    counterpartyLookupKey.current = key;
    setCounterpartyLookupLoading(true);
    setCounterparty(null);
    setCounterpartyNotFound(false);
    try {
      const result = mode === 'email' ? await getUserByEmail(key) : await getUserById(key);
      if (counterpartyLookupKey.current !== key) return;
      applyCounterparty(result);
    } catch (error) {
      console.error('Erreur lors de la validation de la contrepartie:', error);
      if (counterpartyLookupKey.current === key) {
        setCounterparty(null);
        setCounterpartyNotFound(true);
      }
    } finally {
      if (counterpartyLookupKey.current === key) setCounterpartyLookupLoading(false);
    }
  };

  const clearCounterparty = () => {
    counterpartyLookupKey.current = '';
    setCounterparty(null);
    setCounterpartyNotFound(false);
    setCounterpartyInput('');
    setSitesB([]);
    setSiteBId('');
    setProductsB([]);
    setProductBId('');
  };

  const changeCounterpartyMode = (mode) => {
    setCounterpartyMode(mode);
    clearCounterparty();
  };

  const changeCounterpartyInput = (event) => {
    const value = counterpartyMode === 'id' ? event.target.value.toUpperCase() : event.target.value;
    counterpartyLookupKey.current = '';
    setCounterpartyInput(value);
    setCounterparty(null);
    setCounterpartyNotFound(false);
    setSiteBId('');
    setProductsB([]);
    setProductBId('');
  };

  const buildCurrentItem = () => {
    const contrepartieUserId = getId(counterparty);
    const detentaireAId = holderAId;
    const detentaireBId = holderBId;
    const quantiteA = Number(quantityA);
    const rapportEchange = Number(exchangeRatio);
    if (!contrepartieUserId || !detentaireAId || !detentaireBId || !siteAId || !siteBId || !productAId || !productBId) {
      throw new Error('Complétez les détenteurs, dépôts et produits des deux côtés de l’échange.');
    }
    if (productAId === productBId) throw new Error('Les produits cédés et reçus doivent être différents.');
    if (!Number.isFinite(quantiteA) || quantiteA <= 0) throw new Error('La quantité cédée doit être supérieure à 0.');
    if (selectedProductA?.quantity != null && quantiteA > selectedProductA.quantity) throw new Error('La quantité cédée dépasse le disponible du vendeur.');
    if (!Number.isFinite(rapportEchange) || rapportEchange <= 0) throw new Error('Le rapport d’échange doit être supérieur à 0.');

    const payload = {
      contrepartieUserId,
      detentaireAId,
      depotAId: siteAId,
      productAId,
      quantiteA,
      detentaireBId,
      depotBId: siteBId,
      productBId,
      rapportEchange,
      ...(observations.trim() ? { observations: observations.trim() } : {}),
    };
    return {
      payload,
      label: `${memberName(holderA)} · ${siteName(sitesA.find((site) => getId(site) === siteAId))} : ${selectedProductA?.label} (${formatThousands(quantiteA)}) → ${memberName(holderB)} · ${siteName(sitesB.find((site) => getId(site) === siteBId))} : ${selectedProductB?.label} (${formatThousands(quantityB)})`,
    };
  };

  const handleAddLine = () => {
    try {
      const item = buildCurrentItem();
      setDraftItems((current) => [...current, item]);
      setProductAId('');
      setProductBId('');
      setQuantityA('');
      setExchangeRatio('');
      setObservations('');
      toast.success('Ligne ajoutée à l’échange.');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const resetForm = () => {
    clearCounterparty();
    setCounterpartyMode('id');
    setHolderAChoice('self');
    setHolderBChoice('counterparty');
    setSiteAId('');
    setSiteBId('');
    setProductAId('');
    setProductBId('');
    setQuantityA('');
    setExchangeRatio('');
    setObservations('');
    setDraftItems([]);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    let items = [...draftItems];
    const currentFieldsStarted = Boolean(siteAId || siteBId || productAId || quantityA || exchangeRatio);
    if (items.length === 0 || currentFieldsStarted) {
      try {
        items = [...items, buildCurrentItem()];
      } catch (error) {
        toast.error(error.message);
        return;
      }
    }
    if (items.length === 0) {
      toast.error('Ajoutez au moins une ligne à l’échange.');
      return;
    }
    const token = getAccessToken();
    if (!token) {
      toast.error('Authentification requise');
      return;
    }

    try {
      setSaving(true);
      const payloads = items.map((item) => item.payload);
      const result = payloads.length === 1
        ? await createPrivateExchange(payloads[0], token)
        : await createPrivateExchangesBulk(payloads, token);
      if (result?.status === 'partial_success') {
        toast.warning(result.message || 'Certains échanges n’ont pas pu être créés.');
        (Array.isArray(result.errors) ? result.errors : []).slice(0, 3).forEach((error) => toast.error(error.reason || 'Échec de la ligne'));
        return;
      }
      if (result?.status && result.status !== 'success') {
        toast.error(result.message || 'L’échange privé n’a pas pu être créé.');
        return;
      }
      toast.success(result?.message || `${items.length} échange(s) envoyé(s) et en attente de validation.`);
      resetForm();
    } catch (error) {
      console.error('Erreur lors de la création de l’échange privé:', error);
      toast.error(getTransactionErrorMessage(error, 'Erreur lors de la création de l’échange privé'));
    } finally {
      setSaving(false);
    }
  };

  const memberOptions = [
    { value: 'self', label: currentMember ? `Moi — ${memberName(currentMember)}` : 'Moi' },
    { value: 'counterparty', label: counterparty ? memberName(counterparty) : 'Contrepartie' },
  ];

  if (user && user.userValidated === false) return <div className="mx-auto px-4 md:px-6"><UserNotValidatedBanner /></div>;

  return (
    <div className="mx-auto px-4 md:px-6">
      <div className="mb-4">
        <h1 className="mb-2 text-2xl text-neutral-900">Achat / Vente</h1>
        <p className="text-sm text-neutral-600">Échange privé de produits entre deux membres.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card className="border-neutral-200 bg-white p-4 space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">Contrepartie</h2>
            <p className="mt-1 text-sm text-neutral-600">Saisissez son e-mail ou son ID, puis validez le membre.</p>
          </div>
          <MemberIdLookupInput
            value={counterpartyInput}
            searchMode={counterpartyMode}
            onSearchModeChange={changeCounterpartyMode}
            emailLookupLoading={counterpartyLookupLoading}
            onSearch={lookupCounterparty}
            onChange={changeCounterpartyInput}
            placeholder="ID membre ou adresse e-mail"
            className={counterpartyNotFound ? 'border-red-400' : ''}
            searchLabel="Valider comme membre"
          />
          {profileLoading ? <p className="text-xs text-neutral-500">Chargement de votre profil…</p> : null}
          {counterpartyLookupLoading ? <p className="text-xs text-neutral-500">Validation en cours…</p> : counterparty ? (
            <p className="text-xs text-emerald-600">Membre valide : {memberName(counterparty)}</p>
          ) : counterpartyNotFound ? <p className="text-xs text-red-600">Membre introuvable. Vérifiez l’ID ou l’adresse e-mail.</p> : null}
        </Card>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Card className="border-neutral-200 bg-white p-4 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-neutral-900">Je cède</h2>
              <p className="mt-1 text-sm text-neutral-600">Choisissez le détenteur, son dépôt et le produit cédé.</p>
            </div>
            <div className="grid gap-2">
              <Label required>Détenteur du produit cédé</Label>
              <Select value={holderAChoice} onValueChange={setHolderAChoice}>
                <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>{memberOptions.map((option) => <SelectItem key={option.value} value={option.value} disabled={option.value === 'counterparty' && !counterparty}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label required>Site du détenteur</Label>
              <Select value={siteAId} onValueChange={setSiteAId} disabled={!holderAId || loadingSitesA}>
                <SelectTrigger className="bg-white"><SelectValue placeholder={loadingSitesA ? 'Chargement…' : 'Sélectionner le site du vendeur'} /></SelectTrigger>
                <SelectContent>{sitesA.map((site) => <SelectItem key={getId(site)} value={getId(site)}>{siteName(site)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label required>Produit cédé</Label>
              <Select value={productAId} onValueChange={setProductAId} disabled={!siteAId || loadingProductsA}>
                <SelectTrigger className="bg-white"><SelectValue placeholder={loadingProductsA ? 'Chargement…' : 'Sélectionner le produit A'} /></SelectTrigger>
                <SelectContent>{productsA.map((product) => <SelectItem key={product.id} value={product.id}>{product.label} · Disponible : {formatThousands(product.quantity)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quantityA" required>Quantité de produit A</Label>
              <Input id="quantityA" type="number" min="0" max={selectedProductA?.quantity ?? undefined} step={getQuantityStepString(selectedProductA?.product)} value={quantityA} onChange={(event) => setQuantityA(event.target.value)} className="bg-white" />
              {selectedProductA && <p className="text-xs text-neutral-500">Disponible : {formatThousands(selectedProductA.quantity)}</p>}
            </div>
          </Card>

          <Card className="border-neutral-200 bg-white p-4 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-neutral-900">Je reçois</h2>
              <p className="mt-1 text-sm text-neutral-600">Choisissez le détenteur, son dépôt et le produit de contrepartie.</p>
            </div>
            <div className="grid gap-2">
              <Label required>Détenteur du produit reçu</Label>
              <Select value={holderBChoice} onValueChange={setHolderBChoice} disabled={!counterparty}>
                <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>{memberOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label required>Site du détenteur</Label>
              <Select value={siteBId} onValueChange={setSiteBId} disabled={!holderBId || loadingSitesB}>
                <SelectTrigger className="bg-white"><SelectValue placeholder={loadingSitesB ? 'Chargement…' : 'Sélectionner le site de l’acheteur'} /></SelectTrigger>
                <SelectContent>{sitesB.map((site) => <SelectItem key={getId(site)} value={getId(site)}>{siteName(site)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label required>Produit de contrepartie</Label>
              <Select value={productBId} onValueChange={setProductBId} disabled={!siteBId || loadingProductsB}>
                <SelectTrigger className="bg-white"><SelectValue placeholder={loadingProductsB ? 'Chargement…' : 'Sélectionner le produit B'} /></SelectTrigger>
                <SelectContent>{productsB.map((product) => <SelectItem key={product.id} value={product.id}>{product.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="exchangeRatio" required>Rapport d’échange (quantité de B pour 1 unité de A)</Label>
              <Input id="exchangeRatio" type="number" min="0" step="0.0001" value={exchangeRatio} onChange={(event) => setExchangeRatio(event.target.value)} className="bg-white" />
              {quantityB != null && selectedProductB && <p className="text-sm text-neutral-600">Quantité reçue estimée : <b>{formatThousands(quantityB)}</b> {selectedProductB.label}</p>}
            </div>
          </Card>
        </div>

        <Card className="border-neutral-200 bg-white p-4 space-y-4">
          <div className="grid gap-2">
            <Label htmlFor="observations">Observations</Label>
            <Textarea id="observations" value={observations} onChange={(event) => setObservations(event.target.value)} placeholder="Observations facultatives" rows={3} />
          </div>
          {draftItems.length > 0 && <div className="space-y-2">
            <div className="text-sm font-medium">Lignes ajoutées ({draftItems.length})</div>
            {draftItems.map((item, index) => <div key={`${index}-${item.payload.productAId}`} className="flex items-start justify-between gap-3 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm">
              <span>{item.label}</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setDraftItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Supprimer la ligne ${index + 1}`}>Retirer</Button>
            </div>)}
          </div>}
          <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={handleAddLine} disabled={saving || !counterparty}>Ajouter une ligne</Button>
            <Button type="button" variant="outline" onClick={resetForm} disabled={saving}>Annuler</Button>
            <Button type="submit" color="default" disabled={saving || !counterparty}>
              {saving && <Loader size="sm" className="border-white border-t-transparent" />}
              {saving ? 'Envoi…' : 'Effectuer l’échange'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
};

export default AchatVente;
