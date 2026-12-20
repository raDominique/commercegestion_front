import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAccessToken } from '../../services/token.service.js';
import { getAllUsersSelect, getUserByEmail, getUsers } from '../../services/user.service.js';
import { selectAllProduits } from '../../services/product.service.js';
import { getSitesByUser } from '../../services/site.service.js';
import {
  cancelConvention,
  createConvention,
  executeConventionEcheance,
  getConventionById,
  getConventionsToSign,
  getMyConventions,
  refuseConvention,
  signConvention,
} from '../../services/convention.service.js';
import { Card } from '../../components/ui/card.jsx';
import { Button } from '../../components/ui/button.jsx';
import { Input } from '../../components/ui/input.jsx';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';
import { Label } from '../../components/ui/label.jsx';
import { Textarea } from '../../components/ui/textarea.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select.jsx';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog.jsx';
import { Loader } from '../../components/ui/loader.jsx';
import { toast } from 'sonner';
import { getQuantityStepString } from '../../utils/productPrecision.js';

const asArray = (value) => Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : Array.isArray(value?.data?.data) ? value.data.data : [];
const entityId = (value) => String(value?._id || value?.id || value || '');
const entityLabel = (value) => typeof value === 'string' ? value : value?.userNickName || value?.userName || value?.name || value?.productName || value?.siteName || value?.email || value?._id || '-';
const newEcheance = () => ({ dateEcheance: '', debiteurId: '', creancierId: '', detentaireId: '', detentaireSearch: '', detentaireSearchMode: 'id', detentaireLookupLoading: false, siteId: '', lignes: [{ productId: '', quantite: '' }] });
const statusLabel = (status) => ({ EN_ATTENTE_SIGNATURES: 'En attente des signatures', ACTIVE: 'Active', TERMINEE: 'Terminée', ANNULEE: 'Annulée' }[status] || status || 'Statut inconnu');
const statusClass = (status) => status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : status === 'ANNULEE' ? 'bg-neutral-100 text-neutral-600 border-neutral-200' : status === 'TERMINEE' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-amber-50 text-amber-700 border-amber-200';

