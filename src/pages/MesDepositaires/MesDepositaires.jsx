import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AddIcon from '@mui/icons-material/Add';
import HandshakeIcon from '@mui/icons-material/Handshake';
import { toast } from 'sonner';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAccessToken } from '../../services/token.service.js';
import {
  cancelCustodyRelationship,
  createCustodyRelationship,
  getCustodyRelationships,
  terminateCustodyRelationship,
} from '../../services/custody.service.js';
import { selectAllProduits } from '../../services/product.service.js';
import {
  asArray,
  formatDateTime,
  getApiErrorCode,
  getApiErrorMessage,
  getId,
  getMemberEmail,
  getMemberLabel,
  getProductLabel,
  isProductValidated,
} from '../../utils/apiHelpers.js';
import { Card } from '../../components/ui/card.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Input } from '../../components/ui/input.jsx';
import { Label } from '../../components/ui/label.jsx';
import { Textarea } from '../../components/ui/textarea.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Checkbox } from '../../components/ui/checkbox.jsx';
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

const initialRequestForm = {
  custodianEmail: '',
  scopeMode: 'ALL',
  productIds: [],
  sharingLevel: 'MINIMAL',
  shareSponsors: false,
  consent: false,
  message: '',
};

const STATUS_META = {
  PENDING: { label: 'En attente', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  ACTIVE: { label: 'Active', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Refusée', className: 'border-red-200 bg-red-50 text-red-700' },
  CANCELLED: { label: 'Retirée', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
  TERMINATED: { label: 'Terminée', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
  EXPIRED: { label: 'Expirée', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
};

const SCOPE_LABELS = {
  ALL: 'Tous les produits',
  INCLUDE: 'Produits inclus uniquement',
  EXCLUDE: 'Tous les produits sauf…',
};

const SHARING_LABELS = {
  MINIMAL: 'Minimal',
  EXTENDED: 'Étendu',
  FULL: 'Complet',
};

const statusBadge = (status) => STATUS_META[status] || {
  label: status || 'Statut inconnu',
  className: 'border-neutral-200 bg-neutral-100 text-neutral-600',
};

const lastConsent = (relationship) => {
  const consents = relationship?.consents;
  return Array.isArray(consents) && consents.length > 0 ? consents[consents.length - 1] : null;
};

export default function MesDepositaires() {
  usePageTitle('Mes dépositaires');
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const token = getAccessToken();

  const [relationships, setRelationships] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestForm, setRequestForm] = useState(initialRequestForm);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState('');
  const [terminateAction, setTerminateAction] = useState(null);
  const [terminating, setTerminating] = useState(false);

  const productMap = useMemo(() => new Map(products.map((product) => [getId(product), product])), [products]);

  const loadRelationships = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await getCustodyRelationships({ role: 'depositor' }, token);
      setRelationships(asArray(response));
    } catch (error) {
      setRelationships([]);
      toast.error(getApiErrorMessage(error, 'Impossible de charger vos dépositaires.'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadProducts = useCallback(async () => {
    try {
      const response = await selectAllProduits({ limit: 500 });
      setProducts(asArray(response).filter(isProductValidated));
    } catch (error) {
      console.error('Impossible de charger les produits validés:', error);
      setProducts([]);
    }
  }, []);

  useEffect(() => {
    loadRelationships();
    loadProducts();
  }, [loadRelationships, loadProducts]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const shouldOpen = Boolean(location.state?.openCustodyRequest)
      || params.get('demande') === '1'
      || params.get('request') === '1';
    if (!shouldOpen) return;
    setRequestOpen(true);
    if (params.has('demande') || params.has('request') || location.state?.openCustodyRequest) {
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.key, location.pathname, location.search, location.state, navigate]);

  const updateForm = (key, value) => setRequestForm((current) => ({ ...current, [key]: value }));

  const toggleProduct = (productId, checked) => {
    setRequestForm((current) => ({
      ...current,
      productIds: checked
        ? [...new Set([...current.productIds, productId])]
        : current.productIds.filter((id) => id !== productId),
    }));
  };

  const resetRequestForm = () => setRequestForm(initialRequestForm);

  const scopeDescription = (mode, productIds = []) => {
    if (mode === 'ALL') return 'Tous les produits';
    const names = productIds.map((item) => {
      const id = getId(item);
      return productMap.has(id) ? getProductLabel(productMap.get(id)) : getProductLabel(item);
    });
    const list = names.join(', ') || '—';
    return mode === 'INCLUDE' ? `Produits inclus : ${list}` : `Tous les produits sauf : ${list}`;
  };

  const describeRowScope = (relationship) => {
    const mode = relationship?.scopeMode || 'ALL';
    const items = relationship?.scopeProductIds || relationship?.productIds || [];
    if (mode === 'ALL') return 'Tous les produits';
    const names = (Array.isArray(items) ? items : []).map((item) => (
      productMap.has(getId(item)) ? getProductLabel(productMap.get(getId(item))) : getProductLabel(item)
    ));
    const list = names.join(', ') || '—';
    return mode === 'INCLUDE' ? `Produits inclus : ${list}` : `Tous les produits sauf : ${list}`;
  };

  const handleRequestSubmit = async (event) => {
    event.preventDefault();
    const email = requestForm.custodianEmail.trim();
    if (!email) {
      toast.error('Renseignez l’adresse e-mail du dépositaire.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Adresse e-mail du dépositaire invalide.');
      return;
    }
    if (requestForm.scopeMode !== 'ALL' && requestForm.productIds.length === 0) {
      toast.error('Sélectionnez au moins un produit pour cette portée.');
      return;
    }
    if (!requestForm.consent) {
      toast.error('Vous devez donner votre consentement avant d’envoyer la demande.');
      return;
    }

    const payload = {
      custodianEmail: email,
      scopeMode: requestForm.scopeMode,
      ...(requestForm.scopeMode !== 'ALL' ? { productIds: requestForm.productIds } : {}),
      sharingLevel: requestForm.sharingLevel,
      shareSponsors: Boolean(requestForm.shareSponsors),
      consent: true,
      ...(requestForm.message.trim() ? { message: requestForm.message.trim() } : {}),
    };

    setSubmitting(true);
    try {
      const response = await createCustodyRelationship(payload, token);
      toast.success(response?.message || 'Demande envoyée au dépositaire.');
      resetRequestForm();
      setRequestOpen(false);
      await loadRelationships();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible d’envoyer la demande.'));
      if (getApiErrorCode(error) === 'RELATIONSHIP_ALREADY_EXISTS') await loadRelationships();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async (relationship) => {
    const id = getId(relationship);
    setCancellingId(id);
    try {
      const response = await cancelCustodyRelationship(id, token);
      toast.success(response?.message || 'Demande retirée.');
      await loadRelationships();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible de retirer cette demande.'));
      if (getApiErrorCode(error) === 'RELATIONSHIP_NOT_PENDING') await loadRelationships();
    } finally {
      setCancellingId('');
    }
  };

  const handleTerminate = async () => {
    if (!terminateAction?.relationship) return;
    setTerminating(true);
    const id = getId(terminateAction.relationship);
    try {
      const response = await terminateCustodyRelationship(id, terminateAction.motif, token);
      toast.success(response?.message || 'Relation terminée.');
      setTerminateAction(null);
      await loadRelationships();
    } catch (error) {
      const code = getApiErrorCode(error);
      const message = getApiErrorMessage(error, 'Impossible de mettre fin à cette relation.');
      setTerminateAction((current) => (current ? { ...current, error: message, code } : current));
      if (code === 'RELATIONSHIP_NOT_ACTIVE') await loadRelationships();
    } finally {
      setTerminating(false);
    }
  };

  if (user && user.userValidated === false) {
    return (
      <div className="mx-auto px-4 md:px-6">
        <UserNotValidatedBanner />
      </div>
    );
  }

  const activeProducts = products;

  return (
    <div className="mx-auto space-y-6 px-4 md:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="mb-2 text-2xl font-semibold text-neutral-900">Mes dépositaires</h1>
          <p className="text-sm text-neutral-600">
            Dépositaires chez qui vous pouvez déposer vos produits, et suivi de vos demandes.
          </p>
        </div>
        <Button color="default" onClick={() => setRequestOpen(true)}>
          <AddIcon className="h-4 w-4" />
          Demander à devenir déposant
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader message="Chargement de vos dépositaires…" />
        </div>
      ) : relationships.length === 0 ? (
        <Card className="border-neutral-200 bg-white p-8 text-center">
          <HandshakeIcon className="mx-auto mb-3 h-10 w-10 text-neutral-400" />
          <p className="mb-4 text-neutral-500">Aucune relation ni demande pour le moment.</p>
          <Button color="default" onClick={() => setRequestOpen(true)}>
            <AddIcon className="h-4 w-4" />
            Demander à devenir déposant
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3">
          {relationships.map((relationship) => {
            const id = getId(relationship);
            const custodian = relationship.custodianId;
            const email = getMemberEmail(custodian);
            const consent = lastConsent(relationship);
            const sharingLevel = consent?.sharingLevel || relationship.sharingLevel;
            const shareSponsors = consent?.shareSponsors ?? relationship.shareSponsors;
            const badge = statusBadge(relationship.status);
            const isPending = relationship.status === 'PENDING';
            const isActive = relationship.status === 'ACTIVE';
            return (
              <Card key={id} className="border-neutral-200 bg-white p-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-neutral-900">{getMemberLabel(custodian)}</h2>
                      <Badge className={badge.className}>{badge.label}</Badge>
                    </div>
                    {email && email !== getMemberLabel(custodian) && (
                      <p className="text-sm text-neutral-600">{email}</p>
                    )}
                    <div className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2">
                      <p><span className="font-medium text-neutral-700">Portée :</span> {describeRowScope(relationship)}</p>
                      <p><span className="font-medium text-neutral-700">Partage :</span> {SHARING_LABELS[sharingLevel] || sharingLevel || '—'}</p>
                      <p><span className="font-medium text-neutral-700">Parrains partagés :</span> {shareSponsors ? 'Oui' : 'Non'}</p>
                      <p><span className="font-medium text-neutral-700">Créée :</span> {formatDateTime(relationship.createdAt)}</p>
                    </div>
                    {relationship.message && (
                      <p className="rounded-md bg-neutral-50 p-2 text-sm text-neutral-600">
                        <span className="font-medium text-neutral-700">Message :</span> {relationship.message}
                      </p>
                    )}
                    {relationship.motif && (
                      <p className="rounded-md bg-neutral-50 p-2 text-sm text-neutral-600">
                        <span className="font-medium text-neutral-700">Motif :</span> {relationship.motif}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {isPending && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={cancellingId === id}
                        onClick={() => handleCancelRequest(relationship)}
                      >
                        {cancellingId === id ? 'Retrait…' : 'Retirer ma demande'}
                      </Button>
                    )}
                    {isActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setTerminateAction({ relationship, motif: '', error: '', code: '' })}
                      >
                        Mettre fin
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={requestOpen} onOpenChange={(open) => { setRequestOpen(open); if (!open) resetRequestForm(); }}>
        <DialogContent className="max-w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Demander à devenir déposant</DialogTitle>
            <DialogDescription>
              Choisissez le dépositaire, la portée des produits et le niveau de partage de vos informations.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRequestSubmit} className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="custodianEmail" required>E-mail du dépositaire</Label>
              <Input
                id="custodianEmail"
                type="email"
                value={requestForm.custodianEmail}
                onChange={(event) => updateForm('custodianEmail', event.target.value)}
                placeholder="depositaire@example.com"
                className="bg-white"
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label required>Portée</Label>
                <Select value={requestForm.scopeMode} onValueChange={(value) => updateForm('scopeMode', value)}>
                  <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SCOPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label required>Niveau de partage</Label>
                <Select value={requestForm.sharingLevel} onValueChange={(value) => updateForm('sharingLevel', value)}>
                  <SelectTrigger className="bg-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SHARING_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {requestForm.scopeMode !== 'ALL' && (
              <div className="space-y-2">
                <Label required>
                  Produits {requestForm.scopeMode === 'INCLUDE' ? 'inclus' : 'exclus'}
                </Label>
                {activeProducts.length === 0 ? (
                  <p className="text-xs text-neutral-500">Aucun produit validé disponible.</p>
                ) : (
                  <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border border-neutral-200 p-3 sm:grid-cols-2">
                    {activeProducts.map((product) => {
                      const id = getId(product);
                      const checked = requestForm.productIds.includes(id);
                      return (
                        <label key={id} className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
                          <Checkbox checked={checked} onCheckedChange={(value) => toggleProduct(id, value)} />
                          <span className="min-w-0 truncate" title={getProductLabel(product)}>{getProductLabel(product)}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="text-xs text-neutral-500">
                  {requestForm.productIds.length} produit(s) sélectionné(s).
                </p>
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
              <Checkbox
                checked={requestForm.shareSponsors}
                onCheckedChange={(value) => updateForm('shareSponsors', value)}
              />
              Partager mes parrains avec le dépositaire
            </label>

            <div className="grid gap-2">
              <Label htmlFor="custodyMessage">Message (facultatif)</Label>
              <Textarea
                id="custodyMessage"
                value={requestForm.message}
                onChange={(event) => updateForm('message', event.target.value)}
                rows={3}
                placeholder="Bonjour…"
                className="bg-white"
              />
            </div>

            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-700">
              <p className="mb-2 font-medium text-neutral-900">Aperçu de la demande</p>
              <div className="grid gap-1 sm:grid-cols-2">
                <p><span className="font-medium">Dépositaire :</span> {requestForm.custodianEmail.trim() || '—'}</p>
                <p><span className="font-medium">Portée :</span> {scopeDescription(requestForm.scopeMode, requestForm.productIds)}</p>
                <p><span className="font-medium">Partage :</span> {SHARING_LABELS[requestForm.sharingLevel] || requestForm.sharingLevel}</p>
                <p><span className="font-medium">Parrains :</span> {requestForm.shareSponsors ? 'Partagés' : 'Non partagés'}</p>
                <p><span className="font-medium">Justificatifs :</span> Aucun</p>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2 text-sm text-neutral-700">
              <Checkbox
                checked={requestForm.consent}
                onCheckedChange={(value) => updateForm('consent', value)}
                className="mt-0.5"
              />
              <span>Je consens au partage des informations nécessaires au dépositaire dans le cadre de cette relation de garde.</span>
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRequestOpen(false)} disabled={submitting}>
                Annuler
              </Button>
              <Button type="submit" color="default" disabled={submitting || !requestForm.consent}>
                {submitting ? 'Envoi…' : 'Envoyer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(terminateAction)} onOpenChange={(open) => { if (!open) setTerminateAction(null); }}>
        <DialogContent className="max-w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle>Mettre fin à la relation ?</DialogTitle>
            <DialogDescription>
              La relation avec {getMemberLabel(terminateAction?.relationship?.custodianId)} sera terminée.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-2">
              <Label htmlFor="terminateMotif">Motif (facultatif)</Label>
              <Textarea
                id="terminateMotif"
                value={terminateAction?.motif || ''}
                onChange={(event) => setTerminateAction((current) => (current ? { ...current, motif: event.target.value, error: '', code: '' } : current))}
                rows={3}
                className="bg-white"
              />
            </div>
            {terminateAction?.error && (
              <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <p>{terminateAction.error}</p>
                {terminateAction.code === 'RELATIONSHIP_HAS_BALANCES' && (
                  <Button asChild size="sm" color="default">
                    <Link to="/retrait-integral">Effectuer un retrait intégral</Link>
                  </Button>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTerminateAction(null)} disabled={terminating}>
              Annuler
            </Button>
            <Button color="destructive" onClick={handleTerminate} disabled={terminating}>
              {terminating ? 'Terminaison…' : 'Mettre fin'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
