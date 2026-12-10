import React, { useState } from 'react';
import InfoIcon from '@mui/icons-material/Info';
import AddHomeIcon from '@mui/icons-material/AddHome';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { Button } from '../ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import { formatThousands } from '../../utils/formatNumber';
import { getFullMediaUrl } from '../../services/media.service';
import { Loader } from '../ui/loader';

const renderEmail = (person) => {
  if (!person) return '-';
  if (typeof person === 'string') return person;
  return person.userEmail || person.email || person.userNickName || person.userName || person.name || '-';
};

export default function ActifsTable({ loading, actifs, isDesktop, onShowDetail, onOpenStockModal, onOpenSellModal, onVirerDroit }) {
  const [loadingStates, setLoadingStates] = useState({});

  if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement..." /></div>;
  if (!actifs || actifs.length === 0) return <div className="p-8 text-center text-neutral-400">Aucun actif trouvé</div>;

  const handleActionClick = async (actionType, itemId, actionFunction, item) => {
    setLoadingStates(prev => ({ ...prev, [`${actionType}-${itemId}`]: true }));
    try {
      if (actionFunction) {
        await actionFunction(item || itemId);
      }
    } catch (error) {
      console.error(`Error during ${actionType} action for item ${itemId}:`, error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [`${actionType}-${itemId}`]: false }));
    }
  };

  if (isDesktop) {
    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-xs text-neutral-600">Produit</TableHead>
              <TableHead className="text-xs text-neutral-600">Code</TableHead>
              <TableHead className="text-xs text-neutral-600">Image</TableHead>
              <TableHead className="text-xs text-neutral-600">Dépôt</TableHead>
              <TableHead className="text-xs text-neutral-600">Adresse dépôt</TableHead>
              {actifs.some(item => item.quantiteDetenue != null) ? (
                <>
                  <TableHead className="text-xs text-neutral-600 text-right">Quantité détenue</TableHead>
                  <TableHead className="text-xs text-neutral-600 text-right">Solde Actif − Passif</TableHead>
                </>
              ) : (
                <TableHead className="text-xs text-neutral-600 text-right">Qté</TableHead>
              )}
              <TableHead className="text-xs text-neutral-600">Détenteur</TableHead>
              <TableHead className="text-xs text-neutral-600 text-right p-4">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {actifs.map(item => {
              const itemId = item.id || item._id;
              return (
                <TableRow key={itemId || item.productId || JSON.stringify(item)}>
                  <TableCell className="text-sm truncate max-w-xs">{item.productName || '-'}</TableCell>
                  <TableCell className="text-sm text-neutral-500 truncate max-w-xs">{item.productCode || '-'}</TableCell>
                  <TableCell>
                    {item.productImage ? (
                      <img src={getFullMediaUrl(item.productImage)} className="w-12 h-12 rounded object-cover" />
                    ) : (
                      <span className="text-neutral-400">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm truncate max-w-xs">{item.depot || '-'}</TableCell>
                  <TableCell className="text-sm truncate max-w-xs">{item.depotAdresse || '-'}</TableCell>
                  {item.quantiteDetenue != null ? (
                    <>
                      <TableCell className="text-sm text-right">{formatThousands(item.quantiteDetenue)}</TableCell>
                      <TableCell className={`text-sm text-right ${Number(item.soldeActifPassif) < 0 ? 'text-red-600' : ''}`}>{formatThousands(item.soldeActifPassif)}</TableCell>
                    </>
                  ) : (
                    <TableCell className="text-sm text-right">{formatThousands(item.quantite)}</TableCell>
                  )}
                  <TableCell className="text-sm truncate max-w-xs">{renderEmail(item.detentaire)}</TableCell>
                  <TableCell className="text-sm text-right">
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex gap-2 justify-end">
                        {onShowDetail && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleActionClick('showDetail', itemId, onShowDetail, item)}
                            loading={loadingStates[`showDetail-${itemId}`]}
                          >
                            <InfoIcon className="w-5 h-5 text-violet-600" />
                          </Button>
                        )}
                        {onOpenStockModal && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleActionClick('openStockModal', itemId, onOpenStockModal, item)}
                            loading={loadingStates[`openStockModal-${itemId}`]}
                          >
                            <AddHomeIcon className="w-4 h-4 text-orange-500" /> Rajouter stock
                          </Button>
                        )}
                        {onOpenSellModal && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleActionClick('openSellModal', itemId, onOpenSellModal, item)}
                            loading={loadingStates[`openSellModal-${itemId}`]}
                          >
                            <LocalOfferIcon className="w-4 h-4 text-green-600" /> Mettre en vente
                          </Button>
                        )}
                      </div>
                      {onVirerDroit && (
                        <div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleActionClick('virerDroit', itemId, onVirerDroit, item)}
                            loading={loadingStates[`virerDroit-${itemId}`]}
                          >
                            <SwapHorizIcon className="w-4 h-4 text-blue-600" /> Virer droit
                          </Button>
                        </div>
                      )}
                    </div>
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
      {actifs.map(item => {
        const itemId = item.id || item._id;
        return (
          <div key={itemId || item.productId || JSON.stringify(item)} className="p-4 border rounded bg-white">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <div className="w-12 h-12 flex items-center justify-center bg-neutral-100 rounded overflow-hidden">
                  {item.productImage ? (
                    <img src={getFullMediaUrl(item.productImage)} alt={item.productName} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-neutral-400">-</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-neutral-900 truncate">{item.productName || '-'}</div>
                  <div className="text-xs text-neutral-500">{item.productCode || '-'}</div>
                  <div className="text-xs text-neutral-500 mt-1">{item.depot || '-'}</div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                {item.quantiteDetenue != null ? (
                  <>
                    <div className="text-sm font-medium text-neutral-900">Quantité détenue : {formatThousands(item.quantiteDetenue)}</div>
                    <div className={`text-sm font-medium ${Number(item.soldeActifPassif) < 0 ? 'text-red-600' : 'text-neutral-900'}`}>Solde Actif − Passif : {formatThousands(item.soldeActifPassif)}</div>
                  </>
                ) : (
                  <div className="text-sm font-medium text-neutral-900">Qté: {formatThousands(item.quantite)}</div>
                )}
                <div className="text-xs text-neutral-600">PU: {formatThousands(item.prixUnitaire)}</div>
                <div className="text-sm text-neutral-900 font-medium">Total: {formatThousands(item.valeurTotale)}</div>
                <div className="flex gap-2 mt-2">
                  {onShowDetail &&
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleActionClick('showDetail', itemId, onShowDetail, item)}
                      loading={loadingStates[`showDetail-${itemId}`]}
                    >
                      <InfoIcon className="w-4 h-4 text-violet-600" />
                    </Button>
                  }
                  {onOpenStockModal &&
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleActionClick('openStockModal', itemId, onOpenStockModal, item)}
                      loading={loadingStates[`openStockModal-${itemId}`]}
                    >
                      <AddHomeIcon className="w-4 h-4 text-orange-500" /> Rajouter stock
                    </Button>
                  }
                </div>
                {onOpenSellModal &&
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleActionClick('openSellModal', itemId, onOpenSellModal, item)}
                      loading={loadingStates[`openSellModal-${itemId}`]}
                    >
                      <LocalOfferIcon className="w-4 h-4 text-green-600" /> Mettre en vente
                    </Button>
                  </div>
                }
                {onVirerDroit &&
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleActionClick('virerDroit', itemId, onVirerDroit, item)}
                      loading={loadingStates[`virerDroit-${itemId}`]}
                    >
                      <SwapHorizIcon className="w-4 h-4 text-blue-600" /> Virer droit
                    </Button>
                  </div>
                }
              </div>
            </div>

          </div>
        );
      }
      )}
    </div>
  );
}
