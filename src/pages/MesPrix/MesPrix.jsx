import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAccessToken } from '../../services/token.service.js';
import {
  deleteDefaultPrice,
  getDefaultPrices,
  normalizeDefaultPriceList,
  upsertDefaultPrice,
} from '../../services/defaultPrice.service.js';
import { getMandates } from '../../services/mandate.service.js';
import { getSitesByUser } from '../../services/site.service.js';
import { selectAllProduits } from '../../services/product.service.js';
import {
  asArray,
  getApiErrorMessage,
  getId,
  getMemberLabel,
  getProductLabel,
  getSiteLabel,
  isProductValidated,
} from '../../utils/apiHelpers.js';
import { formatThousands } from '../../utils/formatNumber.js';
import { Card } from '../../components/ui/card.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Input } from '../../components/ui/input.jsx';
import { Label } from '../../components/ui/label.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Loader } from '../../components/ui/loader.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog.jsx';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select.jsx';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';

const emptyForm = {
  editingId: null,
  productId: '',
  siteId: '',
  counterProductId: '',
  rate: '',
};

const SELF_VALUE = '__self__';

export default function MesPrix() {
  usePageTitle('Mes prix');
  const { user } = useAuth();
  const token = getAccessToken();
  const currentUserId = String(user?._id || user?.id || user?.sub || user?.userId || '');

  const [activeMandates, setActiveMandates] = useState([]);
  const [onBehalfOf, setOnBehalfOf] = useState('');
  const [prices, setPrices] = useState([]);
  const [products, setProducts] = useState([]);
  const [sites, setSites] = useState([]);
  const [loadingPrices, setLoadingPrices] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingSites, setLoadingSites] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const detentaireId = onBehalfOf || currentUserId;

  const productMap = useMemo(() => new Map(products.map((product) => [getId(product), product])), [products]);
  const siteMap = useMemo(() => new Map(sites.map((site) => [getId(site), site])), [sites]);

  const mandateOptions = useMemo(() => {
    const map = new Map();
    activeMandates.forEach((mandate) => {
      const principalId = getId(mandate.principalId);
      if (!principalId || map.has(principalId)) return;
      const principal = mandate.principalId && typeof mandate.principalId === 'object'
        ? mandate.principalId
        : null;
      const suffix = mandate.name ? ` — ${mandate.name}` : '';
      map.set(principalId, {
        principalId,
        label: `${getMemberLabel(principal || principalId)}${suffix}`,
      });
    });
    return Array.from(map.values());
  }, [activeMandates]);

  const detenteurLabel = onBehalfOf
    ? (mandateOptions.find((option) => option.principalId === onBehalfOf)?.label || `Mandant ${onBehalfOf}`)
    : `Moi-même — ${getMemberLabel(user)}`;

  const loadMandates = useCallback(async () => {
    if (!token) return;
    try {
      const response = await getMandates({ role: 'agent' }, token);
      const active = asArray(response).filter((mandate) => mandate?.status === 'ACTIVE' && getId(mandate.principalId));
      setActiveMandates(active);
    } catch (error) {
      console.error('Impossible de charger les mandats actifs:', error);
      setActiveMandates([]);
    }
  }, [token]);

  const loadPrices = useCallback(async () => {
    if (!token) {
      setLoadingPrices(false);
      return;
    }
    setLoadingPrices(true);
    try {
      const response = await getDefaultPrices({}, token, onBehalfOf || undefined);
      setPrices(normalizeDefaultPriceList(response));
    } catch (error) {
      setPrices([]);
      toast.error(getApiErrorMessage(error, 'Impossible de charger les prix enregistrés.'));
    } finally {
      setLoadingPrices(false);
    }
  }, [token, onBehalfOf]);

  useEffect(() => {
    loadMandates();
  }, [loadMandates]);

  useEffect(() => {
    loadPrices();
  }, [loadPrices]);

  useEffect(() => {
    let active = true;
    if (!token) {
      setLoadingProducts(false);
      return undefined;
    }
    setLoadingProducts(true);
    selectAllProduits({ limit: 500 })
      .then((response) => {
        if (active) setProducts(asArray(response).filter(isProductValidated));
      })
      .catch((error) => {
        console.error('Impossible de charger les produits:', error);
        if (active) setProducts([]);
        toast.error('Impossible de charger les produits.');
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    setSites([]);
    if (!detentaireId || !token) return undefined;
    setLoadingSites(true);
    getSitesByUser(detentaireId)
      .then((response) => {
        if (active) setSites(asArray(response));
      })
      .catch((error) => {
        console.error('Impossible de charger les sites du détenteur:', error);
        if (active) setSites([]);
        toast.error(getApiErrorMessage(error, 'Impossible de charger les sites du détenteur.'));
      })
      .finally(() => {
        if (active) setLoadingSites(false);
      });
    return () => { active = false; };
  }, [detentaireId, token]);

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const handleOnBehalfOfChange = (value) => {
    setOnBehalfOf(value === SELF_VALUE ? '' : value);
    setForm(emptyForm);
  };

  const productName = (value) => {
    const id = getId(value);
    const product = productMap.get(id);
    if (product) return getProductLabel(product);
    if (value && typeof value === 'object') return getProductLabel(value);
    return id || '—';
  };

  const siteName = (value) => {
    const id = getId(value);
    const site = siteMap.get(id);
    if (site) return getSiteLabel(site);
    if (value && typeof value === 'object') return getSiteLabel(value);
    return id || '—';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!detentaireId) {
      toast.error('Détenteur introuvable.');
      return;
    }
    if (!form.productId || !form.siteId || !form.counterProductId || !form.rate) {
      toast.error('Veuillez renseigner tous les champs obligatoires.');
      return;
    }
    if (form.productId === form.counterProductId) {
      toast.error('Le produit et le produit de contrepartie doivent être différents.');
      return;
    }
    const rate = Number(form.rate);
    if (!Number.isFinite(rate) || rate <= 0) {
      toast.error('Le taux doit être supérieur à 0.');
      return;
    }

    const payload = {
      productId: form.productId,
      detentaireId,
      siteId: form.siteId,
      counterProductId: form.counterProductId,
      rate,
    };

    setSaving(true);
    try {
      const response = await upsertDefaultPrice(payload, token, onBehalfOf || undefined);
      toast.success(response?.message || (form.editingId ? 'Prix modifié.' : 'Prix enregistré.'));
      setForm(emptyForm);
      await loadPrices();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible d’enregistrer ce prix.'));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (price) => {
    const rowDetentaireId = getId(price.detentaireId);
    if (rowDetentaireId && rowDetentaireId !== detentaireId) {
      toast.error('Ce prix appartient à un autre détenteur. Sélectionnez le bon mandant.');
      return;
    }
    setForm({
      editingId: getId(price),
      productId: getId(price.productId),
      siteId: getId(price.siteId),
      counterProductId: getId(price.counterProductId),
      rate: price.rate !== null && price.rate !== undefined ? String(price.rate) : '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const response = await deleteDefaultPrice(getId(deleteTarget), token, onBehalfOf || undefined);
      toast.success(response?.message || 'Prix supprimé.');
      setDeleteTarget(null);
      if (form.editingId === getId(deleteTarget)) setForm(emptyForm);
      await loadPrices();
    } catch (error) {
      setDeleteError(getApiErrorMessage(error, 'Impossible de supprimer ce prix.'));
    } finally {
      setDeleting(false);
    }
  };

  if (user && user.userValidated === false) {
    return (
      <div className="mx-auto px-4 md:px-6">
        <UserNotValidatedBanner />
      </div>
    );
  }

  return (
    <div className="mx-auto space-y-6 px-4 md:px-6">
      <div>
        <h1 className="mb-2 text-2xl font-semibold text-neutral-900">Mes prix</h1>
        <p className="text-sm text-neutral-600">
          Définissez vos prix par défaut : ils pré-remplissent automatiquement les échanges.
        </p>
      </div>

      {mandateOptions.length > 0 && (
        <Card className="border-neutral-200 bg-white p-4">
          <div className="grid max-w-md gap-2">
            <Label htmlFor="onBehalfOf">Agir pour le compte de</Label>
            <Select value={onBehalfOf || SELF_VALUE} onValueChange={handleOnBehalfOfChange}>
              <SelectTrigger id="onBehalfOf" className="bg-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SELF_VALUE}>Pour mon propre compte</SelectItem>
                {mandateOptions.map((option) => (
                  <SelectItem key={option.principalId} value={option.principalId}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-neutral-500">
              Seuls les mandats actifs reçus sont proposés. L’en-tête X-On-Behalf-Of est envoyé aux routes des prix.
            </p>
          </div>
        </Card>
      )}

      <Card className="border-neutral-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">
              {form.editingId ? 'Modifier un prix' : 'Ajouter ou modifier un prix'}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Le taux correspond aux unités de contrepartie pour 1 unité de produit. Un prix sur une clé existante remplace l’ancien.
            </p>
          </div>
          {form.editingId && (
            <Badge variant="secondary">Modification</Badge>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="priceProductId" required>Produit</Label>
              <Select
                value={form.productId}
                onValueChange={(value) => updateForm('productId', value)}
                disabled={loadingProducts}
              >
                <SelectTrigger id="priceProductId" className="bg-white">
                  <SelectValue placeholder={loadingProducts ? 'Chargement…' : 'Sélectionner un produit'} />
                </SelectTrigger>
                <SelectContent>
                  {products.map((product) => (
                    <SelectItem key={getId(product)} value={getId(product)}>
                      {getProductLabel(product)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid min-w-0 gap-2">
              <Label htmlFor="priceDetenteur">Détenteur</Label>
              <Input id="priceDetenteur" value={detenteurLabel} readOnly disabled className="bg-neutral-100" />
            </div>

            <div className="grid min-w-0 gap-2">
              <Label htmlFor="priceSiteId" required>Site du détenteur</Label>
              <Select
                value={form.siteId}
                onValueChange={(value) => updateForm('siteId', value)}
                disabled={!detentaireId || loadingSites || sites.length === 0}
              >
                <SelectTrigger id="priceSiteId" className="bg-white">
                  <SelectValue
                    placeholder={loadingSites
                      ? 'Chargement…'
                      : sites.length === 0
                        ? 'Aucun site pour ce détenteur'
                        : 'Sélectionner un site'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {sites.map((site) => (
                    <SelectItem key={getId(site)} value={getId(site)}>
                      {getSiteLabel(site)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid min-w-0 gap-2">
              <Label htmlFor="priceCounterProductId" required>Produit de contrepartie</Label>
              <Select
                value={form.counterProductId}
                onValueChange={(value) => updateForm('counterProductId', value)}
                disabled={loadingProducts}
              >
                <SelectTrigger id="priceCounterProductId" className="bg-white">
                  <SelectValue placeholder={loadingProducts ? 'Chargement…' : 'Sélectionner le produit de contrepartie'} />
                </SelectTrigger>
                <SelectContent>
                  {products.map((product) => (
                    <SelectItem key={getId(product)} value={getId(product)}>
                      {getProductLabel(product)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid min-w-0 gap-2 sm:col-span-2">
              <Label htmlFor="priceRate" required>Taux (unités de contrepartie pour 1 unité de produit)</Label>
              <Input
                id="priceRate"
                type="number"
                min="0"
                step="0.0001"
                value={form.rate}
                onChange={(event) => updateForm('rate', event.target.value)}
                placeholder="Ex. 1.5"
                className="bg-white"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {form.editingId && (
              <Button type="button" variant="outline" onClick={() => setForm(emptyForm)} disabled={saving}>
                Annuler la modification
              </Button>
            )}
            <Button type="submit" color="default" disabled={saving}>
              {saving ? 'Enregistrement…' : form.editingId ? 'Enregistrer les modifications' : 'Enregistrer le prix'}
            </Button>
          </div>
        </form>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900">Prix enregistrés</h2>
          <p className="text-sm text-neutral-600">Un prix par couple produit / contrepartie, pour chaque site du détenteur.</p>
        </div>
        <Button variant="outline" onClick={loadPrices} disabled={loadingPrices}>
          Actualiser
        </Button>
      </div>

      {loadingPrices ? (
        <div className="flex justify-center py-12">
          <Loader message="Chargement des prix…" />
        </div>
      ) : prices.length === 0 ? (
        <Card className="border-neutral-200 bg-white p-8 text-center text-neutral-500">
          Aucun prix enregistré
        </Card>
      ) : (
        <div className="grid gap-3">
          {prices.map((price) => (
            <Card key={getId(price)} className="border-neutral-200 bg-white p-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-neutral-900">
                    <span>{productName(price.productId)}</span>
                    <span className="text-neutral-400">→</span>
                    <span>{productName(price.counterProductId)}</span>
                  </div>
                  <div className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2">
                    <p><span className="font-medium text-neutral-700">Taux :</span> {formatThousands(price.rate)}</p>
                    <p><span className="font-medium text-neutral-700">Site :</span> {siteName(price.siteId)}</p>
                    <p><span className="font-medium text-neutral-700">Détenteur :</span> {price.detentaireId && typeof price.detentaireId === 'object' ? getMemberLabel(price.detentaireId) : detenteurLabel}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => openEdit(price)}>Modifier</Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => { setDeleteTarget(price); setDeleteError(''); }}
                  >
                    Supprimer
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle>Supprimer ce prix ?</DialogTitle>
            <DialogDescription>
              {productName(deleteTarget?.productId)} → {productName(deleteTarget?.counterProductId)} — {siteName(deleteTarget?.siteId)}
            </DialogDescription>
          </DialogHeader>
          {deleteError && (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{deleteError}</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Annuler
            </Button>
            <Button color="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Suppression…' : 'Supprimer'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
