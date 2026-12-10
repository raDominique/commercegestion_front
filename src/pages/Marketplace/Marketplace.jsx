import { useEffect, useMemo, useState } from 'react';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { Card } from '../../components/ui/card.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Input } from '../../components/ui/input.jsx';
import { Label } from '../../components/ui/label.jsx';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '../../components/ui/select.jsx';
import { Loader } from '../../components/ui/loader.jsx';
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '../../components/ui/table.jsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../components/ui/dialog.jsx';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { getExchangeOffers, buyExchangeOffer } from '../../services/exchange.service';
import { getMyDepositsAtOthers } from '../../services/transaction.service';
import { getAccessToken } from '../../services/token.service';
import { getFullMediaUrl } from '../../services/media.service';
import { formatThousands } from '../../utils/formatNumber.js';
import { getProductDecimals, getQuantityStepString } from '../../utils/productPrecision.js';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';

const getId = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return String(value._id || value.id || '');
};

const getOffers = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

const getProduct = (offer, side) => offer?.[`product${side}Id`] || offer?.[`product${side}`] || {};
const getProductLabel = (product) => typeof product === 'string' ? product : product?.productName || product?.name || product?.codeCPC || '-';
const getHolder = (offer) => offer?.detentaireAId || offer?.detenteurA || offer?.detentaireA || offer?.vendeurId || offer?.vendeur || null;
const getHolderLabel = (holder) => typeof holder === 'string' ? holder : holder?.userNickName || holder?.userEmail || holder?.email || holder?.userName || holder?.name || '-';
const getSiteLabel = (site) => typeof site === 'string' ? site : site?.siteName || site?.name || '-';
const asList = (response) => Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : Array.isArray(response?.data?.data) ? response.data.data : [];

