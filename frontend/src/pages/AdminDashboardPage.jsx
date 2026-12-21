import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Minus, Edit, Trash2, Package, CheckCircle2, AlertOctagon, DollarSign, Search, ExternalLink, RefreshCw, Sparkles, Upload, X, ShieldCheck, MapPin, ShoppingBag, Star, ChevronDown, Image as ImageIcon, AlertCircle, Download, FileSpreadsheet, LogOut } from 'lucide-react';
import * as XLSX from 'xlsx';
import { fetchWatches, fetchAdminStats, deleteWatch as apiDeleteWatch, createWatch, updateWatch, batchImportWatches, fetchTransactions, createTransaction, updateTransaction, deleteTransaction as apiDeleteTransaction } from '../utils/api';
import { formatPrice, getImageUrl } from '../utils/format';
import { compressImageFile } from '../utils/imageCompressor';
import ConfirmModal from '../components/ConfirmModal';
import ProtectedImage from '../components/ProtectedImage';
import { useAuth } from '../context/AuthContext';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const [stats, setStats] = useState({
    totalWatches: 0,
    availableStock: 0,
    soldOutCount: 0,
    totalValue: 0
  });

  const [watches, setWatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Dropdown & Modal States
  const [showAddDropdown, setShowAddDropdown] = useState(false);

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

  const brandOptions = ['Seiko', 'Tissot', 'Omega', 'Tag Heuer', 'Other'];

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
    navigate('/');
  };

  // Excel Import & Export States
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);
  const [importSuccess, setImportSuccess] = useState(null);

  // Reliable browser blob download for Excel/CSV files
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

  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on export
  const sanitizeSpreadsheetCell = (value) => {
    if (typeof value !== 'string') return value;
    if (/^[=+\-@\t\r]/.test(value)) {
      return `'${value}`;
    }
    return value;
  };

  const handleExportExcel = () => {
    if (!watches || watches.length === 0) {
      alert('No watch inventory data available to export.');
      return;
    }

    const sortedWatches = [...watches].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

    const exportRows = sortedWatches.map(w => ({
      'ID': w.id,
      'Name': sanitizeSpreadsheetCell(w.name || ''),
      'Brand': sanitizeSpreadsheetCell(w.brand || ''),
      'Price (PHP)': Number(w.price || 0),
      'Stock': Number(w.stock || 0),
      'Condition': sanitizeSpreadsheetCell(w.condition || 'Brand New'),
      'Gender': sanitizeSpreadsheetCell(w.gender || 'Unisex'),
      'Description': sanitizeSpreadsheetCell(w.description || ''),
      'Featured': w.is_featured ? 'Yes' : 'No',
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

      // Parse standard horizontal rows
      const parsedItems = jsonRows.map(row => {
        const getVal = (keys) => {
          for (const k of Object.keys(row)) {
            const cleanK = k.trim().toLowerCase();
            if (keys.some(target => cleanK === target.toLowerCase())) {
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

      let validItems = parsedItems.filter(item => item.name && item.brand && !isNaN(item.price) && item.price > 0);

      // Fallback: If horizontal rows gave 0 items, check if sheet was transposed vertically (headers in column A)
      if (validItems.length === 0) {
        const rawMatrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });
        if (Array.isArray(rawMatrix) && rawMatrix.length > 0) {
          const colCount = Math.max(...rawMatrix.map(r => Array.isArray(r) ? r.length : 0));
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

  // Delete watch modal state
  const [deleteId, setDeleteId] = useState(null);
  const [deleteName, setDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Navigation Tab State
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'transactions'
  const [transactions, setTransactions] = useState([]);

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

  // Delete Transaction State
  const [deleteTxId, setDeleteTxId] = useState(null);
  const [deleteTxTitle, setDeleteTxTitle] = useState('');
  const [deletingTx, setDeletingTx] = useState(false);

  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, watchesRes, txRes] = await Promise.all([
        fetchAdminStats(),
        fetchWatches(),
        fetchTransactions()
      ]);
      if (statsRes && statsRes.stats) setStats(statsRes.stats);
      if (watchesRes && watchesRes.watches) setWatches(watchesRes.watches);
      if (txRes && txRes.transactions) {
        setTransactions(txRes.transactions.filter(t => t && (t.title || t.image_url || t.image)));
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshData = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleFeaturedWatch = async (watch) => {
    try {
      const nextFeatured = !watch.is_featured;
      await updateWatch(watch.id, { is_featured: nextFeatured });
      setWatches(prev => prev.map(w => (
        (Number(w.id) === Number(watch.id) || String(w.id).trim() === String(watch.id).trim())
          ? { ...w, is_featured: nextFeatured }
          : w
      )));
    } catch (err) {
      alert('Failed to update hero featured status: ' + err.message);
    }
  };

  const handleToggleFeaturedTx = async (tx) => {
    try {
      const nextFeatured = !(tx.is_featured ?? true);
      await updateTransaction(tx.id, { is_featured: nextFeatured });
      setTransactions(prev => prev.map(t => (t.id === tx.id ? { ...t, is_featured: nextFeatured } : t)));
    } catch (err) {
      alert('Failed to update featured transaction status: ' + err.message);
    }
  };

  // Watch Modal Handlers
  const handleOpenAddWatch = () => {
    setEditingWatch(null);
    setWatchName('');
    setWatchBrand('Rolex');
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
      if (item.targets.some(target => lower.includes(target))) {
        setWatchBrand(item.key);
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

    try {
      const formData = new FormData();
      formData.append('name', watchName);
      formData.append('brand', finalBrand);
      formData.append('gender', watchGender);
      formData.append('price', watchPrice);
      formData.append('stock', watchStock);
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
    setShowTxModal(true);
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    setSavingTx(true);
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
      alert(err.message || 'Failed to save transaction.');
    } finally {
      setSavingTx(false);
    }
  };

  const handleDeleteTxClick = (tx) => {
    setDeleteTxId(tx.id);
    setDeleteTxTitle(tx.title);
  };

  const handleConfirmDeleteTx = async () => {
    if (!deleteTxId) return;
    setDeletingTx(true);
    try {
      await apiDeleteTransaction(deleteTxId);
      setDeleteTxId(null);
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to delete transaction.');
    } finally {
      setDeletingTx(false);
    }
  };

  const handleDeleteClick = (watch) => {
    setDeleteId(watch.id);
    setDeleteName(watch.name);
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    const targetId = deleteId;
    setDeleteId(null);

    // Optimistically remove deleted watch and recalculate stats from remaining watches
    setWatches(prev => {
      const remaining = prev.filter(w => Number(w.id) !== Number(targetId) && String(w.id).trim() !== String(targetId).trim());
      const available = remaining.reduce((sum, w) => sum + (w.stock > 0 ? Number(w.stock) : 0), 0);
      const soldOut = remaining.filter(w => Number(w.stock) === 0).length;
      const totalVal = remaining.reduce((sum, w) => sum + (Number(w.price || 0) * Number(w.stock || 0)), 0);
      setStats({
        totalWatches: remaining.length,
        availableStock: available,
        soldOutCount: soldOut,
        totalValue: totalVal
      });
      return remaining;
    });

    try {
      await apiDeleteWatch(targetId);
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to delete watch.');
      await loadData();
    } finally {
      setDeleting(false);
    }
  };

  // Quick Stock Adjustment Handler (+ / - buttons)
  const [updatingStockId, setUpdatingStockId] = useState(null);

  const handleStockChange = async (watch, delta) => {
    const currentStock = Number(watch.stock || 0);
    const newStock = Math.max(0, currentStock + delta);
    if (newStock === currentStock) return;

    setUpdatingStockId(watch.id);

    // Optimistic UI update for instant feedback
    setWatches(prevWatches =>
      prevWatches.map(w => (w.id === watch.id ? { ...w, stock: newStock } : w))
    );

    // Recalculate stats optimistically
    setStats(prev => {
      const stockDelta = newStock - currentStock;
      const isNowSoldOut = newStock === 0 && currentStock > 0;
      const wasSoldOut = currentStock === 0 && newStock > 0;
      return {
        ...prev,
        availableStock: Math.max(0, prev.availableStock + stockDelta),
        soldOutCount: Math.max(0, prev.soldOutCount + (isNowSoldOut ? 1 : 0) - (wasSoldOut ? 1 : 0)),
        totalValue: Math.max(0, prev.totalValue + (Number(watch.price || 0) * stockDelta))
      };
    });

    try {
      await updateWatch(watch.id, { stock: newStock });
    } catch (err) {
      console.error('Failed to update stock:', err);
      await loadData();
      alert('Failed to update stock: ' + (err.message || 'Server error'));
    } finally {
      setUpdatingStockId(null);
    }
  };

  const filteredWatches = watches
    .filter(w =>
      w.name.toLowerCase().includes(search.toLowerCase()) ||
      w.brand.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => Number(b.id || 0) - Number(a.id || 0));

  if (loading) {
    return (
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '60px 24px', textAlign: 'center' }}>
        <div className="spin" style={{ width: '40px', height: '40px', border: '3px solid var(--border-subtle)', borderTopColor: 'var(--maroon-primary)', borderRadius: '50%', margin: '0 auto 16px' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '0.95rem', fontWeight: 600 }}>Loading WatchLab Catalog & Analytics...</div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '40px 24px' }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '20px',
        marginBottom: '32px'
      }}>
        <div>
          <h1 style={{
            fontSize: '2rem',
            fontWeight: 800,
            color: 'var(--text-primary)',
            letterSpacing: '-0.02em',
            margin: 0
          }}>
            Watch Lab Cebu Admin
          </h1>
          <p style={{
            fontSize: '0.9rem',
            color: 'var(--text-muted)',
            marginTop: '4px'
          }}>
            Manage inventory listings, update stock levels, and feature client transactions.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleRefreshData}
            disabled={refreshing}
            className="btn btn-secondary"
            style={{
              padding: '12px 20px',
              fontSize: '0.92rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              border: '1px solid var(--border-subtle)',
              background: '#FFFFFF'
            }}
            title="Refresh latest inventory & transactions"
          >
            <RefreshCw size={18} className={refreshing ? 'spin' : ''} color="var(--maroon-primary)" />
            {refreshing ? 'Refreshing...' : 'Refresh Catalog'}
          </button>

          {/* Add Dropdown Menu */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setShowAddDropdown(!showAddDropdown)}
              className="btn btn-maroon"
              style={{
                padding: '12px 24px',
                fontSize: '0.95rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                borderRadius: '30px'
              }}
            >
              <Plus size={18} /> Add <ChevronDown size={16} style={{ transition: 'transform 0.2s', transform: showAddDropdown ? 'rotate(180deg)' : 'rotate(0deg)' }} />
            </button>

            {showAddDropdown && (
              <>
                <div
                  onClick={() => setShowAddDropdown(false)}
                  style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}
                />
                <div style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  background: '#FFFFFF',
                  borderRadius: '16px',
                  boxShadow: '0 12px 35px rgba(0,0,0,0.15)',
                  border: '1px solid var(--border-subtle)',
                  padding: '8px',
                  minWidth: '240px',
                  zIndex: 1000,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  animation: 'fadeIn 0.2s ease'
                }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddDropdown(false);
                      handleOpenAddWatch();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '12px 16px',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      background: 'transparent',
                      border: 'none',
                      width: '100%',
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderRadius: '10px',
                      transition: 'background 0.2s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#F3F4F6'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Package size={16} color="var(--maroon-primary)" /> Add New Watch
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowAddDropdown(false);
                      handleOpenAddTx();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '12px 16px',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      background: 'transparent',
                      border: 'none',
                      width: '100%',
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderRadius: '10px',
                      transition: 'background 0.2s'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#F3F4F6'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Sparkles size={16} color="var(--maroon-primary)" /> Add Featured Transaction
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Logout Button */}
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="btn btn-secondary"
            style={{
              padding: '12px 20px',
              fontSize: '0.92rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              borderRadius: '30px',
              border: '1px solid #FECACA',
              background: '#FEF2F2',
              color: '#DC2626',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#DC2626';
              e.currentTarget.style.color = '#FFFFFF';
              e.currentTarget.style.borderColor = '#DC2626';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#FEF2F2';
              e.currentTarget.style.color = '#DC2626';
              e.currentTarget.style.borderColor = '#FECACA';
            }}
            title="Log out of Admin Dashboard"
          >
            <LogOut size={17} />
            <span>Logout</span>
          </button>
        </div>
      </div>



      {/* Stats Section */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px',
        marginBottom: '32px'
      }}>
        <div className="glass-card" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'var(--maroon-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF'
          }}>
            <DollarSign size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total Portfolio Value</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>{formatPrice(stats.totalValue)}</div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'rgba(16, 185, 129, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#10B981'
          }}>
            <Package size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Available Watches</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>{stats.availableStock} Units</div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#F87171'
          }}>
            <ShoppingBag size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Sold Out Listings</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>{stats.soldOutCount} Watches</div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '28px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '16px', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('inventory')}
          className="btn"
          style={{
            padding: '12px 24px',
            fontSize: '0.95rem',
            borderRadius: '25px',
            background: activeTab === 'inventory' ? 'var(--maroon-gradient)' : '#FFFFFF',
            color: activeTab === 'inventory' ? '#FFFFFF' : 'var(--text-primary)',
            border: activeTab === 'inventory' ? 'none' : '1px solid #D1D5DB',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <Package size={18} /> Watch Collection Inventory ({watches.length})
        </button>

        <button
          onClick={() => setActiveTab('transactions')}
          className="btn"
          style={{
            padding: '12px 24px',
            fontSize: '0.95rem',
            borderRadius: '25px',
            background: activeTab === 'transactions' ? 'var(--maroon-gradient)' : '#FFFFFF',
            color: activeTab === 'transactions' ? '#FFFFFF' : 'var(--text-primary)',
            border: activeTab === 'transactions' ? 'none' : '1px solid #D1D5DB',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <Sparkles size={18} /> Featured Transactions ({transactions.length})
        </button>
      </div>

      {/* TAB 1: WATCH INVENTORY */}
      {activeTab === 'inventory' && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '20px'
          }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Watch Collection Inventory ({filteredWatches.length})
            </h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleExportExcel}
                className="btn btn-secondary"
                style={{ padding: '8px 16px', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                title="Export all watch inventory to Excel (.xlsx) file"
              >
                <Download size={15} color="var(--maroon-primary)" /> Export Excel
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setImportSuccess(null);
                  setShowImportModal(true);
                }}
                className="btn btn-secondary"
                style={{ padding: '8px 16px', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                title="Import watch catalog from Excel/CSV file"
              >
                <FileSpreadsheet size={15} color="var(--maroon-primary)" /> Import Excel
              </button>

              <div style={{ position: 'relative', minWidth: '220px' }}>
                <Search size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  placeholder="Search inventory..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="form-input"
                  style={{ paddingLeft: '38px', padding: '8px 12px 8px 38px', fontSize: '0.88rem' }}
                />
              </div>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
              Loading inventory data...
            </div>
          ) : filteredWatches.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
              No watch listings match search.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-glass)', color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '12px' }}>Watch</th>
                    <th style={{ padding: '12px' }}>Brand</th>
                    <th style={{ padding: '12px' }}>Gender</th>
                    <th style={{ padding: '12px' }}>Price</th>
                    <th style={{ padding: '12px' }}>Stock</th>
                    <th style={{ padding: '12px' }}>Condition</th>
                    <th style={{ padding: '12px' }}>Hero Feature</th>
                    <th style={{ padding: '12px', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWatches.map((w) => (
                    <tr key={w.id} style={{ borderBottom: '1px solid var(--border-glass)', transition: 'background 0.2s' }}>
                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <ProtectedImage
                            src={getImageUrl(w.image_url)}
                            alt={w.name}
                            style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '8px', background: '#000' }}
                          />
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{w.name}</div>
                            <Link to={`/watch/${w.id}`} target="_blank" style={{ fontSize: '0.75rem', color: 'var(--gold-primary)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                              View Listing <ExternalLink size={10} />
                            </Link>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '12px', fontWeight: 600, color: 'var(--gold-light)' }}>
                        {w.brand}
                      </td>

                      <td style={{ padding: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {w.gender || 'Unisex'}
                      </td>

                      <td style={{ padding: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {formatPrice(w.price)}
                      </td>

                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleStockChange(w, -1)}
                            disabled={w.stock <= 0 || updatingStockId === w.id}
                            title={w.stock > 0 ? "Mark 1 Sold (-1 Stock)" : "Out of Stock"}
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '6px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: w.stock > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                              color: w.stock > 0 ? '#EF4444' : 'var(--text-muted)',
                              border: '1px solid ' + (w.stock > 0 ? 'rgba(239, 68, 68, 0.3)' : 'rgba(255, 255, 255, 0.1)'),
                              cursor: w.stock > 0 ? 'pointer' : 'not-allowed',
                              opacity: w.stock > 0 ? 1 : 0.4,
                              transition: 'all 0.2s ease'
                            }}
                          >
                            <Minus size={13} />
                          </button>

                          <div style={{ minWidth: '76px', textAlign: 'center' }}>
                            {w.stock > 0 ? (
                              <span className="badge badge-available" style={{ display: 'inline-block', minWidth: '70px' }}>
                                {w.stock} {w.stock === 1 ? 'Unit' : 'Units'}
                              </span>
                            ) : (
                              <span className="badge badge-sold-out" style={{ display: 'inline-block', minWidth: '70px' }}>
                                Sold Out
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleStockChange(w, 1)}
                            disabled={updatingStockId === w.id}
                            title="Add Stock (+1)"
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '6px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'rgba(16, 185, 129, 0.15)',
                              color: '#10B981',
                              border: '1px solid rgba(16, 185, 129, 0.3)',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease'
                            }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </td>

                      <td style={{ padding: '12px' }}>
                        {w.condition === 'Brand New' ? (
                          <span className="badge badge-brand-new">Brand New</span>
                        ) : (
                          <span className="badge badge-pre-owned">Pre-Owned</span>
                        )}
                      </td>

                      <td style={{ padding: '12px' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleFeaturedWatch(w)}
                          className={`btn ${w.is_featured ? 'btn-primary' : 'btn-secondary'}`}
                          style={{
                            padding: '5px 12px',
                            fontSize: '0.78rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            borderRadius: '16px',
                            background: w.is_featured ? 'linear-gradient(135deg, #800020 0%, #4A0012 100%)' : '#F3F4F6',
                            color: w.is_featured ? '#FFFFFF' : 'var(--text-secondary)',
                            border: w.is_featured ? 'none' : '1px solid var(--border-glass)',
                            fontWeight: w.is_featured ? 700 : 600,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                          title={w.is_featured ? "Click to remove from Hero Slideshow" : "Click to include in Hero Slideshow"}
                        >
                          <Star size={13} fill={w.is_featured ? "#FFFFFF" : "none"} stroke={w.is_featured ? "#FFFFFF" : "currentColor"} />
                          {w.is_featured ? 'Hero Featured' : 'Set as Hero'}
                        </button>
                      </td>

                      <td style={{ padding: '12px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEditWatch(w)}
                            className="btn btn-secondary"
                            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                          >
                            <Edit size={14} /> Edit
                          </button>

                          <button
                            onClick={() => handleDeleteClick(w)}
                            className="btn"
                            style={{
                              padding: '6px 12px',
                              fontSize: '0.8rem',
                              background: 'rgba(239, 68, 68, 0.15)',
                              color: '#F87171',
                              border: '1px solid rgba(239, 68, 68, 0.3)'
                            }}
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FEATURED TRANSACTIONS */}
      {activeTab === 'transactions' && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '24px'
          }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Featured Client Transactions & Handover Showcase ({transactions.length})
              </h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Manage proof of transaction photos, client notes, and feature status on Home Page.
              </p>
            </div>
          </div>

          {transactions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
              No featured transactions added yet. Click "+ Add" at the top right to post your first handover story!
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '20px'
            }}>
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  style={{
                    border: '1px solid var(--border-glass)',
                    borderRadius: '16px',
                    overflow: 'hidden',
                    background: '#FFFFFF',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between'
                  }}
                >
                  <div style={{ position: 'relative', width: '100%', height: '220px', background: '#000' }}>
                    <ProtectedImage
                      src={getImageUrl(tx.image_url || tx.image)}
                      alt={tx.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <div style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      background: 'rgba(0,0,0,0.75)',
                      color: '#FFF',
                      padding: '4px 10px',
                      borderRadius: '10px',
                      fontSize: '0.75rem',
                      fontWeight: 700
                    }}>
                      {tx.badge || tx.category}
                    </div>

                    {/* Feature badge overlay */}
                    <button
                      onClick={() => handleToggleFeaturedTx(tx)}
                      style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        background: (tx.is_featured ?? true) ? 'rgba(220, 38, 38, 0.9)' : 'rgba(0,0,0,0.6)',
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '4px 10px',
                        borderRadius: '10px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Star size={12} fill={(tx.is_featured ?? true) ? '#FFFFFF' : 'none'} />
                      {(tx.is_featured ?? true) ? 'Featured on Home' : 'Not Featured'}
                    </button>
                  </div>

                  <div style={{ padding: '16px' }}>
                    <div style={{ fontSize: '0.78rem', color: 'var(--maroon-primary)', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={12} /> {tx.location} • {tx.category}
                    </div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                      {tx.title}
                    </h3>
                    <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--maroon-primary)', marginBottom: '8px' }}>
                      {tx.subtitle}
                    </div>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.4', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {tx.note}
                    </p>
                  </div>

                  <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border-glass)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', background: '#F9FAFB' }}>
                    <button
                      onClick={() => handleToggleFeaturedTx(tx)}
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    >
                      {(tx.is_featured ?? true) ? 'Unfeature' : 'Feature'}
                    </button>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        onClick={() => handleOpenEditTx(tx)}
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      >
                        <Edit size={14} /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteTxClick(tx)}
                        className="btn"
                        style={{
                          padding: '6px 12px',
                          fontSize: '0.8rem',
                          background: 'rgba(239, 68, 68, 0.15)',
                          color: '#F87171',
                          border: '1px solid rgba(239, 68, 68, 0.3)'
                        }}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Watch Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deleteId}
        title="Delete Watch Listing?"
        message={`Are you sure you want to permanently delete "${deleteName}"? This action cannot be undone.`}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteId(null)}
        loading={deleting}
      />

      {/* Transaction Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={!!deleteTxId}
        title="Delete Featured Transaction?"
        message={`Are you sure you want to remove "${deleteTxTitle}" from featured transactions? It will also be deleted from Google Sheets.`}
        onConfirm={handleConfirmDeleteTx}
        onCancel={() => setDeleteTxId(null)}
        loading={deletingTx}
      />

      {/* Logout Confirmation Modal */}
      <ConfirmModal
        isOpen={showLogoutConfirm}
        title="Log Out of Admin Portal?"
        message="Are you sure you want to log out of WatchLab Admin? You will need to log in again with your credentials."
        confirmText="Log Out"
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />

      {/* Watch Add / Edit Modal Overlay */}
      {showWatchModal && (
        <div
          onClick={() => setShowWatchModal(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(10px)',
            zIndex: 2000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            animation: 'fadeIn 0.25s ease'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card"
            style={{
              maxWidth: '720px',
              width: '100%',
              borderRadius: '24px',
              overflow: 'hidden',
              padding: '32px',
              background: '#FFFFFF',
              maxHeight: '90vh',
              overflowY: 'auto',
              animation: 'scaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {editingWatch ? 'Edit Watch Listing' : 'Add New Watch Listing'}
              </h2>
              <button
                type="button"
                onClick={() => setShowWatchModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>

            {watchError && (
              <div style={{
                padding: '12px 16px',
                borderRadius: '12px',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#F87171',
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                marginBottom: '20px'
              }}>
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{watchError}</span>
              </div>
            )}

            <form onSubmit={handleSaveWatch}>
              <div className="form-group">
                <label className="form-label">Watch Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rolex Submariner Date 41mm"
                  value={watchName}
                  onChange={handleWatchNameChange}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Brand *</label>
                  <select
                    value={watchBrand}
                    onChange={(e) => setWatchBrand(e.target.value)}
                    className="form-select"
                  >
                    {brandOptions.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  {watchBrand === 'Other' && (
                    <input
                      type="text"
                      required
                      placeholder="Enter brand name..."
                      value={watchCustomBrand}
                      onChange={(e) => setWatchCustomBrand(e.target.value)}
                      className="form-input"
                      style={{ marginTop: '8px' }}
                    />
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Gender *</label>
                  <select
                    value={watchGender}
                    onChange={(e) => setWatchGender(e.target.value)}
                    className="form-select"
                  >
                    <option value="Unisex">Unisex</option>
                    <option value="Men">Men</option>
                    <option value="Women">Women</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Watch Condition *</label>
                  <select
                    value={watchCondition}
                    onChange={(e) => setWatchCondition(e.target.value)}
                    className="form-select"
                  >
                    <option value="Brand New">Brand New</option>
                    <option value="Pre-Owned">Pre-Owned</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Price (₱ PHP) *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    placeholder="e.g. 450000"
                    value={watchPrice}
                    onChange={(e) => setWatchPrice(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Stock Quantity *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    placeholder="e.g. 1"
                    value={watchStock}
                    onChange={(e) => setWatchStock(e.target.value)}
                    className="form-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Watch Description & Details *</label>
                <textarea
                  required
                  rows={4}
                  placeholder="Enter detailed description including bezel specs, dial pattern, box/papers availability, warranty details..."
                  value={watchDescription}
                  onChange={(e) => setWatchDescription(e.target.value)}
                  className="form-textarea"
                />
              </div>

              <div style={{ border: '1px dashed var(--border-subtle)', borderRadius: '12px', padding: '18px', background: '#F9FAFB', marginBottom: '24px' }}>
                <label className="form-label" style={{ marginBottom: '8px', display: 'block' }}>
                  Watch Image (Upload file or paste URL) *
                </label>

                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="btn btn-secondary" style={{ cursor: 'pointer', padding: '10px 16px', fontSize: '0.85rem' }}>
                    <Upload size={16} /> Upload Image File
                    <input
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
                    type="url"
                    placeholder="Or paste direct Image URL..."
                    value={watchImageUrlInput}
                    onChange={(e) => {
                      setWatchImageUrlInput(e.target.value);
                      if (e.target.value) {
                        setWatchImageFile(null);
                        setWatchImagePreview(getImageUrl(e.target.value));
                      }
                    }}
                    className="form-input"
                    style={{ flex: 1, minWidth: '200px', padding: '8px 12px' }}
                  />
                </div>

                {watchImagePreview && (
                  <div style={{ marginTop: '14px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--maroon-primary)', fontWeight: 700, marginBottom: '6px' }}>Image Preview:</div>
                    <img src={watchImagePreview} alt="Preview" style={{ maxHeight: '150px', borderRadius: '8px', border: '1px solid #DDD', objectFit: 'cover' }} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button type="button" onClick={() => setShowWatchModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={savingWatch} className="btn btn-maroon" style={{ padding: '10px 24px' }}>
                  {savingWatch ? 'Saving...' : editingWatch ? 'Update Watch Listing' : 'Save Watch Listing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transaction Add / Edit Modal Overlay */}
      {showTxModal && (
        <div
          onClick={() => setShowTxModal(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(10px)',
            zIndex: 2000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            animation: 'fadeIn 0.25s ease'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card"
            style={{
              maxWidth: '600px',
              width: '100%',
              borderRadius: '24px',
              overflow: 'hidden',
              padding: '32px',
              background: '#FFFFFF',
              maxHeight: '90vh',
              overflowY: 'auto',
              animation: 'scaleIn 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {editingTx ? 'Edit Featured Transaction' : 'Add New Featured Transaction'}
              </h2>
              <button
                type="button"
                onClick={() => setShowTxModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveTransaction}>
              <div className="form-group">
                <label className="form-label">Transaction Title (e.g. Meetup in Bohol, Ref. SRPD61) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Meetup in Bohol"
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Client Note / Subtitle (e.g. 6 units Sold! Thank you Maam Mafel.) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 6 units Sold! Thank you Maam Mafel."
                  value={txSubtitle}
                  onChange={(e) => setTxSubtitle(e.target.value)}
                  className="form-input"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Location (e.g. Bohol, Cebu City)</label>
                  <input
                    type="text"
                    placeholder="e.g. Bohol, Philippines"
                    value={txLocation}
                    onChange={(e) => setTxLocation(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Category Filter</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="form-select"
                  >
                    <option value="Meetups">Meetups</option>
                    <option value="Deliveries">Deliveries</option>
                    <option value="Shipping">Shipping</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Badge Label (e.g. Bohol Handover, Maxim Express, Brand New)</label>
                <input
                  type="text"
                  placeholder="e.g. In-Person Meetup"
                  value={txBadge}
                  onChange={(e) => setTxBadge(e.target.value)}
                  className="form-input"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Full Transaction Notes / Story</label>
                <textarea
                  rows={3}
                  placeholder="Enter details about watch models, client interaction, box/papers included..."
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  className="form-textarea"
                />
              </div>

              <div style={{ border: '1px dashed var(--border-subtle)', borderRadius: '12px', padding: '16px', background: '#F9FAFB', marginBottom: '24px' }}>
                <label className="form-label" style={{ marginBottom: '8px', display: 'block' }}>
                  Handover Photo (Upload file or paste URL) *
                </label>

                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="btn btn-secondary" style={{ cursor: 'pointer', padding: '10px 16px', fontSize: '0.85rem' }}>
                    <Upload size={16} /> Upload Image File
                    <input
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
                    type="url"
                    placeholder="Or paste Image URL..."
                    value={txImageUrl}
                    onChange={(e) => {
                      setTxImageUrl(e.target.value);
                      if (e.target.value) {
                        setTxImageFile(null);
                        setTxImagePreview(getImageUrl(e.target.value));
                      }
                    }}
                    className="form-input"
                    style={{ flex: 1, minWidth: '200px', padding: '8px 12px' }}
                  />
                </div>

                {txImagePreview && (
                  <div style={{ marginTop: '12px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--maroon-primary)', fontWeight: 700, marginBottom: '6px' }}>Image Preview:</div>
                    <img src={txImagePreview} alt="Preview" style={{ maxHeight: '140px', borderRadius: '8px', border: '1px solid #DDD' }} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                <button type="button" onClick={() => setShowTxModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={savingTx} className="btn btn-maroon" style={{ padding: '10px 24px' }}>
                  {savingTx ? 'Saving...' : editingTx ? 'Update Transaction' : 'Save Featured Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* EXCEL IMPORT MODAL */}
      {showImportModal && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(4px)',
          zIndex: 10000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}>
          <div className="glass-card" style={{ maxWidth: '650px', width: '100%', padding: '32px', background: '#FFFFFF', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileSpreadsheet size={24} color="var(--maroon-primary)" />
                <h3 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  Import Watches from Excel
                </h3>
              </div>
              <button onClick={() => setShowImportModal(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <X size={20} />
              </button>
            </div>

            {/* Error & Success Alerts */}
            {importError && (
              <div style={{ padding: '12px 16px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.15)', color: '#EF4444', fontSize: '0.88rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle size={18} /> {importError}
              </div>
            )}
            {importSuccess && (
              <div style={{ padding: '12px 16px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: '#10B981', fontSize: '0.88rem', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={18} /> {importSuccess}
              </div>
            )}

            {/* Format Instructions Table */}
            <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: '12px', padding: '16px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Excel Table Format Guide (Multiple Watches as Rows):
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Row 1 is Column Headers. Add 1 or more watch listings by adding more rows underneath!
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="btn btn-secondary"
                  style={{ padding: '6px 14px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} color="var(--maroon-primary)" /> Download Template
                </button>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid #CBD5E1', borderRadius: '8px' }}>
                <table style={{ width: '100%', fontSize: '0.75rem', borderCollapse: 'collapse', textAlign: 'left', background: '#FFFFFF' }}>
                  <thead>
                    <tr style={{ background: '#EEF2F6', color: 'var(--text-primary)', borderBottom: '2px solid #CBD5E1' }}>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1' }}>Row #</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Name *</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Brand *</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Price *</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Stock *</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Condition *</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1' }}>Gender</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Description *</th>
                      <th style={{ padding: '8px', borderRight: '1px solid #CBD5E1', color: '#EF4444' }}>Image Link *</th>
                      <th style={{ padding: '8px' }}>Featured</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                      <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #E2E8F0', color: 'var(--maroon-primary)' }}>Row 2 (Watch 1)</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Rolex Submariner Date 41mm</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Rolex</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>650000</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>2</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Brand New</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Men</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Oystersteel case...</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0', color: '#2563EB' }}>https://images.unsplash.com/...</td>
                      <td style={{ padding: '8px' }}>Yes</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid #E2E8F0' }}>
                      <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #E2E8F0', color: 'var(--maroon-primary)' }}>Row 3 (Watch 2)</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Omega Speedmaster Moonwatch</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Omega</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>380000</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>1</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Pre-Owned</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Unisex</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Co-Axial Master Chronometer...</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0', color: '#2563EB' }}>https://images.unsplash.com/...</td>
                      <td style={{ padding: '8px' }}>No</td>
                    </tr>
                    <tr style={{ background: '#F8FAFC' }}>
                      <td style={{ padding: '8px', fontWeight: 700, borderRight: '1px solid #E2E8F0', color: 'var(--maroon-primary)' }}>Row 4 (Watch 3)</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Seiko Presage Cocktail Time</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Seiko</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>45000</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>5</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Brand New</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Men</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0' }}>Automatic dial with leather strap...</td>
                      <td style={{ padding: '8px', borderRight: '1px solid #E2E8F0', color: '#2563EB' }}>https://images.unsplash.com/...</td>
                      <td style={{ padding: '8px' }}>No</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Upload Box */}
            <div style={{
              border: '2px dashed var(--border-subtle)',
              borderRadius: '12px',
              padding: '24px',
              textAlign: 'center',
              background: '#FFFFFF',
              marginBottom: '20px'
            }}>
              <FileSpreadsheet size={36} color="var(--maroon-primary)" style={{ marginBottom: '8px' }} />
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Select Excel File to Upload
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                Supports .xlsx, .xls, and .csv spreadsheet files
              </p>

              <label className="btn btn-maroon" style={{ cursor: 'pointer', padding: '10px 24px', fontSize: '0.88rem' }}>
                <Upload size={16} /> {importing ? 'Processing File...' : 'Choose Excel File'}
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleImportFile}
                  disabled={importing}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="btn btn-secondary"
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
