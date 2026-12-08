import { useState, useEffect } from 'react';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Loader } from '../../components/ui/loader';
import { Label } from '../../components/ui/label';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { getPendingTransactionsList, confirmTransactionReception } from '../../services/transaction.service';
import { getProfile } from '../../services/auth.service';
import { getAccessToken } from '../../services/token.service';
import { toast } from 'sonner';
import useScreenType from '../../utils/useScreenType';
import useDateFormat from '../../utils/useDateFormat.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import { Badge } from '../../components/ui/badge';
import { getTransactionTypeBadgeProps, getTransactionStatusBadgeProps } from '../../constants/transaction.enums';
import { formatThousands } from '../../utils/formatNumber.js';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { Checkbox } from '../../components/ui/checkbox';
import { approveTransactionsBulk, rejectTransactionsBulk } from '../../services/transaction.service';

const OperationsAValider = () => {
  usePageTitle('Opérations à valider');
  const { user } = useAuth();
  const { isDesktop } = useScreenType();
  const [resolvedUserId, setResolvedUserId] = useState('');
  const currentUserId = String(user?._id || user?.id || user?.sub || user?.userId || resolvedUserId || '');
  const isAdmin = user?.userAccess === 'Admin';
  const getEntityId = (value) => String(value?._id || value?.id || value || '');
  const canDecide = (transaction) => transaction?.status === 'PENDING' && (isAdmin || getEntityId(transaction?.recipientId) === currentUserId);
  const canConfirm = (transaction) => transaction?.status === 'AWAITING_CONFIRMATION' && getEntityId(transaction?.initiatorId) === currentUserId;

  const [pendingTransactions, setPendingTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [total, setTotal] = useState(0);

  // États pour la gestion des actions
  const [actionLoading, setActionLoading] = useState(false);
  const [actionTransactionId, setActionTransactionId] = useState(null);
  
  // États pour le dialog d'approbation
  const [isApproveDialogOpen, setIsApproveDialogOpen] = useState(false);
  const [selectedTransactionForApprove, setSelectedTransactionForApprove] = useState(null);
  const [observations, setObservations] = useState('');
  
  // États pour le dialog de rejet
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [selectedTransactionForReject, setSelectedTransactionForReject] = useState(null);
  const [motifRejet, setMotifRejet] = useState('');

  // Sélection multiple pour actions en masse
  const [selectedIds, setSelectedIds] = useState([]);
  const [isBulkApproveDialogOpen, setIsBulkApproveDialogOpen] = useState(false);
  const [isBulkRejectDialogOpen, setIsBulkRejectDialogOpen] = useState(false);
  const [bulkObservations, setBulkObservations] = useState('');
  const [bulkMotifRejet, setBulkMotifRejet] = useState('');

  useEffect(() => {
    setSelectedIds([]);
  }, [pendingTransactions]);
  const dateFormat = useDateFormat();

  // Charger les transactions en attente
  useEffect(() => {
    const fetchPendingTransactions = async () => {
      setLoading(true);
      try {
        // Récupérer l'userId via le contexte ou l'API getProfile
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

        const token = getAccessToken();
        if (!token) {
          toast.error('Token d\'authentification manquant');
          return;
        }

        const params = {
          userId,
          page,
          limit,
        };

        const res = await getPendingTransactionsList(params, token);

        let items = [];
        let totalCount = 0;

        // Traiter la réponse - axios enveloppe dans res.data
        // Structure: res.data = { status, message, data[], page, limit, total }
        if (res?.data?.data && Array.isArray(res.data.data)) {
          items = res.data.data;
          totalCount = res.data.total || 0;
        } else if (res?.data && Array.isArray(res.data)) {
          items = res.data;
        } else if (Array.isArray(res)) {
          items = res;
        }

        setPendingTransactions(Array.isArray(items) ? items : []);
        setTotal(Number.isFinite(totalCount) ? totalCount : 0);
      } catch (err) {
        console.error('getPendingTransactionsList error', err);
        toast.error('Erreur lors du chargement des opérations à valider');
      } finally {
        setLoading(false);
      }
    };

    fetchPendingTransactions();
  }, [page, limit, user]);

  // Rafraîchir la liste des transactions
  const refreshPendingTransactions = async () => {
    setLoading(true);
    try {
      let userId = user?._id;
      if (!userId) {
        const profile = await getProfile();
        userId = profile?._id || profile?.id;
      }
      setResolvedUserId(String(userId || ''));

      const token = getAccessToken();
      const params = { userId, page, limit };
      const res = await getPendingTransactionsList(params, token);

      let items = [];
      let totalCount = 0;

      // Traiter la réponse - axios enveloppe dans res.data
      if (res?.data?.data && Array.isArray(res.data.data)) {
        items = res.data.data;
        totalCount = res.data.total || 0;
      } else if (res?.data && Array.isArray(res.data)) {
        items = res.data;
      } else if (Array.isArray(res)) {
        items = res;
      }

      setPendingTransactions(Array.isArray(items) ? items : []);
      setTotal(Number.isFinite(totalCount) ? totalCount : 0);
    } catch (err) {
      console.error('Error refreshing pending transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  // Ouvrir le dialog d'approbation
  const handleOpenApproveDialog = (transaction) => {
    setSelectedTransactionForApprove(transaction);
    setIsApproveDialogOpen(true);
    setObservations('');
  };

  // Confirmer l'approbation
  const handleConfirmApprove = async () => {
    if (!selectedTransactionForApprove) return;

    setActionLoading(true);
    setActionTransactionId(selectedTransactionForApprove._id);
    try {
      let userId = user?._id;
      if (!userId) {
        const profile = await getProfile();
        userId = profile?._id || profile?.id;
      }

      const token = getAccessToken();
      if (!token) {
        toast.error('Token d\'authentification manquant');
        return;
      }

      await approveTransactionsBulk([selectedTransactionForApprove._id], observations || '', token);

      toast.success('Transaction approuvée');
      await refreshPendingTransactions();
      setIsApproveDialogOpen(false);
      setSelectedTransactionForApprove(null);
      setObservations('');
    } catch (err) {
      console.error('Error approving transaction:', err);
      toast.error(getTransactionErrorMessage(err, 'Impossible d’approuver la transaction.'));
    } finally {
      setActionLoading(false);
      setActionTransactionId(null);
    }
  };

  // Ouvrir le dialog de rejet
  const handleOpenRejectDialog = (transaction) => {
    setSelectedTransactionForReject(transaction);
    setIsRejectDialogOpen(true);
    setMotifRejet('');
  };

  // Confirmer le rejet
  const handleConfirmReject = async () => {
    if (!motifRejet.trim()) {
      toast.error('Le motif du rejet est obligatoire');
      return;
    }

    if (!selectedTransactionForReject) return;

    setActionLoading(true);
    setActionTransactionId(selectedTransactionForReject._id);
    try {
      let userId = user?._id;
      if (!userId) {
        const profile = await getProfile();
        userId = profile?._id || profile?.id;
      }

      const token = getAccessToken();
      if (!token) {
        toast.error('Token d\'authentification manquant');
        return;
      }

      await rejectTransactionsBulk([selectedTransactionForReject._id], motifRejet, token);

      toast.success('Transaction rejetée');
      await refreshPendingTransactions();
      setIsRejectDialogOpen(false);
      setSelectedTransactionForReject(null);
      setMotifRejet('');
    } catch (err) {
      console.error('Error rejecting transaction:', err);
      toast.error(getTransactionErrorMessage(err, 'Impossible de rejeter la transaction.'));
    } finally {
      setActionLoading(false);
      setActionTransactionId(null);
    }
  };

  // Actions en masse
  const toggleSelectTransaction = (id) => {
    setSelectedIds((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  };

  const toggleSelectAll = () => {
    const pendingIds = pendingTransactions.filter(canDecide).map((t) => t._id);
    setSelectedIds((current) => (current.length === pendingIds.length ? [] : pendingIds));
  };

  const selectableTransactions = pendingTransactions.filter(canDecide);
  const allSelected = selectableTransactions.length > 0 && selectableTransactions.every((t) => selectedIds.includes(t._id));

  const handleConfirmReception = async (transaction) => {
    const token = getAccessToken();
    if (!token) return toast.error('Token d’authentification manquant');
    setActionLoading(true);
    setActionTransactionId(transaction._id);
    try {
      await confirmTransactionReception(transaction._id, token);
      toast.success('Réception confirmée');
      await refreshPendingTransactions();
    } catch (error) {
      toast.error(getTransactionErrorMessage(error, 'Impossible de confirmer la réception.'));
    } finally {
      setActionLoading(false);
      setActionTransactionId(null);
    }
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setActionLoading(true);
    try {
      let userId = user?._id;
      if (!userId) {
        const profile = await getProfile();
        userId = profile?._id || profile?.id;
      }
      const token = getAccessToken();
      if (!token) {
        toast.error('Token d\'authentification manquant');
        return;
      }
      const result = await approveTransactionsBulk(selectedIds, bulkObservations || '', token);
      const errors = Array.isArray(result?.errors) ? result.errors : [];
      if (result?.status === 'success') toast.success(result?.message || 'Transactions approuvées');
      else if (result?.status === 'partial_success') {
        toast.warning(result?.message || `${errors.length} échec(s)`);
        errors.slice(0, 3).forEach((e) => toast.error(e?.reason || 'Échec'));
      } else {
        toast.error(result?.message || 'Aucune transaction approuvée');
        errors.slice(0, 3).forEach((e) => toast.error(e?.reason || 'Échec'));
      }
      await refreshPendingTransactions();
      setSelectedIds([]);
      setIsBulkApproveDialogOpen(false);
      setBulkObservations('');
    } catch (err) {
      toast.error(getTransactionErrorMessage(err, 'Impossible d\'approuver les transactions.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkReject = async () => {
    if (selectedIds.length === 0) return;
    if (!bulkMotifRejet.trim()) {
      toast.error('Le motif du rejet est obligatoire');
      return;
    }
    setActionLoading(true);
    try {
      const token = getAccessToken();
      if (!token) {
        toast.error('Token d\'authentification manquant');
        return;
      }
      const result = await rejectTransactionsBulk(selectedIds, bulkMotifRejet, token);
      const errors = Array.isArray(result?.errors) ? result.errors : [];
      if (result?.status === 'success') toast.success(result?.message || 'Transactions rejetées');
      else if (result?.status === 'partial_success') {
        toast.warning(result?.message || `${errors.length} échec(s)`);
        errors.slice(0, 3).forEach((e) => toast.error(e?.reason || 'Échec'));
      } else {
        toast.error(result?.message || 'Aucune transaction rejetée');
        errors.slice(0, 3).forEach((e) => toast.error(e?.reason || 'Échec'));
      }
      await refreshPendingTransactions();
      setSelectedIds([]);
      setIsBulkRejectDialogOpen(false);
      setBulkMotifRejet('');
    } catch (err) {
      toast.error(getTransactionErrorMessage(err, 'Impossible de rejeter les transactions.'));
    } finally {
      setActionLoading(false);
    }
  };

  if (user && user.userValidated === false) {
    return (
      <div className="px-4 md:px-6 mx-auto">
        <UserNotValidatedBanner />
      </div>
    );
  }

  return (
    <div className="px-4 md:px-6 mx-auto space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl text-neutral-900 mb-2">Opérations à valider</h1>
          <p className="text-sm text-neutral-600">Les opérations en attente de validation ({total})</p>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-violet-900">
            <Badge className="bg-violet-600 text-white">{selectedIds.length}</Badge>
            <span>opération(s) sélectionnée(s)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" className="bg-white border-violet-200 text-violet-700 hover:bg-violet-100" onClick={() => { setBulkObservations(''); setIsBulkApproveDialogOpen(true); }}>
              Approuver la sélection
            </Button>
            <Button size="sm" variant="outline" className="bg-white border-red-200 text-red-600 hover:bg-red-50" onClick={() => { setBulkMotifRejet(''); setIsBulkRejectDialogOpen(true); }}>
              Rejeter la sélection
            </Button>
            <Button size="sm" variant="ghost" className="text-neutral-600 hover:text-neutral-900" onClick={() => setSelectedIds([])}>
              Annuler
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <Card className="border-neutral-200 bg-white p-6">
          <div className="flex justify-center"><Loader message="Chargement..." /></div>
        </Card>
      ) : pendingTransactions.length > 0 ? (
        <>
          <Card className="border-neutral-200 bg-white">
            <PendingTransactionsTable 
              loading={loading} 
              transactions={pendingTransactions} 
              isDesktop={isDesktop} 
              dateFormat={dateFormat}
              selectedIds={selectedIds}
              allSelected={allSelected}
              onToggleSelect={toggleSelectTransaction}
              onToggleSelectAll={toggleSelectAll}
              onApprove={handleOpenApproveDialog}
              onReject={handleOpenRejectDialog}
              actionLoading={actionLoading}
              actionTransactionId={actionTransactionId}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              onConfirmReception={handleConfirmReception}
            />
          </Card>
          <PaginationControls page={page} total={total} limit={limit} loading={loading} onPageChange={setPage} className="mt-4" />
        </>
      ) : (
        <Card className="border-neutral-200 bg-white p-6 text-center text-neutral-500">
          Aucune opération à valider pour le moment.
        </Card>
      )}

      {/* Dialog d'approbation */}
      <Dialog open={isApproveDialogOpen} onOpenChange={setIsApproveDialogOpen}>
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Approuver la transaction</DialogTitle>
            <DialogDescription>
              N° Transaction: {selectedTransactionForApprove?.transactionNumber}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-4 pb-2">
              <div className="text-sm text-neutral-700">
                <div className="font-medium">Produit:</div>
                <div className="text-neutral-600">{selectedTransactionForApprove?.productId?.productName}</div>
              </div>
              <div className="text-sm text-neutral-700">
                <div className="font-medium">Quantité:</div>
                <div className="text-neutral-600">{selectedTransactionForApprove?.quantite} unités</div>
              </div>
              <div className="text-sm text-neutral-700">
                <div className="font-medium">Initié par:</div>
                <div className="text-neutral-600">
                  {selectedTransactionForApprove?.initiatorId?.userNickName || selectedTransactionForApprove?.initiatorId?.userName}
                </div>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="observations">Observations (optionnel)</Label>
              <Input
                id="observations"
                placeholder="Ajouter des observations sur cette approbation"
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                className="border-neutral-300"
              />
            </div>
          </div>
          <DialogFooter>
            <Button 
              variant="outline"
              status="inactive" 
              onClick={() => setIsApproveDialogOpen(false)}
              disabled={actionLoading}
            >
              Annuler
            </Button>
            <Button 
              variant="default"
              status={actionLoading ? "loading" : "active"} 
              onClick={handleConfirmApprove}
              disabled={actionLoading}
            >
              {actionLoading && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Approuver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de rejet */}
      <Dialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Rejeter la transaction</DialogTitle>
            <DialogDescription>
              N° Transaction: {selectedTransactionForReject?.transactionNumber}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-4 pb-2">
              <div className="text-sm text-neutral-700">
                <div className="font-medium">Produit:</div>
                <div className="text-neutral-600">{selectedTransactionForReject?.productId?.productName}</div>
              </div>
              <div className="text-sm text-neutral-700">
                <div className="font-medium">Quantité:</div>
                <div className="text-neutral-600">{selectedTransactionForReject?.quantite} unités</div>
              </div>
              <div className="text-sm text-neutral-700">
                <div className="font-medium">Initié par:</div>
                <div className="text-neutral-600">
                  {selectedTransactionForReject?.initiatorId?.userNickName || selectedTransactionForReject?.initiatorId?.userName}
                </div>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="motifRejet" required>Motif du rejet</Label>
              <Input
                id="motifRejet"
                placeholder="Veuillez indiquer le motif du rejet"
                value={motifRejet}
                onChange={(e) => setMotifRejet(e.target.value)}
                className="border-neutral-300"
              />
            </div>
          </div>
          <DialogFooter>
            <Button 
              variant="outline"
              status="inactive" 
              onClick={() => setIsRejectDialogOpen(false)}
              disabled={actionLoading}
            >
              Annuler
            </Button>
            <Button 
              variant="destructive"
              status={actionLoading ? "loading" : (motifRejet.trim() ? "active" : "inactive")} 
              onClick={handleConfirmReject}
              disabled={actionLoading || !motifRejet.trim()}
            >
              {actionLoading && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Confirmer le rejet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog d'approbation en masse */}
      <Dialog open={isBulkApproveDialogOpen} onOpenChange={setIsBulkApproveDialogOpen}>
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Approuver la sélection</DialogTitle>
            <DialogDescription>
              {selectedIds.length} opération(s) sélectionnée(s)
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="bulkObservations">Observations (optionnel)</Label>
              <Input
                id="bulkObservations"
                placeholder="Ajouter des observations"
                value={bulkObservations}
                onChange={(e) => setBulkObservations(e.target.value)}
                className="border-neutral-300"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" status="inactive" onClick={() => setIsBulkApproveDialogOpen(false)} disabled={actionLoading}>
              Annuler
            </Button>
            <Button variant="default" status={actionLoading ? "loading" : "active"} onClick={handleBulkApprove} disabled={actionLoading}>
              {actionLoading && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Approuver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de rejet en masse */}
      <Dialog open={isBulkRejectDialogOpen} onOpenChange={setIsBulkRejectDialogOpen}>
        <DialogContent className="sm:max-w-106.25">
          <DialogHeader>
            <DialogTitle>Rejeter la sélection</DialogTitle>
            <DialogDescription>
              {selectedIds.length} opération(s) sélectionnée(s)
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="bulkMotifRejet" required>Motif du rejet</Label>
              <Input
                id="bulkMotifRejet"
                placeholder="Veuillez indiquer le motif du rejet"
                value={bulkMotifRejet}
                onChange={(e) => setBulkMotifRejet(e.target.value)}
                className="border-neutral-300"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" status="inactive" onClick={() => setIsBulkRejectDialogOpen(false)} disabled={actionLoading}>
              Annuler
            </Button>
            <Button variant="destructive" status={actionLoading ? "loading" : (bulkMotifRejet.trim() ? "active" : "inactive")} onClick={handleBulkReject} disabled={actionLoading || !bulkMotifRejet.trim()}>
              {actionLoading && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Confirmer le rejet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default OperationsAValider;

function PendingTransactionsTable({ loading, transactions, isDesktop, dateFormat, selectedIds = [], allSelected = false, onToggleSelect, onToggleSelectAll, onApprove, onReject, onConfirmReception, actionLoading, actionTransactionId, currentUserId, isAdmin }) {
  if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement..." /></div>;
  if (!transactions || transactions.length === 0) return <div className="p-8 text-center text-neutral-400">Aucune opération à valider</div>;

  if (isDesktop) {
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox checked={allSelected} onCheckedChange={onToggleSelectAll} aria-label="Sélectionner toutes les opérations" />
              </TableHead>
              <TableHead className="text-xs text-neutral-600">N° Transaction</TableHead>
              <TableHead className="text-xs text-neutral-600">Produit</TableHead>
              <TableHead className="text-xs text-neutral-600">Type</TableHead>
              <TableHead className="text-xs text-neutral-600 text-right">Quantité</TableHead>
              <TableHead className="text-xs text-neutral-600">Initié par</TableHead>
              <TableHead className="text-xs text-neutral-600">Statut</TableHead>
              <TableHead className="text-xs text-neutral-600">Date</TableHead>
              <TableHead className="text-xs text-neutral-600">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((item, idx) => {
              const typeBadge = getTransactionTypeBadgeProps(item.type);
              const badgeClass = typeBadge.className;
              const typeLabel = typeBadge.label;

              const statusBadge = getTransactionStatusBadgeProps(item.status);
              const statusClass = statusBadge.className;
              const statusLabel = statusBadge.label;

              const initiatorName = item.initiatorId?.userNickName || item.initiatorId?.userName || '-';
              const productName = item.productId?.productName || '-';
              const quantite = item.quantite || 0;
              const isActioning = actionLoading && actionTransactionId === item._id;
              const recipientId = String(item?.recipientId?._id || item?.recipientId?.id || item?.recipientId || '');
              const initiatorId = String(item?.initiatorId?._id || item?.initiatorId?.id || item?.initiatorId || '');
              const canDecide = item.status === 'PENDING' && (isAdmin || recipientId === currentUserId);
              const canConfirm = item.status === 'AWAITING_CONFIRMATION' && initiatorId === currentUserId;

              return (
                <TableRow key={item._id || item.id || idx} className={selectedIds.includes(item._id) ? 'bg-violet-50/60' : undefined}>
                  <TableCell>
                    {canDecide && <Checkbox checked={selectedIds.includes(item._id)} onCheckedChange={() => onToggleSelect?.(item._id)} aria-label="Sélectionner l'opération" />}
                  </TableCell>
                  <TableCell className="text-sm font-mono truncate max-w-xs">{item.transactionNumber || '-'}</TableCell>
                  <TableCell className="text-sm truncate max-w-xs">{productName}</TableCell>
                  <TableCell className="text-sm"><Badge className={`text-xs ${badgeClass} px-2 py-0.5 rounded`}>{typeLabel || item.type || '-'}</Badge></TableCell>
                  <TableCell className="text-sm text-right">{quantite ? formatThousands(quantite) : '-'}</TableCell>
                  <TableCell className="text-sm truncate max-w-xs">{initiatorName}</TableCell>
                  <TableCell className="text-sm"><Badge className={`text-xs ${statusClass} px-2 py-0.5 rounded`}>{statusLabel || item.status || '-'}</Badge></TableCell>
                  <TableCell className="text-sm">{item.createdAt ? dateFormat(item.createdAt) : '-'}</TableCell>
                  <TableCell className="text-sm">
                    {canDecide && (
                      <div className="flex gap-2">
                        <Button 
                          size="xs" 
                          variant="default"
                          status={isActioning ? "loading" : "active"}
                          disabled={isActioning}
                          onClick={() => onApprove(item)}
                        >
                          {isActioning && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Approuver
                        </Button>
                        <Button 
                          size="xs" 
                          variant="outline"
                          status="inactive"
                          disabled={isActioning}
                          onClick={() => onReject(item)}
                        >
                          {isActioning ? 'En cours...' : 'Rejeter'}
                        </Button>
                      </div>
                    )}
                    {canConfirm && <Button size="xs" status={isActioning ? 'loading' : 'active'} disabled={isActioning} onClick={() => onConfirmReception(item)}>Confirmer la réception</Button>}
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
    <div className="space-y-4 p-4">
      {transactions.map((item, idx) => {
        const typeBadge = getTransactionTypeBadgeProps(item.type);
        const badgeClass = typeBadge.className;
        const typeLabel = typeBadge.label;

        const statusBadge = getTransactionStatusBadgeProps(item.status);
        const statusClass = statusBadge.className;
        const statusLabel = statusBadge.label;

        const initiatorName = item.initiatorId?.userNickName || item.initiatorId?.userName || '-';
        const productName = item.productId?.productName || '-';
        const quantite = item.quantite || 0;
        const isActioning = actionLoading && actionTransactionId === item._id;
        const recipientId = String(item?.recipientId?._id || item?.recipientId?.id || item?.recipientId || '');
        const initiatorId = String(item?.initiatorId?._id || item?.initiatorId?.id || item?.initiatorId || '');
        const canDecide = item.status === 'PENDING' && (isAdmin || recipientId === currentUserId);
        const canConfirm = item.status === 'AWAITING_CONFIRMATION' && initiatorId === currentUserId;

        return (
          <Card key={item._id || item.id || idx} className={`p-4 ${selectedIds.includes(item._id) ? 'border-violet-300 bg-violet-50/60' : ''}`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                {canDecide && <Checkbox checked={selectedIds.includes(item._id)} onCheckedChange={() => onToggleSelect?.(item._id)} aria-label="Sélectionner l'opération" className="mt-1" />}
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-neutral-900 truncate">{productName}</div>
                <div className="text-xs text-neutral-500">N°: {item.transactionNumber || '-'}</div>
                <div className="mt-2 flex flex-wrap gap-2 text-sm text-neutral-600">
                  <div>Quantité: {quantite ? formatThousands(quantite) : '-'}</div>
                  <div>Prix U.: {item.prixUnitaire ? formatThousands(item.prixUnitaire) : '-'}</div>
                  <div>Initié par: {initiatorName}</div>
                  <div>{item.createdAt ? dateFormat(item.createdAt) : '-'}</div>
                </div>
                {canDecide && (
                  <div className="mt-4 flex gap-2">
                    <Button 
                      size="sm" 
                      variant="default"
                      status={isActioning ? "loading" : "active"}
                      disabled={isActioning}
                      onClick={() => onApprove(item)}
                    >
                      {isActioning && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Approuver
                    </Button>
                    <Button 
                      size="sm" 
                      variant="outline"
                      status="inactive"
                      disabled={isActioning}
                      onClick={() => onReject(item)}
                    >
                      {isActioning ? 'En cours...' : 'Rejeter'}
                    </Button>
                  </div>
                )}
                {canConfirm && <Button size="sm" className="mt-3" status={isActioning ? 'loading' : 'active'} disabled={isActioning} onClick={() => onConfirmReception(item)}>Confirmer la réception</Button>}
              </div>
            </div>
              <div className="flex flex-col items-end gap-2">
                <Badge className={`text-xs ${badgeClass} px-2 py-0.5 rounded`}>{typeLabel || item.type || '-'}</Badge>
                <Badge className={`text-xs ${statusClass} px-2 py-0.5 rounded`}>{statusLabel || item.status || '-'}</Badge>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
