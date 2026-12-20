import { useCallback, useEffect, useMemo, useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import { toast } from 'sonner';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAccessToken } from '../../services/token.service.js';
import {
  activateMandate,
  createMandate,
  getForms,
  getMandateNotifications,
  getMandates,
  revokeMandate,
  suspendMandate,
} from '../../services/mandate.service.js';
import { getUserByEmail } from '../../services/user.service.js';
import {
  asArray,
  formatDateTime,
  getApiErrorCode,
  getApiErrorMessage,
  getMemberEmail,
  getMemberLabel,
  getId,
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
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';

const EMPTY_FORM = {
  agentEmail: '',
  name: '',
  note: '',
  endDate: '',
  endTime: '00:00',
  permissions: [],
  counterparties: [],
};

const STATUS_META = {
  SUSPENDED: { label: 'Suspendu', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  ACTIVE: { label: 'Actif', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  EXPIRED: { label: 'Expiré', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
  REVOKED: { label: 'Révoqué', className: 'border-red-200 bg-red-50 text-red-700' },
};

const mandateStatus = (mandate) => mandate?.status || mandate?.currentStatus || '';

const statusMeta = (status) => STATUS_META[status] || {
  label: status || 'Statut inconnu',
  className: 'border-neutral-200 bg-neutral-100 text-neutral-600',
};

const mandateId = (mandate) => String(mandate?._id || mandate?.id || mandate?.mandateId || '');

const mandateAgent = (mandate) => mandate?.agentId || mandate?.agent || mandate?.agentUserId || null;

const normalizePermissionList = (value) => {
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'string' ? item : item?.code)).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
};

const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const humanizeType = (value) => String(value || 'notification')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .trim();

export default function MesAgents() {
  usePageTitle('Mes agents');
  const { user } = useAuth();
  const token = getAccessToken();

  const [mandates, setMandates] = useState([]);
  const [forms, setForms] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [counterpartyEmail, setCounterpartyEmail] = useState('');
  const [counterpartyLoading, setCounterpartyLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState({ id: '', type: '' });

  const formLabels = useMemo(() => new Map(forms.map((item) => [item.code, item.label || item.code])), [forms]);
  const groupedForms = useMemo(() => {
    const groups = new Map();
    forms.forEach((item) => {
      const moduleKey = item.module || 'Autres';
      if (!groups.has(moduleKey)) groups.set(moduleKey, []);
      groups.get(moduleKey).push(item);
    });
    return Array.from(groups.entries()).sort(([first], [second]) => String(first).localeCompare(String(second), 'fr'));
  }, [forms]);
  const permissionLabel = (code) => formLabels.get(code) || code;

  const loadForms = useCallback(async () => {
    if (!token) return;
    try {
      const response = await getForms(token);
      const list = asArray(response)
        .filter((item) => item && item.delegable === true && item.code)
        .map((item) => ({
          code: String(item.code),
          label: item.label || item.code,
          module: item.module || 'Autres',
        }));
      setForms(list);
    } catch (error) {
      console.error('Impossible de charger les parcours délégables:', error);
      setForms([]);
      toast.error(getApiErrorMessage(error, 'Impossible de charger les permissions disponibles.'));
    }
  }, [token]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const response = await getMandateNotifications(token);
      setNotifications(asArray(response));
    } catch (error) {
      console.error('Impossible de charger les notifications de mandats:', error);
      setNotifications([]);
    }
  }, [token]);

  const loadMandates = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await getMandates({ role: 'principal' }, token);
      setMandates(asArray(response));
    } catch (error) {
      setMandates([]);
      toast.error(getApiErrorMessage(error, 'Impossible de charger vos agents.'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadMandates();
    loadForms();
    loadNotifications();
  }, [loadMandates, loadForms, loadNotifications]);

  const refreshAll = async () => {
    await Promise.all([loadMandates(), loadNotifications()]);
  };

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const togglePermission = (code, checked) => {
    setForm((current) => ({
      ...current,
      permissions: checked
        ? Array.from(new Set([...current.permissions, code]))
        : current.permissions.filter((item) => item !== code),
    }));
  };

  const handleAddCounterparty = async () => {
    const email = counterpartyEmail.trim();
    if (!email) {
      toast.error('Renseignez l’adresse e-mail du membre.');
      return;
    }
    if (!isValidEmail(email)) {
      toast.error('Adresse e-mail invalide.');
      return;
    }
    if (form.counterparties.some((entry) => entry.email.toLowerCase() === email.toLowerCase())) {
      toast.info('Ce membre est déjà ajouté.');
      return;
    }
    setCounterpartyLoading(true);
    try {
      const member = await getUserByEmail(email);
      const id = getId(member);
      if (!member || !id) {
        toast.error('Aucun membre trouvé avec cette adresse e-mail.');
        return;
      }
      if (form.counterparties.some((entry) => entry.id === id)) {
        toast.info('Ce membre est déjà ajouté.');
        return;
      }
      setForm((current) => ({
        ...current,
        counterparties: [
          ...current.counterparties,
          { id, email: getMemberEmail(member) || email, label: getMemberLabel(member, email) },
        ],
      }));
      setCounterpartyEmail('');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible de vérifier ce membre.'));
    } finally {
      setCounterpartyLoading(false);
    }
  };

  const removeCounterparty = (id) => {
    setForm((current) => ({
      ...current,
      counterparties: current.counterparties.filter((entry) => entry.id !== id),
    }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    const email = form.agentEmail.trim();
    if (!email || !isValidEmail(email)) {
      toast.error('Renseignez une adresse e-mail d’agent valide.');
      return;
    }
    if (!form.name.trim()) {
      toast.error('Le nom du mandat est obligatoire.');
      return;
    }
    if (form.permissions.length === 0) {
      toast.error('Sélectionnez au moins une permission.');
      return;
    }

    let endsAt;
    if (form.endDate) {
      const time = form.endTime || '00:00';
      const date = new Date(`${form.endDate}T${time}:00.000Z`);
      if (Number.isNaN(date.getTime())) {
        toast.error('La date de fin est invalide.');
        return;
      }
      if (date.getTime() <= Date.now()) {
        toast.error('La date de fin doit être dans le futur.');
        return;
      }
      endsAt = date.toISOString();
    }

    const payload = {
      agentEmail: email,
      name: form.name.trim(),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
      ...(endsAt ? { endsAt } : {}),
      permissions: form.permissions,
      allowedCounterpartyIds: form.counterparties.map((entry) => entry.id),
    };

    setCreating(true);
    try {
      const response = await createMandate(payload, token);
      toast.success(response?.message || 'Mandat créé en attente d’activation.');
      setForm(EMPTY_FORM);
      setCounterpartyEmail('');
      setCreateOpen(false);
      await refreshAll();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible de créer le mandat.'));
    } finally {
      setCreating(false);
    }
  };

  const runMandateAction = async (mandate, type) => {
    const id = mandateId(mandate);
    if (!id) return;
    setActionLoading({ id, type });
    try {
      const response = type === 'activate'
        ? await activateMandate(id, token)
        : type === 'suspend'
          ? await suspendMandate(id, token)
          : await revokeMandate(id, token);
      toast.success(response?.message || (type === 'activate' ? 'Mandat activé.' : type === 'suspend' ? 'Mandat suspendu.' : 'Mandat révoqué.'));
      await refreshAll();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Impossible de modifier ce mandat.'));
      if (getApiErrorCode(error) === 'MANDATE_INVALID_TRANSITION') await refreshAll();
    } finally {
      setActionLoading({ id: '', type: '' });
    }
  };

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setCounterpartyEmail('');
    setCreateOpen(true);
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
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="mb-2 text-2xl font-semibold text-neutral-900">Mes agents</h1>
          <p className="text-sm text-neutral-600">
            Déléguez des parcours à des membres de confiance et pilotez l’activation de leurs mandats.
          </p>
        </div>
        <Button color="default" onClick={openCreate}>
          <AddIcon className="h-4 w-4" />
          Créer un mandat
        </Button>
      </div>

      {notifications.length > 0 && (
        <Card className="border-neutral-200 bg-white p-4">
          <h2 className="mb-3 text-base font-semibold text-neutral-900">Notifications de mandats</h2>
          <div className="grid gap-2">
            {notifications.slice(0, 6).map((notification, index) => {
              const badge = statusMeta(notification.currentStatus);
              return (
                <div key={`${notification.mandateId || index}-${notification.at || index}`} className="flex flex-col gap-1 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900">
                      {notification.mandateName || 'Mandat'} — {humanizeType(notification.type)}
                    </p>
                    <p className="text-xs text-neutral-600">
                      Mandant : {getMemberLabel(notification.mandant)}
                      {notification.at ? ` · ${formatDateTime(notification.at)}` : ''}
                    </p>
                  </div>
                  <Badge className={badge.className}>{badge.label}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader message="Chargement de vos agents…" />
        </div>
      ) : mandates.length === 0 ? (
        <Card className="border-neutral-200 bg-white p-8 text-center">
          <SupportAgentIcon className="mx-auto mb-3 h-10 w-10 text-neutral-400" />
          <p className="mb-4 text-neutral-500">Aucun mandat créé pour le moment.</p>
          <Button color="default" onClick={openCreate}>
            <AddIcon className="h-4 w-4" />
            Créer un mandat
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3">
          {mandates.map((mandate) => {
            const id = mandateId(mandate);
            const status = mandateStatus(mandate);
            const badge = statusMeta(status);
            const agent = mandateAgent(mandate);
            const agentEmail = getMemberEmail(agent) || mandate.agentEmail || '';
            const permissions = normalizePermissionList(mandate.permissions);
            const allowed = Array.isArray(mandate.allowedCounterpartyIds) ? mandate.allowedCounterpartyIds : [];
            const isBusy = actionLoading.id === id;
            const canActivate = status === 'SUSPENDED';
            const canSuspend = status === 'ACTIVE';
            return (
              <Card key={id} className="border-neutral-200 bg-white p-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-neutral-900">{mandate.name || mandate.mandateName || 'Mandat'}</h2>
                      <Badge className={badge.className}>{badge.label}</Badge>
                    </div>
                    <div className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2">
                      <p><span className="font-medium text-neutral-700">Agent :</span> {getMemberLabel(agent, mandate.agentEmail || '—')}</p>
                      {agentEmail && agentEmail !== getMemberLabel(agent, '') && (
                        <p><span className="font-medium text-neutral-700">E-mail :</span> {agentEmail}</p>
                      )}
                      <p><span className="font-medium text-neutral-700">Créé :</span> {formatDateTime(mandate.createdAt)}</p>
                      <p>
                        <span className="font-medium text-neutral-700">Échéance :</span>{' '}
                        {mandate.endsAt ? formatDateTime(mandate.endsAt) : 'Sans échéance'}
                      </p>
                    </div>
                    {mandate.note && (
                      <p className="rounded-md bg-neutral-50 p-2 text-sm text-neutral-600">
                        <span className="font-medium text-neutral-700">Note :</span> {mandate.note}
                      </p>
                    )}
                    {permissions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="mr-1 text-xs font-medium text-neutral-600">Permissions :</span>
                        {permissions.map((code) => (
                          <Badge key={code} variant="secondary" className="bg-violet-50 text-violet-700">
                            {permissionLabel(code)}
                          </Badge>
                        ))}
                      </div>
                    )}
                    {allowed.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="mr-1 text-xs font-medium text-neutral-600">Agents initiateurs :</span>
                        {allowed.map((entry) => (
                          <Badge key={getId(entry) || String(entry)} variant="outline">
                            {getMemberLabel(entry)}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  {(canActivate || canSuspend || status === 'SUSPENDED' || status === 'ACTIVE') && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {canActivate && (
                        <Button
                          size="sm"
                          color="default"
                          disabled={isBusy}
                          onClick={() => runMandateAction(mandate, 'activate')}
                        >
                          {isBusy && actionLoading.type === 'activate' ? 'Activation…' : 'Activer'}
                        </Button>
                      )}
                      {canSuspend && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => runMandateAction(mandate, 'suspend')}
                        >
                          {isBusy && actionLoading.type === 'suspend' ? 'Suspension…' : 'Suspendre'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-600 hover:bg-red-50"
                        disabled={isBusy}
                        onClick={() => runMandateAction(mandate, 'revoke')}
                      >
                        {isBusy && actionLoading.type === 'revoke' ? 'Révocation…' : 'Révoquer'}
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) { setForm(EMPTY_FORM); setCounterpartyEmail(''); } }}>
        <DialogContent className="max-w-[calc(100vw-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Créer un mandat</DialogTitle>
            <DialogDescription>
              Le mandat est créé suspendu : vous pourrez l’activer depuis la liste une fois prêt.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="mandateAgentEmail" required>E-mail de l’agent</Label>
              <Input
                id="mandateAgentEmail"
                type="email"
                value={form.agentEmail}
                onChange={(event) => updateForm('agentEmail', event.target.value)}
                placeholder="agent@example.com"
                className="bg-white"
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="mandateName" required>Nom du mandat</Label>
              <Input
                id="mandateName"
                value={form.name}
                onChange={(event) => updateForm('name', event.target.value)}
                placeholder="Gestion des prix"
                className="bg-white"
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="mandateNote">Note (facultatif)</Label>
              <Textarea
                id="mandateNote"
                value={form.note}
                onChange={(event) => updateForm('note', event.target.value)}
                rows={3}
                placeholder="Précisions à destination de l’agent…"
                className="bg-white"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="mandateEndDate">Date de fin (facultatif)</Label>
                <Input
                  id="mandateEndDate"
                  type="date"
                  value={form.endDate}
                  onChange={(event) => updateForm('endDate', event.target.value)}
                  className="bg-white"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="mandateEndTime">Heure (UTC)</Label>
                <Input
                  id="mandateEndTime"
                  type="time"
                  value={form.endTime}
                  onChange={(event) => updateForm('endTime', event.target.value)}
                  disabled={!form.endDate}
                  className="bg-white disabled:bg-neutral-100"
                />
              </div>
              <p className="text-xs text-neutral-500 sm:col-span-2">
                Sans date de fin, le mandat n’a pas d’échéance. La date et l’heure sont combinées en ISO UTC (00:00 par défaut).
              </p>
            </div>

            <div className="grid gap-2">
              <Label required>Permissions</Label>
              {groupedForms.length === 0 ? (
                <p className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-500">
                  Aucune permission délégable disponible.
                </p>
              ) : (
                <div className="max-h-64 space-y-3 overflow-y-auto rounded-md border border-neutral-200 p-3">
                  {groupedForms.map(([moduleKey, items]) => (
                    <div key={moduleKey} className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">{moduleKey}</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {items.map((item) => (
                          <label key={item.code} className="flex cursor-pointer items-start gap-2 text-sm text-neutral-700">
                            <Checkbox
                              checked={form.permissions.includes(item.code)}
                              onCheckedChange={(checked) => togglePermission(item.code, checked)}
                              className="mt-0.5"
                            />
                            <span className="min-w-0">
                              <span className="block">{item.label}</span>
                              {item.label !== item.code && (
                                <span className="block text-xs text-neutral-400">{item.code}</span>
                              )}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-neutral-500">
                {form.permissions.length} permission(s) sélectionnée(s).
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mandateCounterpartyEmail">Agents initiateurs (facultatif)</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="mandateCounterpartyEmail"
                  type="email"
                  value={counterpartyEmail}
                  onChange={(event) => setCounterpartyEmail(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleAddCounterparty();
                    }
                  }}
                  placeholder="membre@example.com"
                  className="bg-white"
                />
                <Button type="button" variant="outline" onClick={handleAddCounterparty} disabled={counterpartyLoading}>
                  {counterpartyLoading ? 'Vérification…' : 'Ajouter'}
                </Button>
              </div>
              <p className="text-xs text-neutral-500">
                Chaque adresse est vérifiée via la recherche de membre puis son ID est enregistré dans allowedCounterpartyIds.
              </p>
              {form.counterparties.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {form.counterparties.map((entry) => (
                    <Badge key={entry.id} variant="secondary" className="gap-1">
                      {entry.label}
                      <button
                        type="button"
                        className="ml-1 text-neutral-500 hover:text-red-600"
                        onClick={() => removeCounterparty(entry.id)}
                        aria-label={`Retirer ${entry.label}`}
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
                Annuler
              </Button>
              <Button type="submit" color="default" disabled={creating}>
                {creating ? 'Création…' : 'Créer le mandat'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
