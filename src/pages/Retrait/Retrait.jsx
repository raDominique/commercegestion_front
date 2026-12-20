import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Card } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Label } from '../../components/ui/label';
import { Loader } from '../../components/ui/loader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Input } from '../../components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../../components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../../components/ui/table';
import useScreenType from '../../utils/useScreenType';
import { Badge } from '../../components/ui/badge';
import { formatThousands } from '../../utils/formatNumber';
import { getUserTransactions, createReturnsBulk, getWithdrawable, withdrawAll } from '../../services/transaction.service';
import { getFullMediaUrl } from '../../services/media.service';
import { getUserByEmail, getUsers } from '../../services/user.service';
import { getMySites, getSitesByUser } from '../../services/site.service';
import { getMyDeposits } from '../../services/actifs.service';
import usePageTitle from '../../utils/usePageTitle.jsx';
import useDateFormat from '../../utils/useDateFormat.jsx';
import { useAuth } from '../../context/AuthContext';
import UserNotValidatedBanner from '../../components/commons/UserNotValidatedBanner.jsx';
import PaginationControls from '../../components/commons/PaginationControls.jsx';
import { MemberIdLookupInput } from '../../components/commons/MemberIdLookupInput.jsx';
import { getProfile } from '../../services/auth.service.js';
import { getAccessToken } from '../../services/token.service';
import { toast } from 'sonner';
import { TransactionType, getTransactionStatusBadgeProps } from '../../constants/transaction.enums';
import { getTransactionErrorMessage } from '../../utils/transactionErrors.js';
import { getQuantityStepString } from '../../utils/productPrecision.js';

