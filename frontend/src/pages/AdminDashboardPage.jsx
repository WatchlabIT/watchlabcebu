import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus, Minus, Edit, Trash2, Package, CheckCircle2, Search, ExternalLink,
  RefreshCw, Sparkles, Upload, X, MapPin, Star, ChevronDown, AlertCircle,
  Download, FileSpreadsheet, MoreHorizontal, Menu, Image as ImageIcon,
  DollarSign, ShoppingBag
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  fetchWatches, fetchAdminStats, deleteWatch as apiDeleteWatch,
  createWatch, updateWatch, batchImportWatches, fetchTransactions,
  createTransaction, updateTransaction, deleteTransaction as apiDeleteTransaction
} from '../utils/api';
import { formatPrice, getImageUrl } from '../utils/format';
import { compressImageFile } from '../utils/imageCompressor';
import ConfirmModal from '../components/ConfirmModal';
import ProtectedImage from '../components/ProtectedImage';
import WatchLabLogo from '../components/WatchLabLogo';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [watches, setWatches] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Navigation & Responsive Sidebar State
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'transactions'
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

  // Stock & Hero Mutation States
  const [updatingStockId, setUpdatingStockId] = useState(null);
  const [updatingHeroId, setUpdatingHeroId] = useState(null);

  // Watch Form Modal State
  const [showWatchModal, setShowWatchModal] = useState(false);
  const [editingWatch, setEditingWatch] = useState(null);
  const [watchName, setWatchName] = useState('');
  const [watchBrand, setWatchBrand] = useState('Seiko');
  const [watchCustomBrand, setWatchCustomBrand] = useState('');
  const [watchGender, setWatchGender] = useState('Unisex');
  const [watchPrice, setWatchPrice] = useState('');
  const [watchStock, setWatchStock] = useState('1');
  const [watchCondition, setWatchCondition] = useState('Brand New');
  const [watchDescription, setWatchDescription] = useState('');
  const [watchImageUrlInput, setWatchImageUrlInput] = useState('');
  const [watchImageFile, setWatchImageFile] = useState(null);
  const [watchImagePreview, setWatchImagePreview] = useState('');
  const [savingWatch, setSavingWatch] = useState(false);
  const [watchError, setWatchError] = useState(null);

  // Transaction Form Modal State
  const [showTxModal, setShowTxModal] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [txTitle, setTxTitle] = useState('');
  const [txSubtitle, setTxSubtitle] = useState('');
  const [txLocation, setTxLocation] = useState('Cebu City');
  const [txCategory, setTxCategory] = useState('Meetups');
  const [txBadge, setTxBadge] = useState('In-Person Meetup');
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

  const brandOptions = ['Seiko', 'Tissot', 'Omega', 'Tag Heuer', 'Other'];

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

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [, watchesRes, txRes] = await Promise.all([
        fetchAdminStats().catch(() => null),
        fetchWatches(),
        fetchTransactions()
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
    } catch (err) {
      console.error('Error loading dashboard data:', err);
      setLoadError(err.message || 'Unable to load inventory data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshData = async () => {
    setRefreshing(true);
    setActionError(null);
    await loadData();
    setRefreshing(false);
  };

  useEffect(() => {
    loadData();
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
    w && (w.is_featured === true || w.is_featured === 'true' || w.is_featured === 'TRUE' || w.is_featured === 1);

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

  const featuredWatch = useMemo(
    () => watches.find((w) => isWatchFeatured(w)) || null,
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

  // Single-hero toggle: starring a watch replaces any previously starred watch
  const handleToggleFeaturedWatch = async (watch) => {
    if (updatingHeroId !== null) return;
    setActionError(null);

    const currentlyFeatured = isWatchFeatured(watch);
    const previousWatches = watches;
    const targetIdStr = String(watch.id).trim();
    const otherFeatured = watches.filter((w) => String(w.id).trim() !== targetIdStr && isWatchFeatured(w));

    setUpdatingHeroId(watch.id);

    // Optimistic update
    setWatches((prev) =>
      prev.map((w) => {
        if (String(w.id).trim() === targetIdStr) {
          return { ...w, is_featured: !currentlyFeatured };
        }
        if (!currentlyFeatured && isWatchFeatured(w)) {
          return { ...w, is_featured: false };
        }
        return w;
      })
    );

    try {
      const requests = [updateWatch(watch.id, { is_featured: !currentlyFeatured })];
      if (!currentlyFeatured) {
        for (const other of otherFeatured) {
          requests.push(updateWatch(other.id, { is_featured: false }));
        }
      }
      await Promise.all(requests);
    } catch (err) {
      setWatches(previousWatches);
      setActionError('Failed to update homepage featured watch: ' + (err.message || 'Server error'));
    } finally {
      setUpdatingHeroId(null);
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
    setWatchBrand('Seiko');
    setWatchCustomBrand('');
    setWatchGender('Unisex');
    setWatchPrice('');
    setWatchStock('1');
    setWatchCondition('Brand New');
    setWatchDescription('');
    setWatchImageUrlInput('');
    setWatchImageFile(null);
    setWatchImagePreview('');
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
    setWatchStock(watch.stock !== undefined ? watch.stock.toString() : '1');
    setWatchCondition(watch.condition || 'Brand New');
    setWatchDescription(watch.description || '');
    setWatchImageUrlInput(watch.image_url || '');
    setWatchImagePreview(getImageUrl(watch.image_url));
    setWatchImageFile(null);
    setWatchError(null);
    setShowWatchModal(true);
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

    if (!watchImageFile && !watchImageUrlInput) {
      setWatchError('Watch image is required (upload a file or provide an image URL).');
      setSavingWatch(false);
      return;
    }

    if (!watchImageFile && !isAllowedImageInput(watchImageUrlInput)) {
      setWatchError('Image URL must start with https:// (or keep the existing uploaded photo).');
      setSavingWatch(false);
      return;
    }

    try {
      const formData = new FormData();
      formData.append('name', watchName);
      formData.append('brand', finalBrand);
      formData.append('gender', watchGender);
      formData.append('price', watchPrice);
      formData.append('stock', String(Math.max(0, Number(watchStock || 0))));
      formData.append('condition', watchCondition);
      formData.append('description', watchDescription);

      if (watchImageFile) {
        formData.append('image', watchImageFile);
      } else {
        formData.append('image_url', getImageUrl(watchImageUrlInput));
      }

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
    setTxBadge('In-Person Meetup');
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
    setTxBadge(tx.badge || 'Handover');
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

  const selectTab = (tab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    setOpenMenuWatch(null);
  };

  return (
    <div className="admin-shell">
      {/* Left Sidebar (collapses into top bar on mobile) */}
      <aside className="admin-sidebar" aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <div className="admin-brand-lockup">
            <div className="admin-logo-ring">
              <WatchLabLogo size={42} />
            </div>
            <h2 className="admin-brand">
              <span>Watch Lab</span>{' '}<span>Cebu</span>
            </h2>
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

        <nav className={`admin-nav ${mobileNavOpen ? 'is-open' : ''}`}>
          <button
            type="button"
            className={`admin-nav-item ${activeTab === 'inventory' ? 'active' : ''}`}
            aria-current={activeTab === 'inventory' ? 'page' : undefined}
            onClick={() => selectTab('inventory')}
          >
            <span>Inventory</span>
          </button>

          <button
            type="button"
            className={`admin-nav-item ${activeTab === 'transactions' ? 'active' : ''}`}
            aria-current={activeTab === 'transactions' ? 'page' : undefined}
            onClick={() => selectTab('transactions')}
          >
            <span>
              Featured transactions
              <span className="admin-nav-count"> ({transactions.length})</span>
            </span>
          </button>

          <Link
            to="/"
            className="admin-nav-item"
            onClick={() => setMobileNavOpen(false)}
          >
            <span>View website</span>
          </Link>

          <button
            type="button"
            className="admin-nav-item admin-nav-logout"
            onClick={() => {
              setMobileNavOpen(false);
              setShowLogoutConfirm(true);
            }}
          >
            <span>Log out</span>
          </button>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="admin-main">
        {/* Page Header */}
        <header className="admin-header">
          <div>
            <h1 className="admin-title">
              {activeTab === 'inventory' ? 'Inventory' : 'Featured transactions'}
            </h1>
            <p className="admin-summary">
              {activeTab === 'inventory'
                ? `${summary.available} available, ${summary.soldOut} sold out, ${formatPrice(summary.totalValue)} total value`
                : `${featuredTxCount} featured on homepage, ${transactions.length} total`}
            </p>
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
            <section className="admin-card admin-hero-card" aria-label="Homepage featured watch">
              <div className="admin-hero-main">
                <div className="admin-hero-thumb">
                  {featuredWatch ? (
                    <ProtectedImage
                      src={getImageUrl(featuredWatch.image_url)}
                      alt={`${featuredWatch.brand} ${featuredWatch.name}`}
                      loading="eager"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <ImageIcon size={24} aria-hidden="true" />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="admin-hero-label">Featured on your homepage</div>
                  <div className="admin-hero-title">
                    {loading
                      ? 'Loading featured watch...'
                      : featuredWatch
                        ? `${featuredWatch.brand} ${featuredWatch.name}, ${formatPrice(featuredWatch.price)}`
                        : 'No watch featured yet'}
                  </div>
                </div>
              </div>
              <div className="admin-hero-hint">
                {featuredWatch
                  ? 'Star another watch below to replace it'
                  : 'Star a watch below to feature it on your homepage'}
              </div>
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
                        <th scope="col">Homepage</th>
                        <th scope="col" style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredWatches.map((w) => {
                        const stockNum = Math.max(0, Number(w.stock || 0));
                        const isStarred = isWatchFeatured(w);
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

                            {/* Price (right-aligned) */}
                            <td className="admin-price-col">{formatPrice(w.price)}</td>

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
                                    : `Feature ${w.name} on homepage hero`
                                }
                                aria-pressed={isStarred}
                                disabled={updatingHeroId !== null}
                                onClick={() => handleToggleFeaturedWatch(w)}
                              >
                                <Star
                                  size={18}
                                  aria-hidden="true"
                                  fill={isStarred ? 'currentColor' : 'none'}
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
      </main>

      {/* Confirm Modals */}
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
                <div className="admin-label">Watch Image (Upload file or paste URL) *</div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="admin-btn admin-btn-secondary" style={{ cursor: 'pointer' }}>
                    <Upload size={16} aria-hidden="true" />
                    <span>Upload Image File</span>
                    <input
                      id="watch-image-file"
                      name="watchImageFile"
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      onChange={async (e) => {
                        const rawFile = e.target.files[0];
                        if (rawFile) {
                          const file = await compressImageFile(rawFile);
                          setWatchImageFile(file);
                          setWatchImageUrlInput('');
                          const reader = new FileReader();
                          reader.onloadend = () => setWatchImagePreview(reader.result);
                          reader.readAsDataURL(file);
                        }
                      }}
                      style={{ display: 'none' }}
                    />
                  </label>

                  <input
                    id="watch-image-url"
                    name="watchImageUrl"
                    type="text"
                    inputMode="url"
                    aria-label="Direct HTTPS image URL or existing uploaded photo"
                    placeholder="Or paste HTTPS Image URL..."
                    value={watchImageUrlInput}
                    onChange={(e) => {
                      setWatchImageUrlInput(e.target.value);
                      if (e.target.value) {
                        setWatchImageFile(null);
                        setWatchImagePreview(getImageUrl(e.target.value));
                      }
                    }}
                    className="admin-input"
                    style={{ flex: 1, minWidth: '200px' }}
                  />
                </div>

                {watchImagePreview && (
                  <div style={{ marginTop: '14px', textAlign: 'center' }}>
                    <img
                      src={watchImagePreview}
                      alt="Watch preview"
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
                <label className="admin-label" htmlFor="tx-badge">Badge Label</label>
                <input
                  id="tx-badge"
                  type="text"
                  placeholder="e.g. In-Person Meetup"
                  value={txBadge}
                  onChange={(e) => setTxBadge(e.target.value)}
                  className="admin-input"
                />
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
