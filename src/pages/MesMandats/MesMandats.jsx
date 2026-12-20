import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import { toast } from 'sonner';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getAccessToken } from '../../services/token.service.js';
import { getForms, getMandates } from '../../services/mandate.service.js';
import {
  asArray,
  formatDateTime,
  getApiErrorMessage,
  getMemberEmail,
  getMemberLabel,
  getId,
} from '../../utils/apiHelpers.js';
import { Card } from '../../components/ui/card.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Loader } from '../../components/ui/loader.jsx';
import { Button } from '../../components/ui/button.jsx';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';

const STATUS_META = {
  SUSPENDED: { label: 'Suspendu', className: 'border-amber-200 bg-amber-50 text-amber-700' },
  ACTIVE: { label: 'Actif', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  EXPIRED: { label: 'Expiré', className: 'border-neutral-200 bg-neutral-100 text-neutral-600' },
  REVOKED: { label: 'Révoqué', className: 'border-red-200 bg-red-50 text-red-700' },
};

const mandateId = (mandate) => String(mandate?._id || mandate?.id || mandate?.mandateId || '');
const mandateStatus = (mandate) => mandate?.status || mandate?.currentStatus || '';
const mandatePrincipal = (mandate) => mandate?.principalId || mandate?.principal || mandate?.mandant || null;

const normalizePermissionList = (value) => {
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'string' ? item : item?.code)).filter(Boolean);
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  return [];
};

export default function MesMandats() {
  usePageTitle('Mes mandats');
  const { user } = useAuth();
  const token = getAccessToken();

  const [mandates, setMandates] = useState([]);
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);

  const formLabels = useMemo(() => new Map(forms.map((item) => [item.code, item.label || item.code])), [forms]);

  const loadMandates = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const response = await getMandates({ role: 'agent' }, token);
      setMandates(asArray(response));
    } catch (error) {
      setMandates([]);
      toast.error(getApiErrorMessage(error, 'Impossible de charger vos mandats.'));
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadForms = useCallback(async () => {
    if (!token) return;
    try {
      const response = await getForms(token);
      setForms(asArray(response).filter((item) => item && item.code));
    } catch (error) {
      console.error('Impossible de charger les libellés des parcours:', error);
      setForms([]);
    }
  }, [token]);

  useEffect(() => {
    loadMandates();
    loadForms();
  }, [loadMandates, loadForms]);

  if (user && user.userValidated === false) {
    return (
      <div className="mx-auto px-4 md:px-6">
        <UserNotValidatedBanner />
      </div>
    );
  }

  const activeCount = mandates.filter((mandate) => mandateStatus(mandate) === 'ACTIVE').length;

  return (
    <div className="mx-auto space-y-6 px-4 md:px-6">
      <div>
        <h1 className="mb-2 text-2xl font-semibold text-neutral-900">Mes mandats</h1>
        <p className="text-sm text-neutral-600">
          Mandats qui vous sont accordés par d’autres membres. Consultation en lecture seule.
        </p>
      </div>

      {activeCount > 0 && (
        <Card className="flex flex-col gap-3 border-violet-200 bg-violet-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-violet-900">
              Vous avez {activeCount} mandat(s) actif(s).
            </p>
            <p className="text-xs text-violet-700">
              Vous pouvez agir pour le compte d’un mandant sur l’écran « Mes prix » (en-tête X-On-Behalf-Of).
            </p>
          </div>
          <Button asChild size="sm" color="default">
            <Link to="/mes-prix">Aller à Mes prix</Link>
          </Button>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader message="Chargement de vos mandats…" />
        </div>
      ) : mandates.length === 0 ? (
        <Card className="border-neutral-200 bg-white p-8 text-center">
          <AssignmentIndIcon className="mx-auto mb-3 h-10 w-10 text-neutral-400" />
          <p className="text-neutral-500">Aucun mandat reçu pour le moment.</p>
        </Card>
      ) : (
        <div className="grid gap-3">
          {mandates.map((mandate) => {
            const id = mandateId(mandate);
            const status = mandateStatus(mandate);
            const badge = STATUS_META[status] || {
              label: status || 'Statut inconnu',
              className: 'border-neutral-200 bg-neutral-100 text-neutral-600',
            };
            const principal = mandatePrincipal(mandate);
            const principalEmail = getMemberEmail(principal) || mandate.principalEmail || mandate.mandantEmail || '';
            const permissions = normalizePermissionList(mandate.permissions);
            const allowed = Array.isArray(mandate.allowedCounterpartyIds) ? mandate.allowedCounterpartyIds : [];
            return (
              <Card key={id} className="border-neutral-200 bg-white p-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-neutral-900">{mandate.name || mandate.mandateName || 'Mandat'}</h2>
                    <Badge className={badge.className}>{badge.label}</Badge>
                  </div>
                  <div className="grid gap-1 text-sm text-neutral-600 sm:grid-cols-2">
                    <p><span className="font-medium text-neutral-700">Mandant :</span> {getMemberLabel(principal, mandate.mandant || '—')}</p>
                    {principalEmail && principalEmail !== getMemberLabel(principal, '') && (
                      <p><span className="font-medium text-neutral-700">E-mail :</span> {principalEmail}</p>
                    )}
                    <p><span className="font-medium text-neutral-700">Reçu :</span> {formatDateTime(mandate.createdAt)}</p>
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
                          {formLabels.get(code) || code}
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
                  {status === 'SUSPENDED' && (
                    <p className="text-xs text-amber-700">Ce mandat doit être activé par le mandant pour être utilisable.</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