const Retrait = () => {
	const { user } = useAuth();
	const currentUserId = String(user?._id || user?.id || user?.sub || user?.userId || '');
	const dateFormat = useDateFormat();
	const { isDesktop } = useScreenType();
	usePageTitle('Retrait');
	const location = useLocation();
	const isIntegralRoute = location.pathname === '/retrait-integral';

	const [activeTab, setActiveTab] = useState(isIntegralRoute ? 'integral' : 'list');

	useEffect(() => {
		setActiveTab(isIntegralRoute ? 'integral' : 'list');
	}, [isIntegralRoute]);
	const [integralSelf, setIntegralSelf] = useState(true);
	const [integralHolderId, setIntegralHolderId] = useState('');
	const [integralHolderCode, setIntegralHolderCode] = useState('');

	// États pour l'historique
	const [passifs, setPassifs] = useState([]);
	const [loading, setLoading] = useState(false);
	const [page, setPage] = useState(1);
	const [limit, setLimit] = useState(10);
	const [total, setTotal] = useState(0);

	// États pour le formulaire de retrait
	const [detentaireSites, setDetentaireSites] = useState([]);
	const [productsOnSite, setProductsOnSite] = useState([]);
	const [maxWithdrawalQty, setMaxWithdrawalQty] = useState(null);

	useEffect(() => {
		if (activeTab === 'integral') {
			setIntegralHolderId(integralSelf ? currentUserId : integralHolderId);
			getMySites({ limit: 100, page: 1 }).then((res) => {
				const data = Array.isArray(res?.data?.data) ? res.data.data : Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
				setIntegralDestinationSites(data);
				if (data.length && !integralSiteDestinationId) setIntegralSiteDestinationId(data[0]._id);
			}).catch(() => {});
		}
	}, [activeTab]);
	useEffect(() => {
		if (integralSelf) setIntegralHolderId(currentUserId);
	}, [integralSelf, currentUserId]);

	// Charger automatiquement l'aperçu d'auto-retrait intégral à l'ouverture de l'onglet
	useEffect(() => {
		if (activeTab !== 'integral' || !integralSelf || !currentUserId) return undefined;
		let mounted = true;
		const token = getAccessToken();
		setIntegralLoading(true);
		setIntegralPreview(null);
		getWithdrawable(currentUserId, {}, token)
			.then((res) => { if (mounted) setIntegralPreview(res); })
			.catch(() => { if (mounted) toast.error("Erreur lors du chargement de l'aperçu"); })
			.finally(() => { if (mounted) setIntegralLoading(false); });
		return () => { mounted = false; };
	}, [activeTab, integralSelf, currentUserId]);
	const [integralSiteDestinationId, setIntegralSiteDestinationId] = useState('');
	const [integralObservations, setIntegralObservations] = useState('');
	const [integralPreview, setIntegralPreview] = useState(null);
	const [integralLoading, setIntegralLoading] = useState(false);
	const [integralExecuting, setIntegralExecuting] = useState(false);
	const [integralDestinationSites, setIntegralDestinationSites] = useState([]);

	useEffect(() => {
		if (activeTab === 'integral' && maxWithdrawalQty != null) {
			setWithdrawalForm((f) => ({ ...f, quantite: String(maxWithdrawalQty) }));
		}
	}, [activeTab, maxWithdrawalQty]);
	const [withdrawalForm, setWithdrawalForm] = useState({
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

	// Résolution du détenteur à partir de son code membre
	const [memberLookupLoading, setMemberLookupLoading] = useState(false);
	const [memberNotFound, setMemberNotFound] = useState(false);
	const [memberSearchMode, setMemberSearchMode] = useState('id');
	const memberSearchCodeRef = useRef('');

	// États pour les recherches - Site d'origine
	const [siteOriginSearch, setSiteOriginSearch] = useState('');
	const [siteOriginOpen, setSiteOriginOpen] = useState(false);
	const [siteOriginHighlighted, setSiteOriginHighlighted] = useState(0);

	// États pour les recherches - Produit
	const [productSearch, setProductSearch] = useState('');
	const [productOpen, setProductOpen] = useState(false);
	const [productHighlighted, setProductHighlighted] = useState(0);

	// États pour les recherches - Site d'arrivée (destination du retrait)
	const [destinationSites, setDestinationSites] = useState([]);
	const [destinationSitesLoading, setDestinationSitesLoading] = useState(false);
	const [siteDestinationSearch, setSiteDestinationSearch] = useState('');
	const [siteDestinationOpen, setSiteDestinationOpen] = useState(false);
	const [siteDestinationHighlighted, setSiteDestinationHighlighted] = useState(0);

	// État pour les transferts
	const [saving, setSaving] = useState(false);

	// Données filtrées (défensif pour éviter les valeurs undefined)
	const filteredOriginSites = detentaireSites.filter(site => (site?.siteName || '').toLowerCase().includes((siteOriginSearch || '').toLowerCase()));
	const filteredProducts = productsOnSite.filter(item => ((item?.productId?.productName || '').toLowerCase()).includes((productSearch || '').toLowerCase()));
	const selectedWithdrawalProduct = productsOnSite.find((item) => String(item?.productId?._id || item?.productId?.id || item?.productId || '') === String(withdrawalForm.productId));

	const filteredDestinationSites = destinationSites.filter(site => (site?.siteName || '').toLowerCase().includes((siteDestinationSearch || '').toLowerCase()));

	// Récupérer l'historique des retraits
	const fetchPassifs = async () => {
		setLoading(true);
		try {
			const token = getAccessToken() || localStorage.getItem('token');

			let userId = (user && (user._id || user.id));
			if (!userId) {
				try {
					const profile = await getProfile();
					userId = profile?._id || profile?.id;
				} catch (err) {
					console.debug('Impossible de récupérer le profil pour fetchPassifs:', err);
				}
			}

			if (!userId) {
				setPassifs([]);
				setTotal(0);
				return;
			}

			const params = { limit, page, type: TransactionType.RETRAIT };
			const res = await getUserTransactions(userId, params, token);

			const payload = res?.data ?? res;
			let items = [];
			if (Array.isArray(payload?.data)) {
				items = payload.data;
			} else if (Array.isArray(payload)) {
				items = payload;
			} else {
				items = [];
			}

			const totalCount = Number(payload?.total ?? payload?.pagination?.total ?? items.length);
			setPassifs(items);
			setTotal(Number.isFinite(totalCount) ? totalCount : 0);
		} catch (err) {
			setPassifs([]);
		} finally {
			setLoading(false);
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

	useEffect(() => {
		fetchPassifs();
	}, [page, limit]);

	const resolveMemberByCode = async code => {
		setMemberLookupLoading(true);
		try {
			const res = await getUsers({ search: code, limit: 10 });
			const users = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
			const member = users.find(item => item?.userId === code) || users[0] || null;
			return member;
		} catch (error) {
			console.error('Erreur lors de la recherche du membre:', error);
			return null;
		} finally {
			setMemberLookupLoading(false);
		}
	};

	// Charger les sites du détentaire sélectionné
	useEffect(() => {
		if (withdrawalForm.detentaire) {
			getSitesByUser(withdrawalForm.detentaire)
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
					console.error('Erreur lors de la récupération des sites du détenteur:', error);
					toast.error('Erreur lors du chargement des sites du détenteur');
					setDetentaireSites([]);
				});
		} else {
			setDetentaireSites([]);
		}
	}, [withdrawalForm.detentaire]);

	// Charger les sites de l'ayant-droit (utilisateur connecté) pour le site d'arrivée du retrait
	useEffect(() => {
		let mounted = true;
		setDestinationSitesLoading(true);
		getMySites({ limit: 100, page: 1 })
			.then(res => {
				if (mounted) setDestinationSites(Array.isArray(res?.data) ? res.data : []);
			})
			.catch(error => {
				console.error("Erreur lors de la récupération des sites d'arrivée:", error);
				if (mounted) setDestinationSites([]);
			})
			.finally(() => {
				if (mounted) setDestinationSitesLoading(false);
			});
		return () => { mounted = false; };
	}, []);

	/* ================= ACTIONS ================= */

	const handleSelectSiteOrigine = async siteId => {
		setWithdrawalForm(prev => ({
			...prev,
			siteOrigineId: siteId,
			productId: '',
			actifId: '',
			quantite: '',
			siteDestinationId: '',
			observations: ''
		}));
		setMaxWithdrawalQty(null);
		setSiteDestinationSearch('');
		setSiteDestinationHighlighted(0);

		try {
			const res = await getMyDeposits({ detenteurId: withdrawalForm.detentaire, siteId, limit: 100 });
			let siteProducts = [];
			if (Array.isArray(res)) {
				siteProducts = res;
			} else if (Array.isArray(res?.data)) {
				siteProducts = res.data;
			} else if (Array.isArray(res?.data?.data)) {
				siteProducts = res.data.data;
			}
			setProductsOnSite(siteProducts);
			if (siteProducts.length > 0) {
				toast.success(`${siteProducts.length} actif(s) chargé(s)`);
			} else {
				toast.info('Aucun actif déposé sur ce site');
			}
		} catch (error) {
			console.error('Erreur lors de la récupération des actifs:', error);
			toast.error('Erreur lors du chargement des actifs du site');
			setProductsOnSite([]);
		}
	};

	const handleSelectProduct = productId => {
		const actif = productsOnSite.find(item => (item.productId?._id ?? item.productId) === (productId?._id ?? productId));
		const productIdValue = (productId?._id ?? productId) || '';
		setWithdrawalForm(prev => ({
			...prev,
			actifId: productIdValue,
			productId: productIdValue,
			quantite: '',
			prixUnitaire: actif?.prixUnitaire || '',
		}));
		setMaxWithdrawalQty(actif?.quantite || null);
	};

	const handleWithdrawalSubmit = async e => {
		e.preventDefault();

		if (!withdrawalForm.detentaire || !withdrawalForm.siteOrigineId || !withdrawalForm.productId || !withdrawalForm.quantite || !withdrawalForm.siteDestinationId) {
			toast.error('Veuillez remplir tous les champs obligatoires');
			return;
		}

		if (!Number.isFinite(Number(withdrawalForm.quantite)) || Number(withdrawalForm.quantite) <= 0) {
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
			let ayantDroitId = (user && (user._id || user.id)) || withdrawalForm.ayant_droit;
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

			const result = await createReturnsBulk([{
				detentaire: withdrawalForm.detentaire,
				ayant_droit: ayantDroitId,
				productId: withdrawalForm.productId,
				siteOrigineId: withdrawalForm.siteOrigineId,
				siteDestinationId: withdrawalForm.siteDestinationId,
				quantite: Number(withdrawalForm.quantite),
				prixUnitaire: withdrawalForm.prixUnitaire !== '' ? Number(withdrawalForm.prixUnitaire) : null,
				observations: withdrawalForm.observations || '',
			}], token);
			setWithdrawalForm({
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
			setDetentaireSites([]);
			setProductsOnSite([]);
			setMaxWithdrawalQty(null);
			setSiteOriginSearch('');
			setProductSearch('');
			setSiteDestinationSearch('');
			setSiteDestinationHighlighted(0);
			toast.success(result?.message || 'Retrait envoyé et en attente d’approbation.');
			await fetchPassifs();
		} catch (error) {
			console.error('Erreur lors du retrait du stock:', error);
			toast.error(getTransactionErrorMessage(error, 'Erreur lors du retrait'));
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="px-4 md:px-6 mx-auto">
			{user && user.userValidated === false ? (
				<UserNotValidatedBanner />
			) : (
				<>
				{!isIntegralRoute && (
				<Tabs value={activeTab} onValueChange={setActiveTab}>
					<TabsList>
						<TabsTrigger value="list" title="Historique de mes retraits">Historique de mes retraits</TabsTrigger>
						<TabsTrigger value="form" title="Formulaire de retrait">Formulaire de retrait</TabsTrigger>
					</TabsList>

					<TabsContent value="list" className="space-y-6">
						<div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
							<div>
								<h1 className="text-2xl text-neutral-900 mb-2">Mes Retraits</h1>
								<p className="text-sm text-neutral-600">Historique de vos retraits</p>
							</div>
						</div>

						<Card className="border-neutral-200 bg-white">
							<RetraitTableOrList loading={loading} passifs={passifs} dateFormat={dateFormat} isDesktop={isDesktop} />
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
									<h2 className="text-lg font-semibold text-neutral-900">Formulaire de retrait</h2>
									<p className="text-sm text-neutral-600">Renseignez les informations pour retirer un actif.</p>
								</div>
								<form className="space-y-4 p-4" onSubmit={handleWithdrawalSubmit}>
									<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
									{/* 1. Détentaire avec recherche */}
									<div className="space-y-2 md:col-span-2">
										<Label required>1. Détenteur</Label>
										<div className={`rounded-md p-2 ${memberNotFound ? 'border border-red-400 bg-red-50' : ''}`}>
											<div className="space-y-2">
												<MemberIdLookupInput
													placeholder="ID du membre (8 caractères) ou e-mail"
													value={withdrawalForm.detentaireCode}
													emailLookupLoading={memberLookupLoading}
													searchMode={memberSearchMode}
													onSearchModeChange={setMemberSearchMode}
													onSearch={(value, mode) => {
														const inputValue = String(value || '').trim();
														if (mode === 'email') {
															const search = inputValue.toLowerCase();
															memberSearchCodeRef.current = search;
															setMemberNotFound(false);
															setWithdrawalForm(prev => ({ ...prev, detentaire: '', detentaireName: '', siteOrigineId: '', productId: '', actifId: '', quantite: '', siteDestinationId: '', observations: '' }));
															setDetentaireSites([]);
															setProductsOnSite([]);
															setMaxWithdrawalQty(null);
															setSiteOriginSearch('');
															setSiteDestinationSearch('');
															setSiteDestinationHighlighted(0);
															resolveMemberByEmail(search).then(found => {
																if (memberSearchCodeRef.current !== search) return;
																if (!found) return setMemberNotFound(true);
																const foundName = ([found.userName, found.userFirstname].filter(Boolean).join(' ') || found.userNickName || '');
																setWithdrawalForm(prev => ({ ...prev, detentaire: found._id, detentaireName: foundName }));
															});
															return;
														}
														const code = inputValue.toUpperCase();
														if (code.length !== 8) return;
														memberSearchCodeRef.current = code;
														setMemberNotFound(false);
														setWithdrawalForm(prev => ({ ...prev, detentaireCode: code, detentaire: '', detentaireName: '', siteOrigineId: '', productId: '', actifId: '', quantite: '', siteDestinationId: '', observations: '' }));
														setDetentaireSites([]);
														setProductsOnSite([]);
														setMaxWithdrawalQty(null);
														setSiteOriginSearch('');
														setSiteDestinationSearch('');
														setSiteDestinationHighlighted(0);
														resolveMemberByCode(code).then(found => {
															if (memberSearchCodeRef.current !== code) return;
															if (!found) return setMemberNotFound(true);
															const foundName = ([found.userName, found.userFirstname].filter(Boolean).join(' ') || found.userNickName || '');
															setWithdrawalForm(prev => ({ ...prev, detentaire: found._id, detentaireName: foundName }));
														});
													}}
													onChange={e => {
														const rawValue = e.target.value;
														const value = memberSearchMode === 'email' ? rawValue : rawValue.toUpperCase();
														const code = value.trim();
														memberSearchCodeRef.current = memberSearchMode === 'email' ? code.toLowerCase() : code;
														setMemberNotFound(false);
														setWithdrawalForm(prev => ({ ...prev, detentaireCode: value, detentaire: '', detentaireName: '', siteOrigineId: '', productId: '', actifId: '', quantite: '', siteDestinationId: '', observations: '' }));
														setDetentaireSites([]);
														setProductsOnSite([]);
														setMaxWithdrawalQty(null);
														setSiteOriginSearch('');
														setSiteDestinationSearch('');
														setSiteDestinationHighlighted(0);
													}}
													className={`border-neutral-300 ${memberNotFound ? 'border-red-400 bg-white' : ''}`}
												/>
												<div className="flex items-center justify-between text-xs">
													{memberLookupLoading ? <span className="text-neutral-400" /> : withdrawalForm.detentaireName ? <span className="text-emerald-600">Membre valide</span> : memberNotFound ? <span className="text-red-600">Membre invalide</span> : withdrawalForm.detentaireCode && !withdrawalForm.detentaireCode.includes('@') && withdrawalForm.detentaireCode.length !== 8 ? <span className="text-amber-600">Le code doit contenir exactement 8 caractères</span> : <span className="text-neutral-500" />}
													<span className="text-neutral-400">{withdrawalForm.detentaireCode.includes('@') ? '' : `${withdrawalForm.detentaireCode.length}/8`}</span>
												</div>
												<div className="relative">
													<Input placeholder={memberNotFound ? 'Membre non trouvé' : 'Nom du détenteur'} value={withdrawalForm.detentaireName} readOnly disabled={memberLookupLoading} className={`border-neutral-300 bg-neutral-100 text-neutral-700 pr-9 ${memberNotFound ? 'border-red-400 text-red-600' : ''}`} />
													{memberLookupLoading && <Loader size="sm" className="absolute right-2.5 top-1/2 -translate-y-1/2 border-neutral-400 border-t-transparent shrink-0" />}
												</div>
												{memberNotFound && <p className="text-xs text-red-600">Aucun membre trouvé avec cet ID ou cette adresse e-mail.</p>}
												{!memberLookupLoading && !memberNotFound && withdrawalForm.detentaireName && <p className="text-xs text-emerald-600">Membre trouvé</p>}
											</div>
										</div>
									</div>

										{/* 2. Site d'origine avec recherche */}
										{withdrawalForm.detentaire && (
											<div className="space-y-2 md:col-span-2">
												<Label required>2. Site du détenteur</Label>
												<div className="relative">
													<Input
														placeholder={detentaireSites.length === 0 ? "Aucun site disponible" : "Rechercher le site..."}
														value={siteOriginSearch || ''}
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
																		setSiteOriginSearch(site.siteName || '');
																		setSiteOriginOpen(false);
																	}
																}
															}
														}}
														className="w-full"
														disabled={detentaireSites.length === 0}
													/>
													{siteOriginOpen && (
														<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
															{filteredOriginSites.length > 0 ? (
																filteredOriginSites.map((site, idx) => (
																	<button
																		type="button"
																		key={site?._id ?? site?.id ?? idx}
																		onMouseEnter={() => setSiteOriginHighlighted(idx)}
																		onMouseDown={(e) => e.preventDefault()}
																		onClick={() => {
																			handleSelectSiteOrigine(site._id);
																			setSiteOriginSearch(site.siteName || '');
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
										)}

										{/* 3. Produit du site avec recherche */}
										{withdrawalForm.siteOrigineId && (
											<div className="space-y-2 md:col-span-2">
												<Label required>3. Nom de l'actif à retirer</Label>
												<div className="relative">
													<Input
														placeholder={productsOnSite.length === 0 ? "Aucun actif disponible" : "Rechercher un actif..."}
														value={productSearch || ''}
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
																		setProductSearch(product.productId?.productName || '');
																		setProductOpen(false);
																	}
																}
															}
														}}
														className="w-full"
														disabled={productsOnSite.length === 0}
													/>
													{productOpen && filteredProducts.length > 0 && (
														<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
															{filteredProducts.map((item, idx) => (
																<button
																	type="button"
																	key={item?.productId?._id ?? item?.productId ?? item?._id ?? idx}
																	onMouseEnter={() => setProductHighlighted(idx)}
																	onMouseDown={(e) => e.preventDefault()}
																	onClick={() => {
																		handleSelectProduct(item.productId);
																		setProductSearch(item.productId?.productName || '');
																		setProductOpen(false);
																	}}
																	className={`w-full text-left px-3 py-2 text-sm ${idx === productHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
																>
																	{item.productId?.productName || '-'} - Qté: {formatThousands(item.quantite)}
																</button>
															))}
														</div>
													)}
												</div>
											</div>
										)}

										{/* 4. Site de destination */}
										{withdrawalForm.siteOrigineId && (
											<div className="space-y-2 md:col-span-2">
												<Label required>4. Site de destination</Label>
												<div className="relative">
													<Input
														placeholder={destinationSitesLoading ? 'Chargement...' : destinationSites.length === 0 ? 'Aucun site disponible' : "Rechercher le site de destination..."}
														value={siteDestinationSearch || ''}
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
																		setWithdrawalForm(f => ({ ...f, siteDestinationId: site._id }));
																		setSiteDestinationSearch(site.siteName || '');
																		setSiteDestinationOpen(false);
																	}
																}
															}
														}}
														className="w-full"
														disabled={destinationSitesLoading || destinationSites.length === 0}
													/>
													{siteDestinationOpen && (
														<div className="absolute left-0 right-0 mt-1 bg-white border rounded shadow max-h-60 overflow-auto z-50">
															{filteredDestinationSites.length > 0 ? (
																filteredDestinationSites.map((site, idx) => (
																	<button
																		type="button"
																		key={site?._id ?? site?.id ?? idx}
																		onMouseEnter={() => setSiteDestinationHighlighted(idx)}
																		onMouseDown={(e) => e.preventDefault()}
																		onClick={() => {
																			setWithdrawalForm(f => ({ ...f, siteDestinationId: site._id }));
																			setSiteDestinationSearch(site.siteName || '');
																			setSiteDestinationOpen(false);
																		}}
																		className={`w-full text-left px-3 py-2 text-sm ${idx === siteDestinationHighlighted ? 'bg-violet-50' : 'hover:bg-neutral-100'}`}
																	>
																		{`${site.siteName || '-'}${site.siteAddress ? ` - ${site.siteAddress}` : ''}`}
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


										{/* 5. Quantité */}
										{withdrawalForm.productId && (
											<div className="space-y-2 md:col-span-2">
												<Label required>5. Quantité (Stock disponible: {formatThousands(maxWithdrawalQty || 0)})</Label>
												<Input
													name="quantite"
												value={activeTab === 'integral' ? (maxWithdrawalQty ?? withdrawalForm.quantite) : (withdrawalForm.quantite || '')}
													onChange={e => {
														const qty = Number(e.target.value);
														if (qty <= (maxWithdrawalQty || 0) || e.target.value === '') {
															setWithdrawalForm(f => ({ ...f, quantite: e.target.value }));
														}
													}}
													required
												placeholder="Quantité à retirer"
												className="border-neutral-300"
												type="number"
												min="0"
								step={getQuantityStepString(selectedWithdrawalProduct)}
												max={maxWithdrawalQty || undefined}
																														readOnly={activeTab === 'integral'}
												/>
											</div>
										)}

										{/* 6. Observation */}
										{withdrawalForm.productId && (
											<div className="space-y-2 md:col-span-2">
												<Label>6. Observations</Label>
												<Input
													name="observations"
												value={withdrawalForm.observations || ''}
													onChange={e => setWithdrawalForm(f => ({ ...f, observations: e.target.value }))}
													placeholder="Observation"
													className="border-neutral-300"
												/>
											</div>
										)}
									</div>

									<div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
										<Button variant="outline" type="button" className="w-full sm:w-auto" onClick={() => {
											setWithdrawalForm({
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
											setSiteDestinationHighlighted(0);
											setDetentaireSites([]);
											setProductsOnSite([]);
											setMaxWithdrawalQty(null);
										}}>
											Annuler
										</Button>
										<Button
											variant="default"
											status={saving ? 'loading' : 'active'}
											color="default"
											type="submit"
											className="w-full sm:w-auto"
											disabled={!withdrawalForm.detentaire || !withdrawalForm.siteOrigineId || !withdrawalForm.productId || !withdrawalForm.quantite || !withdrawalForm.siteDestinationId}
										>
											{saving && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Valider le retrait
										</Button>
									</div>
								</form>
							</Card>
						</TabsContent>
				</Tabs>
				)}
				{isIntegralRoute && (
							<Card className="border-neutral-200 bg-white">
								<div className="px-4 pt-4">
									<h2 className="text-lg font-semibold text-neutral-900">Retrait intégral</h2>
									<p className="text-sm text-neutral-600">Retire tout ce qui est retirable chez un détenteur, en une action.</p>
								</div>
								<div className="space-y-4 p-4">
									<div className="flex items-center gap-2 mb-2">
										<input type="checkbox" id="integralSelf" checked={integralSelf} onChange={(e) => {
											setIntegralSelf(e.target.checked);
											if (e.target.checked) {
												setIntegralHolderCode(currentUserId);
												setIntegralHolderId(currentUserId);
												setMemberNotFound(false);
											} else {
												setIntegralHolderCode('');
												setIntegralHolderId('');
												setIntegralPreview(null);
											}
										}} />
										<label htmlFor="integralSelf" className="text-sm text-neutral-700">Auto-retrait (mon propre stock)</label>
									</div>
									{!integralSelf && (
									<div className="space-y-2">
										<Label required>Détenteur</Label>
										<div className={`rounded-md p-2 ${memberNotFound ? 'border border-red-400 bg-red-50' : ''}`}>
											<MemberIdLookupInput
												placeholder="ID du membre (8 caractères) ou e-mail"
												value={integralHolderCode}
												emailLookupLoading={memberLookupLoading}
												searchMode={memberSearchMode}
												onSearchModeChange={setMemberSearchMode}
												onSearch={(value, mode) => {
													const inputValue = String(value || '').trim();
													if (mode === 'email') {
														const search = inputValue.toLowerCase();
														memberSearchCodeRef.current = search;
														setMemberNotFound(false);
														setIntegralHolderId('');
														setIntegralPreview(null);
														setIntegralHolderCode(value);
														resolveMemberByEmail(search).then(found => {
															if (memberSearchCodeRef.current !== search) return;
															if (!found) return setMemberNotFound(true);
															setIntegralHolderId(found._id);
															setIntegralHolderCode(found.userId || inputValue);
															// auto-fetch preview
															const tk = getAccessToken(); setIntegralLoading(true); setIntegralPreview(null); getWithdrawable(found._id, {}, tk).then((res) => setIntegralPreview(res)).catch(() => toast.error('Erreur aperçu')).finally(() => setIntegralLoading(false));
														});
														return;
													}
													const code = inputValue.toUpperCase();
													if (code.length !== 8) return;
													memberSearchCodeRef.current = code;
													setMemberNotFound(false);
													setIntegralHolderId('');
													setIntegralPreview(null);
													setIntegralHolderCode(code);
													resolveMemberByCode(code).then(found => {
														if (memberSearchCodeRef.current !== code) return;
														if (!found) return setMemberNotFound(true);
														setIntegralHolderId(found._id);
														// auto-fetch preview
														const tk = getAccessToken(); setIntegralLoading(true); setIntegralPreview(null); getWithdrawable(found._id, {}, tk).then((res) => setIntegralPreview(res)).catch(() => toast.error('Erreur aperçu')).finally(() => setIntegralLoading(false));
													});
												}}
												onChange={e => {
													const rawValue = e.target.value;
													const value = memberSearchMode === 'email' ? rawValue : rawValue.toUpperCase();
													const code = value.trim();
													memberSearchCodeRef.current = memberSearchMode === 'email' ? code.toLowerCase() : code;
													setMemberNotFound(false);
													setIntegralHolderCode(value);
													setIntegralHolderId('');
													setIntegralPreview(null);
												}}
											/>
										</div>
										{memberNotFound && <p className="text-xs text-red-600">Membre introuvable.</p>}
									</div>
									)}

									{integralLoading && <div className="flex justify-center"><Loader message="Chargement..." /></div>}

									{integralPreview && (
										<div className="space-y-4">
											{Array.isArray(integralPreview.data) && integralPreview.data.length > 0 && (
												<div className="overflow-x-auto">
													<Table>
														<TableHeader>
															<TableRow>
																<TableHead className="text-xs text-neutral-600">Produit</TableHead>
																<TableHead className="text-xs text-neutral-600">Site d'origine</TableHead>
																<TableHead className="text-xs text-neutral-600 text-right">Disponible</TableHead>
																<TableHead className="text-xs text-neutral-600 text-right">Solde déposé</TableHead>
																<TableHead className="text-xs text-neutral-600 text-right">Quantité retirée</TableHead>
															</TableRow>
														</TableHeader>
														<TableBody>
															{integralPreview.data.map((pos, idx) => (
																<TableRow key={pos.actifId || idx}>
																	<TableCell className="text-sm">{pos.productName || pos.productId}</TableCell>
																	<TableCell className="text-sm">{pos.siteName || pos.siteOrigineId}</TableCell>
																	<TableCell className="text-sm text-right">{pos.disponible}</TableCell>
																	<TableCell className="text-sm text-right">{pos.soldeDepose == null ? '-' : pos.soldeDepose}</TableCell>
																	<TableCell className="text-sm text-right">{pos.quantiteRetirable}</TableCell>
																</TableRow>
															))}
														</TableBody>
													</Table>
												</div>
											)}
											{Array.isArray(integralPreview.exclues) && integralPreview.exclues.length > 0 && (
												<div className="space-y-1">
													<p className="text-xs font-medium text-neutral-500">Positions exclues :</p>
													{integralPreview.exclues.map((e, idx) => (
														<p key={idx} className="text-xs text-neutral-400">{e.productName} — {e.motif}</p>
													))}
												</div>
											)}
											{(!integralPreview.data || integralPreview.data.length === 0) && (
												<p className="text-sm text-neutral-500">Aucune position retirable.</p>
											)}
											{integralPreview.data && integralPreview.data.length > 0 && (
												<div className="space-y-4">
													<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
														<div className="space-y-2">
															<Label>Site de destination</Label>
															<Select value={integralSiteDestinationId} onValueChange={setIntegralSiteDestinationId}>
																<SelectTrigger className="bg-white border border-neutral-300 rounded px-3 py-2 text-sm text-neutral-700">
																	<SelectValue placeholder="Site de destination" />
																</SelectTrigger>
																<SelectContent>
																	{integralDestinationSites.map((s) => (
																		<SelectItem key={s._id} value={s._id}>{s.siteName}</SelectItem>
																	))}
																</SelectContent>
															</Select>
														</div>
														<div className="space-y-2">
															<Label>Observations</Label>
															<Input value={integralObservations} onChange={(e) => setIntegralObservations(e.target.value)} placeholder="Observations (optionnel)" className="border-neutral-300" />
														</div>
													</div>
													<Button type="button" variant="default" color="default" disabled={integralExecuting || !integralSiteDestinationId} onClick={async () => {
														if (!integralHolderId || !integralSiteDestinationId) { toast.error('Champs requis manquants'); return; }
														setIntegralExecuting(true);
														try {
															const token = getAccessToken();
															const body = { detentaireId: integralHolderId, siteDestinationId: integralSiteDestinationId };
															if (integralObservations) body.observations = integralObservations;
															const result = await withdrawAll(body, token);
															const errors = Array.isArray(result?.errors) ? result.errors : [];
															if (result?.status === 'success') toast.success(result?.message || 'Retrait intégral effectué');
															else if (result?.status === 'partial_success') { toast.warning(result?.message || `${errors.length} échec(s)`); errors.slice(0,3).forEach((e) => toast.error(e?.reason || 'Échec')); }
															else { toast.error(result?.message || 'Erreur lors du retrait intégral'); errors.slice(0,3).forEach((e) => toast.error(e?.reason || 'Échec')); }
															setIntegralPreview(null);
															setIntegralHolderId('');
															setIntegralHolderCode('');
															await fetchPassifs();
														} catch (err) {
															toast.error(getTransactionErrorMessage(err, 'Erreur lors du retrait intégral'));
														} finally {
															setIntegralExecuting(false);
														}
													}}>
														{integralExecuting && <Loader size="sm" className="border-white border-t-transparent shrink-0" />} Retirer tout
													</Button>
												</div>
											)}
										</div>
									)}
								</div>
							</Card>
				)}
				</>
			)}
		</div>
	);
};

function RetraitTableOrList({ loading, passifs, dateFormat, isDesktop }) {

	if (loading) return <div className="p-8 flex justify-center"><Loader message="Chargement..." /></div>;
	if (!passifs || passifs.length === 0) return <div className="p-8 text-center text-neutral-400">Aucun retrait trouvé</div>;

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
							<TableHead className="text-xs text-neutral-600">Validation</TableHead>
							<TableHead className="text-xs text-neutral-600">Date</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{passifs.map((item) => {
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
			{passifs.map((item) => {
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

export default Retrait;
