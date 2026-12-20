import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Loader } from '../../components/ui/loader';
import { Label } from '../../components/ui/label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import useScreenType from '../../utils/useScreenType';
import { Badge } from '../../components/ui/badge';
import { formatThousands } from '../../utils/formatNumber';
import { getUserTransactions, createDepositsBulk } from '../../services/transaction.service';
import { getProfile } from '../../services/auth.service';
import usePageTitle from '../../utils/usePageTitle.jsx';
import { getFullMediaUrl } from '../../services/media.service';
import useDateFormat from '../../utils/useDateFormat.jsx';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import { toast } from 'sonner';
import { getUserByEmail, getUsers } from '../../services/user.service';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';
import { getMySites, getSitesByUser } from '../../services/site.service';
import { getQuantiteVendableBySite } from '../../services/actifs.service';
import { getAccessToken } from '../../services/token.service';
import { TransactionType, getTransactionStatusBadgeProps } from '../../constants/transaction.enums';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';
import { getApiErrorCode, getApiErrorStatus } from '../../utils/apiHelpers.js';
import { getQuantityStepString } from '../../utils/productPrecision.js';

const Depot = () => {
	const { user } = useAuth();
	const currentUserId = String(user?._id || user?.id || user?.sub || user?.userId || '');
	const dateFormat = useDateFormat();
	usePageTitle('Dépôt');

	// Historique dépôts
	const [actifs, setActifs] = useState([]);
	const [loading, setLoading] = useState(false);
	const [page, setPage] = useState(1);
	const [limit, setLimit] = useState(10);
	const [total, setTotal] = useState(0);

	// Formulaire dépôt
	const [allSites, setAllSites] = useState([]);
	const [detentaireSites, setDetentaireSites] = useState([]);
	const [productsOnSite, setProductsOnSite] = useState([]);
	const [maxTransferQty, setMaxTransferQty] = useState(null);
	const [loadingDetentaireSites, setLoadingDetentaireSites] = useState(false);
	const [loadingSiteProducts, setLoadingSiteProducts] = useState(false);

	const [transferForm, setTransferForm] = useState({
		actifId: '',
		productId: '',
		siteOrigineId: '',
		siteDestinationId: '',
		quantite: '',
		prixUnitaire: '',
		detentaire: '',
		detentaireCode: '',
		detentaireName: '',
		ayant_droit: '',
		observations: ''
	});

	// États pour les recherches - Site d'origine
	const [siteOriginSearch, setSiteOriginSearch] = useState('');
	const [siteOriginOpen, setSiteOriginOpen] = useState(false);
	const [siteOriginHighlighted, setSiteOriginHighlighted] = useState(0);

	// États pour les recherches - Produit
	const [productSearch, setProductSearch] = useState('');
	const [productOpen, setProductOpen] = useState(false);
	const [productHighlighted, setProductHighlighted] = useState(0);

	// États pour les recherches - Site de destination
	const [siteDestinationSearch, setSiteDestinationSearch] = useState('');
	const [siteDestinationOpen, setSiteDestinationOpen] = useState(false);
	const [siteDestinationHighlighted, setSiteDestinationHighlighted] = useState(0);
	// Estado para o formulário de transferência
	const [saving, setSaving] = useState(false);
	// Recherche du membre en cours via l'API
	const [memberLookupLoading, setMemberLookupLoading] = useState(false);
	const [memberNotFound, setMemberNotFound] = useState(false);
	const [memberSearchMode, setMemberSearchMode] = useState('id');
	const memberSearchCodeRef = useRef('');
	const [custodyError, setCustodyError] = useState('');
	// Données filtrées
	const filteredOriginSites = allSites.filter(site => site.siteName.toLowerCase().includes(siteOriginSearch.toLowerCase()));
	const filteredProducts = productsOnSite.filter(item => (item.productName || '').toLowerCase().includes(productSearch.toLowerCase()));
	const filteredDestinationSites = detentaireSites.filter(site => site.siteName.toLowerCase().includes(siteDestinationSearch.toLowerCase()));
	const isSelfDeposit = Boolean(
		transferForm.detentaire
		&& currentUserId
		&& String(transferForm.detentaire) === currentUserId
	);
	const selectedProduct = productsOnSite.find((item) => String(item?.productId?._id || item?.productId?.id || item?.productId || '') === String(transferForm.productId));

	const fetchActifs = async () => {
		setLoading(true);
		try {
			const token = getAccessToken() || localStorage.getItem('token');

			let userId = (user && (user._id || user.id));
			if (!userId) {
				try {
					const profile = await getProfile();
					userId = profile?._id || profile?.id;
				} catch (err) {
					console.debug('Impossible de récupérer le profil pour fetchActifs:', err);
				}
			}

			if (!userId) {
				setActifs([]);
				setTotal(0);
				return;
			}

			const params = {
				limit,
				page,
				type: TransactionType.DEPOT,
			};

			const res = await getUserTransactions(userId, params, token);
			const apiPayload = res?.data ?? res;
			let items = [];
			if (Array.isArray(apiPayload)) {
				items = apiPayload;
			} else if (Array.isArray(apiPayload?.data)) {
				items = apiPayload.data;
			} else {
				items = [];
			}

			const totalCount = Number(apiPayload?.total ?? apiPayload?.pagination?.total ?? items.length);
			setActifs(items);
			setTotal(Number.isFinite(totalCount) ? totalCount : 0);
		} catch (err) {
			setActifs([]);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchActifs();
	}, [page, limit]);

	// Charger les sites au montage
	useEffect(() => {
		getMySites().then(res => {
			const sites = res?.data || [];
			setAllSites(Array.isArray(sites) ? sites : []);
		});
	}, []);

	// Recherche à la demande d'un membre via son ID
	const resolveMemberByCode = async code => {
		setMemberLookupLoading(true);
		try {
			const res = await getUsers({ search: code, limit: 10 });
			const arr = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
			const member = arr.find(u => u && u.userId === code) || arr[0] || null;
			return member;
		} catch (error) {
			console.error('Erreur lors de la recherche du membre:', error);
			return null;
		} finally {
			setMemberLookupLoading(false);
		}
	};

	const resolveMemberByEmail = async email => {
		setMemberLookupLoading(true);
		try {
			const member = await getUserByEmail(email);
			return member;
		} catch (error) {
			console.error('Erreur lors de la recherche du membre par e-mail:', error);
			return null;
		} finally {
			setMemberLookupLoading(false);
		}
	};

	// Charger les sites du détentaire sélectionné
	useEffect(() => {
		if (transferForm.detentaire) {
			setLoadingDetentaireSites(true);
			getSitesByUser(transferForm.detentaire)
				.then(res => {
					let sites = [];
					if (Array.isArray(res)) {
						sites = res;
					} else if (res?.data && Array.isArray(res.data)) {
						sites = res.data;
					}
					setDetentaireSites(sites);
				})
				.catch(error => {
					console.error('Erreur lors de la récupération des sites du détentaire:', error);
					toast.error('Erreur lors du chargement des sites du détentaire');
					setDetentaireSites([]);
				})
				.finally(() => setLoadingDetentaireSites(false));
		} else {
			setDetentaireSites([]);
		}
	}, [transferForm.detentaire]);

	/* ================= ACTIONS ================= */

	const handleSelectSiteOrigine = async siteId => {
		setTransferForm(prev => ({
			...prev,
			siteOrigineId: siteId,
			productId: '',
			actifId: '',
			quantite: '',
			prixUnitaire: '',
			detentaire: '',
			detentaireCode: '',
			ayant_droit: '',
			siteDestinationId: '',
			observations: ''
		}));
		setMaxTransferQty(null);
		setLoadingSiteProducts(true);

		try {
			const res = await getQuantiteVendableBySite(siteId);
			let siteProducts = [];
			if (Array.isArray(res)) {
				siteProducts = res;
			} else if (res?.data && Array.isArray(res.data)) {
				siteProducts = res.data;
			}
			setProductsOnSite(siteProducts);
			if (siteProducts.length > 0) {
				toast.success(`${siteProducts.length} actif(s) chargé(s)`);
			} else {
				toast.info('Aucun actif sur ce site');
			}
		} catch (error) {
			console.error('Erreur lors de la récupération des actifs:', error);
			toast.error('Erreur lors du chargement des actifs du site');
			setProductsOnSite([]);
		} finally {
			setLoadingSiteProducts(false);
		}
	};

	const handleSelectProduct = productId => {
		const normalizeId = value => (typeof value === 'string' ? value : (value?._id || value?.id || ''));
		const actif = productsOnSite.find(item => String(normalizeId(item.productId)) === String(normalizeId(productId)));
		const resolvedProductId = normalizeId(actif?.productId) || normalizeId(productId);
		setTransferForm(prev => ({
			...prev,
			actifId: resolvedProductId,
			productId: resolvedProductId,
			quantite: '',
			prixUnitaire: actif?.prixUnitaire ?? '',
			detentaire: '',
			detentaireCode: '',
			ayant_droit: '',
		}));
		setMaxTransferQty(actif?.quantite ?? null);
	};

	const handleTransferSubmit = async e => {
		e.preventDefault();
		setCustodyError('');

		if (!transferForm.siteOrigineId || !transferForm.productId || !transferForm.quantite || !transferForm.siteDestinationId || !transferForm.detentaire) {
			toast.error('Veuillez remplir tous les champs obligatoires');
			return;
		}

		if (!Number.isFinite(Number(transferForm.quantite)) || Number(transferForm.quantite) <= 0) {
			toast.error('Veuillez saisir une quantité supérieure à 0');
			return;
		}

		try {
			setSaving(true);
			const token = getAccessToken();
			if (!token) {
				toast.error('Token d\'authentification manquant');
				return;
			}

			// Resolve ayant_droit: prefer currently authenticated user's id, fallback to profile, then form value
			let ayantDroitId = (user && (user._id || user.id || user.sub || user.userId)) || currentUserId;
			if (!ayantDroitId) {
				try {
					const profile = await getProfile();
					ayantDroitId = profile?._id || profile?.id || ayantDroitId;
				} catch (err) {
					console.debug('Impossible de récupérer le profil pour ayant_droit:', err);
				}
			}

			if (!ayantDroitId) {
				toast.error("Ayant droit introuvable");
				return;
			}

			const result = await createDepositsBulk([{
				detentaire: transferForm.detentaire,
				ayant_droit: ayantDroitId,
				productId: transferForm.productId,
				siteOrigineId: transferForm.siteOrigineId,
				siteDestinationId: transferForm.siteDestinationId,
				quantite: Number(transferForm.quantite),
				prixUnitaire: Number(transferForm.prixUnitaire),
				observations: transferForm.observations || '',
			}], token);

			toast.success(result?.message || 'Dépôt envoyé et en attente d’approbation.');
			setTransferForm({
				actifId: '',
				productId: '',
				siteOrigineId: '',
				siteDestinationId: '',
				quantite: '',
				prixUnitaire: '',
				detentaire: '',
				detentaireCode: '',
				detentaireName: '',
				ayant_droit: '',
				observations: ''
			});
			setProductsOnSite([]);
			setMaxTransferQty(null);
			await fetchActifs();
		} catch (error) {
			console.error('Erreur lors du transfert:', error);
			const message = getTransactionErrorMessage(error, 'Erreur lors du dépôt');
			const isCustodyError = getApiErrorStatus(error) === 403 || getApiErrorCode(error) === 'CUSTODY_RELATIONSHIP_REQUIRED';
			setCustodyError(isCustodyError ? message : '');
			toast.error(message);
		} finally {
			setSaving(false);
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
		<div className="px-4 md:px-6 mx-auto">
			{user && user.userValidated === false && (
				<UserNotValidatedBanner />
			)}

		<Tabs defaultValue="list">
			<TabsList>
				<TabsTrigger value="list" title="Historique de mes dépôts">Historique de mes dépôts</TabsTrigger>
				<TabsTrigger value="form" title="Formulaire de dépôt">Formulaire de dépôt</TabsTrigger>
				</TabsList>
				<TabsContent value="list" className="space-y-6">
					<div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
						<div>
							<h1 className="text-2xl text-neutral-900 mb-2">Mes Dépôts</h1>
							<p className="text-sm text-neutral-600">Historique de vos dépôts</p>
						</div>
					</div>

					<Card className="border-neutral-200 bg-white">
						<DepotTableOrList loading={loading} actifs={actifs} dateFormat={dateFormat} />
					</Card>

					<PaginationControls
						page={page}
						total={total}
						limit={limit}
						loading={loading}
						onPageChange={setPage}
						onLimitChange={setLimit}
						showLimitSelector
						limitLabel="Par page"
						className="mt-4"
					/>
				</TabsContent>

				<TabsContent value="form">
					<Card className="border-neutral-200 bg-white">
						<div className="px-4 pt-4">
							<h2 className="text-lg font-semibold text-neutral-900">Formulaire de dépôt</h2>
							<p className="text-sm text-neutral-600">Renseignez les informations pour déposer un actif.</p>
						</div>
						<form className="space-y-4 p-4" onSubmit={handleTransferSubmit}>
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								{/* 1. Site d'origine avec recherche */}
								<div className="space-y-2 md:col-span-2">
									<Label required>1. Site d'origine</Label>
									<div className="relative">
										<Input
											placeholder="Rechercher le site d'origine..."
											value={siteOriginSearch}
											onChange={e => { setSiteOriginSearch(e.target.value); setSiteOriginHighlighted(0); }}
											onFocus={() => { setSiteOriginOpen(true); setSiteOriginHighlighted(0); }}
											onBlur={() => setTimeout(() => setSiteOriginOpen(false), 150)}
											onKeyDown={(e) => {
												if (e.key === 'Escape') return setSiteOriginOpen(false);
												if (!siteOriginOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
													setSiteOriginOpen(true);
													e.preventDefault();
													return;
												}
												if (siteOriginOpen) {
													if (e.key === 'ArrowDown') {
														e.preventDefault();
														setSiteOriginHighlighted(i => Math.min(i + 1, Math.max(filteredOriginSites.length - 1, 0)));
													} else if (e.key === 'ArrowUp') {
														e.preventDefault();
														setSiteOriginHighlighted(i => Math.max(i - 1, 0));
													} else if (e.key === 'Enter') {
														e.preventDefault();
														const site = filteredOriginSites[siteOriginHighlighted];
														if (site) {
															handleSelectSiteOrigine(site._id);
															setSiteOriginSearch(site.siteName);
															setSiteOriginOpen(false);
														}
													}
												}
											}}
											className="w-full"
										/>
										{siteOriginOpen && (
											<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
												{filteredOriginSites.length > 0 ? (
													filteredOriginSites.map((site, idx) => (
														<button
															type="button"
															key={site._id}
															onMouseEnter={() => setSiteOriginHighlighted(idx)}
															onMouseDown={(e) => e.preventDefault()}
															onClick={() => {
																handleSelectSiteOrigine(site._id);
																setSiteOriginSearch(site.siteName);
																setSiteOriginOpen(false);
															}}
															className={`w-full text-left px-3 py-2 text-sm ${idx === siteOriginHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
														>
															{site.siteName} - {site.siteAddress || ''}
														</button>
													))
												) : (
													<div className="px-3 py-2 text-sm text-neutral-500">Aucun site trouvé</div>
												)}
											</div>
										)}
									</div>
								</div>

								{/* 2. Produit du site avec recherche */}
								{transferForm.siteOrigineId && (
									<div className="space-y-2 md:col-span-2">
										<Label required>2. Produit du site</Label>
										<div className="relative">
									<Input
										placeholder={loadingSiteProducts ? "Chargement..." : productsOnSite.length === 0 ? "Aucun produit disponible" : "Rechercher un produit..."}
										value={productSearch}
										onChange={e => { setProductSearch(e.target.value); setProductHighlighted(0); }}
										onFocus={() => { setProductOpen(true); setProductHighlighted(0); }}
										onBlur={() => setTimeout(() => setProductOpen(false), 150)}
										onKeyDown={(e) => {
											if (e.key === 'Escape') return setProductOpen(false);
											if (!productOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
												setProductOpen(true);
												e.preventDefault();
												return;
											}
											if (productOpen) {
												if (e.key === 'ArrowDown') {
													e.preventDefault();
													setProductHighlighted(i => Math.min(i + 1, Math.max(filteredProducts.length - 1, 0)));
												} else if (e.key === 'ArrowUp') {
													e.preventDefault();
													setProductHighlighted(i => Math.max(i - 1, 0));
												} else if (e.key === 'Enter') {
													e.preventDefault();
													const product = filteredProducts[productHighlighted];
													if (product) {
														handleSelectProduct(product.productId);
														setProductSearch(product.productName);
														setProductOpen(false);
													}
												}
											}
										}}
										className="w-full"
										disabled={productsOnSite.length === 0 || loadingSiteProducts}
											/>
											{productOpen && filteredProducts.length > 0 && (
												<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
													{filteredProducts.map((item, idx) => (
														<button
															type="button"
															key={item.productId}
															onMouseEnter={() => setProductHighlighted(idx)}
															onMouseDown={(e) => e.preventDefault()}
															onClick={() => {
																handleSelectProduct(item.productId);
																setProductSearch(item.productName);
																setProductOpen(false);
															}}
															className={`w-full text-left px-3 py-2 text-sm ${idx === productHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
														>
															{item.productName || '-'} - Qté: {formatThousands(item.quantite)}
														</button>
													))}
												</div>
											)}
										</div>
									</div>
								)}

								{/* 3. Quantité et Prix unitaire */}
								{transferForm.productId && (
									<>
										<div className="space-y-2">
											<Label required>3. Quantité (Stock disponible: {formatThousands(maxTransferQty || 0)})</Label>
											<Input
												name="quantite"
												value={transferForm.quantite}
												onChange={e => {
													const qty = Number(e.target.value);
													if (qty <= (maxTransferQty || 0) || e.target.value === '') {
														setTransferForm(f => ({ ...f, quantite: e.target.value }));
													}
												}}
												required
											placeholder="Quantité à transférer"
											className="border-neutral-300"
											type="number"
											min="0"
																	step={getQuantityStepString(selectedProduct)}
											max={maxTransferQty || undefined}
											/>
										</div>
										{/* <div className="space-y-2">
											<Label required>3. Prix unitaire</Label>
											<Input
												name="prixUnitaire"
												value={transferForm.prixUnitaire ? formatThousands(transferForm.prixUnitaire) : ''}
												readOnly
												disabled
												required
												placeholder="Défini automatiquement"
												className="border-neutral-300 bg-neutral-100"
												type="text"
											/>
										</div> */}
									</>
								)}

								{/* 4. Détenteur par ID (style parrain) */}
								{transferForm.productId && (
									<div className="space-y-2">
										<Label required>4. Détenteur</Label>
										<div className={`rounded-md p-2 ${memberNotFound ? 'border border-red-400 bg-red-50' : ''}`}>
											<div className="space-y-2">
												<MemberIdLookupInput
													placeholder="ID du membre (8 caractères) ou e-mail"
													value={transferForm.detentaireCode}
													emailLookupLoading={memberLookupLoading}
													searchMode={memberSearchMode}
													onSearchModeChange={setMemberSearchMode}
													onSearch={(value, mode) => {
														const inputValue = String(value || '').trim();
														if (mode === 'email') {
															const search = inputValue.toLowerCase();
															memberSearchCodeRef.current = search;
															setMemberNotFound(false);
															setTransferForm(prev => ({ ...prev, detentaire: '', detentaireName: '' }));
															resolveMemberByEmail(search).then(found => {
																if (memberSearchCodeRef.current !== search) return;
																if (!found) {
																	setMemberNotFound(true);
																	return;
																}
																const fullName = ([found.userName, found.userFirstname].filter(Boolean).join(' ') || found.userNickName || '');
																setTransferForm(prev => ({ ...prev, detentaire: found._id, detentaireName: fullName }));
															});
															return;
														}
														const code = inputValue.toUpperCase();
														if (code.length !== 8) return;
														memberSearchCodeRef.current = code;
														setMemberNotFound(false);
														resolveMemberByCode(code).then(found => {
															if (memberSearchCodeRef.current !== code) return;
															if (!found) {
																setMemberNotFound(true);
																setTransferForm(prev => ({ ...prev, detentaire: '', detentaireName: '' }));
																return;
															}
															const foundName = ([found.userName, found.userFirstname].filter(Boolean).join(' ') || found.userNickName || '');
															setTransferForm(prev => ({ ...prev, detentaire: found._id, detentaireName: foundName }));
														});
													}}
													onChange={e => {
														const rawValue = e.target.value;
														const val = memberSearchMode === 'email' ? rawValue : rawValue.toUpperCase();
														const code = (val || '').trim();
														memberSearchCodeRef.current = memberSearchMode === 'email' ? code.toLowerCase() : code;
														setMemberNotFound(false);
														setTransferForm(prev => ({
															...prev,
															detentaireCode: val,
															detentaire: '',
															detentaireName: '',
														}));
													}}
													className={`border-neutral-300 ${memberNotFound ? 'border-red-400 bg-white' : ''}`}
												/>
												<div className="flex items-center justify-between text-xs">
													{memberLookupLoading ? (
														<span className="text-neutral-400" />
													) : transferForm.detentaireName ? (
														<span className="text-emerald-600">Code valide</span>
													) : memberNotFound ? (
														<span className="text-red-600">Code invalide</span>
													) : (transferForm.detentaireCode && !transferForm.detentaireCode.includes('@') && transferForm.detentaireCode.length !== 8) ? (
														<span className="text-amber-600">Le code doit contenir exactement 8 caractères</span>
													) : (
														<span className="text-neutral-500" />
													)}
													<span className="text-neutral-400">{(transferForm.detentaireCode || '').length}/8</span>
												</div>
												<div className="relative">
													<Input
														placeholder={memberNotFound ? 'Membre non trouvé' : 'Nom du détenteur'}
														value={transferForm.detentaireName}
														readOnly
														disabled={memberLookupLoading}
														className={`border-neutral-300 bg-neutral-100 text-neutral-700 pr-9 ${memberNotFound ? 'border-red-400 text-red-600' : ''}`}
													/>
													{memberLookupLoading && (
														<Loader size="sm" className="absolute right-2.5 top-1/2 -translate-y-1/2 border-neutral-400 border-t-transparent shrink-0" />
													)}
												</div>
												{memberNotFound && (
													<p className="text-xs text-red-600">Aucun membre trouvé avec cet ID. Vérifiez l'ID membre et le nom du membre.</p>
												)}
												{!memberLookupLoading && !memberNotFound && transferForm.detentaireName && (
													<p className="text-xs text-emerald-600">Membre trouvé</p>
												)}
												{isSelfDeposit && (
													<p className="text-xs text-blue-700">
														Le détenteur et l’ayant droit sont identiques : aucun passif ne sera créé. Les champs nécessaires au dépôt restent actifs.
													</p>
												)}
											</div>
										</div>
									</div>
								)}

								{/* 4. Ayant droit avec recherche */}
								{/* {transferForm.productId && (
									<div className="space-y-2">
									<Label required>4. Ayant droit</Label>
										<div className="relative">
											<Input
												placeholder="Rechercher l'ayant droit..."
												value={ayantDroitSearch}
												onChange={e => { setAyantDroitSearch(e.target.value); setAyantDroitHighlighted(0); }}
												onFocus={() => { setAyantDroitOpen(true); setAyantDroitHighlighted(0); }}
												onBlur={() => setTimeout(() => setAyantDroitOpen(false), 150)}
												onKeyDown={(e) => {
													if (e.key === 'Escape') return setAyantDroitOpen(false);
													if (!ayantDroitOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
														setAyantDroitOpen(true);
														e.preventDefault();
														return;
													}
													if (ayantDroitOpen) {
														if (e.key === 'ArrowDown') {
															e.preventDefault();
															setAyantDroitHighlighted(i => Math.min(i + 1, Math.max(filteredAyantDroits.length - 1, 0)));
														} else if (e.key === 'ArrowUp') {
															e.preventDefault();
															setAyantDroitHighlighted(i => Math.max(i - 1, 0));
														} else if (e.key === 'Enter') {
															e.preventDefault();
															const user = filteredAyantDroits[ayantDroitHighlighted];
															if (user) {
																setTransferForm(f => ({ ...f, ayant_droit: user._id }));
																setAyantDroitSearch(user.name);
																setAyantDroitOpen(false);
															}
														}
													}
												}}
												className="w-full"
											/>
											{ayantDroitOpen && (
												<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
													{filteredAyantDroits.length > 0 ? (
														filteredAyantDroits.map((user, idx) => (
															<button
																type="button"
																key={user._id}
																onMouseEnter={() => setAyantDroitHighlighted(idx)}
																onClick={() => {
																	setTransferForm(f => ({ ...f, ayant_droit: user._id }));
																	setAyantDroitSearch(user.name);
																	setAyantDroitOpen(false);
																}}
																className={`w-full text-left px-3 py-2 text-sm ${idx === ayantDroitHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
															>
																{user.name}
															</button>
														))
													) : (
														<div className="px-3 py-2 text-sm text-neutral-500">Aucun utilisateur trouvé</div>
													)}
												</div>
											)}
										</div>
									</div>
								)} */}

								{/* 5. Site de destination avec recherche */}
								{transferForm.productId && (
									<div className="space-y-2 md:col-span-2">
									<Label required>5. Site de destination</Label>
										<div className="relative">
									<Input
										placeholder={loadingDetentaireSites ? "Chargement..." : "Rechercher le site de destination..."}
										value={siteDestinationSearch}
										onChange={e => { setSiteDestinationSearch(e.target.value); setSiteDestinationHighlighted(0); }}
										onFocus={() => { setSiteDestinationOpen(true); setSiteDestinationHighlighted(0); }}
										onBlur={() => setTimeout(() => setSiteDestinationOpen(false), 150)}
										onKeyDown={(e) => {
											if (e.key === 'Escape') return setSiteDestinationOpen(false);
											if (!siteDestinationOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
												setSiteDestinationOpen(true);
												e.preventDefault();
												return;
											}
											if (siteDestinationOpen) {
												if (e.key === 'ArrowDown') {
													e.preventDefault();
													setSiteDestinationHighlighted(i => Math.min(i + 1, Math.max(filteredDestinationSites.length - 1, 0)));
												} else if (e.key === 'ArrowUp') {
													e.preventDefault();
													setSiteDestinationHighlighted(i => Math.max(i - 1, 0));
												} else if (e.key === 'Enter') {
													e.preventDefault();
													const site = filteredDestinationSites[siteDestinationHighlighted];
													if (site) {
														setTransferForm(f => ({ ...f, siteDestinationId: site._id }));
														setSiteDestinationSearch(site.siteName);
														setSiteDestinationOpen(false);
													}
												}
											}
										}}
										className="w-full"
										disabled={loadingDetentaireSites || detentaireSites.length === 0}
											/>
											{siteDestinationOpen && (
												<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
													{filteredDestinationSites.length > 0 ? (
														filteredDestinationSites.map((site, idx) => (
															<button
																type="button"
																key={site._id}
																onMouseEnter={() => setSiteDestinationHighlighted(idx)}
																onMouseDown={(e) => e.preventDefault()}
																onClick={() => {
																	setTransferForm(f => ({ ...f, siteDestinationId: site._id }));
																	setSiteDestinationSearch(site.siteName);
																	setSiteDestinationOpen(false);
																}}
																className={`w-full text-left px-3 py-2 text-sm ${idx === siteDestinationHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
															>
																{site.siteName}
															</button>
														))
													) : (
														<div className="px-3 py-2 text-sm text-neutral-500">Aucun site trouvé</div>
													)}
												</div>
											)}
										</div>
									</div>
								)}

								{/* 6. Observation */}
								{transferForm.productId && (
									<div className="space-y-2 md:col-span-2">
										<Label>6. Observation</Label>
										<Input
											name="observations"
											value={transferForm.observations}
											onChange={e => setTransferForm(f => ({ ...f, observations: e.target.value }))}
											placeholder="Observation"
											className="border-neutral-300"
										/>
									</div>
								)}
							</div>

							{custodyError && (
								<div className="flex flex-col gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
									<p>{custodyError}</p>
									<Button asChild size="sm" color="default" className="w-full shrink-0 sm:w-auto">
										<Link to="/mes-depositaires?demande=1">Ouvrir Mes dépositaires</Link>
									</Button>
								</div>
							)}

							<div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
							<Button variant="outline" type="button" className="w-full sm:w-auto" onClick={() => {
									setTransferForm({
										actifId: '',
										productId: '',
										siteOrigineId: '',
										siteDestinationId: '',
										quantite: '',
										prixUnitaire: '',
										detentaire: '',
										detentaireCode: '',
										detentaireName: '',
										ayant_droit: '',
										observations: ''
									});
									setSiteOriginSearch('');
									setProductSearch('');
									setSiteDestinationSearch('');
									setProductsOnSite([]);
									setMaxTransferQty(null);
								}}>
									Annuler
								</Button>
							<Button
								variant="default"
								status={saving ? 'loading' : 'active'}
								color="default"
								type="submit"
								className="w-full sm:w-auto"
								disabled={!transferForm.siteOrigineId || !transferForm.productId || !transferForm.quantite || !transferForm.siteDestinationId || !transferForm.detentaire}
							>
								{saving && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Valider le dépôt
							</Button>
							</div>
						</form>
					</Card>
				</TabsContent>
			</Tabs>
		</div>
	);
};

export default Depot;

function DepotTableOrList({ loading, actifs, dateFormat }) {
	const { isDesktop } = useScreenType();

	if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement..." /></div>;
	if (!actifs || actifs.length === 0) return <div className="p-8 text-center text-neutral-400">Aucun dépôt trouvé</div>;

	if (isDesktop) {
		return (
			<div className="overflow-x-auto">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead className="text-xs text-neutral-600">Produit</TableHead>
							<TableHead className="text-xs text-neutral-600">Image</TableHead>
							<TableHead className="text-xs text-neutral-600">Opérateur</TableHead>
							<TableHead className="text-xs text-neutral-600">Détenteur</TableHead>
							<TableHead className="text-xs text-neutral-600">Ayant droit</TableHead>
							<TableHead className="text-xs text-neutral-600">Site origine</TableHead>
							<TableHead className="text-xs text-neutral-600">Site destination</TableHead>
							<TableHead className="text-xs text-neutral-600 text-right">Quantité</TableHead>
							{/* <TableHead className="text-xs text-neutral-600 text-right">Prix unitaire</TableHead> */}
							<TableHead className="text-xs text-neutral-600">Validation</TableHead>
							<TableHead className="text-xs text-neutral-600">Date</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{actifs.map((item) => {
							const statusBadge = getTransactionStatusBadgeProps(item?.status, { isValide: item?.isValide });
							const validationText = statusBadge.label;
							const validationClass = statusBadge.className;

							const operatorName = item.initiatorId?.userNickName || item.initiatorId?.userName || item.operatorId?.userNickName || item.operatorId?.userName || '-';
							const detenteurName = item.recipientId?.userNickName || item.recipientId?.userName || (typeof item.detentaire === 'string' ? item.detentaire : (item.detentaire?.userNickName || item.detentaire?.userName)) || '-';
							const ayantDroitName = item.ayant_droit?.userNickName || item.ayant_droit?.userName || item.initiatorId?.userNickName || item.initiatorId?.userName || (typeof item.ayant_droit === 'string' ? item.ayant_droit : '-') ;

							const dateToShow = item.approvedAt || item.createdAt;

							return (
								<TableRow key={item._id}>
									<TableCell className="text-sm truncate max-w-xs">{item.productId?.productName || '-'}</TableCell>
									<TableCell>
										{item.productId?.productImage ? (
											<img src={getFullMediaUrl(item.productId.productImage)} alt={item.productId.productName} className="w-12 h-12 object-cover rounded" />
										) : (
											<span className="text-neutral-400">-</span>
										)}
									</TableCell>
									<TableCell className="text-sm truncate max-w-xs">{operatorName}</TableCell>
									<TableCell className="text-sm truncate max-w-xs">{detenteurName}</TableCell>
									<TableCell className="text-sm truncate max-w-xs">{ayantDroitName}</TableCell>
									<TableCell className="text-sm truncate max-w-xs">{item.siteOrigineId?.siteName || '-'}</TableCell>
									<TableCell className="text-sm truncate max-w-xs">{item.siteDestinationId?.siteName || '-'}</TableCell>
									<TableCell className="text-sm text-right">{item.quantite !== undefined && item.quantite !== null ? formatThousands(item.quantite) : '-'}</TableCell>
									{/* <TableCell className="text-sm text-right">{item.prixUnitaire !== undefined && item.prixUnitaire !== null ? formatThousands(item.prixUnitaire) : '-'}</TableCell> */}
									<TableCell className="text-sm"><Badge className={`text-xs ${validationClass} px-2 py-0.5 rounded`}>{validationText}</Badge></TableCell>
									<TableCell className="text-sm">{dateToShow ? dateFormat(dateToShow) : '-'}</TableCell>
								</TableRow>
							);
						})}
					</TableBody>
				</Table>
			</div>
		);
	}

	// Mobile cards — même pattern que Actifs/Passifs
	return (
		<div className="space-y-4 p-4">
			{actifs.map((item) => {
				const statusBadge = getTransactionStatusBadgeProps(item?.status, { isValide: item?.isValide });
				const validationText = statusBadge.label;
				const validationClass = statusBadge.className;

				const produit = item.productId?.productName || '-';
				const operatorName = item.initiatorId?.userNickName || item.initiatorId?.userName || item.operatorId?.userNickName || item.operatorId?.userName || '-';
				const detenteurName = item.recipientId?.userNickName || item.recipientId?.userName || (typeof item.detentaire === 'string' ? item.detentaire : (item.detentaire?.userNickName || item.detentaire?.userName)) || '-';
				const ayantDroitName = item.ayant_droit?.userNickName || item.ayant_droit?.userName || item.initiatorId?.userNickName || item.initiatorId?.userName || (typeof item.ayant_droit === 'string' ? item.ayant_droit : '-');
				const siteOrigine = item.siteOrigineId?.siteName || '-';
				const siteDestination = item.siteDestinationId?.siteName || '-';
				const dateToShow = item.approvedAt || item.createdAt;

				return (
					<Card key={item._id} className="p-4">
						<div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
							<div className="flex items-center gap-4 min-w-0">
								<div className="w-12 h-12 flex items-center justify-center bg-neutral-100 rounded overflow-hidden shrink-0">
									{item.productId?.productImage ? (
										<img src={getFullMediaUrl(item.productId.productImage)} alt={item.productId.productName} className="w-full h-full object-cover" />
									) : (
										<span className="text-neutral-400">-</span>
									)}
								</div>
								<div className="min-w-0">
									<div className="font-medium text-neutral-900 truncate">{produit}</div>
									<div className="text-xs text-neutral-500 truncate">{siteOrigine} → {siteDestination}</div>
								</div>
							</div>
							<div className="flex flex-col sm:items-end gap-2">
								<div className="text-xs text-neutral-700 text-right">
									<div className="font-semibold">Quantité</div>
									<div>{item.quantite !== undefined && item.quantite !== null ? formatThousands(item.quantite) : '-'}</div>
								</div>
								<div className="flex flex-wrap gap-1 sm:justify-end">
									<Badge className={`text-xs ${validationClass} px-2 py-0.5 rounded`}>{validationText}</Badge>
								</div>
								<div className="text-xs text-neutral-600">Opérateur: {operatorName}</div>
								<div className="text-xs text-neutral-600">Détenteur: {detenteurName}</div>
								<div className="text-xs text-neutral-600">Ayant droit: {ayantDroitName}</div>
								<div className="text-xs text-neutral-500">{dateToShow ? dateFormat(dateToShow) : '-'}</div>
							</div>
						</div>
					</Card>
				);
			})}
		</div>
	);
}
