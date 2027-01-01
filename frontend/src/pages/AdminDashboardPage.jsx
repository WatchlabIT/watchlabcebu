import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Plus, Minus, Edit, Trash2, Package, CheckCircle2, Search, ExternalLink,
  RefreshCw, Sparkles, Upload, X, MapPin, Star, ChevronDown, AlertCircle,
  Download, FileSpreadsheet, MoreHorizontal, Menu, Image as ImageIcon,
  DollarSign, ShoppingBag, ArrowUp, ArrowDown, Tag, Lock, Eye, EyeOff,
  Wrench, Megaphone, Percent, Clock, LogOut, Copy
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  fetchWatches, fetchAdminStats, deleteWatch as apiDeleteWatch,
  createWatch, updateWatch, batchImportWatches, fetchTransactions,
  createTransaction, updateTransaction, deleteTransaction as apiDeleteTransaction,
  fetchManagedBrands, updateManagedBrands, fetchAboutSettings, updateAboutSettings,
  getCachedDashboardData, changeAdminPassword,
  fetchSiteSettings, updateMaintenanceSettings, updateAnnouncementSettings,
  updateBulkDiscountSettings, updateLaunchSettings
} from '../utils/api';
import { formatPrice, getImageUrl, getSaleInfo } from '../utils/format';
import { compressImageFile } from '../utils/imageCompressor';
import ConfirmModal from '../components/ConfirmModal';
import ProtectedImage from '../components/ProtectedImage';
import WatchLabLogo from '../components/WatchLabLogo';
import LaunchExperience from '../components/LaunchExperience';
import { useAuth } from '../context/AuthContext';

const MAX_BULK_DISCOUNT_SETS = 20;

const DEFAULT_BULK_SET = {
  id: 'set-default',
  name: 'Default Discount Set',
  enabled: false,
  label: 'SALE',
  discount_type: 'percent',
  discount_value: 10,
  scope: 'all',
  brand: '',
  condition: '',
  watch_ids: [],
  schedule_enabled: false,
  start_at: '',
  end_at: ''
};

const DEFAULT_SITE_FORMS = {
  maintenance: {
    enabled: false,
    title: "We'll Be Right Back",
    message: 'We are currently updating our showroom and collection. Please check back shortly or message us directly for watch inquiries.',
    eta_text: ''
  },
  announcement: {
    enabled: false,
    message: '',
    link_url: '',
    link_label: '',
    style: 'maroon'
  },
  bulk_discount: {
    ...DEFAULT_BULK_SET,
    active_set_id: DEFAULT_BULK_SET.id,
    sets: [{ ...DEFAULT_BULK_SET, watch_ids: [] }]
  },
  launch: {
    enabled: true,
    mode: 'strict_lock',
    launch_at: '2027-01-03T00:00:00+08:00',
    headline: 'Opening January 3, 2027',
    subtitle: 'Our curated showroom is almost here. Authentic timepieces, selected for everyday wear in Cebu.',
    show_opening_effect: true
  }
};

function toDateTimeLocalValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocalValue(localStr) {
  if (!localStr || !localStr.trim()) return '';
  const d = new Date(localStr);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

function normalizeFrontendBulkSet(raw, idx = 0) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_BULK_SET,
    ...src,
    id: String(src.id || `set-${idx + 1}`).trim() || `set-${idx + 1}`,
    name: String(src.name || `Discount Set ${idx + 1}`).trim() || `Discount Set ${idx + 1}`,
    label: String(src.label || 'SALE').trim() || 'SALE',
    discount_type: src.discount_type === 'fixed' ? 'fixed' : 'percent',
    discount_value: src.discount_value ?? 0,
    scope: ['all', 'brand', 'condition', 'selected'].includes(src.scope) ? src.scope : 'all',
    brand: src.brand || '',
    condition: src.condition || '',
    watch_ids: Array.isArray(src.watch_ids) ? src.watch_ids.map(String) : [],
    schedule_enabled: src.schedule_enabled === true,
    start_at: toDateTimeLocalValue(src.start_at),
    end_at: toDateTimeLocalValue(src.end_at),
    enabled: src.enabled === true
  };
}

function getBulkSetStatus(set) {
  if (!set || !set.enabled) return { key: 'off', label: 'Off', tone: 'is-off' };
  const val = Number(set.discount_value || 0);
  if (val <= 0) return { key: 'off', label: 'Set value', tone: 'is-off' };
  if (set.schedule_enabled) {
    const now = Date.now();
    const startIso = fromDateTimeLocalValue(set.start_at);
    const endIso = fromDateTimeLocalValue(set.end_at);
    if (startIso && now < Date.parse(startIso)) {
      return { key: 'scheduled', label: 'Scheduled', tone: 'is-warning' };
    }
    if (endIso && now > Date.parse(endIso)) {
      return { key: 'expired', label: 'Expired', tone: 'is-off' };
    }
  }
  return { key: 'active', label: 'Active now', tone: 'is-active' };
}

function formatBulkSetSummary(set) {
  if (!set) return '';
  const val = Number(set.discount_value || 0);
  const amountText = set.discount_type === 'fixed'
    ? `${formatPrice(val)} off`
    : `${val}% off`;
  const scopeText = set.scope === 'brand'
    ? (set.brand ? `${set.brand} only` : 'Pick a brand')
    : set.scope === 'condition'
      ? (set.condition || 'Pick condition')
      : set.scope === 'selected'
        ? `${set.watch_ids?.length || 0} selected`
        : 'All watches';
  return `${amountText} · ${scopeText}`;
}