export default function Conventions() {
  const location = useLocation();
  const isMyConventionsRoute = location.pathname === '/mes-conventions';
  usePageTitle(isMyConventionsRoute ? 'Mes conventions' : 'Conventions à terme');
  const [activeTab, setActiveTab] = useState('create');
  const { user } = useAuth();
  const currentUserId = String(user?._id || user?.id || user?.sub || user?.userId || '');
  const token = getAccessToken();
  const [conventions, setConventions] = useState([]);
  const [toSign, setToSign] = useState([]);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [partySearch, setPartySearch] = useState('');
  const [partySearchMode, setPartySearchMode] = useState('id');
  const [selectedParties, setSelectedParties] = useState([]);
  const [partyLookupLoading, setPartyLookupLoading] = useState(false);
  const [objet, setObjet] = useState('');
  const [description, setDescription] = useState('');
  const [echeances, setEcheances] = useState([newEcheance()]);
  const [sitesBySchedule, setSitesBySchedule] = useState({});
  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [motif, setMotif] = useState('');

  const userMap = useMemo(() => new Map(users.map((member) => [entityId(member), member])), [users]);
  const memberEmail = (value) => {
    const member = value && typeof value === 'object' ? value : userMap.get(entityId(value));
    return member?.userEmail || member?.email || member?.userId || entityId(value) || '-';
  };

  const refreshLists = useCallback(async () => {
    setLoading(true);
    try {
      const [mineResult, signResult] = await Promise.all([getMyConventions({ page: 1, limit: 100 }, token), getConventionsToSign(token)]);
      setConventions(asArray(mineResult));
      setToSign(asArray(signResult));
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de charger les conventions');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    refreshLists();
    Promise.all([getAllUsersSelect(), selectAllProduits({ limit: 500 })]).then(([members, productList]) => {
      setUsers(asArray(members));
      setProducts(asArray(productList));
    }).catch(() => toast.error('Impossible de charger les membres et produits'));
  }, [refreshLists]);

  const updateSchedule = (index, key, value) => setEcheances((items) => items.map((item, row) => row === index ? { ...item, [key]: value } : item));
  const updateScheduleLine = (scheduleIndex, lineIndex, key, value) => setEcheances((items) => items.map((schedule, row) => row === scheduleIndex ? {
    ...schedule,
    lignes: schedule.lignes.map((line, column) => column === lineIndex ? { ...line, [key]: value } : line),
  } : schedule));

  const findMember = async (value, mode) => {
    const query = String(value || '').trim();
    if (mode === 'email') return getUserByEmail(query);
    const result = await getUsers({ search: query.toUpperCase(), limit: 10 });
    return asArray(result).find((item) => String(item?.userId || '').trim().toUpperCase() === query.toUpperCase()) || null;
  };

  const handlePartySearch = async (value, mode) => {
    setPartyLookupLoading(true);
    try {
      const member = await findMember(value, mode);

      if (!member) {
        toast.error('Membre introuvable');
        return;
      }

      const id = entityId(member);
      if (selectedParties.includes(id)) {
        toast.info('Ce membre est déjà sélectionné');
        setPartySearch('');
        return;
      }

      setUsers((items) => [...items.filter((item) => entityId(item) !== id), member]);
      setSelectedParties((items) => items.includes(id) ? items : [...items, id]);
      setPartySearch('');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de rechercher ce membre');
    } finally {
      setPartyLookupLoading(false);
    }
  };

  const handleHolderSearch = async (scheduleIndex, value, mode) => {
    updateSchedule(scheduleIndex, 'detentaireLookupLoading', true);
    try {
      const member = await findMember(value, mode);
      if (!member) {
        toast.error('Détenteur introuvable');
        return;
      }

      const id = entityId(member);
      setUsers((items) => [...items.filter((item) => entityId(item) !== id), member]);
      await loadSitesForSchedule(scheduleIndex, id);
      updateSchedule(scheduleIndex, 'detentaireSearch', '');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de rechercher le détenteur');
    } finally {
      updateSchedule(scheduleIndex, 'detentaireLookupLoading', false);
    }
  };

  const loadSitesForSchedule = async (index, detentaireId) => {
    updateSchedule(index, 'detentaireId', detentaireId);
    updateSchedule(index, 'siteId', '');
    if (!detentaireId) return setSitesBySchedule((current) => ({ ...current, [index]: [] }));
    try {
      const response = await getSitesByUser(detentaireId);
      setSitesBySchedule((current) => ({ ...current, [index]: asArray(response) }));
    } catch (error) {
      setSitesBySchedule((current) => ({ ...current, [index]: [] }));
      toast.error(error?.response?.data?.message || 'Impossible de charger les sites du détenteur');
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!objet.trim() || selectedParties.length < 2) return toast.error('Indiquez un objet et au moins deux parties prenantes');
    if (echeances.some((schedule) => !schedule.dateEcheance || !schedule.debiteurId || !schedule.creancierId || !schedule.detentaireId || !schedule.siteId || !schedule.lignes.length || schedule.lignes.some((line) => !line.productId || !(Number(line.quantite) > 0)))) {
      return toast.error('Complétez chaque échéance, son site et ses lignes de produits');
    }
    if (echeances.some((schedule) => new Date(schedule.dateEcheance).getTime() < Date.now())) return toast.error('Une échéance ne peut pas être dans le passé');
    const payload = {
      objet: objet.trim(),
      ...(description.trim() ? { description: description.trim() } : {}),
      partiesIds: selectedParties,
      echeances: echeances.map((schedule) => ({
        dateEcheance: new Date(schedule.dateEcheance).toISOString(),
        debiteurId: schedule.debiteurId,
        creancierId: schedule.creancierId,
        detentaireId: schedule.detentaireId,
        siteId: schedule.siteId,
        lignes: schedule.lignes.map((line) => ({ productId: line.productId, quantite: Number(line.quantite) })),
      })),
    };
    setCreating(true);
    try {
      const result = await createConvention(payload, token);
      toast.success(result?.message || 'Convention créée');
      setObjet('');
      setDescription('');
      setSelectedParties([]);
      setEcheances([newEcheance()]);
      setSitesBySchedule({});
      await refreshLists();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de créer la convention');
    } finally {
      setCreating(false);
    }
  };

  const openDetail = async (id) => {
    setDetail(null);
    setMotif('');
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const result = await getConventionById(id, token);
      const data = result?.data?.data || result?.data || result;
      setDetail(Array.isArray(data) ? data[0] : data);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Impossible de charger le détail de la convention');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const runAction = async (action, successMessage) => {
    if (!detail) return;
    setActionLoading(true);
    try {
      const result = await action();
      toast.success(result?.message || successMessage);
      const refreshed = await getConventionById(entityId(detail), token);
      const data = refreshed?.data?.data || refreshed?.data || refreshed;
      setDetail(Array.isArray(data) ? data[0] : data);
      await refreshLists();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Action impossible');
    } finally {
      setActionLoading(false);
    }
  };

  const parties = detail?.partiesIds || detail?.parties || [];
  const detailPartyIds = parties.map(entityId);
  const signatureValues = detail?.signatures || detail?.signaturesIds || detail?.signataires || [];
  const isSigned = (party) => Boolean(party?.signedAt || party?.signatureDate) || signatureValues.some((entry) => entityId(entry?.userId || entry?.partieId || entry) === entityId(party));
  const isParty = detailPartyIds.includes(currentUserId);
  const isInitiator = entityId(detail?.initiatorId || detail?.initiateurId) === currentUserId;
  const currentParty = parties.find((party) => entityId(party) === currentUserId);
  const needsSignature = isParty && detail?.statut === 'EN_ATTENTE_SIGNATURES' && !isSigned(currentParty) && !signatureValues.some((entry) => entityId(entry?.userId || entry?.partieId || entry) === currentUserId);
  const canRefuse = isParty && detail?.statut === 'EN_ATTENTE_SIGNATURES';

  const executeEcheance = (schedule) => runAction(() => executeConventionEcheance(entityId(detail), entityId(schedule) || String(schedule?.echeanceId || ''), token), 'Échéance exécutée');

  return (
    <div className="mx-auto space-y-6 px-4 md:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-neutral-900">{isMyConventionsRoute ? 'Mes conventions' : 'Conventions à terme'}</h1>
        <p className="mt-1 text-sm text-neutral-600">{isMyConventionsRoute ? 'Retrouvez les conventions dont vous êtes partie prenante.' : 'Planifiez des échéances de transfert de droits entre parties prenantes.'}</p>
      </header>

      {isMyConventionsRoute ? (
        <section className="space-y-4">
          {loading ? <div className="flex justify-center py-12"><Loader message="Chargement des conventions…" /></div> : conventions.length === 0 ? <Card className="p-8 text-center text-neutral-500">Vous n’avez pas encore de convention.</Card> : <div className="grid gap-3">{conventions.map((convention) => <ConventionCard key={entityId(convention)} convention={convention} onOpen={() => openDetail(entityId(convention))} />)}</div>}
        </section>
      ) : (
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="create">Créer une convention</TabsTrigger>
          <TabsTrigger value="sign">À signer {toSign.length > 0 && <Badge className="ml-2 bg-violet-600 text-white">{toSign.length}</Badge>}</TabsTrigger>
        </TabsList>
        <TabsContent value="sign" className="space-y-4">
          {loading ? <div className="flex justify-center py-12"><Loader message="Chargement des signatures…" /></div> : toSign.length === 0 ? <Card className="p-8 text-center text-neutral-500">Aucune convention à signer.</Card> : <div className="grid gap-3">{toSign.map((convention) => <ConventionCard key={entityId(convention)} convention={convention} onOpen={() => openDetail(entityId(convention))} />)}</div>}
        </TabsContent>
        <TabsContent value="create">
          <form onSubmit={handleCreate} className="space-y-5">
            <Card className="space-y-4 border-neutral-200 bg-white p-4 sm:p-6">
              <div className="grid gap-2"><Label htmlFor="conventionObjet" required>Objet</Label><Input id="conventionObjet" value={objet} onChange={(event) => setObjet(event.target.value)} maxLength={180} required placeholder="Ex. Livraison de riz en deux tranches" /></div>
              <div className="grid gap-2"><Label htmlFor="conventionDescription">Description (facultatif)</Label><Textarea id="conventionDescription" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} /></div>
              <div className="space-y-2">
                <Label required>Parties prenantes (au moins 2)</Label>
                <MemberIdLookupInput
                  value={partySearch}
                  onChange={(event) => setPartySearch(event.target.value)}
                  onSearch={handlePartySearch}
                  searchMode={partySearchMode}
                  onSearchModeChange={(mode) => {
                    setPartySearchMode(mode);
                    setPartySearch('');
                  }}
                  emailLookupLoading={partyLookupLoading}
                  placeholder="ID du membre (8 caractères) ou e-mail"
                />
                <div className="flex flex-wrap gap-2">
                  {selectedParties.map((id) => {
                    const member = userMap.get(id);
                    const label = entityLabel(member || id);
                    const identifier = member?.userId || member?.userEmail || member?.email;
                    return <span key={id} className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-sm text-violet-800">
                      <span>{label}{identifier ? <span className="ml-1 text-xs text-violet-600">({identifier})</span> : null}</span>
                      <button type="button" className="rounded px-1 text-violet-700 hover:bg-violet-100" aria-label={`Retirer ${label}`} onClick={() => setSelectedParties((items) => items.filter((item) => item !== id))}>×</button>
                    </span>;
                  })}
                </div>
                <p className="text-xs text-neutral-500">Sélectionnées : {selectedParties.length}</p>
              </div>
            </Card>

            {echeances.map((schedule, scheduleIndex) => (
              <Card key={scheduleIndex} className="space-y-4 border-neutral-200 bg-white p-4 sm:p-6">
                <div className="flex items-center justify-between"><h2 className="font-semibold text-neutral-900">Échéance {scheduleIndex + 1}</h2>{echeances.length > 1 && <Button type="button" variant="ghost" className="text-red-600" onClick={() => setEcheances((items) => items.filter((_, index) => index !== scheduleIndex))}>Supprimer</Button>}</div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="grid gap-2"><Label required>Date d’échéance</Label><Input type="datetime-local" min={new Date().toISOString().slice(0, 16)} value={schedule.dateEcheance} onChange={(event) => updateSchedule(scheduleIndex, 'dateEcheance', event.target.value)} required /></div>
                  <div className="grid gap-2"><Label required>Débiteur</Label><Select value={schedule.debiteurId} onValueChange={(value) => updateSchedule(scheduleIndex, 'debiteurId', value)}><SelectTrigger><SelectValue placeholder="Partie débitrice" /></SelectTrigger><SelectContent>{selectedParties.filter((id) => id !== schedule.creancierId).map((id) => <SelectItem key={id} value={id}>{memberEmail(id)}</SelectItem>)}</SelectContent></Select></div>
                  <div className="grid gap-2"><Label required>Créancier</Label><Select value={schedule.creancierId} onValueChange={(value) => updateSchedule(scheduleIndex, 'creancierId', value)}><SelectTrigger><SelectValue placeholder="Partie créancière" /></SelectTrigger><SelectContent>{selectedParties.filter((id) => id !== schedule.debiteurId).map((id) => <SelectItem key={id} value={id}>{memberEmail(id)}</SelectItem>)}</SelectContent></Select></div>
                  <div className="grid gap-2"><Label required>Détenteur des produits</Label><MemberIdLookupInput
                    value={schedule.detentaireSearch}
                    searchMode={schedule.detentaireSearchMode}
                    onSearchModeChange={(mode) => {
                      updateSchedule(scheduleIndex, 'detentaireSearchMode', mode);
                      updateSchedule(scheduleIndex, 'detentaireSearch', '');
                    }}
                    onChange={(event) => {
                      updateSchedule(scheduleIndex, 'detentaireSearch', event.target.value);
                      updateSchedule(scheduleIndex, 'siteId', '');
                      if (schedule.detentaireId) loadSitesForSchedule(scheduleIndex, '');
                    }}
                    onSearch={(value, mode) => handleHolderSearch(scheduleIndex, value, mode)}
                    emailLookupLoading={schedule.detentaireLookupLoading}
                    placeholder="ID du membre (8 caractères) ou e-mail"
                  />
                    {schedule.detentaireId && <p className="text-xs text-neutral-600">Détenteur sélectionné : {memberEmail(schedule.detentaireId)}</p>}
                  </div>
                  <div className="grid gap-2 sm:col-span-2"><Label required>Site du détenteur</Label><Select value={schedule.siteId} onValueChange={(value) => updateSchedule(scheduleIndex, 'siteId', value)} disabled={!schedule.detentaireId}><SelectTrigger><SelectValue placeholder="Choisir le site" /></SelectTrigger><SelectContent>{(sitesBySchedule[scheduleIndex] || []).map((site) => <SelectItem key={entityId(site)} value={entityId(site)}>{entityLabel(site)}</SelectItem>)}</SelectContent></Select></div>
                </div>
                <div className="space-y-3 border-t border-neutral-100 pt-4">
                  <div className="flex items-center justify-between"><Label required>Produits et quantités</Label><Button type="button" variant="outline" size="sm" onClick={() => updateSchedule(scheduleIndex, 'lignes', [...schedule.lignes, { productId: '', quantite: '' }])}>Ajouter un produit</Button></div>
                  {schedule.lignes.map((line, lineIndex) => {
                    const product = products.find((item) => entityId(item) === line.productId);
                    return <div key={lineIndex} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px_auto]">
                      <Select value={line.productId} onValueChange={(value) => updateScheduleLine(scheduleIndex, lineIndex, 'productId', value)}><SelectTrigger><SelectValue placeholder="Choisir un produit validé" /></SelectTrigger><SelectContent>{products.map((item) => <SelectItem key={entityId(item)} value={entityId(item)}>{entityLabel(item)}</SelectItem>)}</SelectContent></Select>
                      <Input type="number" min="0" step={getQuantityStepString(product)} value={line.quantite} onChange={(event) => updateScheduleLine(scheduleIndex, lineIndex, 'quantite', event.target.value)} placeholder="Quantité" />
                      {schedule.lignes.length > 1 && <Button type="button" variant="ghost" className="text-red-600" onClick={() => updateSchedule(scheduleIndex, 'lignes', schedule.lignes.filter((_, index) => index !== lineIndex))}>Retirer</Button>}
                    </div>;
                  })}
                </div>
              </Card>
            ))}
            <div className="flex flex-col justify-end gap-2 sm:flex-row"><Button type="button" variant="outline" onClick={() => setEcheances((items) => [...items, newEcheance()])}>Ajouter une échéance</Button><Button type="submit" disabled={creating}>{creating ? 'Création…' : 'Créer la convention'}</Button></div>
          </form>
        </TabsContent>
      </Tabs>
      )}

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{detail?.objet || 'Détail de la convention'}</DialogTitle><DialogDescription>{detail?.description || 'Parties prenantes, signatures et échéances'}</DialogDescription></DialogHeader>
          {detailLoading || !detail ? <div className="flex justify-center py-10"><Loader message="Chargement…" /></div> : <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><Badge className={statusClass(detail.statut)}>{statusLabel(detail.statut)}</Badge><span className="text-xs text-neutral-500">Créée {detail.createdAt ? new Date(detail.createdAt).toLocaleDateString() : ''}</span></div>
            <section className="space-y-2"><h3 className="font-semibold">Parties prenantes</h3><div className="flex flex-wrap gap-2">{parties.map((party) => <Badge key={entityId(party)} variant="secondary">{entityLabel(party)} {isSigned(party) ? '· Signée' : '· En attente'}</Badge>)}</div></section>
            {detail.motif && <p className="rounded bg-neutral-50 p-3 text-sm">Motif : {detail.motif}</p>}
            <section className="space-y-3"><h3 className="font-semibold">Échéances</h3>{(detail.echeances || []).map((schedule, index) => {
              const debtorId = entityId(schedule.debiteurId);
              const canExecute = detail.statut === 'ACTIVE' && schedule.statut === 'A_VENIR' && debtorId === currentUserId && new Date(schedule.dateEcheance).getTime() <= Date.now();
              return <Card key={entityId(schedule) || index} className="space-y-3 border-neutral-200 p-4">
                <div className="flex flex-wrap justify-between gap-2"><div className="font-medium">Échéance {schedule.numero || index + 1} · {schedule.dateEcheance ? new Date(schedule.dateEcheance).toLocaleDateString() : '-'}</div><Badge variant="outline">{schedule.statut || 'A_VENIR'}</Badge></div>
                <div className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2"><div>Débiteur : {memberEmail(schedule.debiteurId)}</div><div>Créancier : {memberEmail(schedule.creancierId)}</div><div>Détenteur : {memberEmail(schedule.detentaireId)}</div><div>Site : {entityLabel(schedule.siteId)}</div></div>
                <ul className="list-disc pl-5 text-sm">{(schedule.lignes || []).map((line, lineIndex) => <li key={lineIndex}>{entityLabel(line.productId)} — {line.quantite}</li>)}</ul>
                {canExecute && <Button size="sm" disabled={actionLoading} onClick={() => executeEcheance(schedule)}>{actionLoading ? 'Exécution…' : 'Exécuter l’échéance'}</Button>}
              </Card>;
            })}</section>
            {(canRefuse || (isInitiator && detail.statut === 'EN_ATTENTE_SIGNATURES')) && <div className="grid gap-2"><Label htmlFor="conventionMotif">Motif de refus ou d’annulation (facultatif)</Label><Input id="conventionMotif" maxLength={500} value={motif} onChange={(event) => setMotif(event.target.value)} /></div>}
          </div>}
          <DialogFooter className="flex flex-wrap gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {needsSignature && <Button disabled={actionLoading} onClick={() => runAction(() => signConvention(entityId(detail), token), 'Signature enregistrée')}>{actionLoading ? 'Signature…' : 'Signer la convention'}</Button>}
              {canRefuse && <Button variant="outline" disabled={actionLoading} onClick={() => runAction(() => refuseConvention(entityId(detail), motif, token), 'Convention refusée')}>Refuser</Button>}
              {isInitiator && detail?.statut === 'EN_ATTENTE_SIGNATURES' && <Button variant="destructive" disabled={actionLoading} onClick={() => runAction(() => cancelConvention(entityId(detail), motif, token), 'Convention annulée')}>Annuler la convention</Button>}
            </div>
            <Button variant="outline" onClick={() => setDetailOpen(false)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ConventionCard({ convention, onOpen }) {
  const schedules = convention.echeances || [];
  const parties = convention.partiesIds || convention.parties || [];
  return <Card className="flex flex-col justify-between gap-4 border-neutral-200 bg-white p-4 sm:flex-row sm:items-center">
    <div className="min-w-0 space-y-2"><div className="font-semibold text-neutral-900">{convention.objet || 'Convention sans objet'}</div><div className="flex flex-wrap gap-2"><Badge className={statusClass(convention.statut)}>{statusLabel(convention.statut)}</Badge><span className="text-sm text-neutral-500">{parties.length} partie(s) · {schedules.length} échéance(s)</span></div><div className="text-xs text-neutral-500">Créée {convention.createdAt ? new Date(convention.createdAt).toLocaleDateString() : ''}</div></div>
    <Button variant="outline" onClick={onOpen}>Voir le détail</Button>
  </Card>;
}
