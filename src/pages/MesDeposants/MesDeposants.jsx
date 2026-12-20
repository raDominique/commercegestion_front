import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAccessToken } from '../../services/token.service.js';
import {
  acceptCustodyRelationship,
  getCustodyRelationships,
  getDepositorProfile,
  rejectCustodyRelationship,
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
  unwrapApiData,
} from '../../utils/apiHelpers.js';
import { Card } from '../../components/ui/card.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Label } from '../../components/ui/label.jsx';
import { Textarea } from '../../components/ui/textarea.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Loader } from '../../components/ui/loader.jsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog.jsx';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';

const STATUS_META = {
  PENDING: { label: 'En attente', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  ACTIVE: { label: 'Active', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  REJECTED: { label: 'Refusée', className: 'border-red-200 bg-red-50 text-red-700' },
  CANCELLED: { label: 'Retirée', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
  TERMINATED: { label: 'Terminée', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
};

const SHARING_LABELS = {
  MINIMAL: 'Minimal',
  EXTENDED: 'Étendu',
  FULL: 'Complet',
};

const PROFILE_TYPE_LABELS = {
  INDIVIDUAL: 'Particulier',
  LEGAL_ENTITY: 'Personne morale',
};

const humanizeKey = (key) => String(key)
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/^\w/, (letter) => letter.toUpperCase());

const formatProfileValue = (value, key) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (key === 'profileType') return PROFILE_TYPE_LABELS[value] || String(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

function ProfileFields({ data, depth = 0 }) {
  if (data === null || data === undefined || data === '') {
    return <span className="text-sm text-neutral-500">—</span>;
  }
  if (Array.isArray(data)) {
    if (data.length === 0) return <span className="text-sm text-neutral-500">Aucun</span>;
    return (
      <div className="space-y-2">
        {data.map((item, index) => (
          <div key={index} className="rounded-md border border-neutral-200 bg-white p-2">
            <ProfileFields data={item} depth={depth + 1} />
          </div>
        ))}
      </div>
    );
  }
  if (typeof data !== 'object') {
    return <span className="text-sm text-neutral-800">{formatProfileValue(data)}</span>;
  }
  const entries = Object.entries(data).filter(([key]) => key !== '__v');
  if (entries.length === 0) return <span className="text-sm text-neutral-500">—</span>;
  return (
    <div className={depth === 0 ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-1'}>
      {entries.map(([key, value]) => {
        const isComplex = value !== null && typeof value === 'object';
        return (
          <div key={key} className={isComplex ? 'sm:col-span-2' : ''}>
            <div className="text-xs font-medium uppercase tracking-wide text-neutral-500">{humanizeKey(key)}</div>
            {isComplex ? (
              <div className="mt-1 rounded-md border border-neutral-200 bg-neutral-50 p-2">
                <ProfileFields data={value} depth={depth + 1} />
              </div>
            ) : (
              <div className="mt-1 text-sm text-neutral-900">{formatProfileValue(value, key)}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const lastConsent = (relationship) => {
  const consents = relationship?.consents;
  return Array.isArray(consents) && consents.length > 0 ? consents[consents.length - 1] : null;
};

export default function MesDeposants() {
  usePageTitle('Mes déposants');
  const { user } = useAuth();
  const token = getAccessToken();

  const [pending, setPending] = useState([]);
  const [active, setActive] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState('');
  const [action, setAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [profileDialog, setProfileDialog] = useState({ open: false, loading: false, data: null, error: '', relationship: null });

  const productMap = useMemo(() => new Map(products.map((product) => [getId(product), product])), [products]);

  const loadRelationships = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [pendingResponse, activeResponse] = await Promise.all([
        getCustodyRelationships({ role: 'custodian', status: 'PENDING' }, token),
        getCustodyRelationships({ role: 'custodian', status: 'ACTIVE' }, token),
      ]);
      setPending(asArray(pendingResponse));
      setActive(asArray(activeResponse));
    } catch (error) {
      setPending([]);
      setActive([]);
      toast.error(getApiErrorMessage(error, 'Impossible de charger vos déposants.'));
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

  const describeScope = (relationship) => {
    const mode = relationship?.scopeMode || 'ALL';
    const items = relationship?.scopeProductIds || relationship?.productIds || [];
    if (mode === 'ALL') return 'Tous les produits';
    const names = (Array.isArray(items) ? items : []).map((item) => (
      productMap.has(getId(item)) ? getProductLabel(productMap.get(getId(item))) : getProductLabel(item)
    ));
    const list = names.join(', ') || '—';
    return mode === 'INCLUDE' ? `Produits inclus : ${list}` : `Tous les produits sauf : ${list}`;
  };

  const handleAccept = async (relationship) => {
    const id = getId(relationship);
    setAcceptingId(id);
    try {
      const response = await acceptCustodyRelationship(id, token);
      toast.success(response?.message || 'Demande acceptée.');
      await loadRelationships();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible d’accepter cette demande.'));
      if (getApiErrorCode(error) === 'RELATIONSHIP_NOT_PENDING') await loadRelationships();
    } finally {
      setAcceptingId('');
    }
  };

  const openAction = (type, relationship) => {
    setAction({ type, relationship, motif: '', error: '', code: '' });
  };

  const handleActionSubmit = async () => {
    if (!action?.relationship) return;
    const id = getId(action.relationship);
    setActionLoading(true);
    try {
      const response = action.type === 'reject'
        ? await rejectCustodyRelationship(id, action.motif, token)
        : await terminateCustodyRelationship(id, action.motif, token);
      toast.success(response?.message || (action.type === 'reject' ? 'Demande refusée.' : 'Relation terminée.'));
      setAction(null);
      await loadRelationships();
    } catch (error) {
      const code = getApiErrorCode(error);
      const message = getApiErrorMessage(
        error,
        action.type === 'reject' ? 'Impossible de refuser cette demande.' : 'Impossible de mettre fin à cette relation.',
      );
      setAction((current) => (current ? { ...current, error: message, code } : current));
      if (code === 'RELATIONSHIP_NOT_PENDING' || code === 'RELATIONSHIP_NOT_ACTIVE') {
        await loadRelationships();
      }
    } finally {
      setActionLoading(false);
    }
  };

  const openProfile = async (relationship) => {
    setProfileDialog({
      open: true,
      loading: true,
      data: null,
      error: '',
      relationship,
    });
    try {
      const response = await getDepositorProfile(getId(relationship), token);
      setProfileDialog((current) => ({
        ...current,
        loading: false,
        data: unwrapApiData(response),
      }));
    } catch (error) {
      setProfileDialog((current) => ({
        ...current,
        loading: false,
        error: getApiErrorMessage(error, 'Impossible de charger le profil du déposant.'),
      }));
    }
  };

  const renderRelationshipCard = (relationship, mode) => {
    const id = getId(relationship);
    const depositor = relationship.depositorId;
    const email = getMemberEmail(depositor);
    const consent = lastConsent(relationship);
    const sharingLevel = consent?.sharingLevel || relationship.sharingLevel;
    const shareSponsors = consent?.shareSponsors ?? relationship.shareSponsors;
    const badge = mode === 'pending'
      ? STATUS_META.PENDING
      : (STATUS_META[relationship.status] || STATUS_META.ACTIVE);
    return (
      <Card key={id} className="border-neutral-200 bg-white p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-neutral-900">{getMemberLabel(depositor)}</h2>
              <Badge className={badge.className}>{badge.label}</Badge>
            </div>
            {email && email !== getMemberLabel(depositor) && (
              <p className="text-sm text-neutral-600">{email}</p>
            )}
            <div className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2">
              <p><span className="font-medium text-neutral-700">Portée :</span> {describeScope(relationship)}</p>
              {sharingLevel && (
                <p><span className="font-medium text-neutral-700">Partage :</span> {SHARING_LABELS[sharingLevel] || sharingLevel}</p>
              )}
              {shareSponsors !== undefined && (
                <p><span className="font-medium text-neutral-700">Parrains partagés :</span> {shareSponsors ? 'Oui' : 'Non'}</p>
              )}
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
            <Button variant="outline" size="sm" onClick={() => openProfile(relationship)}>
              Voir le profil du déposant
            </Button>
            {mode === 'pending' ? (
              <>
                <Button
                  size="sm"
                  color="default"
                  disabled={acceptingId === id}
                  onClick={() => handleAccept(relationship)}
                >
                  {acceptingId === id ? 'Acceptation…' : 'Accepter'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-red-600 hover:bg-red-50"
                  onClick={() => openAction('reject', relationship)}
                >
                  Refuser
                </Button>
              </>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="text-red-600 hover:bg-red-50"
                onClick={() => openAction('terminate', relationship)}
              >
                Mettre fin
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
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
        <h1 className="mb-2 text-2xl font-semibold text-neutral-900">Mes déposants</h1>
        <p className="text-sm text-neutral-600">
          Acceptez les demandes de dépôt et gérez les membres dont vous gardez les produits.
        </p>
      </div>

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">
            Demandes entrantes {pending.length > 0 && <Badge className="ml-2 bg-violet-600 text-white">{pending.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="active">
            Mes déposants {active.length > 0 && <Badge variant="secondary" className="ml-2">{active.length}</Badge>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="space-y-4">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader message="Chargement des demandes…" />
            </div>
          ) : pending.length === 0 ? (
            <Card className="border-neutral-200 bg-white p-8 text-center text-neutral-500">
              Aucune demande entrante.
            </Card>
          ) : (
            <div className="grid gap-3">
              {pending.map((relationship) => renderRelationshipCard(relationship, 'pending'))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="active" className="space-y-4">
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader message="Chargement des déposants…" />
            </div>
          ) : active.length === 0 ? (
            <Card className="border-neutral-200 bg-white p-8 text-center text-neutral-500">
              Aucun déposant actif.
            </Card>
          ) : (
            <div className="grid gap-3">
              {active.map((relationship) => renderRelationshipCard(relationship, 'active'))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(action)} onOpenChange={(open) => { if (!open) setAction(null); }}>
        <DialogContent className="max-w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle>{action?.type === 'reject' ? 'Refuser la demande ?' : 'Mettre fin à la relation ?'}</DialogTitle>
            <DialogDescription>
              {action?.type === 'reject'
                ? `La demande de ${getMemberLabel(action?.relationship?.depositorId)} sera refusée.`
                : `La relation avec ${getMemberLabel(action?.relationship?.depositorId)} sera terminée.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-2">
              <Label htmlFor="custodyActionMotif">Motif (facultatif)</Label>
              <Textarea
                id="custodyActionMotif"
                value={action?.motif || ''}
                onChange={(event) => setAction((current) => (current ? { ...current, motif: event.target.value, error: '', code: '' } : current))}
                rows={3}
                className="bg-white"
              />
            </div>
            {action?.error && (
              <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <p>{action.error}</p>
                {action.code === 'RELATIONSHIP_HAS_BALANCES' && (
                  <Button asChild size="sm" color="default">
                    <Link to="/retrait-integral">Effectuer un retrait intégral</Link>
                  </Button>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={actionLoading}>
              Annuler
            </Button>
            <Button color="destructive" onClick={handleActionSubmit} disabled={actionLoading}>
              {actionLoading
                ? (action?.type === 'reject' ? 'Refus…' : 'Terminaison…')
                : (action?.type === 'reject' ? 'Refuser' : 'Mettre fin')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={profileDialog.open}
        onOpenChange={(open) => {
          if (!open) setProfileDialog({ open: false, loading: false, data: null, error: '', relationship: null });
          else setProfileDialog((current) => ({ ...current, open: true }));
        }}
      >
        <DialogContent className="max-w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Profil de {getMemberLabel(profileDialog.relationship?.depositorId)}</DialogTitle>
            <DialogDescription>
              Informations du déposant partagées selon le niveau de partage.
            </DialogDescription>
          </DialogHeader>
          {profileDialog.loading ? (
            <div className="flex justify-center py-10">
              <Loader message="Chargement du profil…" />
            </div>
          ) : profileDialog.error ? (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">{profileDialog.error}</p>
          ) : (
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-4">
              <ProfileFields data={profileDialog.data} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileDialog({ open: false, loading: false, data: null, error: '', relationship: null })}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
