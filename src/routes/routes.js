
// Material Icons
import TrendingUp from '@mui/icons-material/TrendingUp';
import TrendingDown from '@mui/icons-material/TrendingDown';
import Store from '@mui/icons-material/Store';
import CreditCard from '@mui/icons-material/CreditCard';
import AccountBalanceWallet from '@mui/icons-material/AccountBalanceWallet';
import Person from '@mui/icons-material/Person';
import Inventory from '@mui/icons-material/Inventory';
import ReceiptLong from '@mui/icons-material/ReceiptLong';
import Public from '@mui/icons-material/Public';
import Dashboard from '@mui/icons-material/Dashboard';
import Group from '@mui/icons-material/Group';
import FactCheck from '@mui/icons-material/FactCheck';
import ShoppingBag from '@mui/icons-material/ShoppingBag';
import SwapHoriz from '@mui/icons-material/SwapHoriz';
import ShoppingCart from '@mui/icons-material/ShoppingCart';
import Handshake from '@mui/icons-material/Handshake';
import QrCodeIcon from '@mui/icons-material/QrCode';
import FileDownload from '@mui/icons-material/FileDownload';
import Assessment from '@mui/icons-material/Assessment';
import CampaignIcon from '@mui/icons-material/Campaign';
import Outbox from '@mui/icons-material/Outbox';
import PriceChange from '@mui/icons-material/PriceChange';
import SupportAgent from '@mui/icons-material/SupportAgent';
import AssignmentInd from '@mui/icons-material/AssignmentInd';

import Login from '../pages/Login/Login.jsx';
import Register from '../pages/Register/Register.jsx';
import ForgotPassword from '../pages/ForgotPassword/ForgotPassword.jsx';
import ResetPassword from '../pages/ResetPassword/ResetPassword.jsx';
import DashboardPage from '../pages/Dashboard/Dashboard.jsx';
import Depot from '../pages/Depot/Depot.jsx';
import Retrait from '../pages/Retrait/Retrait.jsx';
import VirementDroit from '../pages/VirementDroit/VirementDroit.jsx';
import Marketplace from '../pages/Marketplace/Marketplace.jsx';
import Actifs from '../pages/Actifs/Actifs.jsx';
import AppelOffre from '../pages/AppelOffre/AppelOffre.jsx';
import Passifs from '../pages/Passifs/Passifs.jsx';
import Panier from '../pages/Panier/Panier.jsx';
import AdminUsers from '../pages/Administration/AdminUsers.jsx';
import AdminProducts from '../pages/Administration/AdminProducts.jsx';
import AdminCpc from '../pages/Administration/AdminCpc.jsx';
import ExportHub from '../pages/Administration/ExportHub.jsx';
import MonCompte from '../pages/MonCompte/MonCompte.jsx';
import Audit from '../pages/MonCompte/Audit.jsx';
import MesProduits from '../pages/MesProduits/MesProduits.jsx';
import MesTransactions from '../pages/MesTransactions/MesTransactions.jsx';
import MesSites from '../pages/MesSites/MesSites.jsx';
import Parrainages from '../pages/Parrainages/Parrainages.jsx';
import OperationsAValider from '../pages/OperationsAValider/OperationsAValider.jsx';
import EchangeActifs from '../pages/EchangeActifs/EchangeActifs.jsx';
import AchatVente from '../pages/AchatVente/AchatVente.jsx';
import Notifications from '../pages/Notifications/Notifications.jsx';
import Conventions from '../pages/Conventions/Conventions.jsx';
import MesDepositaires from '../pages/MesDepositaires/MesDepositaires.jsx';
import MesDeposants from '../pages/MesDeposants/MesDeposants.jsx';
import MesPrix from '../pages/MesPrix/MesPrix.jsx';
import MesAgents from '../pages/MesAgents/MesAgents.jsx';
import MesMandats from '../pages/MesMandats/MesMandats.jsx';

export const publicRoutes = [
    { path: '/login', element: Login },
    { path: '/register', element: Register },
    { path: '/forgot-password', element: ForgotPassword },
    { path: '/reset-password', element: ResetPassword },
];

