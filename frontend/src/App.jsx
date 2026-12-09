import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import SidebarFilters from './components/SidebarFilters';
import ProductGrid from './components/ProductGrid';
import { fetchServerStatus, fetchFilterOptions, fetchProducts } from './api/stockApi';
import RangeLayoutView from './components/RangeLayoutView';
import TrayCompareView from './components/TrayCompareView';
import ImageZoomModal from './components/ImageZoomModal';

const INITIAL_FILTERS = {
  search: '',
  image_source: 'all',
  bag_no: [],
  so_no: [],
  customer: [],
  design_no: [],
  description: [],
  dia_qlty: [],
  metal_kt: [],
  location: [],
  sublocation: [],
  shelf: [],
  self_location: [],
  rfid: [],
  set_code: [],
  min_gross_wt: '',
  max_gross_wt: '',
  min_net_wt: '',
  max_net_wt: '',
  min_dia_wt: '',
  max_dia_wt: '',
  min_center_wt: '',
  max_center_wt: ''
};

export default function App() {
  const [syncStatus, setSyncStatus] = useState(null);
  const [filterOptions, setFilterOptions] = useState(null);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('designs'); // 'designs' | 'range_layout'
  const [compareTrays, setCompareTrays] = useState([]);
  const [zoomedItem, setZoomedItem] = useState(null);
  const [shortlistedItems, setShortlistedItems] = useState([]);

  // Pagination State
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Active Filters State
  const [draftFilters, setDraftFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const hasUnappliedChanges = JSON.stringify(draftFilters) !== JSON.stringify(appliedFilters);

  // 1. Initial Load: Check server health and get filter options
  useEffect(() => {
    async function init() {
      try {
        const status = await fetchServerStatus();
        setSyncStatus(status);
        const opts = await fetchFilterOptions();
        setFilterOptions(opts);
      } catch (err) {
        console.error("Initialization error:", err);
      }
    }
    init();
  }, []);

  // 2. Load Products with Debounce for search and range inputs
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchProducts(appliedFilters, page, pageSize);
      setProducts(data.items || []);
      setTotalItems(data.total_items || 0);
      setTotalPages(data.total_pages || 1);

      if (data.available_options) {
        setFilterOptions(prev => ({
          ...prev,
          dropdowns: data.available_options
        }));
      }
    } catch (err) {
      console.error("Failed to load products:", err);
    } finally {
      setIsLoading(false);
    }
  }, [appliedFilters, page, pageSize]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handlers
  const handleFilterChange = (key, value) => {
    setDraftFilters((prev) => ({ ...prev, [key]: value }));
  };

  const handleApplyFilters = () => {
    setAppliedFilters(draftFilters);
    setPage(1);
  };

  const handleResetFilters = () => {
    setDraftFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const handleSelectTrayFromLayout = (shelfNo, slotKey, trayLocation = null) => {
    const updated = {
      ...draftFilters,
      shelf: [String(shelfNo)],
      self_location: [slotKey],
      location: trayLocation ? [trayLocation] : []
    };
    setDraftFilters(updated);
    setAppliedFilters(updated);
    setPage(1);
    setActiveTab('designs');
  };
  const handleToggleCompareTray = (trayObj) => {
    setCompareTrays((prev) => {
      const exists = prev.some(
        (t) =>
          t.location === trayObj.location &&
          String(t.shelfNo || '') === String(trayObj.shelfNo || '') &&
          (t.slot || '') === (trayObj.slot || '')
      );
      if (exists) {
        return prev.filter(
          (t) =>
            !(
              t.location === trayObj.location &&
              String(t.shelfNo || '') === String(trayObj.shelfNo || '') &&
              (t.slot || '') === (trayObj.slot || '')
            )
        );
      }
      return [...prev, trayObj];
    });
  };

  const handleAddCompareTray = (trayObj) => {
    setCompareTrays((prev) => {
      if (prev.some((t) => t.location === trayObj.location)) return prev;
      return [...prev, trayObj];
    });
  };

  const handleAddMultipleCompareTrays = (trayObjs) => {
    setCompareTrays((prev) => {
      const existingKeys = new Set(
        prev.map((t) => `${t.shelfNo || ''}-${t.slot || ''}-${t.location}`)
      );
      const uniqueNew = trayObjs.filter(
        (t) => !existingKeys.has(`${t.shelfNo || ''}-${t.slot || ''}-${t.location}`)
      );
      return [...prev, ...uniqueNew];
    });
  };


  const handleClearCompareTrays = () => setCompareTrays([]);

  const handleToggleShortlistItem = (item) => {
    const rfid = item['RFID CODE'];
    if (!rfid) return;
    setShortlistedItems((prev) => {
      const exists = prev.some((x) => x['RFID CODE'] === rfid);
      if (exists) {
        return prev.filter((x) => x['RFID CODE'] !== rfid);
      }
      return [...prev, item];
    });
  };

  const handleToggleShortlistTray = (trayItems) => {
    if (!trayItems || trayItems.length === 0) return;
    setShortlistedItems((prev) => {
      const prevRfids = new Set(prev.map((x) => x['RFID CODE']));
      const allAlreadyShortlisted = trayItems.every((item) =>
        prevRfids.has(item['RFID CODE'])
      );

      if (allAlreadyShortlisted) {
        const trayRfids = new Set(trayItems.map((x) => x['RFID CODE']));
        return prev.filter((x) => !trayRfids.has(x['RFID CODE']));
      }

      const newItems = trayItems.filter((item) => !prevRfids.has(item['RFID CODE']));
      return [...prev, ...newItems];
    });
  };

  const handleClearShortlist = () => setShortlistedItems([]);


  const handleForceRefresh = async () => {
    try {
      await fetch('/api/refresh', { method: 'POST' });
      const status = await fetchServerStatus();
      setSyncStatus(status);
      const opts = await fetchFilterOptions();
      setFilterOptions(opts);
      loadData();
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header
        search={draftFilters.search}
        onSearchChange={(val) => handleFilterChange('search', val)}
        onSearchSubmit={handleApplyFilters}
        totalItems={totalItems}
        compareCount={compareTrays.length}
        syncStatus={syncStatus}
        onRefresh={handleForceRefresh}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <div className="flex flex-1 p-5 gap-5 overflow-hidden bg-slate-100/70">
        {activeTab === 'designs' ? (
          <>
            <SidebarFilters
              filterOptions={filterOptions}
              activeFilters={draftFilters}
              onFilterChange={handleFilterChange}
              onApply={handleApplyFilters}
              onReset={handleResetFilters}
              hasChanges={hasUnappliedChanges}
            />

            <ProductGrid
              products={products}
              totalItems={totalItems}
              currentPage={page}
              totalPages={totalPages}
              pageSize={pageSize}
              isLoading={isLoading}
              onPageChange={setPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setPage(1);
              }}
              onZoom={setZoomedItem}
            />
          </>
        ) : activeTab === 'range_layout' ? (
          <RangeLayoutView
            onSelectTray={handleSelectTrayFromLayout}
            compareTrays={compareTrays}
            onToggleCompareTray={handleToggleCompareTray}
          />
        ) : (
          <TrayCompareView
            compareTrays={compareTrays}
            onAddTray={handleAddCompareTray}
            onAddMultipleTrays={handleAddMultipleCompareTrays}
            onRemoveTray={handleToggleCompareTray}
            onClearTrays={handleClearCompareTrays}
            onZoomItem={setZoomedItem}
            shortlistedItems={shortlistedItems}
            onToggleShortlistItem={handleToggleShortlistItem}
            onToggleShortlistTray={handleToggleShortlistTray}
            onClearShortlist={handleClearShortlist}
          />
        )}
      </div>

      <ImageZoomModal item={zoomedItem} onClose={() => setZoomedItem(null)} />
    </div>
  );
}