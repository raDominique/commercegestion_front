import { useState, useEffect } from 'react';
import { useCart } from '../../context/CartContext';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Badge } from '../../components/ui/badge';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '../../components/ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../components/ui/select';
import ShoppingBagIcon from '@mui/icons-material/ShoppingBag';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import CloseIcon from '@mui/icons-material/Close';
import { useNavigate } from 'react-router';
import { ImageWithFallback } from '../../components/commons/ImageWithFallback';
import { getFullMediaUrl } from '../../services/media.service';
import { getMySites } from '../../services/site.service';
import { cancelCartOrder, getCartOrderById, getCartOrders } from '../../services/cart.service';
import { getAccessToken } from '../../services/token.service';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import { Loader } from '../../components/ui/loader';
import { getQuantityStep } from '../../utils/productPrecision.js';

export default function Panier() {
  const { items, removeFromCart, updateQuantity, clearCart, getTotalPrice, checkout } = useCart();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [sites, setSites] = useState([]);
  const [siteDestinationId, setSiteDestinationId] = useState('');
  const [observations, setObservations] = useState('');
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderDetailLoading, setOrderDetailLoading] = useState(false);
  const [orderActionLoading, setOrderActionLoading] = useState(false);
  const [cancelMotif, setCancelMotif] = useState('');

  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      const response = await getCartOrders({ page: 1, limit: 50 }, getAccessToken());
      const data = response?.data?.data || response?.data || response;
      setOrders(Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Erreur chargement commandes', error);
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => { if (user) loadOrders(); }, [user]);

  useEffect(() => {
    const fetchSites = async () => {
      try {
        const res = await getMySites({ limit: 100, page: 1 });
        const data = Array.isArray(res?.data?.data) ? res.data.data : Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setSites(data);
      } catch (err) {
        console.error('Erreur chargement sites', err);
      }
    };
    fetchSites();
  }, []);

  if (user && user.userValidated === false) {
    return (
      <div className="px-4 md:px-6 mx-auto">
        <UserNotValidatedBanner />
      </div>
    );
  }

  const handleCheckout = async () => {
    if (!siteDestinationId) {
      toast.error('Veuillez sélectionner un site de livraison');
      return;
    }
    setCheckoutLoading(true);
    try {
      const result = await checkout({ siteDestinationId, observations: observations || undefined });
      if (!result) return;
      if (result.status === 'error') {
        toast.error(result.message || 'La commande n’a pas pu être créée');
        return;
      }
      if (result.status === 'partial_success') {
        toast.warning(result.message || 'Commande partielle : certains articles restent dans le panier');
        (result.errors || []).slice(0, 4).forEach((error) => toast.error(`${error.productName || 'Article'} : ${error.reason || 'non placé'}`));
      } else {
        toast.success(result.message || 'Commande validée');
      }
      setCheckoutOpen(false);
      await loadOrders();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Erreur lors de la validation de la commande');
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="px-4 md:px-6 mx-auto">
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate('/marketplace')}
              className="border-neutral-300"
            >
              <ArrowBackIcon className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl text-neutral-900 mb-2">Mon Panier</h1>
              <p className="text-sm text-neutral-600">
                {items.length} {items.length > 1 ? 'articles' : 'article'} dans votre panier
              </p>
            </div>
          </div>
        </div>

        {items.length === 0 ? (
          <Card className="p-6 sm:p-12 text-center border-neutral-200 bg-white">
            <div className="flex flex-col items-center space-y-4">
              <div className="w-24 h-24 bg-neutral-100 rounded-full flex items-center justify-center">
                <ShoppingBagIcon className="w-12 h-12 text-neutral-400" />
              </div>
              <div>
                <h2 className="text-lg text-neutral-900 mb-2">Votre panier est vide</h2>
                <p className="text-sm text-neutral-600 mb-4">
                  Découvrez nos produits et commencez vos achats
                </p>
                <Button
                  onClick={() => navigate('/marketplace')}
                  status="active"
                  color="default"
                >
                  Parcourir la marketplace
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-4">
              <Card className="border-neutral-200 bg-white">
                <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-neutral-900">Articles ({items.length})</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearCart}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <DeleteOutlineIcon className="w-4 h-4 mr-2" />
                    Vider le panier
                  </Button>
                </div>
                <div className="space-y-4">
                  {items.map((item) => (
                    <div key={item.id} className="p-3 bg-white border border-neutral-100 rounded-lg shadow-sm">
                      <div className="flex items-center gap-3 sm:gap-4">
                        <div className="w-20 h-20 sm:w-24 sm:h-24 bg-neutral-50 rounded-lg overflow-hidden shrink-0 border border-neutral-100">
                          <ImageWithFallback
                            src={item.image ? getFullMediaUrl(item.image) : undefined}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                              <h3 className="text-neutral-900 font-semibold line-clamp-2 wrap-break-word">{item.name}</h3>
                              <div className="mt-1"><Badge variant="secondary" className="text-xs">{item.category}</Badge></div>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-4">
                              <button
                                onClick={() => updateQuantity(item.id, Math.max(0, Number((item.quantity - getQuantityStep(item)).toFixed(6))))}
                                aria-label="Réduire quantité"
                                className="w-8 h-8 rounded-md border border-neutral-300 flex items-center justify-center hover:bg-neutral-50 transition-colors"
                                disabled={item.quantity <= getQuantityStep(item)}
                              >
                                <RemoveIcon className="w-4 h-4" />
                              </button>
                              <span className="text-neutral-900 w-12 text-center font-medium">{item.quantity}</span>
                              <button
                                onClick={() => updateQuantity(item.id, Number((item.quantity + getQuantityStep(item)).toFixed(6)))}
                                aria-label="Augmenter quantité"
                                className="w-8 h-8 rounded-md border border-neutral-300 flex items-center justify-center hover:bg-neutral-50 transition-colors"
                                disabled={item.quantity >= item.stock}
                              >
                                <AddIcon className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex items-center gap-4">
                              <button
                                onClick={() => removeFromCart(item.id)}
                                className="text-red-600 hover:text-red-700 transition-colors text-sm"
                              >
                                Supprimer
                              </button>
                              <button
                                onClick={() => removeFromCart(item.id)}
                                className="text-neutral-400 hover:text-red-600 transition-colors"
                                aria-label="Supprimer produit"
                              >
                                <CloseIcon className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {item.quantity >= item.stock && (
                            <p className="text-xs text-orange-600 mt-2">Stock maximum atteint</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <div className="space-y-4">
              <Card className="border-neutral-200 p-4 lg:sticky lg:top-6 bg-white">
                <div className="space-y-4 mb-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-600">Sous-total</span>
                    <span className="text-neutral-900 font-medium">{getTotalPrice().toLocaleString()} Ar</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-600">Livraison</span>
                    <span className="text-neutral-900">Calculée au paiement</span>
                  </div>
                  <div className="border-t pt-2 flex justify-between">
                    <span className="text-neutral-900 font-bold">Total</span>
                    <span className="text-neutral-900 font-bold">{getTotalPrice().toLocaleString()} Ar</span>
                  </div>
                </div>
                <Button
                  status="active"
                  color="default"
                  onClick={() => setCheckoutOpen(true)}
                  className="w-full"
                >
                  <CreditCardIcon className="w-4 h-4 mr-2" />
                  Procéder au paiement
                </Button>
                <Button
                  variant="outline"
                  status="inactive"
                  onClick={() => navigate('/marketplace')}
                  className="w-full border-neutral-300 mt-2"
                >
                  Continuer mes achats
                </Button>
              </Card>
            </div>
          </div>
        )}

        <section className="space-y-4 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-neutral-900">Suivi de mes commandes</h2>
              <p className="text-sm text-neutral-600">Le statut est actualisé à partir des réponses des vendeurs.</p>
            </div>
            <Button variant="outline" disabled={ordersLoading} onClick={loadOrders}>Actualiser</Button>
          </div>
          {ordersLoading ? <div className="flex justify-center py-8"><Loader message="Chargement des commandes…" /></div> : orders.length === 0 ? (
            <Card className="border-neutral-200 bg-white p-6 text-center text-neutral-500">Aucune commande pour le moment.</Card>
          ) : <div className="space-y-3">
            {orders.map((order) => {
              const orderId = order._id || order.id || order.orderId;
              const status = order.status || order.statut || 'PENDING';
              const style = status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : status === 'PARTIALLY_APPROVED' ? 'bg-amber-50 text-amber-700 border-amber-200' : ['REJECTED', 'CANCELLED'].includes(status) ? 'bg-neutral-100 text-neutral-700 border-neutral-200' : 'bg-blue-50 text-blue-700 border-blue-200';
              const itemsCount = (order.items || order.articles || []).length;
              return <Card key={orderId} className="flex flex-col justify-between gap-4 border-neutral-200 bg-white p-4 sm:flex-row sm:items-center">
                <div className="space-y-2"><div className="font-semibold text-neutral-900">Commande {order.orderNumber || order.numeroCommande || String(orderId || '').slice(-8)}</div><div className="flex flex-wrap items-center gap-2"><Badge className={style}>{status.replaceAll('_', ' ')}</Badge><span className="text-sm text-neutral-500">{itemsCount} article(s)</span>{order.total != null && <span className="text-sm text-neutral-600">Total : {Number(order.total).toLocaleString()} Ar</span>}</div><div className="text-xs text-neutral-500">{order.createdAt ? new Date(order.createdAt).toLocaleString() : ''}</div></div>
                <Button variant="outline" onClick={async () => {
                  setOrderDialogOpen(true); setSelectedOrder(null); setCancelMotif(''); setOrderDetailLoading(true);
                  try { const response = await getCartOrderById(orderId, getAccessToken()); const body = response?.data?.data || response?.data || response; setSelectedOrder(Array.isArray(body) ? body[0] : body); }
                  catch (error) { toast.error(error?.response?.data?.message || 'Impossible de charger la commande'); setOrderDialogOpen(false); }
                  finally { setOrderDetailLoading(false); }
                }}>Voir le suivi</Button>
              </Card>;
            })}
          </div>}
        </section>
      </div>

      <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Détail de la commande</DialogTitle>
            <DialogDescription>État des transactions de vente associées à cette commande.</DialogDescription>
          </DialogHeader>
          {orderDetailLoading || !selectedOrder ? <div className="flex justify-center py-8"><Loader message="Chargement…" /></div> : <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2"><span className="font-medium">Statut global :</span><Badge>{(selectedOrder.status || selectedOrder.statut || 'PENDING').replaceAll('_', ' ')}</Badge></div>
            <div className="space-y-2">{(selectedOrder.items || selectedOrder.articles || []).map((item, index) => {
              const itemStatus = item.transactionStatus || item.status || '—';
              return <div key={item._id || item.transactionId || index} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 p-3">
                <div><div className="font-medium text-neutral-900">{item.productName || item.name || item.productId?.productName || 'Article'}</div><div className="text-sm text-neutral-500">Quantité : {item.quantite ?? item.quantity ?? '-'}{item.transactionId && <span> · Transaction {String(item.transactionId).slice(-8)}</span>}</div></div>
                <Badge className={itemStatus === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : itemStatus === 'PENDING' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-neutral-100 text-neutral-600 border-neutral-200'}>{itemStatus.replaceAll('_', ' ')}</Badge>
              </div>;
            })}</div>
            {(selectedOrder.status || selectedOrder.statut) === 'PENDING' && <div className="grid gap-2 border-t pt-4"><Label htmlFor="orderCancelMotif">Motif d’annulation (facultatif)</Label><Textarea id="orderCancelMotif" maxLength={500} rows={2} value={cancelMotif} onChange={(event) => setCancelMotif(event.target.value)} placeholder="Indiquez une raison si nécessaire" /></div>}
          </div>}
          <DialogFooter>
            {(selectedOrder?.status || selectedOrder?.statut) === 'PENDING' && <Button variant="destructive" disabled={orderActionLoading} onClick={async () => {
              setOrderActionLoading(true);
              try {
                const response = await cancelCartOrder(selectedOrder._id || selectedOrder.id || selectedOrder.orderId, cancelMotif.trim(), getAccessToken());
                if (response.status === 'partial_success') {
                  toast.warning(response.message || 'Certaines transactions restent en attente');
                  (response.errors || []).slice(0, 4).forEach((error) => toast.error(error.reason || 'Annulation impossible'));
                } else toast.success(response.message || 'Commande annulée');
                const refreshed = await getCartOrderById(selectedOrder._id || selectedOrder.id || selectedOrder.orderId, getAccessToken());
                const body = refreshed?.data?.data || refreshed?.data || refreshed;
                setSelectedOrder(Array.isArray(body) ? body[0] : body);
                await loadOrders();
              } catch (error) { toast.error(error?.response?.data?.message || 'Impossible d’annuler la commande'); }
              finally { setOrderActionLoading(false); }
            }}>{orderActionLoading ? 'Annulation…' : 'Annuler les articles en attente'}</Button>}
            <DialogClose asChild><Button variant="outline">Fermer</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Finaliser la commande</DialogTitle>
            <DialogDescription>Choisissez le site de livraison et ajoutez des observations</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="siteDestinationId">Site de livraison *</Label>
              <Select value={siteDestinationId} onValueChange={setSiteDestinationId}>
                <SelectTrigger id="siteDestinationId" className="bg-white">
                  <SelectValue placeholder="Sélectionner un site" />
                </SelectTrigger>
                <SelectContent>
                  {sites.length === 0 ? (
                    <div className="px-2 py-4 text-sm text-neutral-500 text-center">Aucun site de livraison disponible</div>
                  ) : (
                    sites.map(site => (
                      <SelectItem key={site._id || site.id} value={site._id || site.id}>
                        {site.siteName || site.name || site.siteAddress || site._id}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="observations">Observations (optionnel)</Label>
              <Textarea
                id="observations"
                value={observations}
                onChange={e => setObservations(e.target.value)}
                placeholder="Ajouter des observations pour la livraison"
                rows={3}
              />
            </div>
            <div className="border-t pt-4 space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-600">Articles</span>
                <span>{items.length}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Total</span>
                <span>{getTotalPrice().toLocaleString()} Ar</span>
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" status="inactive">Annuler</Button>
            </DialogClose>
            <Button color="default" status={checkoutLoading ? 'loading' : 'active'} disabled={checkoutLoading} onClick={handleCheckout}>
              {checkoutLoading && <Loader size="sm" className="border-white border-t-transparent shrink-0" />}
              Confirmer la commande
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