const Marketplace = () => {
  const { user } = useAuth();
  usePageTitle('Marketplace');
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [selectedOffer, setSelectedOffer] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [buyerPaymentOptions, setBuyerPaymentOptions] = useState([]);
  const [selectedPayment, setSelectedPayment] = useState('automatic');
  const [buying, setBuying] = useState(false);

  const loadOffers = async (pageOverride = page, limitOverride = limit) => {
    try {
      setLoading(true);
      const response = await getExchangeOffers({ page: pageOverride, limit: limitOverride, sort: 'recent' }, getAccessToken());
      const rows = getOffers(response);
      setOffers(rows);
      const count = Number(response?.total ?? response?.pagination?.total ?? response?.data?.total ?? rows.length);
      setTotal(Number.isFinite(count) ? count : rows.length);
    } catch (error) {
      console.error('Erreur lors du chargement des offres publiques:', error);
      setOffers([]);
      setTotal(0);
      toast.error(error?.response?.data?.message || 'Impossible de charger les offres publiques');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadOffers(); }, [page, limit]);

  const visibleOffers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr');
    if (!query) return offers;
    return offers.filter((offer) => [
      getProductLabel(getProduct(offer, 'A')),
      getProductLabel(getProduct(offer, 'B')),
      getHolderLabel(getHolder(offer)),
      offer?.depotAId?.siteName,
    ].some((value) => String(value || '').toLocaleLowerCase('fr').includes(query)));
  }, [offers, search]);

  const openBuyDialog = async (offer) => {
    setSelectedOffer(offer);
    setQuantity('');
    setSelectedPayment('automatic');
    setBuyerPaymentOptions([]);
    setDialogOpen(true);
    try {
      const productBId = getId(getProduct(offer, 'B'));
      const response = await getMyDepositsAtOthers({ page: 1, limit: 100, productId: productBId }, getAccessToken());
      const deposits = asList(response?.data || response);
      const exactLocations = Array.isArray(offer.acceptedPaymentLocations) ? offer.acceptedPaymentLocations : [];
      const acceptedHolderIds = (offer.acceptedDetenteurBIds || offer.acceptedDetenteursB || offer.acceptedDetenteurs || []).map(getId);
      const options = deposits.filter((deposit) => {
        const holderId = getId(deposit.detentaireId || deposit.detentaire || deposit.detenteurId);
        const siteId = getId(deposit.siteDestinationId || deposit.siteId || deposit.depotId);
        const available = Number(deposit.quantiteDisponible ?? deposit.quantiteMaxTransferable ?? deposit.quantiteDetenue ?? deposit.quantite ?? 0);
        if (available <= 0 || (deposit.status && deposit.status !== 'APPROVED')) return false;
        if (exactLocations.length || acceptedHolderIds.length) {
          return exactLocations.some((location) => getId(location.detenteurId) === holderId && getId(location.siteId) === siteId)
            || acceptedHolderIds.includes(holderId);
        }
        return holderId === getId(getHolder(offer));
      }).map((deposit) => {
        const holder = deposit.detentaireId || deposit.detentaire || deposit.detenteurId;
        const site = deposit.siteDestinationId || deposit.siteId || deposit.depotId;
        return {
          detenteurId: getId(holder),
          siteId: getId(site),
          label: `${getHolderLabel(holder)} — ${getSiteLabel(site)}`,
        };
      });
      setBuyerPaymentOptions(options.filter((option, index) => options.findIndex((other) => other.detenteurId === option.detenteurId && other.siteId === option.siteId) === index));
    } catch {
      setBuyerPaymentOptions([]);
    }
  };

  const productA = selectedOffer ? getProduct(selectedOffer, 'A') : null;
  const productB = selectedOffer ? getProduct(selectedOffer, 'B') : null;
  const expectedB = selectedOffer && quantity
    ? Math.round(Number(quantity) * Number(selectedOffer.tauxEchange || 0) * (10 ** getProductDecimals(productB))) / (10 ** getProductDecimals(productB))
    : null;

  const handleBuy = async () => {
    const amount = Number(quantity);
    if (!selectedOffer || !Number.isFinite(amount) || amount <= 0 || amount > Number(selectedOffer.quantiteA)) {
      toast.error('Saisissez une quantité positive qui ne dépasse pas l’offre.');
      return;
    }
    const token = getAccessToken();
    if (!token) {
      toast.error('Authentification requise');
      return;
    }
    const location = buyerPaymentOptions.find((option) => `${option.detentaireId}|${option.siteId}` === selectedPayment);
    try {
      setBuying(true);
      const response = await buyExchangeOffer(getId(selectedOffer), {
        quantiteA: amount,
        ...(location ? { detentaireBId: location.detentaireId, depotBId: location.siteId } : {}),
      }, token);
      toast.success(response?.message || 'Échange effectué.');
      setDialogOpen(false);
      setSelectedOffer(null);
      await loadOffers();
    } catch (error) {
      console.error('Erreur lors de l’achat d’une offre publique:', error);
      toast.error(getTransactionErrorMessage(error, 'Impossible d’acheter cette offre'));
    } finally {
      setBuying(false);
    }
  };

  if (user && user.userValidated === false) return <div className="mx-auto px-4 md:px-6"><UserNotValidatedBanner /></div>;

  return (
    <div className="mx-auto px-4 md:px-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mb-2 text-2xl text-neutral-900">Marketplace</h1>
          <p className="text-sm text-neutral-600">Offres publiques d’échange entre membres.</p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => loadOffers()}>Actualiser</Button>
      </div>

      <Input
        placeholder="Rechercher un produit ou un détenteur dans cette page"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="max-w-lg bg-white"
      />

      {loading ? <div className="flex justify-center py-12"><Loader message="Chargement des offres…" /></div> : visibleOffers.length === 0 ? (
        <Card className="p-10 text-center text-neutral-500">Aucune offre publique trouvée.</Card>
      ) : (
        <>
          <div className="hidden xl:block overflow-x-auto rounded-md border border-neutral-200 bg-white">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Produit proposé</TableHead>
                <TableHead>Quantité</TableHead>
                <TableHead>Contrepartie</TableHead>
                <TableHead>Taux d’échange</TableHead>
                <TableHead>Détenteur</TableHead>
                <TableHead>Dépôt</TableHead>
                <TableHead>Accepté par</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow></TableHeader>
              <TableBody>{visibleOffers.map((offer) => {
                const holder = getHolder(offer);
                const isMine = getId(offer.vendeurId || offer.vendeur || offer.createdBy) === getId(user);
                const accepted = offer.acceptedDetenteurBIds || offer.acceptedDetenteursB || offer.acceptedDetenteurs || [];
                return <TableRow key={getId(offer)}>
                  <TableCell className="font-medium">{getProductLabel(getProduct(offer, 'A'))}</TableCell>
                  <TableCell>{formatThousands(offer.quantiteA)}</TableCell>
                  <TableCell>{getProductLabel(getProduct(offer, 'B'))}</TableCell>
                  <TableCell>{formatThousands(offer.tauxEchange)}</TableCell>
                  <TableCell>{getHolderLabel(holder)}</TableCell>
                  <TableCell>{getSiteLabel(offer.depotAId)}</TableCell>
                  <TableCell>{offer.acceptedPaymentLocations?.length ? `${offer.acceptedPaymentLocations.length} site(s)` : accepted.length ? `${accepted.length} détenteur(s)` : 'Selon disponibilité'}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {isMine && <Badge variant="secondary" className="mr-2">Votre offre</Badge>}
                    <Button size="sm" color="default" onClick={() => openBuyDialog(offer)}>Acheter l’offre</Button>
                  </TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:hidden">
            {visibleOffers.map((offer) => {
              const productA = getProduct(offer, 'A');
              const holder = getHolder(offer);
              const isMine = getId(offer.vendeurId || offer.vendeur || offer.createdBy) === getId(user);
              return <Card key={getId(offer)} className="overflow-hidden border-neutral-200 bg-white">
                {productA?.productImage && <img src={getFullMediaUrl(productA.productImage)} alt={getProductLabel(productA)} className="h-40 w-full object-cover" />}
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-900">{getProductLabel(productA)}</div>
                      <div className="text-xs text-neutral-500">contre {getProductLabel(getProduct(offer, 'B'))}</div>
                    </div>
                    {isMine && <Badge variant="secondary">Votre offre</Badge>}
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div><div className="text-xs text-neutral-500">Disponible</div>{formatThousands(offer.quantiteA)}</div>
                    <div><div className="text-xs text-neutral-500">Taux</div>{formatThousands(offer.tauxEchange)}</div>
                    <div><div className="text-xs text-neutral-500">Détenteur</div>{getHolderLabel(holder)}</div>
                    <div><div className="text-xs text-neutral-500">Dépôt</div>{getSiteLabel(offer.depotAId)}</div>
                  </div>
                  <Button color="default" className="w-full" onClick={() => openBuyDialog(offer)}>Acheter l’offre</Button>
                </div>
              </Card>;
            })}
          </div>
        </>
      )}

      <PaginationControls
        page={page}
        total={total}
        limit={limit}
        loading={loading}
        onPageChange={setPage}
        onLimitChange={(nextLimit) => { setLimit(nextLimit); setPage(1); }}
        showLimitSelector
      />

      <Dialog open={dialogOpen} onOpenChange={(open) => {
        setDialogOpen(open);
        if (!open) {
          setSelectedOffer(null);
          setQuantity('');
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Acheter une offre publique</DialogTitle>
            <DialogDescription>La contrepartie et la disponibilité du produit seront vérifiées par le backend.</DialogDescription>
          </DialogHeader>
          {selectedOffer && <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-md bg-neutral-50 p-3 text-sm">
              <div><div className="text-xs text-neutral-500">Vous recevez</div>{getProductLabel(productA)}</div>
              <div><div className="text-xs text-neutral-500">Contrepartie</div>{getProductLabel(productB)}</div>
              <div><div className="text-xs text-neutral-500">Offre disponible</div>{formatThousands(selectedOffer.quantiteA)}</div>
              <div><div className="text-xs text-neutral-500">Taux</div>{formatThousands(selectedOffer.tauxEchange)}</div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="marketplace-quantity" required>Quantité à acheter</Label>
              <Input id="marketplace-quantity" type="number" min="0" max={selectedOffer.quantiteA} step={getQuantityStepString(productA)} value={quantity} onChange={(event) => setQuantity(event.target.value)} className="bg-white" />
            </div>
            {buyerPaymentOptions.length > 0 ? <div className="grid gap-2">
              <Label htmlFor="marketplace-payment">Lieu accepté pour la contrepartie</Label>
              <Select value={selectedPayment} onValueChange={setSelectedPayment}>
                <SelectTrigger id="marketplace-payment" className="bg-white"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="automatic">Choisir automatiquement</SelectItem>
                  {buyerPaymentOptions.map((option) => <SelectItem key={`${option.detenteurId}|${option.siteId}`} value={`${option.detenteurId}|${option.siteId}`}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div> : <p className="text-xs text-neutral-500">Le lieu de paiement sera choisi automatiquement parmi les lieux acceptés.</p>}
            {expectedB != null && <p className="text-sm text-neutral-600">Contrepartie estimée : <b>{formatThousands(expectedB)}</b> {getProductLabel(productB)}</p>}
          </div>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
            <Button type="button" color="default" disabled={buying} onClick={handleBuy}>
              {buying && <Loader size="sm" className="border-white border-t-transparent" />}
              {buying ? 'Traitement…' : 'Valider l’échange'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Marketplace;
