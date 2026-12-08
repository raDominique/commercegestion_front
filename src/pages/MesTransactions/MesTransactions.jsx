import { useState, useEffect } from 'react';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import { getProfile } from '../../services/auth.service';
import { getUserTransactions, getTransactionById, cancelTransaction } from '../../services/transaction.service';
import { getAccessToken } from '../../services/token.service';
import { getMyVirements } from '../../services/ledger.service';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '../../components/ui/select';
import { Card } from '../../components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { toast } from 'sonner';
import useScreenType from '../../utils/useScreenType';
import useDateFormat from '../../utils/useDateFormat.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { formatThousands } from '../../utils/formatNumber.js';
import { Badge } from '../../components/ui/badge';
import { getTransactionTypeBadgeProps, getTransactionStatusBadgeProps } from '../../constants/transaction.enums';

// IMPORTATION DES ICÔNES MATERIAL
import SettingsIcon from '@mui/icons-material/Settings';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import ScheduleIcon from '@mui/icons-material/Schedule';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SyncIcon from '@mui/icons-material/Sync';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import VisibilityIcon from '@mui/icons-material/Visibility';
import InfoIcon from '@mui/icons-material/Info';
import { Loader } from '../../components/ui/loader';

// --- BADGES : couleurs/labels depuis constants/transaction.enums (uniformes plateforme) ---
// Seules les icônes restent locales (décoration, sans valeur sémantique couleur).
const getTypeIcon = (type) => {
  const key = String(type || '').toUpperCase();
  if (key.includes('DEPOT') || key.includes('DÉPÔT')) return ArrowDownwardIcon;
  if (key.includes('RETRAIT')) return ArrowUpwardIcon;
  if (key.includes('INIT')) return SettingsIcon;
  return SwapHorizIcon;
};

const getStatusIcon = (status) => {
  const key = String(status || '').toUpperCase();
  if (key.includes('PENDING') || key.includes('ATTENTE') || key.includes('AWAIT')) return ScheduleIcon;
  if (key.includes('APPROV') || key.includes('APPROUV')) return CheckCircleIcon;
  if (key.includes('REJECT') || key.includes('REJET')) return CancelIcon;
  if (key.includes('CANCEL')) return CancelIcon;
  return HelpOutlineIcon;
};

const getTypeBadgeProps = (type) => {
  const badge = getTransactionTypeBadgeProps(type);
  return { ...badge, Icon: getTypeIcon(type) };
};

const getStatusBadgeProps = (status) => {
  const badge = getTransactionStatusBadgeProps(status);
  return { ...badge, Icon: getStatusIcon(status) };
};

// --- COMPOSANT PRINCIPAL ---