const DEFAULT_MANAGED_BRANDS = ['Seiko', 'Tissot', 'Omega', 'Tag Heuer'];
const DEFAULT_ABOUT_FORM = {
  title: 'About Watch Lab Cebu',
  highlights: [
    'Cebu’s Trusted Watch Dealer',
    'DTI Registered',
    '300 + Watches Sold',
    'Guaranteed 100% Authentic',
    'Warranty Included'
  ],
  location_title: 'We are located at Gorordo Avenue, Cebu City.',
  delivery_options: [
    'Meetups available within Cebu City',
    'Delivery via Maxim / Angkas',
    'Worldwide Shipping via LBC and DHL Express'
  ],
  schedule_note: 'Send us a message in advance to schedule a meetup.',
  owner_badge: 'MEET THE OWNER',
  owner_name: 'Bea',
  owner_bio: "Hi! I'm Bea, Founder of Watch Lab Cebu. Message us so we can help you find the right watch for you. Hope we get to meet soon!",
  owner_image_url: '/owner-bea.jpg',
  phone: '0943 665 2681',
  whatsapp_number: '639436652681',
  contact_email: '',
  messenger_url: 'https://m.me/61571550718463',
  facebook_url: 'https://www.facebook.com/p/Watch-Lab-Cebu-61571550718463/',
  instagram_url: 'https://www.instagram.com/watchlab_cebu/',
  tiktok_url: 'https://www.tiktok.com/@watchlab_cebu'
};

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { admin, logout, clearJustLoggedIn } = useAuth();
  const [enteringDashboard, setEnteringDashboard] = useState(true);
  const initialCacheRef = useRef(null);
  if (initialCacheRef.current === null) {
    initialCacheRef.current = getCachedDashboardData();
  }
  const initialCache = initialCacheRef.current;

  useEffect(() => {
    if (!enteringDashboard) return;
    const timer = setTimeout(() => {
      setEnteringDashboard(false);
      clearJustLoggedIn();
    }, 800);
    return () => clearTimeout(timer);
  }, [enteringDashboard, clearJustLoggedIn]);

  const [watches, setWatches] = useState(() => initialCache.watches || []);
  const [transactions, setTransactions] = useState(() =>
    (initialCache.transactions || []).filter((t) => t && (t.title || t.image_url || t.image))
  );
  const [loading, setLoading] = useState(() => initialCache.watches === null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Navigation & Responsive Sidebar State
  const [activeTab, setActiveTab] = useState(() => location.state?.initialTab || 'inventory');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Table Filters
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'available' | 'soldout'

  // Menus (Add Dropdown & Per-Row Actions Popover)
  const [showAddDropdown, setShowAddDropdown] = useState(false);
  const [openMenuWatch, setOpenMenuWatch] = useState(null); // { id, top, right }
  const addDropdownRef = useRef(null);
  const menuContainerRef = useRef(null);

  // Stock, Hero & New Arrivals Mutation States
  const [updatingStockId, setUpdatingStockId] = useState(null);
  const [updatingHeroIds, setUpdatingHeroIds] = useState([]);
  const updatingHeroIdsRef = useRef(new Set());
  const [updatingNewArrivalIds, setUpdatingNewArrivalIds] = useState([]);
  const updatingNewArrivalIdsRef = useRef(new Set());

  // Watch Form Modal State
  const [showWatchModal, setShowWatchModal] = useState(false);
  const [editingWatch, setEditingWatch] = useState(null);
  const [watchName, setWatchName] = useState('');
  const [watchBrand, setWatchBrand] = useState('Seiko');
  const [watchCustomBrand, setWatchCustomBrand] = useState('');
  const [watchGender, setWatchGender] = useState('Unisex');
  const [watchPrice, setWatchPrice] = useState('');
  const [watchInitialPrice, setWatchInitialPrice] = useState(null);
  const [watchIsOnSale, setWatchIsOnSale] = useState(false);
  const [watchOriginalPrice, setWatchOriginalPrice] = useState('');
  const [watchStock, setWatchStock] = useState('1');
  const [watchCondition, setWatchCondition] = useState('Brand New');
  const [watchDescription, setWatchDescription] = useState('');
  const [watchImageUrlInput, setWatchImageUrlInput] = useState('');
  const [watchImageList, setWatchImageList] = useState([]); // [{ id, url, file, preview }]
  const [savingWatch, setSavingWatch] = useState(false);
  const [watchError, setWatchError] = useState(null);

  // Transaction Form Modal State
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [txTitle, setTxTitle] = useState('');
  const [txSubtitle, setTxSubtitle] = useState('');
  const [txLocation, setTxLocation] = useState('Cebu City');
  const [txCategory, setTxCategory] = useState('Meetups');
  const [txBadge, setTxBadge] = useState('Meetups');
  const [txNote, setTxNote] = useState('');
  const [txImageUrl, setTxImageUrl] = useState('');
  const [txImageFile, setTxImageFile] = useState(null);
  const [txImagePreview, setTxImagePreview] = useState('');
  const [savingTx, setSavingTx] = useState(false);
  const [txError, setTxError] = useState(null);

  // Excel Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);
  const [importSuccess, setImportSuccess] = useState(null);

  // Delete Modals State
  const [deleteId, setDeleteId] = useState(null);
  const [deleteName, setDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [deleteTxId, setDeleteTxId] = useState(null);
  const [deleteTxTitle, setDeleteTxTitle] = useState('');
  const [deletingTx, setDeletingTx] = useState(false);

  // Managed Watch Brands State
  const [managedBrands, setManagedBrands] = useState(() =>
    initialCache.brands && initialCache.brands.length > 0 ? initialCache.brands : DEFAULT_MANAGED_BRANDS
  );
  const [newBrandName, setNewBrandName] = useState('');
  const [editingBrandIndex, setEditingBrandIndex] = useState(null);
  const [editingBrandName, setEditingBrandName] = useState('');
  const [renameExistingWatches, setRenameExistingWatches] = useState(true);
  const [savingBrands, setSavingBrands] = useState(false);
  const [brandsError, setBrandsError] = useState(null);
  const [brandsSuccess, setBrandsSuccess] = useState(null);
  const [brandToDelete, setBrandToDelete] = useState(null);

  // Editable About Page State
  const [aboutForm, setAboutForm] = useState(() =>
    initialCache.about
      ? {
          ...DEFAULT_ABOUT_FORM,
          ...initialCache.about,
          highlights: Array.isArray(initialCache.about.highlights) ? initialCache.about.highlights : DEFAULT_ABOUT_FORM.highlights,
          delivery_options: Array.isArray(initialCache.about.delivery_options) ? initialCache.about.delivery_options : DEFAULT_ABOUT_FORM.delivery_options
        }
      : DEFAULT_ABOUT_FORM
  );
  const [aboutImageFile, setAboutImageFile] = useState(null);
  const [aboutImagePreview, setAboutImagePreview] = useState(() =>
    initialCache.about?.owner_image_url ? getImageUrl(initialCache.about.owner_image_url) : '/owner-bea.jpg'
  );
  const [savingAbout, setSavingAbout] = useState(false);
  const [aboutError, setAboutError] = useState(null);
  const [aboutSuccess, setAboutSuccess] = useState(null);

  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState(null);
  const [contactSuccess, setContactSuccess] = useState(null);

  // Change Password State (Admin Only)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(null);
  const [passwordSuccess, setPasswordSuccess] = useState(null);

  // Site Controls State (Maintenance Mode, Announcement Banner, Bulk Discount, Launch Effect)
  const [maintenanceForm, setMaintenanceForm] = useState(DEFAULT_SITE_FORMS.maintenance);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [maintenanceError, setMaintenanceError] = useState(null);
  const [maintenanceSuccess, setMaintenanceSuccess] = useState(null);

  const [announcementForm, setAnnouncementForm] = useState(DEFAULT_SITE_FORMS.announcement);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [announcementError, setAnnouncementError] = useState(null);
  const [announcementSuccess, setAnnouncementSuccess] = useState(null);

  const [discountSets, setDiscountSets] = useState([{ ...DEFAULT_BULK_SET, watch_ids: [] }]);
  const [selectedDiscountSetId, setSelectedDiscountSetId] = useState(DEFAULT_BULK_SET.id);
  const [discountDirty, setDiscountDirty] = useState(false);
  const [savingDiscount, setSavingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState(null);
  const [discountSuccess, setDiscountSuccess] = useState(null);
  const [discountSearch, setDiscountSearch] = useState('');

  const discountForm = useMemo(
    () => discountSets.find((s) => s.id === selectedDiscountSetId) || discountSets[0] || DEFAULT_BULK_SET,
    [discountSets, selectedDiscountSetId]
  );

  const updateSelectedDiscountSet = (updater) => {
    setDiscountSets((prev) => {
      const targetId = prev.some((s) => s.id === selectedDiscountSetId)
        ? selectedDiscountSetId
        : (prev[0]?.id || DEFAULT_BULK_SET.id);
      return prev.map((s) => {
        if (s.id !== targetId) return s;
        return typeof updater === 'function' ? updater(s) : { ...s, ...updater };
      });
    });
    setDiscountDirty(true);
    setDiscountSuccess(null);
  };

  const [launchForm, setLaunchForm] = useState(DEFAULT_SITE_FORMS.launch);
  const [savingLaunch, setSavingLaunch] = useState(false);
  const [launchError, setLaunchError] = useState(null);
  const [launchSuccess, setLaunchSuccess] = useState(null);
  const [previewLaunchOpen, setPreviewLaunchOpen] = useState(false);

  const brandOptions = useMemo(() => [...managedBrands, 'Other'], [managedBrands]);

  // Close menus on outside click, Escape key, or scroll/resize
  useEffect(() => {
    const handlePointerDown = (e) => {
      if (addDropdownRef.current && !addDropdownRef.current.contains(e.target)) {
        setShowAddDropdown(false);
      }
      if (openMenuWatch !== null && (!menuContainerRef.current || !menuContainerRef.current.contains(e.target))) {
        setOpenMenuWatch(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowAddDropdown(false);
        setOpenMenuWatch(null);
        setMobileNavOpen(false);
        setShowWatchModal(false);
        setShowTxModal(false);
        setShowImportModal(false);
      }
    };
    const handleViewportChange = () => {
      setOpenMenuWatch(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [openMenuWatch]);

  const loadData = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const [, watchesRes, txRes, brandsRes, aboutRes, siteRes] = await Promise.all([
        fetchAdminStats().catch(() => null),
        fetchWatches(),
        fetchTransactions(),
        fetchManagedBrands().catch(() => null),
        fetchAboutSettings().catch(() => null),
        fetchSiteSettings({ force: true }).catch(() => null)
      ]);
      if (watchesRes && Array.isArray(watchesRes.watches)) {
        setWatches(watchesRes.watches);
      } else {
        setWatches([]);
      }
      if (txRes && Array.isArray(txRes.transactions)) {
        setTransactions(txRes.transactions.filter((t) => t && (t.title || t.image_url || t.image)));
      } else {
        setTransactions([]);
      }
      if (brandsRes && Array.isArray(brandsRes.brands) && brandsRes.brands.length > 0) {
        setManagedBrands(brandsRes.brands);
      }
      if (aboutRes && aboutRes.about) {
        const mergedAbout = {
          ...DEFAULT_ABOUT_FORM,
          ...aboutRes.about,
          highlights: Array.isArray(aboutRes.about.highlights) ? aboutRes.about.highlights : DEFAULT_ABOUT_FORM.highlights,
          delivery_options: Array.isArray(aboutRes.about.delivery_options) ? aboutRes.about.delivery_options : DEFAULT_ABOUT_FORM.delivery_options
        };
        setAboutForm(mergedAbout);
        setAboutImagePreview(getImageUrl(mergedAbout.owner_image_url));
        setAboutImageFile(null);
      }
      if (siteRes && typeof siteRes === 'object') {
        if (siteRes.maintenance) {
          setMaintenanceForm({ ...DEFAULT_SITE_FORMS.maintenance, ...siteRes.maintenance });
        }
        if (siteRes.announcement) {
          setAnnouncementForm({ ...DEFAULT_SITE_FORMS.announcement, ...siteRes.announcement });
        }
        if (siteRes.bulk_discount) {
          const rawBulk = siteRes.bulk_discount;
          const rawSets = Array.isArray(rawBulk.sets) && rawBulk.sets.length > 0
            ? rawBulk.sets
            : [rawBulk];
          const normalizedSets = rawSets.map((s, idx) => normalizeFrontendBulkSet(s, idx));
          setDiscountSets(normalizedSets);
          const preferredId = rawBulk.active_set_id && normalizedSets.some((s) => s.id === rawBulk.active_set_id)
            ? rawBulk.active_set_id
            : normalizedSets[0].id;
          setSelectedDiscountSetId(preferredId);
          setDiscountDirty(false);
        }
        if (siteRes.launch) {
          setLaunchForm({
            ...DEFAULT_SITE_FORMS.launch,
            ...siteRes.launch,
            launch_at: toDateTimeLocalValue(siteRes.launch.launch_at) || toDateTimeLocalValue(DEFAULT_SITE_FORMS.launch.launch_at)
          });
        }
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
      setLoadError(err.message || 'Unable to load inventory data. Please try again.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleRefreshData = async () => {
    setRefreshing(true);
    setActionError(null);
    await loadData();
    setRefreshing(false);
  };

  useEffect(() => {
    const hasFullCache =
      initialCache.watches !== null &&
      initialCache.transactions !== null &&
      initialCache.brands !== null &&
      initialCache.about !== null;
    if (!hasFullCache) {
      loadData({ silent: initialCache.watches !== null });
    }
  }, []);

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
    navigate('/');
  };

  // Live summary derived strictly from real watch records
  const summary = useMemo(() => {
    const available = watches.filter((w) => Number(w?.stock || 0) > 0).length;
    const availableUnits = watches.reduce((sum, w) => sum + Math.max(0, Number(w?.stock || 0)), 0);
    const soldOut = watches.filter((w) => Number(w?.stock || 0) <= 0).length;
    const totalValue = watches.reduce((sum, w) => sum + Number(w?.price || 0) * Math.max(0, Number(w?.stock || 0)), 0);
    return { available, availableUnits, soldOut, totalValue };
  }, [watches]);

  const isWatchFeatured = (w) =>
    w && (w.is_featured === true || w.is_featured === 'true' || w.is_featured === 'TRUE' || w.is_featured === 1 || w.is_featured === '1');

  const isWatchNewArrival = (w) =>
    w && (w.is_new_arrival === true || w.is_new_arrival === 'true' || w.is_new_arrival === 'TRUE' || w.is_new_arrival === 1 || w.is_new_arrival === '1');

  const featuredTxCount = useMemo(
    () => transactions.filter((t) => t && t.is_featured !== false).length,
    [transactions]
  );

  const isAllowedImageInput = (val) => {
    const trimmed = String(val || '').trim();
    return (
      trimmed.startsWith('https://') ||
      trimmed.startsWith('/api/media/') ||
      trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('data:image/')
    );
  };

  const featuredWatches = useMemo(
    () =>
      watches
        .filter((w) => isWatchFeatured(w))
        .sort((a, b) => Number(b.id || 0) - Number(a.id || 0)),
    [watches]
  );

  const newArrivalWatches = useMemo(
    () =>
      watches
        .filter((w) => isWatchNewArrival(w))
        .sort((a, b) => Number(b.id || 0) - Number(a.id || 0)),
    [watches]
  );

  const filteredWatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return watches
      .filter((w) => {
        if (!w) return false;
        const stockNum = Number(w.stock || 0);
        if (stockFilter === 'available' && stockNum <= 0) return false;
        if (stockFilter === 'soldout' && stockNum > 0) return false;
        if (!q) return true;
        return (
          String(w.name || '').toLowerCase().includes(q) ||
          String(w.brand || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
  }, [watches, search, stockFilter]);

  const hasActiveFilters = search.trim() !== '' || stockFilter !== 'all';

  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on export
  const sanitizeSpreadsheetCell = (value) => {
    if (typeof value !== 'string') return value;
    if (/^[=+\-@\t\r]/.test(value)) {
      return `'${value}`;
    }
    return value;
  };

  const triggerExcelDownload = (workbook, fileName) => {
    try {
      const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Excel download fallback to CSV:', err);
      const firstSheetName = workbook.SheetNames[0];
      const csvContent = XLSX.utils.sheet_to_csv(workbook.Sheets[firstSheetName]);
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName.replace(/\.xlsx$/, '.csv');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const handleExportExcel = () => {
    if (!watches || watches.length === 0) {
      setActionError('No watch inventory data available to export.');
      return;
    }
    setActionError(null);
    const sortedWatches = [...watches].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    const exportRows = sortedWatches.map((w) => ({
      'ID': w.id,
      'Name': sanitizeSpreadsheetCell(w.name || ''),
      'Brand': sanitizeSpreadsheetCell(w.brand || ''),
      'Price (PHP)': Number(w.price || 0),
      'On Sale': getSaleInfo(w).isOnSale ? 'Yes' : 'No',
      'Original Price (PHP)': getSaleInfo(w).isOnSale ? Number(w.original_price) : '',
      'Stock': Number(w.stock || 0),
      'Condition': sanitizeSpreadsheetCell(w.condition || 'Brand New'),
      'Gender': sanitizeSpreadsheetCell(w.gender || 'Unisex'),
      'Description': sanitizeSpreadsheetCell(w.description || ''),
      'Featured': isWatchFeatured(w) ? 'Yes' : 'No',
      'Created At': sanitizeSpreadsheetCell(w.created_at || '')
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Watch Catalog');
    triggerExcelDownload(workbook, `WatchLab_Inventory_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleDownloadTemplate = () => {
    const sampleData = [
      {
        'Name': 'Rolex Submariner Date 41mm',
        'Brand': 'Rolex',
        'Price': 650000,
        'Stock': 2,
        'Condition': 'Brand New',
        'Gender': 'Men',
        'Description': 'Oystersteel case with black Cerachrom bezel and oyster bracelet. Complete box & papers.',
        'Image Link': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1000',
        'Featured': 'Yes'
      },
      {
        'Name': 'Omega Speedmaster Professional Moonwatch',
        'Brand': 'Omega',
        'Price': 380000,
        'Stock': 1,
        'Condition': 'Pre-Owned',
        'Gender': 'Unisex',
        'Description': 'Co-Axial Master Chronometer Chronograph 42mm with hesalite glass.',
        'Image Link': 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?q=80&w=1000',
        'Featured': 'No'
      },
      {
        'Name': 'Seiko Presage Automatic 40mm',
        'Brand': 'Seiko',
        'Price': 45000,
        'Stock': 5,
        'Condition': 'Brand New',
        'Gender': 'Men',
        'Description': 'Japanese automatic movement with ice blue dial and leather strap.',
        'Image Link': 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?q=80&w=1000',
        'Featured': 'No'
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Import Template');
    triggerExcelDownload(workbook, 'WatchLab_Import_Template.xlsx');
  };

  const handleImportFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setImporting(true);
    setImportError(null);
    setImportSuccess(null);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json(firstSheet);

      if (!jsonRows || jsonRows.length === 0) {
        throw new Error('The selected Excel file contains no data rows.');
      }

      const parsedItems = jsonRows.map((row) => {
        const getVal = (keys) => {
          for (const k of Object.keys(row)) {
            const cleanK = k.trim().toLowerCase();
            if (keys.some((target) => cleanK === target.toLowerCase())) {
              return row[k];
            }
          }
          return '';
        };

        return {
          name: getVal(['name', 'watch name', 'model', 'title']),
          brand: getVal(['brand', 'watch brand', 'make']),
          price: Number(getVal(['price', 'price (php)', 'php price', 'amount'])),
          stock: Number(getVal(['stock', 'quantity', 'units', 'stock quantity']) || 1),
          condition: getVal(['condition', 'watch condition', 'status']) || 'Brand New',
          gender: getVal(['gender', 'sex']) || 'Unisex',
          description: getVal(['description', 'desc', 'details', 'specs']) || 'Imported via Excel.',
          image_url: getVal(['image link', 'image url', 'image_url', 'image', 'photo link', 'photo url', 'picture']) || '',
          is_featured: (getVal(['featured', 'is_featured', 'set as hero']) || '').toString().toLowerCase() === 'yes' || getVal(['featured']) === true
        };
      });

      const validItems = parsedItems.filter((item) => item.name && item.brand && !isNaN(item.price) && item.price > 0);

      if (validItems.length === 0) {
        const rawMatrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
        if (Array.isArray(rawMatrix) && rawMatrix.length > 0) {
          const colCount = Math.max(...rawMatrix.map((r) => (Array.isArray(r) ? r.length : 0)));
          for (let c = 1; c < colCount; c++) {
            const itemObj = {};
            for (let r = 0; r < rawMatrix.length; r++) {
              const rowArr = rawMatrix[r] || [];
              const key = String(rowArr[0] || '').trim().toLowerCase();
              const val = rowArr[c];
              if (key && val !== undefined) itemObj[key] = val;
            }
            const name = itemObj['name'] || itemObj['watch name'] || itemObj['title'] || '';
            const brand = itemObj['brand'] || itemObj['make'] || '';
            const price = Number(itemObj['price'] || itemObj['price (php)'] || 0);
            const stock = Number(itemObj['stock'] || itemObj['quantity'] || 1);
            const condition = itemObj['condition'] || 'Brand New';
            const gender = itemObj['gender'] || 'Unisex';
            const description = itemObj['description'] || itemObj['details'] || 'Imported via Excel.';
            const image_url = itemObj['image link'] || itemObj['image url'] || itemObj['image_url'] || itemObj['image'] || '';
            const is_featured = (itemObj['featured'] || '').toString().toLowerCase() === 'yes' || itemObj['featured'] === true;

            if (name && brand && !isNaN(price) && price > 0) {
              validItems.push({ name, brand, price, stock, condition, gender, description, image_url, is_featured });
            }
          }
        }
      }

      if (validItems.length === 0) {
        throw new Error('No valid watch items found. Please check column headers: Name, Brand, Price, Stock, Condition, Gender, Description, Image Link');
      }

      const res = await batchImportWatches(validItems);
      setImportSuccess(`Successfully imported ${res.importedCount || validItems.length} watch listings!`);
      loadData();
    } catch (err) {
      setImportError(err.message || 'Failed to process Excel file.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  // Multi-hero toggle: starring/unstarring updates only the selected watch
  const handleToggleFeaturedWatch = async (watch) => {
    const targetIdStr = String(watch.id).trim();
    if (updatingHeroIdsRef.current.has(targetIdStr)) return;
    setActionError(null);

    const currentlyFeatured = isWatchFeatured(watch);
    const nextFeatured = !currentlyFeatured;

    updatingHeroIdsRef.current.add(targetIdStr);
    setUpdatingHeroIds((prev) => (prev.includes(targetIdStr) ? prev : [...prev, targetIdStr]));

    // Optimistic update (keep all other featured watches unchanged)
    setWatches((prev) =>
      prev.map((w) =>
        String(w.id).trim() === targetIdStr ? { ...w, is_featured: nextFeatured } : w
      )
    );

    try {
      const res = await updateWatch(watch.id, { is_featured: nextFeatured });
      if (res && res.watch) {
        setWatches((prev) =>
          prev.map((w) => (String(w.id).trim() === targetIdStr ? { ...w, ...res.watch } : w))
        );
      }
    } catch (err) {
      setWatches((prev) =>
        prev.map((w) =>
          String(w.id).trim() === targetIdStr ? { ...w, is_featured: currentlyFeatured } : w
        )
      );
      setActionError('Failed to update homepage featured watch: ' + (err.message || 'Server error'));
    } finally {
      updatingHeroIdsRef.current.delete(targetIdStr);
      setUpdatingHeroIds((prev) => prev.filter((id) => id !== targetIdStr));
    }
  };

  // Multi-select New Arrivals toggle: updates only the selected watch
  const handleToggleNewArrivalWatch = async (watch) => {
    const targetIdStr = String(watch.id).trim();
    if (updatingNewArrivalIdsRef.current.has(targetIdStr)) return;
    setActionError(null);

    const currentlyNewArrival = isWatchNewArrival(watch);
    const nextNewArrival = !currentlyNewArrival;

    updatingNewArrivalIdsRef.current.add(targetIdStr);
    setUpdatingNewArrivalIds((prev) => (prev.includes(targetIdStr) ? prev : [...prev, targetIdStr]));

    // Optimistic update (keep all other new arrivals unchanged)
    setWatches((prev) =>
      prev.map((w) =>
        String(w.id).trim() === targetIdStr ? { ...w, is_new_arrival: nextNewArrival } : w
      )
    );

    try {
      const res = await updateWatch(watch.id, { is_new_arrival: nextNewArrival });
      if (res && res.watch) {
        setWatches((prev) =>
          prev.map((w) => (String(w.id).trim() === targetIdStr ? { ...w, ...res.watch } : w))
        );
      }
    } catch (err) {
      setWatches((prev) =>
        prev.map((w) =>
          String(w.id).trim() === targetIdStr ? { ...w, is_new_arrival: currentlyNewArrival } : w
        )
      );
      setActionError('Failed to update New Arrivals: ' + (err.message || 'Server error'));
    } finally {
      updatingNewArrivalIdsRef.current.delete(targetIdStr);
      setUpdatingNewArrivalIds((prev) => prev.filter((id) => id !== targetIdStr));
    }
  };

  const handleToggleFeaturedTx = async (tx) => {
    setActionError(null);
    try {
      const nextFeatured = !(tx.is_featured ?? true);
      await updateTransaction(tx.id, { is_featured: nextFeatured });
      setTransactions((prev) => prev.map((t) => (t.id === tx.id ? { ...t, is_featured: nextFeatured } : t)));
    } catch (err) {
      setActionError('Failed to update featured transaction status: ' + (err.message || 'Server error'));
    }
  };

  // Quick Stock Adjustment Handler (- / + buttons, clamped at >= 0)
  const handleStockChange = async (watch, delta) => {
    const currentStock = Number(watch.stock || 0);
    const newStock = Math.max(0, currentStock + delta);
    if (newStock === currentStock) return;

    setActionError(null);
    setUpdatingStockId(watch.id);
    const previousWatches = watches;

    setWatches((prev) => prev.map((w) => (w.id === watch.id ? { ...w, stock: newStock } : w)));

    try {
      await updateWatch(watch.id, { stock: newStock });
    } catch (err) {
      console.error('Failed to update stock:', err);
      setWatches(previousWatches);
      setActionError('Failed to update stock: ' + (err.message || 'Server error'));
    } finally {
      setUpdatingStockId(null);
    }
  };

  // Watch Modal Handlers
  const handleOpenAddWatch = () => {
    setEditingWatch(null);
    setWatchName('');
    setWatchBrand(managedBrands[0] || 'Other');
    setWatchCustomBrand('');
    setWatchGender('Unisex');
    setWatchPrice('');
    setWatchInitialPrice(null);
    setWatchIsOnSale(false);
    setWatchOriginalPrice('');
    setWatchStock('1');
    setWatchCondition('Brand New');
    setWatchDescription('');
    setWatchImageUrlInput('');
    setWatchImageList([]);
    setWatchError(null);
    setShowWatchModal(true);
  };

  const handleOpenEditWatch = (watch) => {
    setOpenMenuWatch(null);
    setEditingWatch(watch);
    setWatchName(watch.name || '');
    if (brandOptions.includes(watch.brand)) {
      setWatchBrand(watch.brand);
      setWatchCustomBrand('');
    } else {
      setWatchBrand('Other');
      setWatchCustomBrand(watch.brand || '');
    }
    setWatchGender(watch.gender || 'Unisex');
    setWatchPrice(watch.price !== undefined ? watch.price.toString() : '');
    setWatchInitialPrice(Number(watch.price || 0));
    setWatchIsOnSale(Boolean(watch.is_on_sale && Number(watch.original_price) > Number(watch.price)));
    setWatchOriginalPrice(watch.original_price ? String(watch.original_price) : '');
    setWatchStock(watch.stock !== undefined ? watch.stock.toString() : '1');
    setWatchCondition(watch.condition || 'Brand New');
    setWatchDescription(watch.description || '');
    const rawImgs = Array.isArray(watch.images) && watch.images.length > 0
      ? watch.images
      : (watch.image_url ? [watch.image_url] : []);
    setWatchImageList(
      rawImgs
        .filter((img) => typeof img === 'string' && img.trim())
        .map((img, idx) => ({
          id: `existing-${idx}-${Date.now()}-${Math.random()}`,
          url: img,
          file: null,
          preview: getImageUrl(img)
        }))
    );
    setWatchImageUrlInput('');
    setWatchError(null);
    setShowWatchModal(true);
  };

  const MAX_WATCH_PHOTOS = 10;

  const readFileAsDataUrl = (file) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

  const handleAddWatchFiles = async (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_WATCH_PHOTOS - watchImageList.length;
    if (remainingSlots <= 0) {
      setWatchError(`A maximum of ${MAX_WATCH_PHOTOS} photos is allowed per watch.`);
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    if (selectedFiles.length > remainingSlots) {
      setWatchError(`Only ${remainingSlots} more photo${remainingSlots === 1 ? '' : 's'} can be added (max ${MAX_WATCH_PHOTOS} per watch).`);
    } else {
      setWatchError(null);
    }

    const processed = await Promise.all(
      filesToProcess.map(async (rawFile, idx) => {
        const file = await compressImageFile(rawFile);
        const preview = await readFileAsDataUrl(file);
        return {
          id: `file-${idx}-${Date.now()}-${Math.random()}`,
          url: '',
          file,
          preview
        };
      })
    );

    setWatchImageList((prev) => [...prev, ...processed].slice(0, MAX_WATCH_PHOTOS));
  };

  const handleAddWatchImageUrl = () => {
    const trimmed = watchImageUrlInput.trim();
    if (!trimmed) return;
    if (watchImageList.length >= MAX_WATCH_PHOTOS) {
      setWatchError(`A maximum of ${MAX_WATCH_PHOTOS} photos is allowed per watch.`);
      return;
    }
    if (!isAllowedImageInput(trimmed)) {
      setWatchError('Image URL must start with https:// (or keep an existing uploaded photo).');
      return;
    }
    setWatchError(null);
    setWatchImageList((prev) => [
      ...prev,
      {
        id: `url-${Date.now()}-${Math.random()}`,
        url: trimmed,
        file: null,
        preview: getImageUrl(trimmed)
      }
    ]);
    setWatchImageUrlInput('');
  };

  const handleSetMainWatchImage = (index) => {
    if (index <= 0) return;
    setWatchImageList((prev) => {
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      if (!picked) return prev;
      next.unshift(picked);
      return next;
    });
  };

  const handleRemoveWatchImage = (idToRemove) => {
    setWatchImageList((prev) => prev.filter((img) => img.id !== idToRemove));
  };

  const handleWatchNameChange = (e) => {
    const val = e.target.value;
    setWatchName(val);

    const lower = val.toLowerCase();
    const brandMap = [
      { key: 'Audemars Piguet', targets: ['audemars piguet', 'audemars', 'ap'] },
      { key: 'Patek Philippe', targets: ['patek philippe', 'patek'] },
      { key: 'Tag Heuer', targets: ['tag heuer', 'tagheuer'] },
      { key: 'Rolex', targets: ['rolex'] },
      { key: 'Omega', targets: ['omega'] },
      { key: 'Seiko', targets: ['seiko'] },
      { key: 'Tissot', targets: ['tissot'] },
      { key: 'Casio', targets: ['casio', 'g-shock', 'gshock'] },
      { key: 'Cartier', targets: ['cartier'] }
    ];

    for (const item of brandMap) {
      if (item.targets.some((target) => lower.includes(target))) {
        if (brandOptions.includes(item.key)) {
          setWatchBrand(item.key);
          setWatchCustomBrand('');
        } else {
          setWatchBrand('Other');
          setWatchCustomBrand(item.key);
        }
        break;
      }
    }
  };

  const handleSaveWatch = async (e) => {
    e.preventDefault();
    setSavingWatch(true);
    setWatchError(null);

    const finalBrand = watchBrand === 'Other' ? watchCustomBrand : watchBrand;
    if (!finalBrand || !finalBrand.trim()) {
      setWatchError('Please specify the watch brand.');
      setSavingWatch(false);
      return;
    }

    const pendingUrl = watchImageUrlInput.trim();
    const finalImageList = [...watchImageList];
    if (pendingUrl) {
      if (!isAllowedImageInput(pendingUrl)) {
        setWatchError('Image URL must start with https:// (or keep an existing uploaded photo).');
        setSavingWatch(false);
        return;
      }
      if (finalImageList.length >= MAX_WATCH_PHOTOS) {
        setWatchError(`A maximum of ${MAX_WATCH_PHOTOS} photos is allowed per watch.`);
        setSavingWatch(false);
        return;
      }
      finalImageList.push({
        id: `pending-url-${Date.now()}`,
        url: pendingUrl,
        file: null,
        preview: getImageUrl(pendingUrl)
      });
    }

    if (finalImageList.length === 0) {
      setWatchError('At least 1 watch photo is required (upload photo files or add an HTTPS image URL).');
      setSavingWatch(false);
      return;
    }

    if (finalImageList.length > MAX_WATCH_PHOTOS) {
      setWatchError(`A maximum of ${MAX_WATCH_PHOTOS} photos is allowed per watch.`);
      setSavingWatch(false);
      return;
    }

    if (watchIsOnSale && (!watchOriginalPrice || Number(watchOriginalPrice) <= Number(watchPrice))) {
      setWatchError('Original price must be higher than the sale price when marked On Sale.');
      setSavingWatch(false);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('name', watchName);
      formData.append('brand', finalBrand);
      formData.append('gender', watchGender);
      formData.append('price', watchPrice);
      formData.append('is_on_sale', String(watchIsOnSale));
      formData.append('original_price', watchIsOnSale ? String(watchOriginalPrice) : '');
      formData.append('stock', String(Math.max(0, Number(watchStock || 0))));
      formData.append('condition', watchCondition);
      formData.append('description', watchDescription);

      const existingUrls = [];
      const orderTokens = [];
      let fileCounter = 0;

      finalImageList.forEach((img) => {
        if (img.file) {
          formData.append('images', img.file);
          orderTokens.push(`f:${fileCounter}`);
          fileCounter += 1;
        } else if (img.url) {
          orderTokens.push(`u:${existingUrls.length}`);
          existingUrls.push(img.url);
        }
      });

      if (existingUrls.length > 0) {
        formData.append('images', JSON.stringify(existingUrls));
        formData.append('image_url', existingUrls[0]);
      }
      formData.append('image_order', JSON.stringify(orderTokens));

      if (editingWatch) {
        await updateWatch(editingWatch.id, formData);
      } else {
        await createWatch(formData);
      }

      setShowWatchModal(false);
      await loadData();
    } catch (err) {
      setWatchError(err.message || 'Failed to save watch listing.');
    } finally {
      setSavingWatch(false);
    }
  };

  // Transaction Modal Handlers
  const handleOpenAddTx = () => {
    setEditingTx(null);
    setTxTitle('');
    setTxSubtitle('');
    setTxLocation('Cebu City');
    setTxCategory('Meetups');
    setTxBadge('Meetups');
    setTxNote('');
    setTxImageUrl('');
    setTxImageFile(null);
    setTxImagePreview('');
    setTxError(null);
    setShowTxModal(true);
  };

  const handleOpenEditTx = (tx) => {
    setEditingTx(tx);
    setTxTitle(tx.title || '');
    setTxSubtitle(tx.subtitle || '');
    setTxLocation(tx.location || 'Cebu City');
    setTxCategory(tx.category || 'Meetups');
    const rawBadge = String(tx.badge || tx.category || '').trim();
    const normalizedBadge = /oversea/i.test(rawBadge)
      ? 'Overseas Delivery'
      : /deliver/i.test(rawBadge)
        ? 'Delivery'
        : /meetup/i.test(rawBadge)
          ? 'Meetups'
          : (rawBadge || 'Meetups');
    setTxBadge(normalizedBadge);
    setTxNote(tx.note || '');
    setTxImageUrl(tx.image_url || tx.image || '');
    setTxImagePreview(getImageUrl(tx.image_url || tx.image));
    setTxImageFile(null);
    setTxError(null);
    setShowTxModal(true);
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    setSavingTx(true);
    setTxError(null);
    if (!txImageFile && txImageUrl && !isAllowedImageInput(txImageUrl)) {
      setTxError('Image URL must start with https:// (or keep the existing uploaded photo).');
      setSavingTx(false);
      return;
    }
    try {
      const formData = new FormData();
      formData.append('title', txTitle);
      formData.append('subtitle', txSubtitle);
      formData.append('location', txLocation);
      formData.append('category', txCategory);
      formData.append('badge', txBadge);
      formData.append('note', txNote);

      if (txImageFile) {
        formData.append('image', txImageFile);
      } else {
        formData.append('image_url', getImageUrl(txImageUrl));
      }

      if (editingTx) {
        await updateTransaction(editingTx.id, formData);
      } else {
        await createTransaction(formData);
      }

      setShowTxModal(false);
      await loadData();
    } catch (err) {
      setTxError(err.message || 'Failed to save transaction.');
    } finally {
      setSavingTx(false);
    }
  };

  // Delete Handlers
  const handleDeleteClick = (watch) => {
    setOpenMenuWatch(null);
    setDeleteId(watch.id);
    setDeleteName(watch.name);
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    setActionError(null);
    const targetId = deleteId;
    const previousWatches = watches;
    setDeleteId(null);

    setWatches((prev) =>
      prev.filter((w) => Number(w.id) !== Number(targetId) && String(w.id).trim() !== String(targetId).trim())
    );

    try {
      await apiDeleteWatch(targetId);
      await loadData();
    } catch (err) {
      setWatches(previousWatches);
      setActionError(err.message || 'Failed to delete watch.');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteTxClick = (tx) => {
    setDeleteTxId(tx.id);
    setDeleteTxTitle(tx.title);
  };

  const handleConfirmDeleteTx = async () => {
    if (!deleteTxId) return;
    setDeletingTx(true);
    setActionError(null);
    try {
      await apiDeleteTransaction(deleteTxId);
      setDeleteTxId(null);
      await loadData();
    } catch (err) {
      setActionError(err.message || 'Failed to delete transaction.');
    } finally {
      setDeletingTx(false);
    }
  };

  // Managed Brands Handlers
  const countWatchesForBrand = (brandName) => {
    const target = String(brandName || '').trim().toLowerCase();
    return watches.filter((w) => w && String(w.brand || '').trim().toLowerCase() === target).length;
  };

  const handleAddBrand = async (e) => {
    e.preventDefault();
    setBrandsError(null);
    setBrandsSuccess(null);
    const trimmed = newBrandName.trim();
    if (!trimmed) return;
    if (managedBrands.some((b) => b.toLowerCase() === trimmed.toLowerCase())) {
      setBrandsError(`"${trimmed}" is already in your brand list.`);
      return;
    }
    setSavingBrands(true);
    try {
      const res = await updateManagedBrands({ brands: [...managedBrands, trimmed] });
      setManagedBrands(res.brands || [...managedBrands, trimmed]);
      setNewBrandName('');
      setBrandsSuccess(`Added "${trimmed}" to your watch brands.`);
    } catch (err) {
      setBrandsError(err.message || 'Failed to add brand.');
    } finally {
      setSavingBrands(false);
    }
  };

  const handleMoveBrand = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= managedBrands.length) return;
    setBrandsError(null);
    setBrandsSuccess(null);
    const next = [...managedBrands];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    const prev = managedBrands;
    setManagedBrands(next);
    setSavingBrands(true);
    try {
      const res = await updateManagedBrands({ brands: next });
      setManagedBrands(res.brands || next);
    } catch (err) {
      setManagedBrands(prev);
      setBrandsError(err.message || 'Failed to reorder brands.');
    } finally {
      setSavingBrands(false);
    }
  };

  const handleStartRenameBrand = (index) => {
    setEditingBrandIndex(index);
    setEditingBrandName(managedBrands[index]);
    setRenameExistingWatches(true);
    setBrandsError(null);
    setBrandsSuccess(null);
  };

  const handleSaveRenameBrand = async (index) => {
    const oldName = managedBrands[index];
    const newName = editingBrandName.trim();
    if (!newName) {
      setBrandsError('Brand name cannot be empty.');
      return;
    }
    if (managedBrands.some((b, i) => i !== index && b.toLowerCase() === newName.toLowerCase())) {
      setBrandsError(`"${newName}" already exists in your brand list.`);
      return;
    }
    setSavingBrands(true);
    setBrandsError(null);
    setBrandsSuccess(null);
    const next = managedBrands.map((b, i) => (i === index ? newName : b));
    try {
      const payload = renameExistingWatches && oldName.toLowerCase() !== newName.toLowerCase()
        ? { brands: next, rename: { from: oldName, to: newName } }
        : { brands: next };
      const res = await updateManagedBrands(payload);
      setManagedBrands(res.brands || next);
      setEditingBrandIndex(null);
      setEditingBrandName('');
      if (renameExistingWatches && res.updatedWatchesCount > 0) {
        await loadData();
        setBrandsSuccess(`Renamed "${oldName}" to "${newName}" and updated ${res.updatedWatchesCount} watch(es).`);
      } else {
        setBrandsSuccess(`Renamed "${oldName}" to "${newName}".`);
      }
    } catch (err) {
      setBrandsError(err.message || 'Failed to rename brand.');
    } finally {
      setSavingBrands(false);
    }
  };

  const handleConfirmDeleteBrand = async () => {
    if (!brandToDelete) return;
    setBrandsError(null);
    setBrandsSuccess(null);
    if (managedBrands.length <= 1) {
      setBrandsError('Please keep at least one watch brand.');
      setBrandToDelete(null);
      return;
    }
    const next = managedBrands.filter((b) => b !== brandToDelete);
    setSavingBrands(true);
    try {
      const res = await updateManagedBrands({ brands: next });
      setManagedBrands(res.brands || next);
      setBrandsSuccess(`Removed "${brandToDelete}" from your storefront brand list.`);
    } catch (err) {
      setBrandsError(err.message || 'Failed to remove brand.');
    } finally {
      setSavingBrands(false);
      setBrandToDelete(null);
    }
  };

  // About Page Editor Handlers
  const handleAboutListChange = (field, index, value) => {
    setAboutForm((prev) => ({
      ...prev,
      [field]: prev[field].map((item, i) => (i === index ? value : item))
    }));
  };

  const handleAddAboutListItem = (field) => {
    setAboutForm((prev) => ({
      ...prev,
      [field]: [...prev[field], '']
    }));
  };

  const handleRemoveAboutListItem = (field, index) => {
    setAboutForm((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index)
    }));
  };

  const handleSaveAbout = async (e) => {
    e.preventDefault();
    setSavingAbout(true);
    setAboutError(null);
    setAboutSuccess(null);

    if (!aboutImageFile && aboutForm.owner_image_url && !isAllowedImageInput(aboutForm.owner_image_url)) {
      setAboutError('Owner photo URL must start with https:// (or keep the default / existing uploaded photo).');
      setSavingAbout(false);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('title', aboutForm.title);
      formData.append('location_title', aboutForm.location_title);
      formData.append('schedule_note', aboutForm.schedule_note);
      formData.append('owner_badge', aboutForm.owner_badge);
      formData.append('owner_bio', aboutForm.owner_bio);
      formData.append('highlights', JSON.stringify(aboutForm.highlights.map((s) => s.trim()).filter(Boolean)));
      formData.append('delivery_options', JSON.stringify(aboutForm.delivery_options.map((s) => s.trim()).filter(Boolean)));

      if (aboutImageFile) {
        formData.append('owner_image', aboutImageFile);
      } else {
        formData.append('owner_image_url', aboutForm.owner_image_url || '/owner-bea.jpg');
      }

      const res = await updateAboutSettings(formData);
      if (res && res.about) {
        setAboutForm({
          ...DEFAULT_ABOUT_FORM,
          ...res.about,
          highlights: Array.isArray(res.about.highlights) ? res.about.highlights : [],
          delivery_options: Array.isArray(res.about.delivery_options) ? res.about.delivery_options : []
        });
        setAboutImagePreview(getImageUrl(res.about.owner_image_url));
        setAboutImageFile(null);
      }
      setAboutSuccess('About page saved and updated live!');
    } catch (err) {
      setAboutError(err.message || 'Failed to save About page.');
    } finally {
      setSavingAbout(false);
    }
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSavingContact(true);
    setContactError(null);
    setContactSuccess(null);

    try {
      const formData = new FormData();
      formData.append('owner_name', aboutForm.owner_name || '');
      formData.append('phone', aboutForm.phone || '');
      formData.append('whatsapp_number', aboutForm.whatsapp_number || '');
      formData.append('contact_email', aboutForm.contact_email || '');
      formData.append('messenger_url', aboutForm.messenger_url || '');
      formData.append('facebook_url', aboutForm.facebook_url || '');
      formData.append('instagram_url', aboutForm.instagram_url || '');
      formData.append('tiktok_url', aboutForm.tiktok_url || '');

      const res = await updateAboutSettings(formData);
      if (res && res.about) {
        setAboutForm({
          ...DEFAULT_ABOUT_FORM,
          ...res.about,
          highlights: Array.isArray(res.about.highlights) ? res.about.highlights : [],
          delivery_options: Array.isArray(res.about.delivery_options) ? res.about.delivery_options : []
        });
      }
      setContactSuccess('Contact details saved! Your website links and AI Concierge are now synced.');
    } catch (err) {
      setContactError(err.message || 'Failed to save contact details.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword.trim()) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 12) {
      setPasswordError('New password must be at least 12 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordError('New password must be different from your current password.');
      return;
    }

    setChangingPassword(true);
    try {
      await changeAdminPassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setPasswordSuccess('Password updated! This browser stays signed in, and other active sessions have been signed out.');
    } catch (err) {
      setPasswordError(err.message || 'Failed to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  // Site Control Save Handlers
  const handleSaveMaintenance = async (e, overrideEnabled = undefined) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingMaintenance(true);
    setMaintenanceError(null);
    setMaintenanceSuccess(null);
    const nextEnabled = overrideEnabled !== undefined ? overrideEnabled : maintenanceForm.enabled;
    try {
      const res = await updateMaintenanceSettings({
        enabled: nextEnabled,
        title: maintenanceForm.title,
        message: maintenanceForm.message,
        eta_text: maintenanceForm.eta_text
      });
      if (res && res.maintenance) {
        setMaintenanceForm({ ...DEFAULT_SITE_FORMS.maintenance, ...res.maintenance });
      }
      setMaintenanceSuccess(nextEnabled ? 'Maintenance mode is now ON for visitors.' : 'Maintenance mode is now OFF. Storefront is live.');
    } catch (err) {
      setMaintenanceError(err.message || 'Failed to update maintenance mode.');
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleSaveAnnouncement = async (e) => {
    e.preventDefault();
    setSavingAnnouncement(true);
    setAnnouncementError(null);
    setAnnouncementSuccess(null);
    try {
      const res = await updateAnnouncementSettings({
        enabled: announcementForm.enabled,
        message: announcementForm.message,
        link_url: announcementForm.link_url,
        link_label: announcementForm.link_label,
        style: announcementForm.style
      });
      if (res && res.announcement) {
        setAnnouncementForm({ ...DEFAULT_SITE_FORMS.announcement, ...res.announcement });
      }
      setAnnouncementSuccess(announcementForm.enabled ? 'Announcement banner is now live!' : 'Announcement banner saved (currently OFF).');
    } catch (err) {
      setAnnouncementError(err.message || 'Failed to save announcement banner.');
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const handleToggleDiscountWatch = (watchId) => {
    const idStr = String(watchId).trim();
    updateSelectedDiscountSet((prev) => {
      const exists = prev.watch_ids.includes(idStr);
      return {
        ...prev,
        watch_ids: exists
          ? prev.watch_ids.filter((id) => id !== idStr)
          : [...prev.watch_ids, idStr]
      };
    });
  };

  const handleAddDiscountSet = () => {
    if (discountSets.length >= MAX_BULK_DISCOUNT_SETS) {
      setDiscountError(`You can save up to ${MAX_BULK_DISCOUNT_SETS} discount sets.`);
      return;
    }
    const newId = `set-${Date.now().toString(36)}`;
    const nextNum = discountSets.length + 1;
    const newSet = {
      ...DEFAULT_BULK_SET,
      id: newId,
      name: `Discount Set ${nextNum}`,
      enabled: false,
      label: 'SALE',
      discount_type: 'percent',
      discount_value: 10,
      watch_ids: []
    };
    setDiscountSets((prev) => [...prev, newSet]);
    setSelectedDiscountSetId(newId);
    setDiscountDirty(true);
    setDiscountError(null);
    setDiscountSuccess(null);
  };

  const handleDuplicateDiscountSet = () => {
    if (discountSets.length >= MAX_BULK_DISCOUNT_SETS) {
      setDiscountError(`You can save up to ${MAX_BULK_DISCOUNT_SETS} discount sets.`);
      return;
    }
    const newId = `set-${Date.now().toString(36)}`;
    const clone = {
      ...discountForm,
      id: newId,
      name: `${discountForm.name} (Copy)`.slice(0, 60),
      enabled: false,
      watch_ids: [...(discountForm.watch_ids || [])]
    };
    setDiscountSets((prev) => [...prev, clone]);
    setSelectedDiscountSetId(newId);
    setDiscountDirty(true);
    setDiscountError(null);
    setDiscountSuccess(null);
  };

  const handleDeleteDiscountSet = (targetId) => {
    if (discountSets.length <= 1) return;
    const remaining = discountSets.filter((s) => s.id !== targetId);
    setDiscountSets(remaining);
    if (selectedDiscountSetId === targetId) {
      setSelectedDiscountSetId(remaining[0].id);
    }
    setDiscountDirty(true);
    setDiscountError(null);
    setDiscountSuccess(null);
  };

  const persistBulkDiscountSets = async (setsToSave, activeIdToSave, customSuccessMsg = null) => {
    setSavingDiscount(true);
    setDiscountError(null);
    setDiscountSuccess(null);
    try {
      const payloadSets = setsToSave.map((s) => ({
        id: s.id,
        name: s.name,
        enabled: s.enabled === true,
        label: s.label,
        discount_type: s.discount_type,
        discount_value: Number(s.discount_value || 0),
        scope: s.scope,
        brand: s.scope === 'brand' ? s.brand : '',
        condition: s.scope === 'condition' ? s.condition : '',
        watch_ids: s.scope === 'selected' ? s.watch_ids : [],
        schedule_enabled: s.schedule_enabled === true,
        start_at: s.schedule_enabled ? fromDateTimeLocalValue(s.start_at) : '',
        end_at: s.schedule_enabled ? fromDateTimeLocalValue(s.end_at) : ''
      }));
      const res = await updateBulkDiscountSettings({
        active_set_id: activeIdToSave,
        sets: payloadSets
      });
      if (res && res.bulk_discount) {
        const rawSets = Array.isArray(res.bulk_discount.sets) && res.bulk_discount.sets.length > 0
          ? res.bulk_discount.sets
          : [res.bulk_discount];
        const normalizedSets = rawSets.map((s, idx) => normalizeFrontendBulkSet(s, idx));
        setDiscountSets(normalizedSets);
        const preferredId = res.bulk_discount.active_set_id && normalizedSets.some((s) => s.id === res.bulk_discount.active_set_id)
          ? res.bulk_discount.active_set_id
          : normalizedSets[0].id;
        setSelectedDiscountSetId(preferredId);
      }
      setDiscountDirty(false);
      await loadData({ silent: true });
      const activeCount = payloadSets.filter((s) => s.enabled).length;
      setDiscountSuccess(
        customSuccessMsg ||
        (activeCount > 0
          ? `Saved ${payloadSets.length} discount set${payloadSets.length === 1 ? '' : 's'} (${activeCount} enabled) and synced across your storefront!`
          : `Saved ${payloadSets.length} discount set${payloadSets.length === 1 ? '' : 's'}. All discounts are currently OFF.`)
      );
      return true;
    } catch (err) {
      setDiscountError(err.message || 'Failed to save bulk discount settings.');
      return false;
    } finally {
      setSavingDiscount(false);
    }
  };

  const handleToggleDiscountSetEnabled = async (targetId) => {
    if (savingDiscount) return;
    const target = discountSets.find((s) => s.id === targetId);
    if (!target) return;
    const nextEnabled = !target.enabled;
    const nextSets = discountSets.map((s) => (
      s.id === targetId ? { ...s, enabled: nextEnabled } : s
    ));
    const ok = await persistBulkDiscountSets(
      nextSets,
      selectedDiscountSetId,
      nextEnabled
        ? `"${target.name}" turned ON and synced across your storefront!`
        : `"${target.name}" turned OFF and synced across your storefront.`
    );
    if (!ok) {
      setSelectedDiscountSetId(targetId);
    }
  };

  const handleUseOnlyDiscountSet = async (targetId) => {
    if (savingDiscount) return;
    const target = discountSets.find((s) => s.id === targetId);
    if (!target) return;
    const nextSets = discountSets.map((s) => ({
      ...s,
      enabled: s.id === targetId
    }));
    const ok = await persistBulkDiscountSets(
      nextSets,
      targetId,
      `"${target.name}" is now the only active discount set across your storefront!`
    );
    if (!ok) {
      setSelectedDiscountSetId(targetId);
    }
  };

  const handleSaveBulkDiscount = async (e) => {
    e.preventDefault();
    await persistBulkDiscountSets(discountSets, selectedDiscountSetId);
  };

  const handleSaveLaunch = async (e) => {
    e.preventDefault();
    setSavingLaunch(true);
    setLaunchError(null);
    setLaunchSuccess(null);
    try {
      const res = await updateLaunchSettings({
        enabled: launchForm.enabled,
        mode: launchForm.mode,
        launch_at: fromDateTimeLocalValue(launchForm.launch_at) || DEFAULT_SITE_FORMS.launch.launch_at,
        headline: launchForm.headline,
        subtitle: launchForm.subtitle,
        show_opening_effect: launchForm.show_opening_effect
      });
      if (res && res.launch) {
        setLaunchForm({
          ...DEFAULT_SITE_FORMS.launch,
          ...res.launch,
          launch_at: toDateTimeLocalValue(res.launch.launch_at) || launchForm.launch_at
        });
      }
      setLaunchSuccess(launchForm.enabled ? 'Launch effect saved and active!' : 'Launch effect turned OFF.');
    } catch (err) {
      setLaunchError(err.message || 'Failed to save launch settings.');
    } finally {
      setSavingLaunch(false);
    }
  };

  // Live bulk discount status + affected preview list
  const activeDiscountSetsCount = useMemo(
    () => discountSets.filter((s) => getBulkSetStatus(s).key === 'active').length,
    [discountSets]
  );

  const discountStatus = useMemo(
    () => getBulkSetStatus(discountForm),
    [discountForm]
  );

  const activeTabLabel = {
    inventory: 'Inventory',
    brands: 'Watch brands',
    transactions: 'Featured transactions',
    about: 'About page',
    contact: 'Contact details',
    announcement: 'Announcement banner',
    discounts: 'Bulk discount',
    launch: 'Launch effect',
    maintenance: 'Maintenance mode',
    password: 'Change password'
  }[activeTab] || 'Inventory';

  const discountPreviewWatches = useMemo(() => {
    const val = Number(discountForm.discount_value || 0);
    return watches
      .filter((w) => {
        if (!w) return false;
        if (discountForm.scope === 'all') return true;
        if (discountForm.scope === 'brand') {
          return discountForm.brand && String(w.brand || '').toLowerCase() === discountForm.brand.toLowerCase();
        }
        if (discountForm.scope === 'condition') {
          return discountForm.condition && w.condition === discountForm.condition;
        }
        if (discountForm.scope === 'selected') {
          return discountForm.watch_ids.includes(String(w.id).trim());
        }
        return false;
      })
      .map((w) => {
        const basePrice = Number(w.price || 0);
        const manualOrig = Number(w.original_price);
        const hasManual = Boolean(w.is_on_sale && Number.isFinite(manualOrig) && manualOrig > basePrice);
        const orig = hasManual ? manualOrig : basePrice;
        const discounted = val > 0
          ? (discountForm.discount_type === 'fixed'
              ? Math.max(0, Math.round(orig - val))
              : Math.max(0, Math.round(orig * (1 - Math.min(90, val) / 100))))
          : orig;
        const savings = Math.max(0, orig - discounted);
        const pct = orig > 0 ? Math.max(0, Math.round((savings / orig) * 100)) : 0;
        return { ...w, previewOrig: orig, previewSale: discounted, previewPct: pct };
      });
  }, [watches, discountForm]);

  const selectTab = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    setOpenMenuWatch(null);
  };

  return (
    <div className={`admin-shell ${enteringDashboard ? 'is-entering' : ''}`}>
      {/* Left Sidebar (collapses into top bar on mobile) */}
      <aside className="admin-sidebar" aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <div className="admin-brand-lockup">
            <div className="admin-logo-ring">
              <WatchLabLogo size={40} />
            </div>
            <div className="admin-brand-text">
              <h2 className="admin-brand">Watch Lab Cebu</h2>
              <span className="admin-brand-sub">Admin · {activeTabLabel}</span>
            </div>
          </div>
          <button
            type="button"
            className="admin-mobile-menu-btn"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((prev) => !prev)}
          >
            {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <div className={`admin-sidebar-drawer ${mobileNavOpen ? 'is-open' : ''}`}>
          <nav className="admin-nav">
            <div className="admin-nav-section">
              <div className="admin-nav-label">Catalog</div>
              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'inventory' ? 'active' : ''}`}
                aria-current={activeTab === 'inventory' ? 'page' : undefined}
                onClick={() => selectTab('inventory')}
              >
                <span className="admin-nav-item-main">
                  <Package size={16} aria-hidden="true" />
                  <span>Inventory</span>
                </span>
                <span className="admin-nav-count">{watches.length}</span>
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'brands' ? 'active' : ''}`}
                aria-current={activeTab === 'brands' ? 'page' : undefined}
                onClick={() => selectTab('brands')}
              >
                <span className="admin-nav-item-main">
                  <Tag size={16} aria-hidden="true" />
                  <span>Watch brands</span>
                </span>
                <span className="admin-nav-count">{managedBrands.length}</span>
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'transactions' ? 'active' : ''}`}
                aria-current={activeTab === 'transactions' ? 'page' : undefined}
                onClick={() => selectTab('transactions')}
              >
                <span className="admin-nav-item-main">
                  <ShoppingBag size={16} aria-hidden="true" />
                  <span>Transactions</span>
                </span>
                <span className="admin-nav-count">{transactions.length}</span>
              </button>
            </div>

            <div className="admin-nav-section">
              <div className="admin-nav-label">Storefront</div>
              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'about' ? 'active' : ''}`}
                aria-current={activeTab === 'about' ? 'page' : undefined}
                onClick={() => selectTab('about')}
              >
                <span className="admin-nav-item-main">
                  <ImageIcon size={16} aria-hidden="true" />
                  <span>About page</span>
                </span>
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'contact' ? 'active' : ''}`}
                aria-current={activeTab === 'contact' ? 'page' : undefined}
                onClick={() => selectTab('contact')}
              >
                <span className="admin-nav-item-main">
                  <MapPin size={16} aria-hidden="true" />
                  <span>Contact details</span>
                </span>
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'announcement' ? 'active' : ''}`}
                aria-current={activeTab === 'announcement' ? 'page' : undefined}
                onClick={() => selectTab('announcement')}
              >
                <span className="admin-nav-item-main">
                  <Megaphone size={16} aria-hidden="true" />
                  <span>Announcement</span>
                </span>
                {announcementForm.enabled && (
                  <span className="admin-nav-dot" aria-label="Active" title="Announcement banner is ON" />
                )}
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'discounts' ? 'active' : ''}`}
                aria-current={activeTab === 'discounts' ? 'page' : undefined}
                onClick={() => selectTab('discounts')}
              >
                <span className="admin-nav-item-main">
                  <Percent size={16} aria-hidden="true" />
                  <span>Bulk discount</span>
                </span>
                {activeDiscountSetsCount > 0 ? (
                  <span className="admin-nav-pill">{activeDiscountSetsCount} ON</span>
                ) : (
                  <span className="admin-nav-count">{discountSets.length}</span>
                )}
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'launch' ? 'active' : ''}`}
                aria-current={activeTab === 'launch' ? 'page' : undefined}
                onClick={() => selectTab('launch')}
              >
                <span className="admin-nav-item-main">
                  <Clock size={16} aria-hidden="true" />
                  <span>Launch effect</span>
                </span>
                {launchForm.enabled && (
                  <span className="admin-nav-dot" aria-label="Enabled" title="Launch effect is ON" />
                )}
              </button>
            </div>

            <div className="admin-nav-section">
              <div className="admin-nav-label">System</div>
              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'maintenance' ? 'active' : ''}`}
                aria-current={activeTab === 'maintenance' ? 'page' : undefined}
                onClick={() => selectTab('maintenance')}
              >
                <span className="admin-nav-item-main">
                  <Wrench size={16} aria-hidden="true" />
                  <span>Maintenance</span>
                </span>
                {maintenanceForm.enabled && (
                  <span className="admin-nav-pill">ON</span>
                )}
              </button>

              <button
                type="button"
                className={`admin-nav-item ${activeTab === 'password' ? 'active' : ''}`}
                aria-current={activeTab === 'password' ? 'page' : undefined}
                onClick={() => selectTab('password')}
              >
                <span className="admin-nav-item-main">
                  <Lock size={16} aria-hidden="true" />
                  <span>Change password</span>
                </span>
              </button>
            </div>
          </nav>

          <div className="admin-sidebar-footer">
            <Link
              to="/"
              className="admin-nav-item"
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="admin-nav-item-main">
                <ExternalLink size={16} aria-hidden="true" />
                <span>View website</span>
              </span>
            </Link>

            <button
              type="button"
              className="admin-nav-item admin-nav-logout"
              onClick={() => {
                setMobileNavOpen(false);
                setShowLogoutConfirm(true);
              }}
            >
              <span className="admin-nav-item-main">
                <LogOut size={16} aria-hidden="true" />
                <span>Log out</span>
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="admin-main">
        {/* Page Header */}
        <header className="admin-header">
          <div>
            <h1 className="admin-title">
              {activeTab === 'inventory'
                ? 'Inventory'
                : activeTab === 'brands'
                  ? 'Watch brands'
                  : activeTab === 'about'
                    ? 'About page'
                    : activeTab === 'contact'
                      ? 'Contact details'
                      : activeTab === 'announcement'
                        ? 'Announcement banner'
                        : activeTab === 'discounts'
                          ? 'Bulk discount'
                          : activeTab === 'launch'
                            ? 'Launch effect'
                            : activeTab === 'maintenance'
                              ? 'Maintenance mode'
                              : activeTab === 'password'
                                ? 'Change password'
                                : 'Featured transactions'}
            </h1>
            {activeTab === 'announcement' && (
              <p className="admin-summary">
                Show a promo or update bar across the top of your website
              </p>
            )}
            {activeTab === 'discounts' && (
              <p className="admin-summary">
                Toggle or schedule storewide discounts without overwriting individual watch prices
              </p>
            )}
            {activeTab === 'launch' && (
              <p className="admin-summary">
                Configure your timepiece-themed January 3 launch countdown and opening reveal
              </p>
            )}
            {activeTab === 'maintenance' && (
              <p className="admin-summary">
                Temporarily pause public access with a Watch Lab maintenance screen (admins stay signed in)
              </p>
            )}
            {activeTab === 'password' && (
              <p className="admin-summary">
                Update your administrator sign-in password for {admin?.email || 'your admin account'}
              </p>
            )}
            {activeTab === 'transactions' && (
              <p className="admin-summary">
                {`${featuredTxCount} featured on homepage, ${transactions.length} total`}
              </p>
            )}
            {activeTab === 'brands' && (
              <p className="admin-summary">
                {`Manage the ${managedBrands.length} brand${managedBrands.length === 1 ? '' : 's'} shown in filters, forms, and AI concierge`}
              </p>
            )}
            {activeTab === 'about' && (
              <p className="admin-summary">
                Edit the highlights, location, owner bio, and photo shown on your About page
              </p>
            )}
            {activeTab === 'contact' && (
              <p className="admin-summary">
                Customize owner contact info and social links used across the website and AI Concierge
              </p>
            )}
          </div>

          <div className="admin-header-actions">
            <button
              type="button"
              onClick={handleRefreshData}
              disabled={refreshing || loading}
              className="admin-btn admin-btn-secondary"
              title="Refresh latest inventory and transactions"
            >
              <RefreshCw size={16} className={refreshing ? 'spin' : ''} aria-hidden="true" />
              <span>{refreshing ? 'Refreshing...' : 'Refresh catalog'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setImportError(null);
                setImportSuccess(null);
                setShowImportModal(true);
              }}
              className="admin-btn admin-btn-secondary"
            >
              <span>Import Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="admin-btn admin-btn-secondary"
            >
              <span>Export Excel</span>
            </button>

            <div className="admin-dropdown-wrap" ref={addDropdownRef}>
              <button
                type="button"
                className="admin-btn admin-btn-primary"
                aria-expanded={showAddDropdown}
                aria-haspopup="menu"
                onClick={() => setShowAddDropdown((prev) => !prev)}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Add</span>
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  style={{
                    transition: 'transform 0.15s ease',
                    transform: showAddDropdown ? 'rotate(180deg)' : 'rotate(0deg)'
                  }}
                />
              </button>

              {showAddDropdown && (
                <div className="admin-popover" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="admin-popover-item"
                    onClick={() => {
                      setShowAddDropdown(false);
                      handleOpenAddWatch();
                    }}
                  >
                    <Package size={16} aria-hidden="true" />
                    <span>Add New Watch</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="admin-popover-item"
                    onClick={() => {
                      setShowAddDropdown(false);
                      handleOpenAddTx();
                    }}
                  >
                    <Sparkles size={16} aria-hidden="true" />
                    <span>Add Featured Transaction</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Inline Error Banners */}
        {loadError && (
          <div className="admin-alert" role="alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <AlertCircle size={18} aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              className="admin-btn admin-btn-secondary"
              onClick={loadData}
            >
              Retry
            </button>
          </div>
        )}

        {actionError && (
          <div className="admin-alert" role="alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <AlertCircle size={18} aria-hidden="true" />
              <span>{actionError}</span>
            </div>
            <button
              type="button"
              className="admin-btn-icon"
              aria-label="Dismiss error message"
              onClick={() => setActionError(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* TAB 1: INVENTORY */}
        {activeTab === 'inventory' && (
          <>
            {/* Summary Stat Cards */}
            <section className="admin-stats-grid" aria-label="Inventory summary metrics">
              <div className="admin-card admin-stat-card is-value">
                <div className="admin-stat-icon is-value" aria-hidden="true">
                  <DollarSign size={26} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="admin-stat-label">Total portfolio value</div>
                  <div className="admin-stat-value">
                    {loading ? '—' : formatPrice(summary.totalValue)}
                  </div>
                </div>
              </div>

              <div className="admin-card admin-stat-card is-available">
                <div className="admin-stat-icon is-available" aria-hidden="true">
                  <Package size={26} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="admin-stat-label">Available watches</div>
                  <div className="admin-stat-value">
                    {loading ? '—' : `${summary.availableUnits} ${summary.availableUnits === 1 ? 'Unit' : 'Units'}`}
                  </div>
                </div>
              </div>

              <div className="admin-card admin-stat-card is-soldout">
                <div className="admin-stat-icon is-soldout" aria-hidden="true">
                  <ShoppingBag size={26} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="admin-stat-label">Sold out watches</div>
                  <div className="admin-stat-value">
                    {loading ? '—' : `${summary.soldOut} ${summary.soldOut === 1 ? 'Watch' : 'Watches'}`}
                  </div>
                </div>
              </div>
            </section>

            {/* Homepage Hero Panel */}
            <section
              className={`admin-card admin-hero-card ${featuredWatches.length > 1 ? 'is-multiple' : ''}`}
              aria-label="Homepage featured watches"
            >
              {loading ? (
                <>
                  <div className="admin-hero-main">
                    <div className="admin-hero-thumb">
                      <ImageIcon size={24} aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-hero-label">Featured on your homepage</div>
                      <div className="admin-hero-title">Loading featured watches...</div>
                    </div>
                  </div>
                  <div className="admin-hero-hint">Star watches below to add them to the hero slideshow</div>
                </>
              ) : featuredWatches.length === 0 ? (
                <>
                  <div className="admin-hero-main is-morph-key" key="none">
                    <div className="admin-hero-thumb">
                      <ImageIcon size={24} aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-hero-label">Featured on your homepage</div>
                      <div className="admin-hero-title">No watches featured yet</div>
                    </div>
                  </div>
                  <div className="admin-hero-hint">
                    Star watches below to feature them in your homepage hero
                  </div>
                </>
              ) : featuredWatches.length === 1 ? (
                <>
                  <div className="admin-hero-main is-morph-key" key={featuredWatches[0].id}>
                    <div className="admin-hero-thumb">
                      <ProtectedImage
                        src={getImageUrl(featuredWatches[0].image_url)}
                        alt={`${featuredWatches[0].brand} ${featuredWatches[0].name}`}
                        loading="eager"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-hero-label">Featured on your homepage</div>
                      <div className="admin-hero-title">
                        {(() => {
                          const fw = featuredWatches[0];
                          const hSale = getSaleInfo(fw);
                          return hSale.isOnSale ? (
                            <span className="sale-price-wrap" style={{ gap: '10px' }}>
                              <span>{fw.brand} {fw.name},</span>
                              <span className="price-original" style={{ fontSize: '0.98rem' }}>
                                {formatPrice(hSale.originalPrice)}
                              </span>
                              <span className="price-sale">{formatPrice(hSale.salePrice)}</span>
                              <span className="badge-sale">SALE -{hSale.discountPercent}%</span>
                            </span>
                          ) : (
                            `${fw.brand} ${fw.name}, ${formatPrice(fw.price)}`
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                  <div className="admin-hero-hint">
                    Star more watches below to build a hero slideshow
                  </div>
                </>
              ) : (
                <>
                  <div className="admin-hero-header">
                    <div className="admin-hero-label" style={{ marginBottom: 0 }}>
                      Featured on your homepage ({featuredWatches.length} watches)
                    </div>
                    <div className="admin-hero-hint">
                      Cycles automatically in the hero slideshow
                    </div>
                  </div>
                  <div className="admin-hero-list">
                    {featuredWatches.map((fw) => {
                      const fwIdStr = String(fw.id).trim();
                      const hSale = getSaleInfo(fw);
                      return (
                        <div key={fw.id} className="admin-hero-chip">
                          <div className="admin-hero-chip-thumb">
                            <ProtectedImage
                              src={getImageUrl(fw.image_url)}
                              alt={`${fw.brand} ${fw.name}`}
                              loading="eager"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                          <div className="admin-hero-chip-info">
                            <div className="admin-hero-chip-name">{fw.brand} {fw.name}</div>
                            <div className="admin-hero-chip-price">
                              {hSale.isOnSale ? (
                                <>
                                  <span className="price-original" style={{ fontSize: '0.74rem' }}>
                                    {formatPrice(hSale.originalPrice)}
                                  </span>
                                  <span>{formatPrice(hSale.salePrice)}</span>
                                </>
                              ) : (
                                formatPrice(fw.price)
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="admin-hero-chip-remove"
                            aria-label={`Remove ${fw.name} from homepage hero`}
                            title="Remove from homepage hero"
                            disabled={updatingHeroIds.includes(fwIdStr)}
                            onClick={() => handleToggleFeaturedWatch(fw)}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* Homepage New Arrivals Panel */}
            <section
              className={`admin-card admin-hero-card ${newArrivalWatches.length > 1 ? 'is-multiple' : ''}`}
              aria-label="Homepage new arrivals watches"
            >
              {loading ? (
                <>
                  <div className="admin-hero-main">
                    <div className="admin-hero-thumb" style={{ borderColor: '#B45309', color: '#92400E' }}>
                      <Sparkles size={22} aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-hero-label">New Arrivals on your homepage</div>
                      <div className="admin-hero-title" style={{ color: '#92400E' }}>Loading new arrivals...</div>
                    </div>
                  </div>
                  <div className="admin-hero-hint">Click the sparkles icon below to add watches</div>
                </>
              ) : newArrivalWatches.length === 0 ? (
                <>
                  <div className="admin-hero-main is-morph-key" key="na-none">
                    <div className="admin-hero-thumb" style={{ borderColor: '#B45309', color: '#92400E' }}>
                      <Sparkles size={22} aria-hidden="true" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-hero-label">New Arrivals on your homepage</div>
                      <div className="admin-hero-title" style={{ color: '#92400E' }}>No new arrivals selected yet</div>
                    </div>
                  </div>
                  <div className="admin-hero-hint">
                    Click the sparkles icon below to add watches to New Arrivals
                  </div>
                </>
              ) : newArrivalWatches.length === 1 ? (
                <>
                  <div className="admin-hero-main is-morph-key" key={`na-${newArrivalWatches[0].id}`}>
                    <div className="admin-hero-thumb" style={{ borderColor: '#B45309' }}>
                      <ProtectedImage
                        src={getImageUrl(newArrivalWatches[0].image_url)}
                        alt={`${newArrivalWatches[0].brand} ${newArrivalWatches[0].name}`}
                        loading="eager"
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="admin-hero-label">New Arrivals on your homepage</div>
                      <div className="admin-hero-title" style={{ color: '#92400E' }}>
                        {(() => {
                          const nw = newArrivalWatches[0];
                          const nSale = getSaleInfo(nw);
                          return nSale.isOnSale ? (
                            <span className="sale-price-wrap" style={{ gap: '10px' }}>
                              <span>{nw.brand} {nw.name},</span>
                              <span className="price-original" style={{ fontSize: '0.98rem' }}>
                                {formatPrice(nSale.originalPrice)}
                              </span>
                              <span className="price-sale">{formatPrice(nSale.salePrice)}</span>
                              <span className="badge-sale">SALE -{nSale.discountPercent}%</span>
                            </span>
                          ) : (
                            `${nw.brand} ${nw.name}, ${formatPrice(nw.price)}`
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                  <div className="admin-hero-hint">
                    Select more watches below to grow the New Arrivals row
                  </div>
                </>
              ) : (
                <>
                  <div className="admin-hero-header">
                    <div className="admin-hero-label" style={{ marginBottom: 0 }}>
                      New Arrivals on your homepage ({newArrivalWatches.length} watches)
                    </div>
                    <div className="admin-hero-hint">
                      Displayed in the sideways scrollable New Arrivals row
                    </div>
                  </div>
                  <div className="admin-hero-list">
                    {newArrivalWatches.map((nw) => {
                      const nwIdStr = String(nw.id).trim();
                      const nSale = getSaleInfo(nw);
                      return (
                        <div
                          key={nw.id}
                          className="admin-hero-chip"
                          style={{ background: '#FFFBEB', borderColor: 'rgba(180, 83, 9, 0.28)' }}
                        >
                          <div className="admin-hero-chip-thumb" style={{ borderColor: '#B45309' }}>
                            <ProtectedImage
                              src={getImageUrl(nw.image_url)}
                              alt={`${nw.brand} ${nw.name}`}
                              loading="eager"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                          <div className="admin-hero-chip-info">
                            <div className="admin-hero-chip-name" style={{ color: '#92400E' }}>
                              {nw.brand} {nw.name}
                            </div>
                            <div className="admin-hero-chip-price">
                              {nSale.isOnSale ? (
                                <>
                                  <span className="price-original" style={{ fontSize: '0.74rem' }}>
                                    {formatPrice(nSale.originalPrice)}
                                  </span>
                                  <span>{formatPrice(nSale.salePrice)}</span>
                                </>
                              ) : (
                                formatPrice(nw.price)
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="admin-hero-chip-remove"
                            aria-label={`Remove ${nw.name} from New Arrivals`}
                            title="Remove from New Arrivals"
                            disabled={updatingNewArrivalIds.includes(nwIdStr)}
                            onClick={() => handleToggleNewArrivalWatch(nw)}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* Inventory Table Card */}
            <section className="admin-card admin-table-card" aria-label="Watch inventory table">
              {/* Search & Status Filters */}
              <div className="admin-toolbar">
                <div className="admin-search-wrap">
                  <Search size={17} className="admin-search-icon" aria-hidden="true" />
                  <input
                    id="admin-inventory-search"
                    name="inventorySearch"
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by reference or brand"
                    aria-label="Search inventory by reference or brand"
                    className="admin-input"
                    style={{ paddingLeft: '42px' }}
                  />
                </div>

                <div className="admin-filter-group" role="group" aria-label="Filter watches by availability">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'available', label: 'Available' },
                    { id: 'soldout', label: 'Sold out' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`admin-filter-btn ${stockFilter === f.id ? 'active' : ''}`}
                      aria-pressed={stockFilter === f.id}
                      onClick={() => setStockFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Loading / Empty / Data Table */}
              {loading ? (
                <div className="admin-state" role="status" aria-live="polite">
                  <div
                    className="spin"
                    style={{
                      width: '36px',
                      height: '36px',
                      border: '3px solid var(--adm-border)',
                      borderTopColor: 'var(--adm-primary)',
                      borderRadius: '50%'
                    }}
                  />
                  <div className="admin-state-title">Loading inventory...</div>
                </div>
              ) : watches.length === 0 ? (
                <div className="admin-state">
                  <Package size={32} aria-hidden="true" />
                  <p className="admin-state-title">No watches in your inventory yet</p>
                  <span>Add your first timepiece or import from an Excel spreadsheet.</span>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary"
                    onClick={handleOpenAddWatch}
                    style={{ marginTop: '6px' }}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>Add watch</span>
                  </button>
                </div>
              ) : filteredWatches.length === 0 ? (
                <div className="admin-state">
                  <Search size={28} aria-hidden="true" />
                  <p className="admin-state-title">No matching watches found</p>
                  <span>Try adjusting your search term or status filter.</span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary"
                      onClick={() => {
                        setSearch('');
                        setStockFilter('all');
                      }}
                      style={{ marginTop: '6px' }}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th scope="col">Watch</th>
                        <th scope="col">Fit</th>
                        <th scope="col" style={{ textAlign: 'right' }}>Price</th>
                        <th scope="col">Stock</th>
                        <th scope="col">Hero</th>
                        <th scope="col">New arrival</th>
                        <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWatches.map((w) => {
                        const stockNum = Math.max(0, Number(w.stock || 0));
                        const isStarred = isWatchFeatured(w);
                        const isNewArrival = isWatchNewArrival(w);
                        const isMenuOpen = openMenuWatch?.id === w.id;
                        const condLabel = String(w.condition || 'Pre-Owned').toLowerCase();

                        return (
                          <tr key={w.id}>
                            {/* Watch */}
                            <td>
                              <div className="admin-watch-cell">
                                <div className="admin-watch-thumb">
                                  <ProtectedImage
                                    src={getImageUrl(w.image_url)}
                                    alt={w.name}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                  />
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div className="admin-watch-ref">{w.name}</div>
                                  <div className="admin-watch-meta">
                                    {w.brand}, {condLabel}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Fit (Gender) */}
                            <td>{w.gender || 'Unisex'}</td>

                            {/* Price (right-aligned, with sale strikethrough when active) */}
                            <td className="admin-price-col">
                              {(() => {
                                const wSale = getSaleInfo(w);
                                if (!wSale.isOnSale) return formatPrice(w.price);
                                return (
                                  <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                      <span className="price-original" style={{ fontSize: '0.8rem' }}>
                                        {formatPrice(wSale.originalPrice)}
                                      </span>
                                      <span className="badge-sale">-{wSale.discountPercent}%</span>
                                    </div>
                                    <span className="price-sale">{formatPrice(wSale.salePrice)}</span>
                                  </div>
                                );
                              })()}
                            </td>

                            {/* Stock (- count +) */}
                            <td>
                              <div className="admin-stock-control">
                                <button
                                  type="button"
                                  className="admin-btn-icon"
                                  aria-label={`Decrease stock for ${w.name}`}
                                  disabled={stockNum <= 0 || updatingStockId === w.id}
                                  onClick={() => handleStockChange(w, -1)}
                                >
                                  <Minus size={16} aria-hidden="true" />
                                </button>
                                <span
                                  className={`admin-stock-value ${stockNum === 0 ? 'is-sold-out' : ''}`}
                                  aria-live="polite"
                                >
                                  {stockNum}
                                </span>
                                <button
                                  type="button"
                                  className="admin-btn-icon"
                                  aria-label={`Increase stock for ${w.name}`}
                                  disabled={updatingStockId === w.id}
                                  onClick={() => handleStockChange(w, 1)}
                                >
                                  <Plus size={16} aria-hidden="true" />
                                </button>
                              </div>
                            </td>

                            {/* Homepage Star Toggle */}
                            <td>
                              <button
                                type="button"
                                className={`admin-btn-icon ${isStarred ? 'is-starred' : ''}`}
                                aria-label={
                                  isStarred
                                    ? `Remove ${w.name} from homepage hero`
                                    : `Add ${w.name} to homepage hero`
                                }
                                title={
                                  isStarred
                                    ? 'Remove from homepage hero'
                                    : 'Add to homepage hero'
                                }
                                aria-pressed={isStarred}
                                disabled={updatingHeroIds.includes(String(w.id).trim())}
                                onClick={() => handleToggleFeaturedWatch(w)}
                              >
                                <Star
                                  size={18}
                                  aria-hidden="true"
                                  fill={isStarred ? 'currentColor' : 'none'}
                                />
                              </button>
                            </td>

                            {/* New Arrivals Toggle */}
                            <td>
                              <button
                                type="button"
                                className={`admin-btn-icon ${isNewArrival ? 'is-new-arrival' : ''}`}
                                aria-label={
                                  isNewArrival
                                    ? `Remove ${w.name} from New Arrivals`
                                    : `Add ${w.name} to New Arrivals`
                                }
                                title={
                                  isNewArrival
                                    ? 'Remove from New Arrivals'
                                    : 'Add to New Arrivals'
                                }
                                aria-pressed={isNewArrival}
                                disabled={updatingNewArrivalIds.includes(String(w.id).trim())}
                                onClick={() => handleToggleNewArrivalWatch(w)}
                              >
                                <Sparkles
                                  size={18}
                                  aria-hidden="true"
                                  fill={isNewArrival ? 'currentColor' : 'none'}
                                />
                              </button>
                            </td>

                            {/* Actions: Edit + ... menu */}
                            <td style={{ textAlign: 'right' }}>
                              <div
                                className="admin-actions-cell"
                                ref={isMenuOpen ? menuContainerRef : null}
                              >
                                <button
                                  type="button"
                                  className="admin-btn admin-btn-secondary"
                                  onClick={() => handleOpenEditWatch(w)}
                                >
                                  Edit
                                </button>

                                <div className="admin-dropdown-wrap">
                                  <button
                                    type="button"
                                    className="admin-btn-icon"
                                    aria-label={`More actions for ${w.name}`}
                                    aria-expanded={isMenuOpen}
                                    aria-haspopup="menu"
                                    onClick={(e) => {
                                      if (isMenuOpen) {
                                        setOpenMenuWatch(null);
                                        return;
                                      }
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      const openUp = window.innerHeight - rect.bottom < 120;
                                      setOpenMenuWatch({
                                        id: w.id,
                                        top: openUp ? Math.max(8, rect.top - 108) : rect.bottom + 6,
                                        right: Math.max(8, window.innerWidth - rect.right)
                                      });
                                    }}
                                  >
                                    <MoreHorizontal size={18} aria-hidden="true" />
                                  </button>

                                  {isMenuOpen && (
                                    <div
                                      className="admin-popover-fixed"
                                      role="menu"
                                      style={{ top: `${openMenuWatch.top}px`, right: `${openMenuWatch.right}px` }}
                                    >
                                      <Link
                                        to={`/watch/${w.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        role="menuitem"
                                        className="admin-popover-item"
                                        onClick={() => setOpenMenuWatch(null)}
                                      >
                                        <ExternalLink size={16} aria-hidden="true" />
                                        <span>View listing</span>
                                      </Link>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        className="admin-popover-item is-danger"
                                        onClick={() => handleDeleteClick(w)}
                                      >
                                        <Trash2 size={16} aria-hidden="true" />
                                        <span>Delete</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* TAB 2: FEATURED TRANSACTIONS */}
        {activeTab === 'transactions' && (
          <section className="admin-card" aria-label="Featured client transactions">
            {loading ? (
              <div className="admin-state" role="status">
                <div
                  className="spin"
                  style={{
                    width: '36px',
                    height: '36px',
                    border: '3px solid var(--adm-border)',
                    borderTopColor: 'var(--adm-primary)',
                    borderRadius: '50%'
                  }}
                />
                <div className="admin-state-title">Loading transactions...</div>
              </div>
            ) : transactions.length === 0 ? (
              <div className="admin-state">
                <Sparkles size={32} aria-hidden="true" />
                <p className="admin-state-title">No featured transactions yet</p>
                <span>Add your first client handover story using the Add button above.</span>
                <button
                  type="button"
                  className="admin-btn admin-btn-primary"
                  onClick={handleOpenAddTx}
                  style={{ marginTop: '6px' }}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Add transaction</span>
                </button>
              </div>
            ) : (
              <div className="admin-tx-grid">
                {transactions.map((tx) => {
                  const isFeatured = tx.is_featured ?? true;
                  return (
                    <article key={tx.id} className="admin-tx-card">
                      <div style={{ position: 'relative', width: '100%', height: '210px', background: '#111827' }}>
                        <ProtectedImage
                          src={getImageUrl(tx.image_url || tx.image)}
                          alt={tx.title}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            top: '10px',
                            right: '10px',
                            background: 'rgba(29, 24, 25, 0.78)',
                            color: '#FFFFFF',
                            padding: '4px 10px',
                            borderRadius: '8px',
                            fontSize: '0.75rem',
                            fontWeight: 600
                          }}
                        >
                          {tx.badge || tx.category}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleFeaturedTx(tx)}
                          aria-pressed={isFeatured}
                          aria-label={isFeatured ? `Unfeature ${tx.title} from homepage` : `Feature ${tx.title} on homepage`}
                          style={{
                            position: 'absolute',
                            top: '10px',
                            left: '10px',
                            minHeight: '34px',
                            background: isFeatured ? 'var(--maroon-gradient)' : 'rgba(17, 24, 39, 0.72)',
                            color: '#FFFFFF',
                            border: 'none',
                            padding: '4px 10px',
                            borderRadius: '8px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <Star size={13} fill={isFeatured ? '#FFFFFF' : 'none'} aria-hidden="true" />
                          <span>{isFeatured ? 'Featured' : 'Hidden'}</span>
                        </button>
                      </div>

                      <div style={{ padding: '16px', flex: 1 }}>
                        <div
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--adm-primary)',
                            fontWeight: 600,
                            marginBottom: '4px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <MapPin size={13} aria-hidden="true" />
                          <span>{tx.location} • {tx.category}</span>
                        </div>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--adm-text)', margin: '0 0 4px' }}>
                          {tx.title}
                        </h3>
                        <div style={{ fontSize: '0.86rem', fontWeight: 500, color: 'var(--adm-muted)', marginBottom: '6px' }}>
                          {tx.subtitle}
                        </div>
                        {tx.note && (
                          <p
                            style={{
                              fontSize: '0.84rem',
                              color: 'var(--adm-muted)',
                              lineHeight: '1.45',
                              margin: 0,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden'
                            }}
                          >
                            {tx.note}
                          </p>
                        )}
                      </div>

                      <div
                        style={{
                          padding: '12px 16px',
                          borderTop: '1px solid var(--adm-row-border)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleFeaturedTx(tx)}
                          className="admin-btn admin-btn-secondary"
                          style={{ padding: '0 12px' }}
                        >
                          {isFeatured ? 'Unfeature' : 'Feature'}
                        </button>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEditTx(tx)}
                            className="admin-btn admin-btn-secondary"
                            style={{ padding: '0 12px' }}
                            aria-label={`Edit transaction ${tx.title}`}
                          >
                            <Edit size={15} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTxClick(tx)}
                            className="admin-btn-icon"
                            aria-label={`Delete transaction ${tx.title}`}
                            style={{ color: 'var(--adm-danger)', borderColor: '#FECDCA' }}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: WATCH BRANDS */}
        {activeTab === 'brands' && (
          <>
            {brandsError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{brandsError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss brand error" onClick={() => setBrandsError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            {brandsSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{brandsSuccess}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss brand confirmation" onClick={() => setBrandsSuccess(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <section className="admin-card" style={{ padding: '20px 24px' }} aria-label="Add new watch brand">
              <form onSubmit={handleAddBrand} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div style={{ flex: 1, minWidth: '220px' }}>
                  <label className="admin-label" htmlFor="admin-new-brand">Add a watch brand</label>
                  <input
                    id="admin-new-brand"
                    name="newBrandName"
                    type="text"
                    maxLength={60}
                    placeholder="e.g. Rolex, Casio, Orient, Citizen"
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    className="admin-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingBrands || !newBrandName.trim()}
                  className="admin-btn admin-btn-primary"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Add brand</span>
                </button>
              </form>
            </section>

            <section className="admin-card" aria-label="Managed watch brands list">
              {managedBrands.map((brandName, idx) => {
                const count = countWatchesForBrand(brandName);
                const isEditing = editingBrandIndex === idx;
                return (
                  <div key={`${brandName}-${idx}`} className="admin-brand-row">
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, minWidth: '220px' }}>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          <input
                            id={`rename-brand-${idx}`}
                            name={`renameBrand-${idx}`}
                            type="text"
                            maxLength={60}
                            value={editingBrandName}
                            onChange={(e) => setEditingBrandName(e.target.value)}
                            className="admin-input"
                            style={{ flex: 1, minWidth: '180px' }}
                            aria-label={`Rename ${brandName}`}
                          />
                          <button
                            type="button"
                            disabled={savingBrands}
                            className="admin-btn admin-btn-primary"
                            onClick={() => handleSaveRenameBrand(idx)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-secondary"
                            onClick={() => {
                              setEditingBrandIndex(null);
                              setEditingBrandName('');
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                        {count > 0 && (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--adm-muted)', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={renameExistingWatches}
                              onChange={(e) => setRenameExistingWatches(e.target.checked)}
                              style={{ accentColor: 'var(--maroon-primary)' }}
                            />
                            <span>Also update {count} watch{count === 1 ? '' : 'es'} currently labeled &ldquo;{brandName}&rdquo;</span>
                          </label>
                        )}
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                          <div style={{ width: '40px', height: '40px', minWidth: '40px', borderRadius: '10px', background: 'rgba(127, 29, 29, 0.08)', color: 'var(--maroon-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Tag size={18} aria-hidden="true" />
                          </div>
                          <div>
                            <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--adm-text)' }}>{brandName}</div>
                            <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                              {count} watch{count === 1 ? '' : 'es'} in inventory
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="admin-btn-icon"
                            aria-label={`Move ${brandName} up`}
                            disabled={idx === 0 || savingBrands}
                            onClick={() => handleMoveBrand(idx, -1)}
                          >
                            <ArrowUp size={16} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="admin-btn-icon"
                            aria-label={`Move ${brandName} down`}
                            disabled={idx === managedBrands.length - 1 || savingBrands}
                            onClick={() => handleMoveBrand(idx, 1)}
                          >
                            <ArrowDown size={16} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="admin-btn admin-btn-secondary"
                            onClick={() => handleStartRenameBrand(idx)}
                          >
                            <Edit size={15} aria-hidden="true" />
                            <span>Rename</span>
                          </button>
                          <button
                            type="button"
                            className="admin-btn-icon"
                            aria-label={`Remove ${brandName}`}
                            disabled={managedBrands.length <= 1 || savingBrands}
                            style={{ color: 'var(--adm-danger)', borderColor: '#FECDCA' }}
                            onClick={() => setBrandToDelete(brandName)}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </section>
          </>
        )}

        {/* TAB 4: ABOUT PAGE EDITOR */}
        {activeTab === 'about' && (
          <>
            {aboutError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{aboutError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss About page error" onClick={() => setAboutError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            {aboutSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{aboutSuccess}</span>
                </div>
                <Link to="/about" target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-secondary">
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>View About page</span>
                </Link>
              </div>
            )}

            <form onSubmit={handleSaveAbout} className="admin-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label className="admin-label" htmlFor="about-title">Page Title</label>
                <input
                  id="about-title"
                  name="aboutTitle"
                  type="text"
                  maxLength={120}
                  value={aboutForm.title}
                  onChange={(e) => setAboutForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="admin-input"
                />
              </div>

              {/* Owner Photo */}
              <div style={{ border: '1px dashed var(--adm-border)', borderRadius: '12px', padding: '18px', background: '#FAF9F9', display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
                <img
                  src={aboutImagePreview || '/owner-bea.jpg'}
                  alt="About page owner preview"
                  style={{ width: '110px', height: '130px', objectFit: 'cover', borderRadius: '12px', border: '2px solid var(--border-subtle)', background: '#111827' }}
                />
                <div style={{ flex: 1, minWidth: '220px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="admin-label" style={{ marginBottom: 0 }}>Owner Photo</div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <label className="admin-btn admin-btn-secondary" style={{ cursor: 'pointer' }}>
                      <Upload size={16} aria-hidden="true" />
                      <span>Upload Photo</span>
                      <input
                        id="about-owner-photo-file"
                        name="aboutOwnerPhotoFile"
                        type="file"
                        accept="image/png, image/jpeg, image/jpg, image/webp"
                        onChange={async (e) => {
                          const rawFile = e.target.files[0];
                          if (rawFile) {
                            const file = await compressImageFile(rawFile);
                            setAboutImageFile(file);
                            const reader = new FileReader();
                            reader.onloadend = () => setAboutImagePreview(reader.result);
                            reader.readAsDataURL(file);
                          }
                        }}
                        style={{ display: 'none' }}
                      />
                    </label>
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary"
                      onClick={() => {
                        setAboutImageFile(null);
                        setAboutForm((prev) => ({ ...prev, owner_image_url: '/owner-bea.jpg' }));
                        setAboutImagePreview('/owner-bea.jpg');
                      }}
                    >
                      Use Default Photo
                    </button>
                  </div>
                  <input
                    id="about-owner-photo-url"
                    name="aboutOwnerPhotoUrl"
                    type="text"
                    inputMode="url"
                    aria-label="Owner photo HTTPS URL"
                    placeholder="Or paste HTTPS image URL (or keep /owner-bea.jpg)"
                    value={aboutForm.owner_image_url}
                    onChange={(e) => {
                      setAboutImageFile(null);
                      setAboutForm((prev) => ({ ...prev, owner_image_url: e.target.value }));
                      if (e.target.value) setAboutImagePreview(getImageUrl(e.target.value));
                    }}
                    className="admin-input"
                  />
                </div>
              </div>

              {/* Highlights */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', gap: '10px', flexWrap: 'wrap' }}>
                  <label className="admin-label" style={{ marginBottom: 0 }}>Highlights (bullet checklist)</label>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    disabled={aboutForm.highlights.length >= 10}
                    onClick={() => handleAddAboutListItem('highlights')}
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Add highlight</span>
                  </button>
                </div>
                {aboutForm.highlights.map((item, idx) => (
                  <div key={idx} className="admin-about-list-item">
                    <input
                      id={`about-highlight-${idx}`}
                      name={`aboutHighlight-${idx}`}
                      type="text"
                      maxLength={120}
                      value={item}
                      onChange={(e) => handleAboutListChange('highlights', idx, e.target.value)}
                      placeholder="e.g. Guaranteed 100% Authentic"
                      className="admin-input"
                    />
                    <button
                      type="button"
                      className="admin-btn-icon"
                      aria-label={`Remove highlight ${idx + 1}`}
                      onClick={() => handleRemoveAboutListItem('highlights', idx)}
                      style={{ color: 'var(--adm-danger)', borderColor: '#FECDCA' }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Location & Delivery */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="about-location">Location Heading</label>
                  <input
                    id="about-location"
                    name="aboutLocation"
                    type="text"
                    maxLength={220}
                    value={aboutForm.location_title}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, location_title: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="about-schedule-note">Meetup / Schedule Note</label>
                  <input
                    id="about-schedule-note"
                    name="aboutScheduleNote"
                    type="text"
                    maxLength={260}
                    value={aboutForm.schedule_note}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, schedule_note: e.target.value }))}
                    className="admin-input"
                  />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', gap: '10px', flexWrap: 'wrap' }}>
                  <label className="admin-label" style={{ marginBottom: 0 }}>Delivery & Shipping Options</label>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    disabled={aboutForm.delivery_options.length >= 10}
                    onClick={() => handleAddAboutListItem('delivery_options')}
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>Add option</span>
                  </button>
                </div>
                {aboutForm.delivery_options.map((item, idx) => (
                  <div key={idx} className="admin-about-list-item">
                    <input
                      id={`about-delivery-${idx}`}
                      name={`aboutDelivery-${idx}`}
                      type="text"
                      maxLength={160}
                      value={item}
                      onChange={(e) => handleAboutListChange('delivery_options', idx, e.target.value)}
                      placeholder="e.g. Meetups available within Cebu City"
                      className="admin-input"
                    />
                    <button
                      type="button"
                      className="admin-btn-icon"
                      aria-label={`Remove delivery option ${idx + 1}`}
                      onClick={() => handleRemoveAboutListItem('delivery_options', idx)}
                      style={{ color: 'var(--adm-danger)', borderColor: '#FECDCA' }}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Owner Badge & Bio */}
              <div>
                <label className="admin-label" htmlFor="about-owner-badge">Owner Section Badge</label>
                <input
                  id="about-owner-badge"
                  name="aboutOwnerBadge"
                  type="text"
                  maxLength={60}
                  value={aboutForm.owner_badge}
                  onChange={(e) => setAboutForm((prev) => ({ ...prev, owner_badge: e.target.value }))}
                  className="admin-input"
                  style={{ maxWidth: '300px' }}
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="about-owner-bio">Owner Message / Bio</label>
                <textarea
                  id="about-owner-bio"
                  name="aboutOwnerBio"
                  rows={4}
                  maxLength={1500}
                  value={aboutForm.owner_bio}
                  onChange={(e) => setAboutForm((prev) => ({ ...prev, owner_bio: e.target.value }))}
                  className="admin-textarea"
                />
                <div style={{ marginTop: '8px', fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                  Need to update the owner name, phone, WhatsApp, email, Messenger, or social links?{' '}
                  <button
                    type="button"
                    onClick={() => selectTab('contact')}
                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--maroon-primary)', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    Open Contact details
                  </button>
                </div>
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0 }}>
                <Link to="/about" target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-secondary">
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Preview About page</span>
                </Link>
                <button type="submit" disabled={savingAbout} className="admin-btn admin-btn-primary">
                  {savingAbout ? 'Saving...' : 'Save About page'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 5: CONTACT DETAILS EDITOR */}
        {activeTab === 'contact' && (
          <>
            {contactError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{contactError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss contact details error" onClick={() => setContactError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            {contactSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{contactSuccess}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss contact confirmation" onClick={() => setContactSuccess(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveContact} className="admin-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ fontSize: '0.88rem', color: 'var(--adm-muted)', lineHeight: 1.5 }}>
                Every contact button on the website (Homepage, Collection cards, Watch pages, Footer, About page) and the <strong>AI Concierge</strong> read strictly from these fields. Leave any field blank to hide that channel everywhere.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="contact-owner-name">Owner Name</label>
                  <input
                    id="contact-owner-name"
                    name="contactOwnerName"
                    type="text"
                    maxLength={80}
                    placeholder="e.g. Bea"
                    value={aboutForm.owner_name || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, owner_name: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="contact-phone">Phone Number</label>
                  <input
                    id="contact-phone"
                    name="contactPhone"
                    type="text"
                    maxLength={40}
                    placeholder="e.g. 0943 665 2681"
                    value={aboutForm.phone || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, phone: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="contact-whatsapp">WhatsApp Number (country code + digits)</label>
                  <input
                    id="contact-whatsapp"
                    name="contactWhatsapp"
                    type="text"
                    maxLength={30}
                    placeholder="e.g. 639436652681"
                    value={aboutForm.whatsapp_number || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, whatsapp_number: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="contact-email">Contact Email (optional)</label>
                  <input
                    id="contact-email"
                    name="contactEmail"
                    type="email"
                    maxLength={160}
                    placeholder="e.g. hello@watchlabcebu.com"
                    value={aboutForm.contact_email || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, contact_email: e.target.value }))}
                    className="admin-input"
                  />
                </div>
              </div>

              <div style={{ height: '1px', background: 'var(--adm-row-border)' }} />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="contact-messenger-url">Messenger Link (HTTPS)</label>
                  <input
                    id="contact-messenger-url"
                    name="contactMessengerUrl"
                    type="text"
                    inputMode="url"
                    maxLength={300}
                    placeholder="https://m.me/..."
                    value={aboutForm.messenger_url || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, messenger_url: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="contact-facebook-url">Facebook Page URL (HTTPS)</label>
                  <input
                    id="contact-facebook-url"
                    name="contactFacebookUrl"
                    type="text"
                    inputMode="url"
                    maxLength={300}
                    placeholder="https://www.facebook.com/..."
                    value={aboutForm.facebook_url || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, facebook_url: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="contact-instagram-url">Instagram URL (HTTPS)</label>
                  <input
                    id="contact-instagram-url"
                    name="contactInstagramUrl"
                    type="text"
                    inputMode="url"
                    maxLength={300}
                    placeholder="https://www.instagram.com/..."
                    value={aboutForm.instagram_url || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, instagram_url: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="contact-tiktok-url">TikTok URL (HTTPS)</label>
                  <input
                    id="contact-tiktok-url"
                    name="contactTiktokUrl"
                    type="text"
                    inputMode="url"
                    maxLength={300}
                    placeholder="https://www.tiktok.com/@..."
                    value={aboutForm.tiktok_url || ''}
                    onChange={(e) => setAboutForm((prev) => ({ ...prev, tiktok_url: e.target.value }))}
                    className="admin-input"
                  />
                </div>
              </div>

              <div className="admin-card" style={{ background: '#FAF9F9', padding: '14px 16px', boxShadow: 'none' }}>
                <div className="admin-label" style={{ marginBottom: '8px' }}>Active channels shared with visitors &amp; AI</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {[
                    { label: 'Phone', value: aboutForm.phone },
                    { label: 'WhatsApp', value: aboutForm.whatsapp_number },
                    { label: 'Email', value: aboutForm.contact_email },
                    { label: 'Messenger', value: aboutForm.messenger_url },
                    { label: 'Facebook', value: aboutForm.facebook_url },
                    { label: 'Instagram', value: aboutForm.instagram_url },
                    { label: 'TikTok', value: aboutForm.tiktok_url }
                  ].map((ch) => {
                    const active = Boolean(ch.value && String(ch.value).trim());
                    return (
                      <span
                        key={ch.label}
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          padding: '4px 10px',
                          borderRadius: '9999px',
                          border: active ? '1px solid rgba(5, 150, 105, 0.35)' : '1px solid var(--adm-border)',
                          background: active ? '#ECFDF5' : '#FFFFFF',
                          color: active ? '#065F46' : 'var(--adm-muted)'
                        }}
                      >
                        {ch.label}: {active ? 'Active' : 'Hidden'}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0 }}>
                <Link to="/about" target="_blank" rel="noopener noreferrer" className="admin-btn admin-btn-secondary">
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Preview on site</span>
                </Link>
                <button type="submit" disabled={savingContact} className="admin-btn admin-btn-primary">
                  {savingContact ? 'Saving...' : 'Save contact details'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 6: CHANGE PASSWORD (ADMIN ONLY) */}
        {activeTab === 'password' && (
          <>
            {passwordError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{passwordError}</span>
                </div>
                <button
                  type="button"
                  className="admin-btn-icon"
                  aria-label="Dismiss password error"
                  onClick={() => setPasswordError(null)}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {passwordSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{passwordSuccess}</span>
                </div>
                <button
                  type="button"
                  className="admin-btn-icon"
                  aria-label="Dismiss password confirmation"
                  onClick={() => setPasswordSuccess(null)}
                >
                  <X size={16} />
                </button>
              </div>
            )}

            <form
              onSubmit={handleChangePassword}
              className="admin-card"
              style={{ padding: '24px 28px', maxWidth: '540px', display: 'flex', flexDirection: 'column', gap: '18px' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    minWidth: '42px',
                    borderRadius: '10px',
                    background: 'rgba(127, 29, 29, 0.08)',
                    color: 'var(--maroon-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Lock size={20} aria-hidden="true" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                    Admin Account Security
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--adm-muted)', wordBreak: 'break-word' }}>
                    Signed in as {admin?.email || 'Admin'}
                  </div>
                </div>
              </div>

              <div>
                <label className="admin-label" htmlFor="admin-current-password">Current password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="admin-current-password"
                    name="currentPassword"
                    type={showCurrentPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    maxLength={200}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="admin-input"
                    style={{ paddingRight: '46px' }}
                  />
                  <button
                    type="button"
                    aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      top: '50%',
                      right: '8px',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--adm-muted)',
                      cursor: 'pointer',
                      width: '32px',
                      height: '32px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {showCurrentPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="admin-label" htmlFor="admin-new-password">New password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="admin-new-password"
                    name="newPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={200}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 12 characters"
                    className="admin-input"
                    style={{ paddingRight: '46px' }}
                  />
                  <button
                    type="button"
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      top: '50%',
                      right: '8px',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--adm-muted)',
                      cursor: 'pointer',
                      width: '32px',
                      height: '32px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {showNewPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
                {newPassword.length > 0 && newPassword.length < 12 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--adm-danger)', marginTop: '6px' }}>
                    {12 - newPassword.length} more character{12 - newPassword.length === 1 ? '' : 's'} required (minimum 12).
                  </div>
                )}
              </div>

              <div>
                <label className="admin-label" htmlFor="admin-confirm-password">Confirm new password</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="admin-confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={200}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="admin-input"
                    style={{ paddingRight: '46px' }}
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      top: '50%',
                      right: '8px',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--adm-muted)',
                      cursor: 'pointer',
                      width: '32px',
                      height: '32px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {showConfirmPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && confirmPassword !== newPassword && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--adm-danger)', marginTop: '6px' }}>
                    Passwords do not match.
                  </div>
                )}
              </div>

              <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)', lineHeight: 1.5 }}>
                Changing your password updates it immediately, persists across server restarts, keeps this browser signed in, and signs out any other active admin sessions.
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0 }}>
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="admin-btn admin-btn-primary"
                >
                  {changingPassword ? 'Updating...' : 'Update password'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 7: ANNOUNCEMENT BANNER */}
        {activeTab === 'announcement' && (
          <>
            {announcementError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{announcementError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss announcement error" onClick={() => setAnnouncementError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {announcementSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{announcementSuccess}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss announcement confirmation" onClick={() => setAnnouncementSuccess(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveAnnouncement} className="admin-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="admin-switch-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(127, 29, 29, 0.08)', color: 'var(--maroon-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Megaphone size={19} aria-hidden="true" />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                      Show announcement banner
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                      Displays at the very top of every public page
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={announcementForm.enabled}
                  aria-label="Toggle announcement banner"
                  className={`admin-switch ${announcementForm.enabled ? 'is-on' : ''}`}
                  onClick={() => setAnnouncementForm((prev) => ({ ...prev, enabled: !prev.enabled }))}
                >
                  <span className="admin-switch-thumb" />
                </button>
              </div>

              <div>
                <label className="admin-label" htmlFor="announcement-message">Announcement message</label>
                <input
                  id="announcement-message"
                  type="text"
                  maxLength={220}
                  placeholder="e.g. Grand Opening Sale — 10% OFF all Seiko watches until Jan 10!"
                  value={announcementForm.message}
                  onChange={(e) => setAnnouncementForm((prev) => ({ ...prev, message: e.target.value }))}
                  className="admin-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="announcement-link-url">Optional link (HTTPS or /path)</label>
                  <input
                    id="announcement-link-url"
                    type="text"
                    maxLength={300}
                    placeholder="e.g. /collection"
                    value={announcementForm.link_url}
                    onChange={(e) => setAnnouncementForm((prev) => ({ ...prev, link_url: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="announcement-link-label">Optional link text</label>
                  <input
                    id="announcement-link-label"
                    type="text"
                    maxLength={50}
                    placeholder="e.g. Shop Now"
                    value={announcementForm.link_label}
                    onChange={(e) => setAnnouncementForm((prev) => ({ ...prev, link_label: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="announcement-style">Banner theme</label>
                  <select
                    id="announcement-style"
                    value={announcementForm.style}
                    onChange={(e) => setAnnouncementForm((prev) => ({ ...prev, style: e.target.value }))}
                    className="admin-select"
                  >
                    <option value="maroon">WatchLab Maroon</option>
                    <option value="gold">Champagne Gold</option>
                    <option value="dark">Obsidian Dark</option>
                  </select>
                </div>
              </div>

              {/* Live preview */}
              <div>
                <div className="admin-label" style={{ marginBottom: '8px' }}>Live preview</div>
                <div
                  style={{
                    borderRadius: '10px',
                    padding: '10px 16px',
                    textAlign: 'center',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: '#FFFFFF',
                    background:
                      announcementForm.style === 'gold'
                        ? 'linear-gradient(90deg, #92400E 0%, #D97706 50%, #92400E 100%)'
                        : announcementForm.style === 'dark'
                          ? 'linear-gradient(90deg, #111111 0%, #261B1C 50%, #111111 100%)'
                          : 'linear-gradient(90deg, #4A0909 0%, #7F1D1D 50%, #4A0909 100%)'
                  }}
                >
                  {announcementForm.message.trim() || 'Your announcement message will appear here'}
                  {announcementForm.link_url.trim() && (
                    <span style={{ marginLeft: '10px', padding: '2px 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.2)', fontSize: '0.78rem' }}>
                      {announcementForm.link_label.trim() || 'Learn more'} →
                    </span>
                  )}
                </div>
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0 }}>
                <button type="submit" disabled={savingAnnouncement} className="admin-btn admin-btn-primary">
                  {savingAnnouncement ? 'Saving...' : 'Save banner'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 8: BULK DISCOUNT (SWITCH + SCHEDULE) */}
        {activeTab === 'discounts' && (
          <>
            {discountError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{discountError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss discount error" onClick={() => setDiscountError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {discountSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{discountSuccess}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss discount confirmation" onClick={() => setDiscountSuccess(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <div className="admin-card" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                      Saved discount sets
                    </h2>
                    <span className="admin-status-pill is-off">
                      {discountSets.length} / {MAX_BULK_DISCOUNT_SETS}
                    </span>
                    <span className={`admin-status-pill ${activeDiscountSetsCount > 0 ? 'is-active' : 'is-off'}`}>
                      {activeDiscountSetsCount} active
                    </span>
                    {discountDirty && (
                      <span className="admin-status-pill is-warning">Unsaved changes</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)', marginTop: '3px' }}>
                    Choose a set below to edit, toggle ON/OFF, or switch promos. If multiple sets match a watch, the lowest price wins (discounts never stack).
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    onClick={handleDuplicateDiscountSet}
                    disabled={discountSets.length >= MAX_BULK_DISCOUNT_SETS}
                  >
                    <Copy size={15} aria-hidden="true" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary"
                    onClick={handleAddDiscountSet}
                    disabled={discountSets.length >= MAX_BULK_DISCOUNT_SETS}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>New discount set</span>
                  </button>
                </div>
              </div>

              <div className="admin-discount-set-grid">
                {discountSets.map((set) => {
                  const st = getBulkSetStatus(set);
                  const isSelected = set.id === discountForm.id;
                  return (
                    <div
                      key={set.id}
                      role="button"
                      tabIndex={0}
                      className={`admin-discount-set-card ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedDiscountSetId(set.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedDiscountSetId(set.id);
                        }
                      }}
                      aria-pressed={isSelected}
                    >
                      <div className="admin-discount-set-head">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="admin-discount-set-name" title={set.name}>{set.name}</div>
                          <div className="admin-discount-set-meta">{formatBulkSetSummary(set)}</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={set.enabled}
                          aria-label={`Toggle ${set.name}`}
                          disabled={savingDiscount}
                          className={`admin-switch ${set.enabled ? 'is-on' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleDiscountSetEnabled(set.id);
                          }}
                          style={{ transform: 'scale(0.84)', transformOrigin: 'right center', flexShrink: 0 }}
                        >
                          <span className="admin-switch-thumb" />
                        </button>
                      </div>
                      <div className="admin-discount-set-foot">
                        <span className={`admin-status-pill ${st.tone}`} style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                          {st.label}
                        </span>
                        <span className="admin-discount-mini-chip">
                          {set.schedule_enabled ? (
                            <>
                              <Clock size={12} aria-hidden="true" />
                              <span>Scheduled</span>
                            </>
                          ) : (
                            <span>{set.label || 'SALE'}</span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSaveBulkDiscount} className="admin-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="admin-switch-row" style={{ flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(127, 29, 29, 0.08)', color: 'var(--maroon-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Percent size={19} aria-hidden="true" />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                        {discountForm.name}
                      </span>
                      <span className={`admin-status-pill ${discountStatus.tone}`}>
                        {discountStatus.label}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                      Applies automatically without overwriting original watch prices
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  {discountSets.length > 1 && (
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary"
                      disabled={savingDiscount}
                      style={{ minHeight: '36px', padding: '6px 12px', fontSize: '0.82rem' }}
                      onClick={() => handleUseOnlyDiscountSet(discountForm.id)}
                    >
                      Use only this set
                    </button>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={discountForm.enabled}
                    aria-label="Toggle selected discount set"
                    className={`admin-switch ${discountForm.enabled ? 'is-on' : ''}`}
                    onClick={() => updateSelectedDiscountSet((prev) => ({ ...prev, enabled: !prev.enabled }))}
                  >
                    <span className="admin-switch-thumb" />
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="bulk-name">Set name</label>
                  <input
                    id="bulk-name"
                    type="text"
                    maxLength={60}
                    placeholder="e.g. Weekend Promo"
                    value={discountForm.name}
                    onChange={(e) => updateSelectedDiscountSet({ name: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="bulk-label">Promo badge label</label>
                  <input
                    id="bulk-label"
                    type="text"
                    maxLength={32}
                    placeholder="e.g. LAUNCH SALE"
                    value={discountForm.label}
                    onChange={(e) => updateSelectedDiscountSet({ label: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="bulk-type">Discount type</label>
                  <select
                    id="bulk-type"
                    value={discountForm.discount_type}
                    onChange={(e) => updateSelectedDiscountSet({ discount_type: e.target.value })}
                    className="admin-select"
                  >
                    <option value="percent">Percentage (% off)</option>
                    <option value="fixed">Fixed amount (₱ off)</option>
                  </select>
                </div>
                <div>
                  <label className="admin-label" htmlFor="bulk-value">
                    {discountForm.discount_type === 'fixed' ? 'Discount amount (₱)' : 'Discount percent (%)'}
                  </label>
                  <input
                    id="bulk-value"
                    type="number"
                    min="0"
                    max={discountForm.discount_type === 'fixed' ? 10000000 : 90}
                    step="1"
                    value={discountForm.discount_value}
                    onChange={(e) => updateSelectedDiscountSet({ discount_value: e.target.value })}
                    className="admin-input"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="bulk-scope">Applies to</label>
                  <select
                    id="bulk-scope"
                    value={discountForm.scope}
                    onChange={(e) => updateSelectedDiscountSet({ scope: e.target.value })}
                    className="admin-select"
                  >
                    <option value="all">All watches</option>
                    <option value="brand">Specific brand</option>
                    <option value="condition">Specific condition</option>
                    <option value="selected">Selected watches only</option>
                  </select>
                </div>

                {discountForm.scope === 'brand' && (
                  <div>
                    <label className="admin-label" htmlFor="bulk-brand">Brand</label>
                    <select
                      id="bulk-brand"
                      value={discountForm.brand}
                      onChange={(e) => updateSelectedDiscountSet({ brand: e.target.value })}
                      className="admin-select"
                    >
                      <option value="">Select a brand...</option>
                      {managedBrands.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                )}

                {discountForm.scope === 'condition' && (
                  <div>
                    <label className="admin-label" htmlFor="bulk-condition">Condition</label>
                    <select
                      id="bulk-condition"
                      value={discountForm.condition}
                      onChange={(e) => updateSelectedDiscountSet({ condition: e.target.value })}
                      className="admin-select"
                    >
                      <option value="">Select condition...</option>
                      <option value="Brand New">Brand New</option>
                      <option value="Pre-Owned">Pre-Owned</option>
                    </select>
                  </div>
                )}
              </div>

              {discountForm.scope === 'selected' && (
                <div style={{ border: '1px solid var(--adm-border)', borderRadius: '10px', padding: '14px', background: '#FAF9F9' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                    <div className="admin-label" style={{ marginBottom: 0 }}>
                      Select watches ({discountForm.watch_ids.length} selected)
                    </div>
                    <input
                      type="search"
                      placeholder="Filter watches..."
                      value={discountSearch}
                      onChange={(e) => setDiscountSearch(e.target.value)}
                      className="admin-input"
                      style={{ maxWidth: '240px', minHeight: '36px', padding: '6px 12px' }}
                    />
                  </div>
                  <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                    {watches
                      .filter((w) => {
                        const q = discountSearch.trim().toLowerCase();
                        if (!q) return true;
                        return `${w.brand || ''} ${w.name || ''}`.toLowerCase().includes(q);
                      })
                      .map((w) => {
                        const checked = discountForm.watch_ids.includes(String(w.id).trim());
                        return (
                          <label
                            key={w.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              background: checked ? '#FEF2F2' : '#FFFFFF',
                              border: checked ? '1px solid rgba(127, 29, 29, 0.35)' : '1px solid var(--adm-border)',
                              fontSize: '0.84rem',
                              cursor: 'pointer'
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleDiscountWatch(w.id)}
                              style={{ accentColor: 'var(--maroon-primary)' }}
                            />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              <strong>{w.brand}</strong> {w.name}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Schedule option */}
              <div className="admin-switch-row" style={{ flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                    Schedule discount window
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                    Automatically turn this discount set on/off between exact dates and times
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={discountForm.schedule_enabled}
                  aria-label="Toggle discount schedule"
                  className={`admin-switch ${discountForm.schedule_enabled ? 'is-on' : ''}`}
                  onClick={() => updateSelectedDiscountSet((prev) => ({ ...prev, schedule_enabled: !prev.schedule_enabled }))}
                >
                  <span className="admin-switch-thumb" />
                </button>
              </div>

              {discountForm.schedule_enabled && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                  <div>
                    <label className="admin-label" htmlFor="bulk-start">Starts at (your local time)</label>
                    <input
                      id="bulk-start"
                      type="datetime-local"
                      value={discountForm.start_at}
                      onChange={(e) => updateSelectedDiscountSet({ start_at: e.target.value })}
                      className="admin-input"
                    />
                  </div>
                  <div>
                    <label className="admin-label" htmlFor="bulk-end">Ends at (your local time)</label>
                    <input
                      id="bulk-end"
                      type="datetime-local"
                      value={discountForm.end_at}
                      onChange={(e) => updateSelectedDiscountSet({ end_at: e.target.value })}
                      className="admin-input"
                    />
                  </div>
                </div>
              )}

              {/* Affected watches live preview */}
              <div style={{ border: '1px solid var(--adm-border)', borderRadius: '10px', padding: '14px 16px', background: '#FAF9F9' }}>
                <div className="admin-label" style={{ marginBottom: '8px' }}>
                  Preview for &ldquo;{discountForm.name}&rdquo; ({discountPreviewWatches.length} watch{discountPreviewWatches.length === 1 ? '' : 'es'} matched)
                </div>
                {discountPreviewWatches.length === 0 ? (
                  <div style={{ fontSize: '0.84rem', color: 'var(--adm-muted)' }}>No watches match this selection yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                    {discountPreviewWatches.slice(0, 8).map((pw) => (
                      <div key={pw.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', fontSize: '0.84rem', flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--adm-text)', fontWeight: 600 }}>{pw.brand} {pw.name}</span>
                        <span className="sale-price-wrap" style={{ gap: '8px' }}>
                          <span className="price-original" style={{ fontSize: '0.78rem' }}>{formatPrice(pw.previewOrig)}</span>
                          <span className="price-sale">{formatPrice(pw.previewSale)}</span>
                          {pw.previewPct > 0 && <span className="badge-sale">-{pw.previewPct}%</span>}
                        </span>
                      </div>
                    ))}
                    {discountPreviewWatches.length > 8 && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--adm-muted)' }}>
                        ...and {discountPreviewWatches.length - 8} more watch(es)
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0, justifyContent: discountSets.length > 1 ? 'space-between' : 'flex-end' }}>
                {discountSets.length > 1 && (
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    style={{ color: '#B91C1C', borderColor: 'rgba(185, 28, 28, 0.25)' }}
                    onClick={() => handleDeleteDiscountSet(discountForm.id)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Delete set</span>
                  </button>
                )}
                <button type="submit" disabled={savingDiscount} className="admin-btn admin-btn-primary">
                  {savingDiscount ? 'Saving...' : 'Save discount sets'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 9: LAUNCH EFFECT (JANUARY 3 TIMEPIECE COUNTDOWN & REVEAL) */}
        {activeTab === 'launch' && (
          <>
            {launchError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{launchError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss launch error" onClick={() => setLaunchError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {launchSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{launchSuccess}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss launch confirmation" onClick={() => setLaunchSuccess(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveLaunch} className="admin-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="admin-switch-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'rgba(127, 29, 29, 0.08)', color: 'var(--maroon-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Clock size={19} aria-hidden="true" />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                      Enable timepiece launch effect
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                      Shows the countdown before launch and the dial opening reveal once launched
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={launchForm.enabled}
                  aria-label="Toggle launch effect"
                  className={`admin-switch ${launchForm.enabled ? 'is-on' : ''}`}
                  onClick={() => setLaunchForm((prev) => ({ ...prev, enabled: !prev.enabled }))}
                >
                  <span className="admin-switch-thumb" />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div>
                  <label className="admin-label" htmlFor="launch-date">Launch date &amp; time</label>
                  <input
                    id="launch-date"
                    type="datetime-local"
                    value={launchForm.launch_at}
                    onChange={(e) => setLaunchForm((prev) => ({ ...prev, launch_at: e.target.value }))}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor="launch-mode">Launch mode</label>
                  <select
                    id="launch-mode"
                    value={launchForm.mode}
                    onChange={(e) => setLaunchForm((prev) => ({ ...prev, mode: e.target.value }))}
                    className="admin-select"
                  >
                    <option value="strict_lock">Strict Countdown Lock until launch</option>
                    <option value="countdown_with_preview">Countdown + Enter Showroom button</option>
                    <option value="reveal_only">Opening Reveal Animation Only</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="admin-label" htmlFor="launch-headline">Headline</label>
                <input
                  id="launch-headline"
                  type="text"
                  maxLength={100}
                  value={launchForm.headline}
                  onChange={(e) => setLaunchForm((prev) => ({ ...prev, headline: e.target.value }))}
                  className="admin-input"
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="launch-subtitle">Subtitle</label>
                <textarea
                  id="launch-subtitle"
                  rows={3}
                  maxLength={300}
                  value={launchForm.subtitle}
                  onChange={(e) => setLaunchForm((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="admin-textarea"
                />
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => setPreviewLaunchOpen(true)}
                >
                  <Eye size={16} aria-hidden="true" />
                  <span>Preview launch effect</span>
                </button>
                <button type="submit" disabled={savingLaunch} className="admin-btn admin-btn-primary">
                  {savingLaunch ? 'Saving...' : 'Save launch settings'}
                </button>
              </div>
            </form>
          </>
        )}

        {/* TAB 10: MAINTENANCE MODE */}
        {activeTab === 'maintenance' && (
          <>
            {maintenanceError && (
              <div className="admin-alert" role="alert">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{maintenanceError}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss maintenance error" onClick={() => setMaintenanceError(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {maintenanceSuccess && (
              <div className="admin-success" role="status">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>{maintenanceSuccess}</span>
                </div>
                <button type="button" className="admin-btn-icon" aria-label="Dismiss maintenance confirmation" onClick={() => setMaintenanceSuccess(null)}>
                  <X size={16} />
                </button>
              </div>
            )}

            <form onSubmit={handleSaveMaintenance} className="admin-card" style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="admin-switch-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: maintenanceForm.enabled ? '#FEF3C7' : 'rgba(127, 29, 29, 0.08)', color: maintenanceForm.enabled ? '#92400E' : 'var(--maroon-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Wrench size={19} aria-hidden="true" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                        Maintenance mode
                      </span>
                      <span className={`admin-status-pill ${maintenanceForm.enabled ? 'is-warning' : 'is-active'}`}>
                        {maintenanceForm.enabled ? 'ON — Visitors see maintenance page' : 'OFF — Storefront is live'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                      Signed-in admins and the secret admin portal always remain accessible
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={maintenanceForm.enabled}
                  aria-label="Toggle maintenance mode"
                  disabled={savingMaintenance}
                  className={`admin-switch ${maintenanceForm.enabled ? 'is-on' : ''}`}
                  onClick={() => handleSaveMaintenance(null, !maintenanceForm.enabled)}
                >
                  <span className="admin-switch-thumb" />
                </button>
              </div>

              <div>
                <label className="admin-label" htmlFor="maintenance-title">Maintenance heading</label>
                <input
                  id="maintenance-title"
                  type="text"
                  maxLength={100}
                  value={maintenanceForm.title}
                  onChange={(e) => setMaintenanceForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="admin-input"
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="maintenance-message">Message shown to visitors</label>
                <textarea
                  id="maintenance-message"
                  rows={3}
                  maxLength={500}
                  value={maintenanceForm.message}
                  onChange={(e) => setMaintenanceForm((prev) => ({ ...prev, message: e.target.value }))}
                  className="admin-textarea"
                />
              </div>

              <div>
                <label className="admin-label" htmlFor="maintenance-eta">Optional return note / ETA</label>
                <input
                  id="maintenance-eta"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Back online at 9:00 PM"
                  value={maintenanceForm.eta_text}
                  onChange={(e) => setMaintenanceForm((prev) => ({ ...prev, eta_text: e.target.value }))}
                  className="admin-input"
                />
              </div>

              <div className="admin-modal-footer" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  title="Open the live website while bypassing maintenance mode and launch lock (admins only)"
                  onClick={() => navigate('/')}
                >
                  <Eye size={16} aria-hidden="true" />
                  <span>Preview live website</span>
                </button>
                <button type="submit" disabled={savingMaintenance} className="admin-btn admin-btn-primary">
                  {savingMaintenance ? 'Saving...' : 'Save maintenance settings'}
                </button>
              </div>
            </form>
          </>
        )}
      </main>

      {previewLaunchOpen && (
        <LaunchExperience
          launch={{
            ...launchForm,
            launch_at: fromDateTimeLocalValue(launchForm.launch_at) || DEFAULT_SITE_FORMS.launch.launch_at
          }}
          forcePreview
          onPreviewDone={() => setPreviewLaunchOpen(false)}
        />
      )}

      {/* Confirm Modals */}
      <ConfirmModal
        isOpen={!!brandToDelete}
        title="Remove Watch Brand?"
        message={`Remove "${brandToDelete}" from your storefront brand list? Existing watches labeled "${brandToDelete}" will remain in your inventory.`}
        confirmText="Remove"
        onConfirm={handleConfirmDeleteBrand}
        onCancel={() => setBrandToDelete(null)}
        loading={savingBrands}
      />
      <ConfirmModal
        isOpen={!!deleteId}
        title="Delete Watch Listing?"
        message={`Are you sure you want to permanently delete "${deleteName}"? This action cannot be undone.`}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteId(null)}
        loading={deleting}
      />

      <ConfirmModal
        isOpen={!!deleteTxId}
        title="Delete Featured Transaction?"
        message={`Are you sure you want to remove "${deleteTxTitle}" from featured transactions?`}
        onConfirm={handleConfirmDeleteTx}
        onCancel={() => setDeleteTxId(null)}
        loading={deletingTx}
      />

      <ConfirmModal
        isOpen={showLogoutConfirm}
        title="Log Out of Admin Portal?"
        message="Are you sure you want to log out of WatchLab Admin? You will need to log in again with your credentials."
        confirmText="Log Out"
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />

      {/* Watch Add / Edit Modal */}
      {showWatchModal && (
        <div
          className="admin-modal-backdrop"
          onClick={() => setShowWatchModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="watch-modal-title"
        >
          <div className="admin-modal" style={{ maxWidth: '700px' }} onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2 id="watch-modal-title" className="admin-modal-title">
                {editingWatch ? 'Edit Watch Listing' : 'Add New Watch Listing'}
              </h2>
              <button
                type="button"
                className="admin-btn-icon"
                aria-label="Close watch modal"
                onClick={() => setShowWatchModal(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {watchError && (
              <div className="admin-alert" role="alert" style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{watchError}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveWatch}>
              <div className="admin-field">
                <label className="admin-label" htmlFor="watch-name">Watch Name / Reference *</label>
                <input
                  id="watch-name"
                  type="text"
                  required
                  placeholder="e.g. Ref. SNKE57"
                  value={watchName}
                  onChange={handleWatchNameChange}
                  className="admin-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <div className="admin-field">
                  <label className="admin-label" htmlFor="watch-brand">Brand *</label>
                  <select
                    id="watch-brand"
                    value={watchBrand}
                    onChange={(e) => setWatchBrand(e.target.value)}
                    className="admin-select"
                  >
                    {brandOptions.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  {watchBrand === 'Other' && (
                    <input
                      id="watch-custom-brand"
                      name="customBrand"
                      type="text"
                      required
                      aria-label="Custom brand name"
                      placeholder="Enter brand name..."
                      value={watchCustomBrand}
                      onChange={(e) => setWatchCustomBrand(e.target.value)}
                      className="admin-input"
                      style={{ marginTop: '8px' }}
                    />
                  )}
                </div>

                <div className="admin-field">
                  <label className="admin-label" htmlFor="watch-gender">Fit (Gender) *</label>
                  <select
                    id="watch-gender"
                    value={watchGender}
                    onChange={(e) => setWatchGender(e.target.value)}
                    className="admin-select"
                  >
                    <option value="Unisex">Unisex</option>
                    <option value="Men">Men</option>
                    <option value="Women">Women</option>
                  </select>
                </div>

                <div className="admin-field">
                  <label className="admin-label" htmlFor="watch-condition">Watch Condition *</label>
                  <select
                    id="watch-condition"
                    value={watchCondition}
                    onChange={(e) => setWatchCondition(e.target.value)}
                    className="admin-select"
                  >
                    <option value="Brand New">Brand New</option>
                    <option value="Pre-Owned">Pre-Owned</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <div className="admin-field">
                  <label className="admin-label" htmlFor="watch-price">Price (₱ PHP) *</label>
                  <input
                    id="watch-price"
                    type="number"
                    min="0"
                    step="1"
                    required
                    placeholder="e.g. 5200"
                    value={watchPrice}
                    onChange={(e) => setWatchPrice(e.target.value)}
                    className="admin-input"
                  />
                </div>

                <div className="admin-field">
                  <label className="admin-label" htmlFor="watch-stock">Stock Quantity *</label>
                  <input
                    id="watch-stock"
                    type="number"
                    min="0"
                    step="1"
                    required
                    placeholder="e.g. 1"
                    value={watchStock}
                    onChange={(e) => setWatchStock(e.target.value)}
                    className="admin-input"
                  />
                </div>
              </div>

              {/* Separate Sale Pricing Option */}
              <div className="admin-sale-box">
                <div className="admin-label">Pricing Display Option</div>
                <div className="admin-sale-toggle-row" role="group" aria-label="Pricing display mode">
                  <button
                    type="button"
                    className={`admin-sale-option ${!watchIsOnSale ? 'active' : ''}`}
                    aria-pressed={!watchIsOnSale}
                    onClick={() => setWatchIsOnSale(false)}
                  >
                    Regular Price
                  </button>
                  <button
                    type="button"
                    className={`admin-sale-option ${watchIsOnSale ? 'active' : ''}`}
                    aria-pressed={watchIsOnSale}
                    onClick={() => {
                      setWatchIsOnSale(true);
                      if (!watchOriginalPrice && watchInitialPrice !== null && watchInitialPrice > Number(watchPrice || 0)) {
                        setWatchOriginalPrice(String(watchInitialPrice));
                      }
                    }}
                  >
                    On Sale (Strikethrough)
                  </button>
                </div>

                {editingWatch && !watchIsOnSale && watchInitialPrice !== null && watchPrice !== '' && Number(watchPrice) < watchInitialPrice && Number(watchPrice) >= 0 && (
                  <div className="admin-sale-prompt">
                    <span>
                      Price lowered from <strong>{formatPrice(watchInitialPrice)}</strong> to <strong>{formatPrice(watchPrice)}</strong>.
                    </span>
                    <button
                      type="button"
                      className="admin-btn admin-btn-primary"
                      style={{ minHeight: '36px', padding: '0 14px', fontSize: '0.82rem' }}
                      onClick={() => {
                        setWatchIsOnSale(true);
                        setWatchOriginalPrice(String(watchInitialPrice));
                      }}
                    >
                      Show as sale price
                    </button>
                  </div>
                )}

                {watchIsOnSale && (
                  <div style={{ marginTop: '12px' }}>
                    <label className="admin-label" htmlFor="watch-original-price">Original Price (₱ PHP, crossed out) *</label>
                    <input
                      id="watch-original-price"
                      name="watchOriginalPrice"
                      type="number"
                      min="0"
                      step="1"
                      required
                      placeholder="e.g. 6500"
                      value={watchOriginalPrice}
                      onChange={(e) => setWatchOriginalPrice(e.target.value)}
                      className="admin-input"
                    />
                    {(() => {
                      const previewSale = getSaleInfo({
                        price: watchPrice,
                        is_on_sale: true,
                        original_price: watchOriginalPrice
                      });
                      if (!previewSale.isOnSale) {
                        return (
                          <div style={{ fontSize: '0.82rem', color: 'var(--adm-danger)', marginTop: '6px' }}>
                            Original price must be higher than the sale price ({formatPrice(watchPrice)}).
                          </div>
                        );
                      }
                      return (
                        <div className="sale-price-wrap" style={{ fontSize: '1rem', marginTop: '10px' }}>
                          <span style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>Live preview:</span>
                          <span className="price-original">{formatPrice(previewSale.originalPrice)}</span>
                          <span className="price-sale">{formatPrice(previewSale.salePrice)}</span>
                          <span className="badge-sale">SALE -{previewSale.discountPercent}%</span>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              <div className="admin-field">
                <label className="admin-label" htmlFor="watch-description">Watch Description & Details *</label>
                <textarea
                  id="watch-description"
                  required
                  rows={4}
                  placeholder="Enter detailed description including bezel specs, dial pattern, box/papers availability, warranty details..."
                  value={watchDescription}
                  onChange={(e) => setWatchDescription(e.target.value)}
                  className="admin-textarea"
                />
              </div>

              <div
                style={{
                  border: '1px dashed var(--adm-border)',
                  borderRadius: '10px',
                  padding: '16px',
                  background: '#FAF9F9',
                  marginBottom: '8px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                  <div className="admin-label" style={{ marginBottom: 0 }}>
                    Watch Photos ({watchImageList.length} / {MAX_WATCH_PHOTOS}) *
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--adm-muted)' }}>
                    Upload multiple photos; first photo is the cover
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label
                    className="admin-btn admin-btn-secondary"
                    style={{
                      cursor: watchImageList.length >= MAX_WATCH_PHOTOS ? 'not-allowed' : 'pointer',
                      opacity: watchImageList.length >= MAX_WATCH_PHOTOS ? 0.55 : 1
                    }}
                  >
                    <Upload size={16} aria-hidden="true" />
                    <span>Upload Photo(s)</span>
                    <input
                      id="watch-image-file"
                      name="watchImageFile"
                      type="file"
                      multiple
                      disabled={watchImageList.length >= MAX_WATCH_PHOTOS}
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      onChange={handleAddWatchFiles}
                      style={{ display: 'none' }}
                    />
                  </label>

                  <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '220px' }}>
                    <input
                      id="watch-image-url"
                      name="watchImageUrl"
                      type="text"
                      inputMode="url"
                      aria-label="Add HTTPS image URL"
                      placeholder="Or paste HTTPS Image URL..."
                      value={watchImageUrlInput}
                      onChange={(e) => setWatchImageUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddWatchImageUrl();
                        }
                      }}
                      className="admin-input"
                      style={{ flex: 1, minWidth: 0 }}
                    />
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary"
                      onClick={handleAddWatchImageUrl}
                      disabled={!watchImageUrlInput.trim() || watchImageList.length >= MAX_WATCH_PHOTOS}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      Add URL
                    </button>
                  </div>
                </div>

                {watchImageList.length > 0 && (
                  <div
                    style={{
                      marginTop: '14px',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
                      gap: '12px'
                    }}
                  >
                    {watchImageList.map((img, idx) => (
                      <div
                        key={img.id}
                        style={{
                          position: 'relative',
                          borderRadius: '10px',
                          overflow: 'hidden',
                          border: idx === 0 ? '2px solid var(--maroon-primary)' : '1px solid var(--adm-border)',
                          background: '#FFFFFF'
                        }}
                      >
                        <img
                          src={img.preview}
                          alt={`Watch photo ${idx + 1}`}
                          style={{
                            width: '100%',
                            height: '104px',
                            display: 'block',
                            objectFit: 'cover',
                            background: '#140607'
                          }}
                          onError={(e) => {
                            e.currentTarget.src = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1000';
                          }}
                        />

                        {idx === 0 && (
                          <span
                            style={{
                              position: 'absolute',
                              top: '6px',
                              left: '6px',
                              background: 'var(--maroon-primary)',
                              color: '#FFFFFF',
                              fontSize: '0.62rem',
                              fontWeight: 800,
                              letterSpacing: '0.5px',
                              padding: '2px 6px',
                              borderRadius: '5px'
                            }}
                          >
                            MAIN
                          </span>
                        )}

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '5px 7px',
                            gap: '4px',
                            borderTop: '1px solid var(--adm-row-border)'
                          }}
                        >
                          {idx === 0 ? (
                            <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--adm-muted)' }}>
                              Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetMainWatchImage(idx)}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                color: 'var(--maroon-primary)',
                                cursor: 'pointer'
                              }}
                            >
                              Set Main
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRemoveWatchImage(img.id)}
                            aria-label={`Remove photo ${idx + 1}`}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: '2px',
                              color: 'var(--adm-danger)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowWatchModal(false)}
                  className="admin-btn admin-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingWatch}
                  className="admin-btn admin-btn-primary"
                >
                  {savingWatch ? 'Saving...' : editingWatch ? 'Update Watch Listing' : 'Save Watch Listing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transaction Add / Edit Modal */}
      {showTxModal && (
        <div
          className="admin-modal-backdrop"
          onClick={() => setShowTxModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-modal-title"
        >
          <div className="admin-modal" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2 id="tx-modal-title" className="admin-modal-title">
                {editingTx ? 'Edit Featured Transaction' : 'Add New Featured Transaction'}
              </h2>
              <button
                type="button"
                className="admin-btn-icon"
                aria-label="Close transaction modal"
                onClick={() => setShowTxModal(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {txError && (
              <div className="admin-alert" role="alert" style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{txError}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveTransaction}>
              <div className="admin-field">
                <label className="admin-label" htmlFor="tx-title">Transaction Title *</label>
                <input
                  id="tx-title"
                  type="text"
                  required
                  placeholder="e.g. Meetup in Bohol"
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  className="admin-input"
                />
              </div>

              <div className="admin-field">
                <label className="admin-label" htmlFor="tx-subtitle">Client Note / Subtitle *</label>
                <input
                  id="tx-subtitle"
                  type="text"
                  required
                  placeholder="e.g. 6 units Sold! Thank you Maam Mafel."
                  value={txSubtitle}
                  onChange={(e) => setTxSubtitle(e.target.value)}
                  className="admin-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <div className="admin-field">
                  <label className="admin-label" htmlFor="tx-location">Location</label>
                  <input
                    id="tx-location"
                    type="text"
                    placeholder="e.g. Bohol, Philippines"
                    value={txLocation}
                    onChange={(e) => setTxLocation(e.target.value)}
                    className="admin-input"
                  />
                </div>

                <div className="admin-field">
                  <label className="admin-label" htmlFor="tx-category">Category Filter</label>
                  <select
                    id="tx-category"
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="admin-select"
                  >
                    <option value="Meetups">Meetups</option>
                    <option value="Deliveries">Deliveries</option>
                    <option value="Shipping">Shipping</option>
                  </select>
                </div>
              </div>

              <div className="admin-field">
                <label className="admin-label" htmlFor="tx-badge">Badge</label>
                <select
                  id="tx-badge"
                  value={txBadge}
                  onChange={(e) => setTxBadge(e.target.value)}
                  className="admin-select"
                >
                  <option value="Meetups">Meetups</option>
                  <option value="Delivery">Delivery</option>
                  <option value="Overseas Delivery">Overseas Delivery</option>
                  {txBadge && txBadge !== 'Meetups' && txBadge !== 'Delivery' && txBadge !== 'Overseas Delivery' && (
                    <option value={txBadge}>{txBadge} (current)</option>
                  )}
                </select>
              </div>

              <div className="admin-field">
                <label className="admin-label" htmlFor="tx-note">Full Transaction Notes / Story</label>
                <textarea
                  id="tx-note"
                  rows={3}
                  placeholder="Enter details about watch models, client interaction, box/papers included..."
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  className="admin-textarea"
                />
              </div>

              <div
                style={{
                  border: '1px dashed var(--adm-border)',
                  borderRadius: '10px',
                  padding: '16px',
                  background: '#FAF9F9'
                }}
              >
                <div className="admin-label">Handover Photo (Upload file or paste URL) *</div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="admin-btn admin-btn-secondary" style={{ cursor: 'pointer' }}>
                    <Upload size={16} aria-hidden="true" />
                    <span>Upload Image File</span>
                    <input
                      id="tx-image-file"
                      name="txImageFile"
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      onChange={async (e) => {
                        const rawFile = e.target.files[0];
                        if (rawFile) {
                          const file = await compressImageFile(rawFile);
                          setTxImageFile(file);
                          setTxImageUrl('');
                          const reader = new FileReader();
                          reader.onloadend = () => setTxImagePreview(reader.result);
                          reader.readAsDataURL(file);
                        }
                      }}
                      style={{ display: 'none' }}
                    />
                  </label>

                  <input
                    id="tx-image-url"
                    name="txImageUrl"
                    type="text"
                    inputMode="url"
                    aria-label="Direct HTTPS handover photo URL or existing uploaded photo"
                    placeholder="Or paste HTTPS Image URL..."
                    value={txImageUrl}
                    onChange={(e) => {
                      setTxImageUrl(e.target.value);
                      if (e.target.value) {
                        setTxImageFile(null);
                        setTxImagePreview(getImageUrl(e.target.value));
                      }
                    }}
                    className="admin-input"
                    style={{ flex: 1, minWidth: '200px' }}
                  />
                </div>

                {txImagePreview && (
                  <div style={{ marginTop: '12px', textAlign: 'center' }}>
                    <img
                      src={txImagePreview}
                      alt="Transaction preview"
                      style={{
                        width: '140px',
                        height: '140px',
                        borderRadius: '8px',
                        border: '1px solid var(--adm-border)',
                        objectFit: 'cover'
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowTxModal(false)}
                  className="admin-btn admin-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTx}
                  className="admin-btn admin-btn-primary"
                >
                  {savingTx ? 'Saving...' : editingTx ? 'Update Transaction' : 'Save Featured Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {showImportModal && (
        <div
          className="admin-modal-backdrop"
          onClick={() => setShowImportModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
        >
          <div className="admin-modal" style={{ maxWidth: '820px' }} onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileSpreadsheet size={22} color="var(--maroon-primary)" aria-hidden="true" />
                <h2 id="import-modal-title" className="admin-modal-title">
                  Import Watches from Excel
                </h2>
              </div>
              <button
                type="button"
                className="admin-btn-icon"
                aria-label="Close import modal"
                onClick={() => setShowImportModal(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {importError && (
              <div className="admin-alert" role="alert" style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertCircle size={18} aria-hidden="true" />
                  <span>{importError}</span>
                </div>
              </div>
            )}

            {importSuccess && (
              <div
                role="status"
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  background: '#ECFDF3',
                  border: '1px solid #ABEFC6',
                  color: '#067647',
                  fontSize: '0.9rem',
                  fontWeight: 500,
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>{importSuccess}</span>
              </div>
            )}

            <div
              style={{
                background: '#FAF9F9',
                border: '1px solid var(--adm-border)',
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '18px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginBottom: '12px'
                }}
              >
                <div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--adm-text)' }}>
                    Excel Table Format Guide
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--adm-muted)' }}>
                    Row 1 is column headers. Add one watch per row underneath.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="admin-btn admin-btn-secondary"
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Download Template</span>
                </button>
              </div>

              <div className="admin-table-scroll" style={{ border: '1px solid var(--adm-border)', borderRadius: '8px', background: '#FFFFFF' }}>
                <table style={{ width: '100%', minWidth: '680px', fontSize: '0.78rem', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--adm-border)', whiteSpace: 'nowrap' }}>
                      <th style={{ padding: '8px 10px' }}>Name *</th>
                      <th style={{ padding: '8px 10px' }}>Brand *</th>
                      <th style={{ padding: '8px 10px' }}>Price *</th>
                      <th style={{ padding: '8px 10px' }}>Stock *</th>
                      <th style={{ padding: '8px 10px' }}>Condition *</th>
                      <th style={{ padding: '8px 10px' }}>Gender</th>
                      <th style={{ padding: '8px 10px' }}>Description *</th>
                      <th style={{ padding: '8px 10px' }}>Image Link *</th>
                      <th style={{ padding: '8px 10px' }}>Featured</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid var(--adm-row-border)' }}>
                      <td style={{ padding: '8px 10px' }}>Rolex Submariner 41mm</td>
                      <td style={{ padding: '8px 10px' }}>Rolex</td>
                      <td style={{ padding: '8px 10px' }}>650000</td>
                      <td style={{ padding: '8px 10px' }}>2</td>
                      <td style={{ padding: '8px 10px' }}>Brand New</td>
                      <td style={{ padding: '8px 10px' }}>Men</td>
                      <td style={{ padding: '8px 10px' }}>Oystersteel case...</td>
                      <td style={{ padding: '8px 10px' }}>https://...</td>
                      <td style={{ padding: '8px 10px' }}>Yes</td>
                    </tr>
                    <tr>
                      <td style={{ padding: '8px 10px' }}>Seiko Presage 40mm</td>
                      <td style={{ padding: '8px 10px' }}>Seiko</td>
                      <td style={{ padding: '8px 10px' }}>45000</td>
                      <td style={{ padding: '8px 10px' }}>5</td>
                      <td style={{ padding: '8px 10px' }}>Brand New</td>
                      <td style={{ padding: '8px 10px' }}>Unisex</td>
                      <td style={{ padding: '8px 10px' }}>Automatic dial...</td>
                      <td style={{ padding: '8px 10px' }}>https://...</td>
                      <td style={{ padding: '8px 10px' }}>No</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div
              style={{
                border: '1px dashed var(--adm-border)',
                borderRadius: '10px',
                padding: '24px',
                textAlign: 'center',
                background: '#FFFFFF'
              }}
            >
              <FileSpreadsheet size={32} color="var(--maroon-primary)" style={{ marginBottom: '8px' }} aria-hidden="true" />
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--adm-text)', marginBottom: '4px' }}>
                Select Excel File to Upload
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--adm-muted)', marginBottom: '16px' }}>
                Supports .xlsx, .xls, and .csv spreadsheet files
              </p>

              <label className="admin-btn admin-btn-primary" style={{ cursor: 'pointer' }}>
                <Upload size={16} aria-hidden="true" />
                <span>{importing ? 'Processing File...' : 'Choose Excel File'}</span>
                <input
                  id="excel-import-file"
                  name="excelImportFile"
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleImportFile}
                  disabled={importing}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <div className="admin-modal-footer">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="admin-btn admin-btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
