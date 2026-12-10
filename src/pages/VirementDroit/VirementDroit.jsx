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
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { getUsers, getUserByEmail } from '../../services/user.service';
import { getVirementDroitSources, virementDroit } from '../../services/transaction.service';
import { getAccessToken } from '../../services/token.service';
import { formatThousands } from '../../utils/formatNumber.js';
import { getFullMediaUrl } from '../../services/media.service';
import useScreenType from '../../utils/useScreenType';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';
import { getQuantityStepString } from '../../utils/productPrecision.js';

const getId = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return String(value._id || value.id || '');
};

const getRows = (response) => {
  const body = response?.data && !Array.isArray(response.data) ? response.data : response;
  if (Array.isArray(body?.data)) return { rows: body.data, meta: body };
  if (Array.isArray(body)) return { rows: body, meta: response };
  if (Array.isArray(body?.data?.data)) return { rows: body.data.data, meta: body.data };
  return { rows: [], meta: body || {} };
};

const memberLabel = (member) => {
  if (!member) return '-';
  if (typeof member === 'string') return member;
  return member.userEmail || member.email || member.userNickName || member.userName || member.name || '-';
};

function SourcesTable({ sources, loading, isDesktop, onTransfer }) {
  if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement des sources…" /></div>;
  if (sources.length === 0) return <div className="p-8 text-center text-neutral-400">Aucune source disponible</div>;

  if (isDesktop) {
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produit</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Image</TableHead>
              <TableHead>Dépôt</TableHead>
              <TableHead>Adresse dépôt</TableHead>
              <TableHead className="text-right">Quantité détenue</TableHead>
              <TableHead className="text-right">Solde Actif − Passif</TableHead>
              <TableHead>Détenteur</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sources.map((source) => {
              const product = source.productId || {};
              const site = source.siteId || {};
              const key = source.id || `${getId(product)}-${getId(site)}-${getId(source.detentaireId || source.detentaire)}`;
              const balance = Number(source.soldeActifPassif ?? 0);
              return (
                <TableRow key={key}>
                  <TableCell className="font-medium">{product.productName || source.productName || '-'}</TableCell>
                  <TableCell className="text-neutral-500">{product.codeCPC || source.productCode || '-'}</TableCell>
                  <TableCell>
                    {product.productImage ? <img src={getFullMediaUrl(product.productImage)} alt={product.productName || 'Produit'} className="h-12 w-12 rounded object-cover" /> : <span className="text-neutral-400">-</span>}
                  </TableCell>
                  <TableCell>{site.siteName || source.depot || '-'}</TableCell>
                  <TableCell>{site.siteAddress || source.depotAdresse || '-'}</TableCell>
                  <TableCell className="text-right">{formatThousands(source.quantiteDetenue)}</TableCell>
                  <TableCell className={`text-right font-medium ${balance < 0 ? 'text-red-600' : 'text-neutral-900'}`}>{formatThousands(balance)}</TableCell>
                  <TableCell>{memberLabel(source.detentaire)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" color="default" onClick={() => onTransfer(source)}>Virer le droit</Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-3">
      {sources.map((source) => {
        const product = source.productId || {};
        const site = source.siteId || {};
        const balance = Number(source.soldeActifPassif ?? 0);
        const key = source.id || `${getId(product)}-${getId(site)}-${getId(source.detentaireId || source.detentaire)}`;
        return (
          <Card key={key} className="p-4 space-y-3">
            <div className="flex items-center gap-3">
              {product.productImage ? <img src={getFullMediaUrl(product.productImage)} alt={product.productName || 'Produit'} className="h-12 w-12 rounded object-cover" /> : null}
              <div className="min-w-0">
                <div className="font-medium">{product.productName || source.productName || '-'}</div>
                <div className="text-xs text-neutral-500">{product.codeCPC || source.productCode || '-'}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><div className="text-xs text-neutral-500">Dépôt</div>{site.siteName || source.depot || '-'}</div>
              <div><div className="text-xs text-neutral-500">Adresse dépôt</div>{site.siteAddress || source.depotAdresse || '-'}</div>
              <div><div className="text-xs text-neutral-500">Quantité détenue</div>{formatThousands(source.quantiteDetenue)}</div>
              <div><div className="text-xs text-neutral-500">Solde Actif − Passif</div><span className={balance < 0 ? 'font-medium text-red-600' : ''}>{formatThousands(balance)}</span></div>
              <div className="col-span-2"><div className="text-xs text-neutral-500">Détenteur</div>{memberLabel(source.detentaire)}</div>
            </div>
            <Button color="default" className="w-full" onClick={() => onTransfer(source)}>Virer le droit</Button>
          </Card>
        );
      })}
    </div>
  );
}

const VirementDroit = () => {
  usePageTitle('Virement de droit');
  const { user } = useAuth();
  const { isDesktop } = useScreenType();
  const [sources, setSources] = useState([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedSource, setSelectedSource] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [recipientInput, setRecipientInput] = useState('');
  const [recipientMode, setRecipientMode] = useState('id');
  const [recipient, setRecipient] = useState(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientNotFound, setRecipientNotFound] = useState(false);
  const [lookingUpRecipient, setLookingUpRecipient] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const lookupKey = useRef('');

  const fetchSources = async () => {
    try {
      setLoadingSources(true);
      const response = await getVirementDroitSources({ page, limit, search: search.trim() }, getAccessToken());
      const { rows, meta } = getRows(response);
      setSources(rows);
      const count = Number(meta?.total ?? meta?.pagination?.total ?? response?.total ?? rows.length);
      setTotal(Number.isFinite(count) ? count : rows.length);
    } catch (error) {
      console.error('Erreur lors du chargement des sources de virement:', error);
      setSources([]);
      setTotal(0);
      toast.error(error?.response?.data?.message || 'Impossible de charger les sources de virement');
    } finally {
      setLoadingSources(false);
    }
  };

  useEffect(() => { fetchSources(); }, [page, limit, search]);

  const clearRecipient = () => {
    setRecipient(null);
    setRecipientName('');
    setRecipientNotFound(false);
    setRecipientInput('');
    setLookingUpRecipient(false);
    lookupKey.current = '';
  };

  const openTransfer = (source) => {
    setSelectedSource(source);
    setQuantity('');
    clearRecipient();
    setDialogOpen(true);
  };

  const resolveRecipient = async (value, mode) => {
    const searchValue = String(value || '').trim();
    const key = mode === 'email' ? searchValue.toLowerCase() : searchValue.toUpperCase();
    if (!key) return;
    lookupKey.current = key;
    setLookingUpRecipient(true);
    setRecipient(null);
    setRecipientName('');
    setRecipientNotFound(false);
    try {
      let found;
      if (mode === 'email') {
        found = await getUserByEmail(key);
      } else {
        const response = await getUsers({ search: key, limit: 10 });
        const members = Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : Array.isArray(response?.data?.data) ? response.data.data : [];
        found = members.find((member) => String(member?.userId || '').toUpperCase() === key) || null;
      }
      if (lookupKey.current !== key) return;
      const foundId = getId(found);
      if (!found || !foundId) {
        setRecipientNotFound(true);
        return;
      }
      setRecipient(found);
      setRecipientName([found.userName, found.userFirstname].filter(Boolean).join(' ') || memberLabel(found));
    } catch {
      if (lookupKey.current === key) setRecipientNotFound(true);
    } finally {
      if (lookupKey.current === key) setLookingUpRecipient(false);
    }
  };

  const handleRecipientModeChange = (mode) => {
    setRecipientMode(mode);
    clearRecipient();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!selectedSource || !recipient) {
      toast.error('Validez le bénéficiaire avant de continuer');
      return;
    }
    const amount = Number(quantity);
    const maxAmount = Number(selectedSource.quantiteMaxVirable);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(maxAmount) || amount > maxAmount) {
      toast.error('La quantité doit être positive et ne pas dépasser la quantité détenue');
      return;
    }

    const productId = getId(selectedSource.productId);
    const siteId = getId(selectedSource.siteId);
    const detentaireId = getId(selectedSource.detentaireId || selectedSource.detentaire);
    if (!productId || !siteId || !detentaireId) {
      toast.error('Les informations du produit, du dépôt ou du détenteur sont incomplètes');
      return;
    }

    try {
      setSubmitting(true);
      await virementDroit({
        beneficiaryId: getId(recipient),
        detentaireId,
        siteId,
        productId,
        quantite: amount,
      }, getAccessToken());
      toast.success('Virement de droit envoyé et en attente de validation.');
      setDialogOpen(false);
      setSelectedSource(null);
      clearRecipient();
      setQuantity('');
      await fetchSources();
    } catch (error) {
      console.error('Erreur lors du virement de droit:', error);
      toast.error(getTransactionErrorMessage(error, 'Erreur lors du virement de droit'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedProduct = selectedSource?.productId || {};
  const maxQuantity = Number(selectedSource?.quantiteMaxVirable);

  return (
    <div className="mx-auto px-4 md:px-6">
      {user && user.userValidated === false ? <UserNotValidatedBanner /> : (
        <>
          <div className="mb-4">
            <h1 className="mb-2 text-2xl text-neutral-900">Virement de droit</h1>
            <p className="text-sm text-neutral-600">Transférez le droit sur tout actif que vous détenez.</p>
          </div>

          <Card className="border-neutral-200 bg-white">
            <div className="space-y-4 p-4">
              <Input
                placeholder="Rechercher par produit ou dépôt…"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                className="border-neutral-300"
              />
              <SourcesTable sources={sources} loading={loadingSources} isDesktop={isDesktop} onTransfer={openTransfer} />
              <PaginationControls
                page={page}
                total={total}
                limit={limit}
                loading={loadingSources}
                onPageChange={setPage}
                onLimitChange={(nextLimit) => { setLimit(nextLimit); setPage(1); }}
                showLimitSelector
                className="pt-2"
              />
            </div>
          </Card>

          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setSelectedSource(null);
              setQuantity('');
              clearRecipient();
            }
          }}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Virement de droit</DialogTitle>
                <DialogDescription>Le backend validera les droits et la disponibilité de la source.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="rounded-md bg-neutral-50 p-3 text-sm">
                  <div className="font-medium">{selectedProduct.productName || '-'}</div>
                  <div className="text-neutral-600">{selectedSource?.siteId?.siteName || '-'} · Détenu : {formatThousands(selectedSource?.quantiteDetenue)}</div>
                  <div className={`text-xs ${Number(selectedSource?.soldeActifPassif) < 0 ? 'text-red-600' : 'text-neutral-500'}`}>
                    Solde Actif − Passif : {formatThousands(selectedSource?.soldeActifPassif)}
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-neutral-700">Bénéficiaire <span className="text-red-500">*</span></label>
                  <MemberIdLookupInput
                    value={recipientInput}
                    searchMode={recipientMode}
                    onSearchModeChange={handleRecipientModeChange}
                    emailLookupLoading={lookingUpRecipient}
                    onSearch={resolveRecipient}
                    onChange={(event) => {
                      const value = recipientMode === 'id' ? event.target.value.toUpperCase() : event.target.value;
                      setRecipientInput(value);
                      lookupKey.current = '';
                      setLookingUpRecipient(false);
                      setRecipient(null);
                      setRecipientName('');
                      setRecipientNotFound(false);
                    }}
                    placeholder="ID membre (8 caractères) ou e-mail"
                    className={recipientNotFound ? 'border-red-400' : ''}
                  />
                  {lookingUpRecipient ? <p className="text-xs text-neutral-500">Validation du membre…</p> : recipient ? (
                    <p className="text-xs text-emerald-600">Membre valide : {recipientName}</p>
                  ) : recipientNotFound ? (
                    <p className="text-xs text-red-600">Aucun membre trouvé avec cet ID ou cette adresse e-mail.</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <label htmlFor="virement-quantity" className="block text-sm font-medium text-neutral-700">Quantité à transférer <span className="text-red-500">*</span></label>
                  <Input
                    id="virement-quantity"
                    type="number"
                    min="0"
                    max={Number.isFinite(maxQuantity) ? maxQuantity : undefined}
                    step={getQuantityStepString(selectedProduct)}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="border-neutral-300"
                    required
                  />
                  <p className="text-xs text-neutral-500">Maximum disponible : {formatThousands(maxQuantity)}</p>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
                  <Button type="submit" color="default" disabled={submitting || lookingUpRecipient || !recipient}>
                    {submitting && <Loader size="sm" className="border-white border-t-transparent" />}
                    {submitting ? 'Envoi…' : 'Effectuer le virement'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
};

export default VirementDroit;