export const privateRoutes = [
    // Route tableau de bord accessible à tous les utilisateurs
    // { path: '/dashboard', element: DashboardPage, role: 'Utilisateur,Admin', userValidated: [true, false], icon: Dashboard, label: 'Tableau de bord' },
    // Routes accessibles à Utilisateur et Moderateur et Admin
    { path: '/actifs', element: Actifs, role: 'Utilisateur,Admin', userValidated: true, icon: TrendingUp },
    { path: '/passifs', element: Passifs, role: 'Utilisateur,Admin', userValidated: true, icon: TrendingDown },
    { path: '/marketplace', element: Marketplace, role: 'Utilisateur,Admin', userValidated: true, icon: Store, label: 'Marketplace' },
    { path: '/depot', element: Depot, role: 'Utilisateur,Admin', userValidated: true, icon: CreditCard },
    { path: '/retrait', element: Retrait, role: 'Utilisateur,Admin', userValidated: true, icon: AccountBalanceWallet },
    { path: '/retrait-integral', element: Retrait, role: 'Utilisateur,Admin', userValidated: true, icon: AccountBalanceWallet, label: 'Retrait intégral' },
    { path: '/virement-droit', element: VirementDroit, role: 'Utilisateur,Admin', userValidated: true, icon: Outbox, label: 'Virement de droit vers un tiers' },
    { path: '/echange-actifs', element: EchangeActifs, role: 'Utilisateur,Admin', userValidated: true, icon: SwapHoriz, label: "Echange publics d'actifs" },
    { path: '/conventions', element: Conventions, role: 'Utilisateur,Admin', userValidated: true, icon: ReceiptLong, label: 'Conventions à terme' },
    { path: '/mes-conventions', element: Conventions, role: 'Utilisateur,Admin', userValidated: true, icon: ReceiptLong, label: 'Mes conventions' },
    { path: '/echange-particulier', element: AchatVente, role: 'Utilisateur,Admin', userValidated: true, icon: Handshake, label: 'Échanger particulier' },
    { path: '/achat-vente', element: AchatVente, role: 'Utilisateur,Admin', userValidated: true, icon: ShoppingCart, label: 'Achat/Vente' },
    { path: '/appel-offre', element: AppelOffre, role: 'Utilisateur,Admin', userValidated: true, icon: CampaignIcon, label: "Appel d'offres" },
    { path: '/panier', element: Panier, role: 'Utilisateur,Admin', userValidated: true, icon: ShoppingBag },
    { path: '/mon-compte', element: MonCompte, role: 'Utilisateur,Admin', userValidated: [true, false], icon: Person },
    { path: '/mon-compte/audit', element: Audit, role: 'Utilisateur,Admin', userValidated: true, icon: Assessment, label: 'Audit' },
    { path: '/mes-produits', element: MesProduits, role: 'Utilisateur,Admin', userValidated: true, icon: Inventory },
    { path: '/mes-transactions', element: MesTransactions, role: 'Utilisateur,Admin', userValidated: true, icon: ReceiptLong },
    { path: '/notifications', element: Notifications, role: 'Utilisateur,Admin', userValidated: [true, false], label: 'Notifications' },
    { path: '/operations-a-valider', element: OperationsAValider, role: 'Utilisateur,Admin', userValidated: true, icon: FactCheck, label: 'Opérations à valider' },
    { path: '/mes-sites', element: MesSites, role: 'Utilisateur,Admin', userValidated: true, icon: Public },
    { path: '/parrainages', element: Parrainages, role: 'Utilisateur,Admin', userValidated: true, icon: Group },
    { path: '/mes-depositaires', element: MesDepositaires, role: 'Utilisateur,Admin', userValidated: true, icon: Handshake, label: 'Mes dépositaires' },
    { path: '/mes-deposants', element: MesDeposants, role: 'Utilisateur,Admin', userValidated: true, icon: Group, label: 'Mes déposants' },
    { path: '/mes-prix', element: MesPrix, role: 'Utilisateur,Admin', userValidated: true, icon: PriceChange, label: 'Mes prix' },
    { path: '/mes-agents', element: MesAgents, role: 'Utilisateur,Admin', userValidated: true, icon: SupportAgent, label: 'Mes agents' },
    { path: '/mes-mandats', element: MesMandats, role: 'Utilisateur,Admin', userValidated: true, icon: AssignmentInd, label: 'Mes mandats' },
    // Routes strictement admin
    { path: '/admin/produits', element: AdminProducts, role: 'Admin', icon: Inventory, label: 'Produits' },
    { path: '/admin/cpc', element: AdminCpc, role: 'Admin', icon: QrCodeIcon, label: 'CPC' },
    { path: '/admin/utilisateurs', element: AdminUsers, role: 'Admin', icon: Group, label: 'Utilisateurs' },
    { path: '/admin/export-hub', element: ExportHub, role: 'Utilisateur,Admin', icon: FileDownload, label: 'Centre d\'Export' },
    // { path: '/admin/categories', element: AdminCategories, role: 'Admin', icon: Category, label: 'Catégories' },
];