const MesTransactions = () => {
  const { user } = useAuth();
  usePageTitle('Mes transactions');

  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [selectedTransactionDetails, setSelectedTransactionDetails] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [cancelMotif, setCancelMotif] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [resolvedUserId, setResolvedUserId] = useState('');
  const currentUserId = String(user?._id || user?.id || user?.sub || user?.userId || resolvedUserId || '');

  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [total, setTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [order, setOrder] = useState('desc');
  const [productIdFilter, setProductIdFilter] = useState('');

  const { isDesktop } = useScreenType();
  const dateFormat = useDateFormat();

  useEffect(() => {
    const fetchTransactions = async () => {
      setLoading(true);
      try {
        const token = getAccessToken() || localStorage.getItem('token');

        const params = {
          limit,
          page,
          sortBy: 'createdAt',
          order,
          type: typeFilter !== 'all' ? typeFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          productId: productIdFilter || undefined,
        };

        let userId = user?._id;
        if (!userId) {
          try {
            const profile = await getProfile();
            userId = profile?._id || profile?.id;
          } catch (e) {
            throw new Error("Impossible de récupérer l'identifiant utilisateur");
          }
        }
        setResolvedUserId(String(userId || ''));

        const res = await getUserTransactions(userId, params, token);

        const items = Array.isArray(res?.data?.data) ? res.data.data : (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []));
        const totalCount = Number(res?.data?.total ?? res?.total ?? res?.data?.pagination?.total ?? items.length);

        setTransactions(Array.isArray(items) ? items : []);
        setTotal(Number.isFinite(totalCount) ? totalCount : 0);
      } catch (err) {
        console.error('getUserTransactions error', err);
        toast.error('Erreur lors du chargement des transactions');
      } finally {
        setLoading(false);
      }
    };

    fetchTransactions();
  }, [page, limit, typeFilter, statusFilter, order, productIdFilter, reloadKey, user]);

  const handleCancelTransaction = async () => {
    const transaction = selectedTransactionDetails;
    const id = transaction?._id || transaction?.id;
    if (!id) return;
    setCancelLoading(true);
    try {
      const token = getAccessToken() || localStorage.getItem('token');
      await cancelTransaction(id, cancelMotif.trim(), token);
      toast.success('Transaction annulée');
      setDetailOpen(false);
      setSelectedTransactionDetails(null);
      setCancelMotif('');
      setReloadKey((value) => value + 1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible d’annuler cette transaction');
    } finally {
      setCancelLoading(false);
    }
  };

  // Fonction de gestion de l'action "Voir détails"
  const handleViewDetails = async (transactionId) => {
    setActionLoadingId(transactionId);
    try {
      const token = getAccessToken() || localStorage.getItem('token');
      const res = await getTransactionById(transactionId, token);
      const raw = res?.data?.data || res?.data || res;
      const details = Array.isArray(raw) ? raw[0] : raw;
      setSelectedTransactionDetails(details || null);
      setDetailOpen(true);
    } catch (err) {
      console.error('getTransactionById error', err);
      toast.error('Erreur lors de la récupération des détails');
    } finally {
      setActionLoadingId(null);
    }
  };

  // --- Virements tab data ---
  const [virementActifs, setVirementActifs] = useState([]);
  const [virementPassifs, setVirementPassifs] = useState([]);
  const [loadingVirements, setLoadingVirements] = useState(false);

  const fetchVirements = async () => {
    setLoadingVirements(true);
    try {
      const res = await getMyVirements();
      const data = res?.data?.data || res?.data || res;
      setVirementActifs(Array.isArray(data?.actifs) ? data.actifs : []);
      setVirementPassifs(Array.isArray(data?.passifs) ? data.passifs : []);
    } catch (err) {
      console.error('fetchVirements error', err);
      setVirementActifs([]);
      setVirementPassifs([]);
    } finally {
      setLoadingVirements(false);
    }
  };

  useEffect(() => { fetchVirements(); }, []);

  const renderPerson = (p) => {
    if (!p) return '-';
    if (typeof p === 'string') return p;
    return p.userNickName || p.userName || p.name || '-';
  };

  if (user && user.userValidated === false) {
    return (
      <div className="px-4 md:px-6 mx-auto">
        <UserNotValidatedBanner />
      </div>
    );
  }

  return (
    <div className="px-4 md:px-6 mx-auto">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl text-neutral-900 mb-2">Mes Transactions</h1>
          <p className="text-sm text-neutral-600">Historique de toutes vos transactions</p>
        </div>
      </div>

      <Tabs defaultValue="transactions">
        <TabsList>
          <TabsTrigger value="transactions" className="min-w-0 flex-1 px-2 sm:flex-none sm:px-4">
            <span className="block truncate" title="Transactions">Transactions</span>
          </TabsTrigger>
          <TabsTrigger value="actifs" className="min-w-0 flex-1 px-2 sm:flex-none sm:px-4">
            <span className="block truncate" title="Mouvements des Actifs">Mouvements des Actifs</span>
          </TabsTrigger>
          <TabsTrigger value="passifs" className="min-w-0 flex-1 px-2 sm:flex-none sm:px-4">
            <span className="block truncate" title="Mouvements des Passifs">Mouvements des Passifs</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions">
          <p className="text-sm text-neutral-600 mb-4">
            Liste de vos transactions passées et en cours
          </p>

          <div className="flex flex-wrap items-center gap-4 mb-4">
            <div className="w-full sm:w-48">
              <Select value={typeFilter} onValueChange={value => { setPage(1); setTypeFilter(value); }}>
                <SelectTrigger className="w-full border-neutral-300 bg-white min-w-0">
                  <SelectValue placeholder="Filtrer par Type" />
                </SelectTrigger>
                <SelectContent className="z-50">
                  <SelectItem value="all">Tous types</SelectItem>
                  <SelectItem value="DEPOT">Dépôt</SelectItem>
                  <SelectItem value="RETRAIT">Retrait</SelectItem>
                  <SelectItem value="INITIALIZATION">Initialisation</SelectItem>
                  <SelectItem value="VENTE">Vente</SelectItem>
                  <SelectItem value="ECHANGE">Échange</SelectItem>
                  <SelectItem value="VIREMENT_DROIT">Virement de droit</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-48">
              <Select value={statusFilter} onValueChange={value => { setPage(1); setStatusFilter(value); }}>
                <SelectTrigger className="w-full border-neutral-300 bg-white min-w-0">
                  <SelectValue placeholder="Filtrer par Statut" />
                </SelectTrigger>
                <SelectContent className="z-50">
                  <SelectItem value="all">Tous statuts</SelectItem>
                  <SelectItem value="PENDING">En attente</SelectItem>
                  <SelectItem value="APPROVED">Approuvé</SelectItem>
                  <SelectItem value="REJECTED">Rejeté</SelectItem>
                  <SelectItem value="CANCELLED">Annulée</SelectItem>
                  <SelectItem value="AWAITING_CONFIRMATION">À confirmer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-44 sm:ml-auto">
              <Select value={order} onValueChange={value => { setPage(1); setOrder(value); }}>
                <SelectTrigger className="w-full border-neutral-300 bg-white min-w-0">
                  <SelectValue placeholder="Ordre d'affichage" />
                </SelectTrigger>
                <SelectContent className="z-50">
                  <SelectItem value="desc">Plus récentes d'abord</SelectItem>
                  <SelectItem value="asc">Plus anciennes d'abord</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="flex justify-center py-8"><Loader message="Chargement des données..." /></div>
          ) : (
            <>
              <Card className="border-neutral-200 bg-white shadow-sm overflow-hidden">
                <TransactionsTableOrList
                  loading={loading}
                  transactions={transactions}
                  isDesktop={isDesktop}
                  dateFormat={dateFormat}
                  onViewDetails={handleViewDetails}
                  actionLoadingId={actionLoadingId}
                />
              </Card>
              {/* Modal détail transaction */}
              <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Détails de la transaction</DialogTitle>
                    <DialogDescription>Informations complètes de la transaction sélectionnée</DialogDescription>
                  </DialogHeader>
                  {selectedTransactionDetails ? (
                    <div className="space-y-4 text-sm wrap-break-word">
                      <div><b>N° transaction :</b> {selectedTransactionDetails.transactionNumber || selectedTransactionDetails._id}</div>
                      <div><b>Type :</b> {selectedTransactionDetails.type || '-'}</div>
                      <div><b>Statut :</b> {selectedTransactionDetails.status || '-'}</div>
                      <div><b>Produit :</b> {selectedTransactionDetails.productId?.productName || selectedTransactionDetails.productName || '-'}</div>
                      <div><b>Code produit :</b> {selectedTransactionDetails.productId?.codeCPC || '-'}</div>
                      <div><b>Quantité :</b> {selectedTransactionDetails.quantite ?? '-'}</div>
                      <div><b>Prix unitaire :</b> {selectedTransactionDetails.prixUnitaire ?? '-'}</div>
                      <div><b>Initiateur :</b> {selectedTransactionDetails.initiatorId?.userNickName || selectedTransactionDetails.initiatorId?.userName || '-'}</div>
                      <div><b>Destinataire :</b> {selectedTransactionDetails.recipientId?.userNickName || selectedTransactionDetails.recipientId?.userName || '-'}</div>
                      <div><b>Site origine :</b> {selectedTransactionDetails.siteOrigineId?.siteName || '-'}</div>
                      <div><b>Date création :</b> {selectedTransactionDetails.createdAt ? dateFormat(selectedTransactionDetails.createdAt) : '-'}</div>
                      <div><b>Date approbation :</b> {selectedTransactionDetails.approvedAt ? dateFormat(selectedTransactionDetails.approvedAt) : '-'}</div>
                      <div><b>Observations :</b> {selectedTransactionDetails.observations || '-'}</div>
                      {selectedTransactionDetails.motifAnnulation && <div><b>Motif d’annulation :</b> {selectedTransactionDetails.motifAnnulation}</div>}
                      {selectedTransactionDetails.status === 'PENDING' && String(selectedTransactionDetails.initiatorId?._id || selectedTransactionDetails.initiatorId?.id || selectedTransactionDetails.initiatorId || '') === currentUserId && (
                        <div className="grid gap-2 border-t pt-4">
                          <Label htmlFor="cancelMotif">Motif d’annulation (facultatif)</Label>
                          <Input id="cancelMotif" maxLength={500} value={cancelMotif} onChange={(event) => setCancelMotif(event.target.value)} placeholder="Précisez la raison si nécessaire" />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex justify-center py-8"><Loader message="Chargement..." /></div>
                  )}
                  <div className="flex justify-end gap-2 pt-4">
                    {selectedTransactionDetails?.status === 'PENDING' && String(selectedTransactionDetails.initiatorId?._id || selectedTransactionDetails.initiatorId?.id || selectedTransactionDetails.initiatorId || '') === currentUserId && (
                      <Button variant="destructive" disabled={cancelLoading} onClick={handleCancelTransaction}>{cancelLoading ? 'Annulation…' : 'Annuler la transaction'}</Button>
                    )}
                    <DialogClose asChild>
                      <Button variant="outline" status="inactive">Fermer</Button>
                    </DialogClose>
                  </div>
                </DialogContent>
              </Dialog>
              <PaginationControls page={page} total={total} limit={limit} loading={loading} onPageChange={setPage} className="mt-4" />
            </>
          )}
        </TabsContent>

        <TabsContent value="actifs">
          <p className="text-sm text-neutral-600 mb-4">
            Mouvements des actifs — droits de propriété
          </p>
          <Card className="border-neutral-200 bg-white shadow-sm overflow-hidden">
            <MouvementsActifsTable
              loading={loadingVirements}
              actifs={virementActifs}
              dateFormat={dateFormat}
              renderPerson={renderPerson}
            />
          </Card>
        </TabsContent>

        <TabsContent value="passifs">
          <p className="text-sm text-neutral-600 mb-4">
            Mouvements des passifs — dettes et obligations
          </p>
          <Card className="border-neutral-200 bg-white shadow-sm overflow-hidden">
            <MouvementsPassifsTable
              loading={loadingVirements}
              passifs={virementPassifs}
              dateFormat={dateFormat}
              renderPerson={renderPerson}
            />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default MesTransactions;

// --- TABLEAU ET VUE MOBILE INTELLIGENTE ---

function TransactionsTableOrList({ loading, transactions, isDesktop, dateFormat, onViewDetails, actionLoadingId }) {
  if (loading) return <div className="flex justify-center py-8"><Loader /></div>;
  if (!transactions || transactions.length === 0) {
    return (
      <div className="p-6 sm:p-12 text-center text-neutral-400 flex flex-col items-center justify-center gap-2">
        <ReceiptLongIcon className="text-neutral-300" sx={{ fontSize: 40 }} />
        Aucune transaction trouvée
      </div>
    );
  }

  const safeFormat = (val) => {
    if (val === '-' || val === null || val === undefined) return '-';
    return typeof formatThousands === 'function' ? formatThousands(val) : val;
  };

  if (isDesktop) {
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-neutral-50/70">
            <TableRow>
              <TableHead className="text-xs font-semibold text-neutral-600">N° Transaction</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Produit</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Type de transaction</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600 text-right">Quantité</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Statut</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Lieu d'origine</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600">Date</TableHead>
              <TableHead className="text-xs font-semibold text-neutral-600 text-center w-24">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((item, idx) => {
              const transId = item._id || item.transactionId;
              const transNumber = item.transactionNumber || item._id || '-';
              const produit = item.productId?.productName || item.productName || '-';
              const quantity = item.quantite ?? item.quantity ?? '-';
              const type = item.type || item.movementType || '-';
              const status = item.status || '-';
              const lieu = item.siteOrigineId?.siteName || item.siteName || '-';
              const date = item.createdAt || item.approvedAt || item.dateTime;

              const typeBadge = getTypeBadgeProps(type);
              const statusBadge = getStatusBadgeProps(status);
              const isItemLoading = actionLoadingId === transId;

              return (
                <TableRow key={transId || idx} className="hover:bg-neutral-50/50">
                  <TableCell className="text-sm font-mono text-neutral-700 truncate max-w-35" title={transNumber}>
                    {transNumber}
                  </TableCell>
                  <TableCell className="text-sm font-medium text-neutral-900 truncate max-w-xs">{produit}</TableCell>
                  <TableCell className="text-sm">
                    <Badge variant="outline" className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 ${typeBadge.className}`}>
                      <typeBadge.Icon sx={{ fontSize: 14 }} />
                      {typeBadge.label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm font-medium text-neutral-900 text-right">{safeFormat(quantity)} unité(s)</TableCell>
                  <TableCell className="text-sm">
                    <Badge variant="outline" className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 ${statusBadge.className}`}>
                      <statusBadge.Icon sx={{ fontSize: 14 }} />
                      {statusBadge.label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-neutral-600 truncate max-w-xs">{lieu}</TableCell>
                  <TableCell className="text-sm text-neutral-500">{date ? dateFormat(date) : '-'}</TableCell>
                  <TableCell className="text-sm text-center">
                    <Button
                      variant="default"
                      size="sm"
                      className="h-7 px-2 text-xs font-medium flex items-center gap-1 mx-auto"
                      disabled={isItemLoading || !transId}
                      onClick={() => onViewDetails(transId)}
                    >
                      {isItemLoading ? (
                        <Loader size="sm" className="border-primary border-t-transparent shrink-0" />
                      ) : (
                        <InfoIcon className="w-4 h-4 text-violet-600" />
                      )}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  }

  // Version d'affichage pour Mobile (Cards)
  return (
    <div className="space-y-4 p-4 bg-neutral-50/50">
      {transactions.map((item, idx) => {
        const transId = item._id || item.transactionId;
        const transNumber = item.transactionNumber || item._id || '-';
        const produit = item.productId?.productName || item.productName || '-';
        const quantity = item.quantite ?? item.quantity ?? '-';
        const type = item.type || item.movementType || '-';
        const status = item.status || '-';
        const lieu = item.siteOrigineId?.siteName || item.siteName || '-';
        const date = item.createdAt || item.approvedAt || item.dateTime;

        const typeBadge = getTypeBadgeProps(type);
        const statusBadge = getStatusBadgeProps(status);
        const isItemLoading = actionLoadingId === transId;

        return (
          <Card key={transId || idx} className="p-4 border-neutral-200 bg-white shadow-sm">
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-900 text-base truncate">{produit}</div>
                  <div className="text-xs font-mono text-neutral-400 mt-0.5">N° {transNumber}</div>
                </div>
                <Badge variant="outline" className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 shrink-0 ${typeBadge.className}`}>
                  <typeBadge.Icon sx={{ fontSize: 12 }} />
                  {typeBadge.label}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-y-2 gap-x-4 border-t border-b border-neutral-100 py-2 text-sm">
                <div>
                  <span className="text-xs text-neutral-400 block">Quantité</span>
                  <span className="font-medium text-neutral-900">{safeFormat(quantity)} unité(s)</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Lieu d'origine</span>
                  <span className="text-neutral-700 truncate block max-w-35">{lieu}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="text-xs text-neutral-500 flex items-center gap-1">
                  <CalendarTodayIcon sx={{ fontSize: 12 }} className="text-neutral-400" />
                  {date ? dateFormat(date) : '-'}
                </div>

                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 ${statusBadge.className}`}>
                    <statusBadge.Icon sx={{ fontSize: 14 }} />
                    {statusBadge.label}
                  </Badge>

                  <Button
                    variant="default"
                    size="sm"
                    className="h-7 px-2 text-xs font-medium flex items-center gap-1"
                    disabled={isItemLoading || !transId}
                    onClick={() => onViewDetails(transId)}
                  >
                    {isItemLoading ? (
                      <Loader size="sm" className="border-primary border-t-transparent shrink-0" />
                    ) : (
                      <InfoIcon className="w-4 h-4 text-violet-600" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

const formatDateMultiline = (dateStr) => {
  if (!dateStr) return ['-', ''];
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return ['-', ''];
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return [`${day}/${month}/${year}`, `à ${hours}:${minutes}`];
};

function MouvementsActifsTable({ loading, actifs, renderPerson }) {
  const { isDesktop } = useScreenType();
  if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement..." /></div>;
  if (!actifs || actifs.length === 0) {
    return <div className="p-8 text-center text-neutral-400">Aucun mouvement d'actif trouvé</div>;
  }

  if (!isDesktop) {
    return (
      <div className="space-y-3 p-4 bg-neutral-50/50">
        {actifs.map((item, idx) => {
          const date = item.dateTime;
          return (
            <Card key={item.numeroTransaction || item._id || idx} className="p-4 border-neutral-200 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-900 text-base truncate">{item.product || '-'}</div>
                  <div className="text-xs font-mono text-neutral-400 mt-0.5">N° {item.numeroTransaction || '-'}</div>
                </div>
                <div className={`text-sm font-bold shrink-0 ${item.quantite >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {item.quantite ?? '-'}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-y-2 gap-x-4 border-t border-neutral-100 pt-3 text-sm [&>div]:min-w-0 [&>div]:overflow-hidden">
                <div>
                  <span className="text-xs text-neutral-400 block">Membre</span>
                  <span className="text-neutral-900 truncate block">{renderPerson(item.membre)}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Détenteur</span>
                  <span className="text-neutral-900 truncate block">{renderPerson(item.detenteur)}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Site</span>
                  <span className="text-neutral-700 truncate block">{item.site || '-'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Date</span>
                  <span className="text-neutral-700 block break-words text-xs">{date ? formatDateMultiline(date).join(' ') : '-'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Stock initial</span>
                  <span className="text-neutral-900">{item.stockInitial ?? '-'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Stock final</span>
                  <span className="text-neutral-900">{item.stockFinal ?? '-'}</span>
                </div>
              </div>
              <div className="mt-3 text-sm text-neutral-700 border-t border-neutral-100 pt-2">
                <span className="text-xs text-neutral-400">Intitulé :</span> <span className="text-neutral-800">{item.title || 'Virement de droit'}</span>
              </div>
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader className="bg-neutral-50/70">
          <TableRow>
            <TableHead className="text-xs font-semibold text-neutral-600">Membres</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Date et Heure</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">N° transaction</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Intitulé</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Produit / Article</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Détenteur</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Site</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600 text-right">Quantité</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600 text-right">Stock initial</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600 text-right">Stock final</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {actifs.map((item, idx) => {
            const date = item.dateTime;
            return (
              <TableRow key={item.numeroTransaction || item._id || idx} className="hover:bg-neutral-50/50">
                <TableCell className="text-sm text-neutral-900">{renderPerson(item.membre)}</TableCell>
                <TableCell className="text-sm text-neutral-500 whitespace-nowrap align-top">
                  {date ? (
                    <>
                      {formatDateMultiline(date)[0]}
                      <br />
                      {formatDateMultiline(date)[1]}
                    </>
                  ) : '-'}
                </TableCell>
                <TableCell className="text-sm font-mono text-neutral-700">{item.numeroTransaction || '-'}</TableCell>
                <TableCell className="text-sm text-neutral-700">{item.title || 'Virement de droit'}</TableCell>
                <TableCell className="text-sm font-medium text-neutral-900 truncate max-w-xs">{item.product || '-'}</TableCell>
                <TableCell className="text-sm text-neutral-700">{renderPerson(item.detenteur)}</TableCell>
                <TableCell className="text-sm text-neutral-600 truncate max-w-xs">{item.site || '-'}</TableCell>
                <TableCell className={`text-sm font-medium text-right ${item.quantite >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {item.quantite ?? '-'}
                </TableCell>
                <TableCell className="text-sm text-right text-neutral-600">{item.stockInitial ?? '-'}</TableCell>
                <TableCell className="text-sm text-right text-neutral-600">{item.stockFinal ?? '-'}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function MouvementsPassifsTable({ loading, passifs, renderPerson }) {
  const { isDesktop } = useScreenType();
  if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement..." /></div>;
  if (!passifs || passifs.length === 0) {
    return <div className="p-8 text-center text-neutral-400">Aucun mouvement de passif trouvé</div>;
  }

  if (!isDesktop) {
    return (
      <div className="space-y-3 p-4 bg-neutral-50/50">
        {passifs.map((item, idx) => {
          const date = item.dateTime;
          return (
            <Card key={item.numeroTransaction || item._id || idx} className="p-4 border-neutral-200 bg-white shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-900 text-base truncate">{item.product || '-'}</div>
                  <div className="text-xs font-mono text-neutral-400 mt-0.5">N° {item.numeroTransaction || '-'}</div>
                </div>
                <div className={`text-sm font-bold shrink-0 ${item.quantite >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {item.quantite ?? '-'}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-y-2 gap-x-4 border-t border-neutral-100 pt-3 text-sm [&>div]:min-w-0 [&>div]:overflow-hidden">
                <div>
                  <span className="text-xs text-neutral-400 block">Membre</span>
                  <span className="text-neutral-900 truncate block">{renderPerson(item.membre)}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Ayant droit</span>
                  <span className="text-neutral-900 truncate block">{renderPerson(item.ayantDroit)}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Site</span>
                  <span className="text-neutral-700 truncate block">{item.site || '-'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Date</span>
                  <span className="text-neutral-700 block break-words text-xs">{date ? formatDateMultiline(date).join(' ') : '-'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Stock initial</span>
                  <span className="text-neutral-900">{item.stockInitial ?? '-'}</span>
                </div>
                <div>
                  <span className="text-xs text-neutral-400 block">Stock final</span>
                  <span className="text-neutral-900">{item.stockFinal ?? '-'}</span>
                </div>
              </div>
              <div className="mt-3 text-sm text-neutral-700 border-t border-neutral-100 pt-2">
                <span className="text-xs text-neutral-400">Intitulé :</span> <span className="text-neutral-800">{item.title || 'Virement de droit'}</span>
              </div>
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader className="bg-neutral-50/70">
          <TableRow>
            <TableHead className="text-xs font-semibold text-neutral-600">Membres</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Date et Heure</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">N° transaction</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Intitulé</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Produit / Article</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Ayant droit</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600">Site</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600 text-right">Quantité</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600 text-right">Stock initial</TableHead>
            <TableHead className="text-xs font-semibold text-neutral-600 text-right">Stock final</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {passifs.map((item, idx) => {
            const date = item.dateTime;
            return (
              <TableRow key={item.numeroTransaction || item._id || idx} className="hover:bg-neutral-50/50">
                <TableCell className="text-sm text-neutral-900">{renderPerson(item.membre)}</TableCell>
                <TableCell className="text-sm text-neutral-500 whitespace-nowrap align-top">
                  {date ? (
                    <>
                      {formatDateMultiline(date)[0]}
                      <br />
                      {formatDateMultiline(date)[1]}
                    </>
                  ) : '-'}
                </TableCell>
                <TableCell className="text-sm font-mono text-neutral-700">{item.numeroTransaction || '-'}</TableCell>
                <TableCell className="text-sm text-neutral-700">{item.title || 'Virement de droit'}</TableCell>
                <TableCell className="text-sm font-medium text-neutral-900 truncate max-w-xs">{item.product || '-'}</TableCell>
                <TableCell className="text-sm text-neutral-700">{renderPerson(item.ayantDroit)}</TableCell>
                <TableCell className="text-sm text-neutral-600 truncate max-w-xs">{item.site || '-'}</TableCell>
                <TableCell className={`text-sm font-medium text-right ${item.quantite >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {item.quantite ?? '-'}
                </TableCell>
                <TableCell className="text-sm text-right text-neutral-600">{item.stockInitial ?? '-'}</TableCell>
                <TableCell className="text-sm text-right text-neutral-600">{item.stockFinal ?? '-'}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
