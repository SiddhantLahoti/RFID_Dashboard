import React, { useState, useEffect, useRef, useMemo } from 'react';
import { fetchProducts, fetchRangeLayout, exportShortlistExcel } from '../api/stockApi';
import {
  Plus, X, Trash2, Search, Gem, Grid3X3,
  LayoutGrid, ChevronDown, Check, Star, Download
} from 'lucide-react';

const EMPTY_QUERY_FILTERS = {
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
  max_center_wt: '',
};

function PhotoOnlyTile({ item, onZoom, isShortlisted, onToggleShortlist }) {
  const [imgError, setImgError] = useState(false);
  const designNo = item['DesignNo'] || '-';
  const imageSource = item['image_source'] || 'none';
  const imageUrl = `/api/image/${encodeURIComponent(designNo)}`;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onZoom(item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onZoom(item);
      }}
      title={`${designNo} • RFID: ${item['RFID CODE'] || '-'}`}
      className={`relative bg-white rounded-md overflow-hidden flex flex-col transition-all cursor-zoom-in group border ${
        isShortlisted
          ? 'border-amber-400 ring-1 ring-amber-300 shadow-xs'
          : 'border-slate-200/80 hover:border-blue-400 hover:shadow-xs'
      }`}
    >
      {/* Top-Right Shortlist Star Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleShortlist?.(item);
        }}
        title={isShortlisted ? 'Remove from shortlist' : 'Shortlist design'}
        className={`absolute top-1 right-1 z-10 p-1 rounded-full transition-all ${
          isShortlisted
            ? 'bg-amber-50 text-amber-500 shadow-2xs'
            : 'bg-white/85 text-slate-300 hover:text-amber-500 hover:bg-white opacity-80 group-hover:opacity-100'
        }`}
      >
        <Star size={13} className={isShortlisted ? 'fill-amber-400 text-amber-500' : ''} />
      </button>

      <div className="aspect-square w-full p-1.5 flex items-center justify-center overflow-hidden bg-white">
        {imageSource !== 'none' && !imgError ? (
          <img
            src={imageUrl}
            alt={designNo}
            onError={() => setImgError(true)}
            loading="lazy"
            className="max-h-full max-w-full object-contain mix-blend-multiply group-hover:scale-105 transition-transform duration-150"
          />
        ) : (
          <Gem size={20} className="text-slate-300" />
        )}
      </div>

      <div
        className={`w-full px-1 py-0.5 border-t text-[9px] font-mono font-semibold truncate text-center ${
          isShortlisted
            ? 'bg-amber-50/80 border-amber-200 text-amber-900'
            : 'bg-slate-50 border-slate-100 text-slate-700'
        }`}
      >
        {designNo}
      </div>
    </div>
  );
}

const MARKET_ORDER = [
  'Basic', 'ROW', 'AUP', 'AUR', 'USM', 'EU FR',
  'Color', 'R & D', 'Collection', 'MD - US', 'New PD'
];

export default function TrayCompareView({
  compareTrays,
  onAddTray,
  onAddMultipleTrays,
  onRemoveTray,
  onClearTrays,
  onZoomItem,
  shortlistedItems = [],
  onToggleShortlistItem,
  onToggleShortlistTray,
  onClearShortlist,
}) {
  const [allTrays, setAllTrays] = useState([]);
  const [trayItemsMap, setTrayItemsMap] = useState({});
  const [loadingMap, setLoadingMap] = useState({});
  const [density, setDensity] = useState('5x5'); // '6x6' | '5x5' | '3x3'
  const [isExporting, setIsExporting] = useState(false);

  // Cascading multi-select filter states
  const [selectedMarkets, setSelectedMarkets] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedTrayLocs, setSelectedTrayLocs] = useState([]);

  // Dropdown UI state
  const [openDropdown, setOpenDropdown] = useState(null); // 'market' | 'category' | 'tray' | null
  const [marketSearch, setMarketSearch] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [traySearch, setTraySearch] = useState('');
  const filterBarRef = useRef(null);

  // Load full list of trays with market & sublocation metadata from Range Layout
  useEffect(() => {
    async function loadTraysList() {
      try {
        const data = await fetchRangeLayout();
        const flat = [];
        for (const shelf of data.shelves || []) {
          for (const slotKey of ['A', 'B', 'C', 'D']) {
            const slotObj = shelf.slots?.[slotKey];
            const market = (slotObj?.market || '').trim();
            for (const t of slotObj?.trays || []) {
              const rawSub = t.sublocation || '';
              const sublocations = rawSub
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);

              flat.push({
                location: t.location,
                shelfNo: shelf.shelf_no,
                slot: slotKey,
                count: t.count,
                market,
                sublocation: rawSub,
                sublocations,
              });
            }
          }
        }
        flat.sort((a, b) => a.location.localeCompare(b.location));
        setAllTrays(flat);
      } catch (err) {
        console.error('Failed to load tray directory:', err);
      }
    }
    loadTraysList();
  }, []);

  // Close open dropdown on outside click
  useEffect(() => {
    function handleOutside(e) {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch photos for any newly pinned tray not yet cached in state
  useEffect(() => {
    compareTrays.forEach((tray) => {
      const key = `${tray.shelfNo || ''}-${tray.slot || ''}-${tray.location}`;
      if (trayItemsMap[key] || loadingMap[key]) return;

      setLoadingMap((prev) => ({ ...prev, [key]: true }));
      const queryFilters = {
        ...EMPTY_QUERY_FILTERS,
        location: [tray.location],
        shelf: tray.shelfNo ? [String(tray.shelfNo)] : [],
        self_location: tray.slot ? [tray.slot] : [],
      };

      fetchProducts(queryFilters, 1, 500)
        .then((res) => {
          setTrayItemsMap((prev) => ({ ...prev, [key]: res.items || [] }));
        })
        .catch((err) => {
          console.error(`Failed to load tray ${tray.location}:`, err);
          setTrayItemsMap((prev) => ({ ...prev, [key]: [] }));
        })
        .finally(() => {
          setLoadingMap((prev) => ({ ...prev, [key]: false }));
        });
    });
  }, [compareTrays, trayItemsMap, loadingMap]);

  // Unpinned trays pool
  const unpinnedTrays = useMemo(() => {
    const pinnedKeys = new Set(
      compareTrays.map((t) => `${t.shelfNo || ''}-${t.slot || ''}-${t.location}`)
    );
    return allTrays.filter(
      (t) => !pinnedKeys.has(`${t.shelfNo || ''}-${t.slot || ''}-${t.location}`)
    );
  }, [allTrays, compareTrays]);

  // 1. Cascading Market Options (filtered by Category & Tray, excluding Market itself)
  const marketOptions = useMemo(() => {
    const pool = unpinnedTrays.filter((t) => {
      const matchCat =
        selectedCategories.length === 0 ||
        t.sublocations.some((s) => selectedCategories.includes(s));
      const matchTray =
        selectedTrayLocs.length === 0 || selectedTrayLocs.includes(t.location);
      return matchCat && matchTray;
    });

    const countMap = {};
    pool.forEach((t) => {
      if (t.market) countMap[t.market] = (countMap[t.market] || 0) + 1;
    });

    // Keep selected markets visible even if count drops to 0
    selectedMarkets.forEach((m) => {
      if (!(m in countMap)) countMap[m] = 0;
    });

    const keys = Object.keys(countMap).sort((a, b) => {
      const ia = MARKET_ORDER.indexOf(a);
      const ib = MARKET_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    return keys
      .filter((m) => m.toLowerCase().includes(marketSearch.toLowerCase()))
      .map((m) => ({ value: m, count: countMap[m] }));
  }, [unpinnedTrays, selectedCategories, selectedTrayLocs, selectedMarkets, marketSearch]);

  // 2. Cascading Category (Sublocation) Options (filtered by Market & Tray, excluding Category itself)
  const categoryOptions = useMemo(() => {
    const pool = unpinnedTrays.filter((t) => {
      const matchMkt =
        selectedMarkets.length === 0 || selectedMarkets.includes(t.market);
      const matchTray =
        selectedTrayLocs.length === 0 || selectedTrayLocs.includes(t.location);
      return matchMkt && matchTray;
    });

    const countMap = {};
    pool.forEach((t) => {
      t.sublocations.forEach((sub) => {
        countMap[sub] = (countMap[sub] || 0) + 1;
      });
    });

    selectedCategories.forEach((c) => {
      if (!(c in countMap)) countMap[c] = 0;
    });

    return Object.keys(countMap)
      .sort((a, b) => a.localeCompare(b))
      .filter((c) => c.toLowerCase().includes(categorySearch.toLowerCase()))
      .map((c) => ({ value: c, count: countMap[c] }));
  }, [unpinnedTrays, selectedMarkets, selectedTrayLocs, selectedCategories, categorySearch]);

  // 3. Cascading Tray Options (filtered by Market & Category, excluding Tray itself)
  const trayOptions = useMemo(() => {
    return unpinnedTrays.filter((t) => {
      const matchMkt =
        selectedMarkets.length === 0 || selectedMarkets.includes(t.market);
      const matchCat =
        selectedCategories.length === 0 ||
        t.sublocations.some((s) => selectedCategories.includes(s));
      const matchSearch =
        t.location.toLowerCase().includes(traySearch.toLowerCase()) ||
        t.sublocation.toLowerCase().includes(traySearch.toLowerCase());
      return matchMkt && matchCat && matchSearch;
    });
  }, [unpinnedTrays, selectedMarkets, selectedCategories, traySearch]);

  // Final matching trays to add when clicking Apply
  const hasAnySelection =
    selectedMarkets.length > 0 ||
    selectedCategories.length > 0 ||
    selectedTrayLocs.length > 0;

  const matchedTraysToAdd = useMemo(() => {
    if (!hasAnySelection) return [];
    return unpinnedTrays.filter((t) => {
      const matchMkt =
        selectedMarkets.length === 0 || selectedMarkets.includes(t.market);
      const matchCat =
        selectedCategories.length === 0 ||
        t.sublocations.some((s) => selectedCategories.includes(s));
      const matchTray =
        selectedTrayLocs.length === 0 || selectedTrayLocs.includes(t.location);
      return matchMkt && matchCat && matchTray;
    });
  }, [unpinnedTrays, hasAnySelection, selectedMarkets, selectedCategories, selectedTrayLocs]);

  const toggleItem = (setter, val) => {
    setter((prev) =>
      prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
    );
  };

  const handleResetSelection = () => {
    setSelectedMarkets([]);
    setSelectedCategories([]);
    setSelectedTrayLocs([]);
    setMarketSearch('');
    setCategorySearch('');
    setTraySearch('');
    setOpenDropdown(null);
  };

  const handleApplySelection = () => {
    if (matchedTraysToAdd.length === 0) return;
    if (onAddMultipleTrays) {
      onAddMultipleTrays(matchedTraysToAdd);
    } else {
      matchedTraysToAdd.forEach((t) => onAddTray(t));
    }
    handleResetSelection();
  };

  const shortlistedRfidSet = useMemo(
    () => new Set(shortlistedItems.map((i) => i['RFID CODE'])),
    [shortlistedItems]
  );

  const handleDownloadShortlist = async () => {
    if (shortlistedItems.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      await exportShortlistExcel(shortlistedItems);
    } catch (err) {
      console.error('Excel export failed:', err);
      alert('Failed to download Excel file. Please check server connection.');
    } finally {
      setIsExporting(false);
    }
  };

  const gridColsClass =
    density === '6x6'
      ? 'grid-cols-6'
      : density === '3x3'
      ? 'grid-cols-3'
      : 'grid-cols-5';

  return (
    <div className="flex-1 overflow-y-auto h-[calc(100vh-93px)] p-4 bg-slate-100/70">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5" ref={filterBarRef}>
          <div className="flex items-center gap-2 mr-1">
            <LayoutGrid size={16} className="text-blue-600" />
            <h2 className="text-sm font-bold text-slate-800">
              Side-by-Side Tray Compare ({compareTrays.length})
            </h2>
          </div>

          {/* 1. Market Multi-Select Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenDropdown((o) => (o === 'market' ? null : 'market'))}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                selectedMarkets.length > 0
                  ? 'bg-blue-50 text-blue-700 border-blue-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>
                Market{selectedMarkets.length > 0 ? ` (${selectedMarkets.length})` : ''}
              </span>
              <ChevronDown size={13} />
            </button>

            {openDropdown === 'market' && (
              <div className="absolute left-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-lg shadow-xl z-40 overflow-hidden">
                <div className="p-2 border-b border-slate-100">
                  <div className="flex items-center px-2 py-1 bg-slate-50 rounded border border-slate-200">
                    <Search size={12} className="text-slate-400 mr-1.5 shrink-0" />
                    <input
                      type="text"
                      placeholder="Search market..."
                      value={marketSearch}
                      onChange={(e) => setMarketSearch(e.target.value)}
                      className="w-full bg-transparent text-xs focus:outline-none"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto py-1">
                  {marketOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">No matching markets</div>
                  ) : (
                    marketOptions.map((opt) => {
                      const checked = selectedMarkets.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleItem(setSelectedMarkets, opt.value)}
                          className="w-full px-3 py-1.5 text-left hover:bg-blue-50 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                checked
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check size={10} />}
                            </span>
                            <span className="font-semibold text-slate-800 truncate">{opt.value}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {opt.count} trays
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Category (Sublocation) Multi-Select Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenDropdown((o) => (o === 'category' ? null : 'category'))}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                selectedCategories.length > 0
                  ? 'bg-purple-50 text-purple-700 border-purple-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>
                Category{selectedCategories.length > 0 ? ` (${selectedCategories.length})` : ''}
              </span>
              <ChevronDown size={13} />
            </button>

            {openDropdown === 'category' && (
              <div className="absolute left-0 mt-1.5 w-68 bg-white border border-slate-200 rounded-lg shadow-xl z-40 overflow-hidden">
                <div className="p-2 border-b border-slate-100">
                  <div className="flex items-center px-2 py-1 bg-slate-50 rounded border border-slate-200">
                    <Search size={12} className="text-slate-400 mr-1.5 shrink-0" />
                    <input
                      type="text"
                      placeholder="Search sublocation category..."
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      className="w-full bg-transparent text-xs focus:outline-none"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-60 overflow-y-auto py-1">
                  {categoryOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">No matching categories</div>
                  ) : (
                    categoryOptions.map((opt) => {
                      const checked = selectedCategories.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleItem(setSelectedCategories, opt.value)}
                          className="w-full px-3 py-1.5 text-left hover:bg-purple-50 flex items-center justify-between text-xs gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                checked
                                  ? 'bg-purple-600 border-purple-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check size={10} />}
                            </span>
                            <span className="font-semibold text-slate-800 truncate">{opt.value}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {opt.count} trays
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. Specific Trays Multi-Select Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenDropdown((o) => (o === 'tray' ? null : 'tray'))}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                selectedTrayLocs.length > 0
                  ? 'bg-blue-50 text-blue-700 border-blue-300'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>
                Trays{selectedTrayLocs.length > 0 ? ` (${selectedTrayLocs.length})` : ''}
              </span>
              <ChevronDown size={13} />
            </button>

            {openDropdown === 'tray' && (
              <div className="absolute left-0 mt-1.5 w-76 bg-white border border-slate-200 rounded-lg shadow-xl z-40 overflow-hidden">
                <div className="p-2 border-b border-slate-100">
                  <div className="flex items-center px-2 py-1 bg-slate-50 rounded border border-slate-200">
                    <Search size={12} className="text-slate-400 mr-1.5 shrink-0" />
                    <input
                      type="text"
                      placeholder="Search tray code or category..."
                      value={traySearch}
                      onChange={(e) => setTraySearch(e.target.value)}
                      className="w-full bg-transparent text-xs focus:outline-none"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto py-1">
                  {trayOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">
                      No matching unpinned trays
                    </div>
                  ) : (
                    trayOptions.map((t) => {
                      const checked = selectedTrayLocs.includes(t.location);
                      return (
                        <button
                          key={`${t.shelfNo}-${t.slot}-${t.location}`}
                          type="button"
                          onClick={() => toggleItem(setSelectedTrayLocs, t.location)}
                          className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center justify-between text-xs border-b border-slate-50 last:border-0 gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                                checked
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check size={10} />}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 font-mono truncate">
                                {t.location}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {t.market ? `${t.market} • ` : ''}Shelf {t.shelfNo}-{t.slot}
                                {t.sublocation ? ` • ${t.sublocation}` : ''}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded shrink-0">
                            {t.count} pcs
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Apply Button (Adds all matching trays in one click) */}
          <button
            type="button"
            disabled={matchedTraysToAdd.length === 0}
            onClick={handleApplySelection}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg shadow-2xs transition-colors ${
              matchedTraysToAdd.length > 0
                ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Plus size={14} />
            <span>
              {hasAnySelection
                ? `Add ${matchedTraysToAdd.length} Tray${matchedTraysToAdd.length === 1 ? '' : 's'}`
                : 'Add Trays'}
            </span>
          </button>

          {hasAnySelection && (
            <button
              type="button"
              onClick={handleResetSelection}
              className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 px-1.5 py-1"
            >
              Reset
            </button>
          )}
        </div>

        {/* Right Controls: Grid Density Toggle & Clear All */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold">
            {[
              { id: '6x6', label: '6×6 Compact' },
              { id: '5x5', label: '5×5 Standard' },
              { id: '3x3', label: '3×3 Large' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDensity(opt.id)}
                className={`px-2.5 py-1 rounded-md transition-all ${
                  density === opt.id
                    ? 'bg-white text-blue-600 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
            
            <button
            type="button"
            disabled={shortlistedItems.length === 0 || isExporting}
            onClick={handleDownloadShortlist}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              shortlistedItems.length > 0
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-2xs cursor-pointer'
                : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
            }`}
          >
            <Download size={13} />
            <span>
              {isExporting
                ? 'Exporting...'
                : `Download Shortlist (${shortlistedItems.length})`}
            </span>
          </button>

          {shortlistedItems.length > 0 && (
            <button
              type="button"
              onClick={onClearShortlist}
              title="Clear all shortlisted stars"
              className="px-2 py-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors"
            >
              Clear Shortlisted Items
            </button>
          )}

          {compareTrays.length > 0 && (
            <button
              type="button"
              onClick={onClearTrays}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg border border-slate-200 transition-colors"
            >
              <Trash2 size={13} />
              <span>Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State vs Side-by-Side Tray Boxes */}
      {compareTrays.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-14 text-center max-w-lg mx-auto mt-10">
          <Grid3X3 size={36} className="mx-auto text-slate-300 mb-3" />
          <h3 className="text-sm font-bold text-slate-800 mb-1">No trays selected for comparison</h3>
          <p className="text-xs text-slate-500">
            Select a <strong>Market</strong>, <strong>Category</strong>, or specific{' '}
            <strong>Trays</strong> above and click <strong>Add Trays</strong>, or pin trays from{' '}
            <strong>Range Layout (35 Shelves)</strong>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {compareTrays.map((tray) => {
            const key = `${tray.shelfNo || ''}-${tray.slot || ''}-${tray.location}`;
            const items = trayItemsMap[key] || [];
            const isLoading = Boolean(loadingMap[key]);
            const sublocation =
              tray.sublocation ||
              [...new Set(items.map((i) => i['sublocation.']).filter(Boolean))].join(', ');
            const allTrayShortlisted =
              items.length > 0 &&
              items.every((item) => shortlistedRfidSet.has(item['RFID CODE']));

            return (
              <div
                key={key}
                className="bg-white rounded-xl border border-slate-200/90 shadow-xs flex flex-col overflow-hidden"
              >
                {/* Thin Single-Line Tray Header */}
                <div className="px-3 py-2 bg-slate-800 text-white flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold font-mono truncate">{tray.location}</span>
                    {tray.shelfNo && (
                      <span className="text-[10px] font-semibold bg-white/15 px-1.5 py-0.5 rounded shrink-0">
                        Shelf {tray.shelfNo}{tray.slot ? ` • ${tray.slot}` : ''}
                      </span>
                    )}
                    {sublocation && (
                      <span className="text-[10px] font-semibold bg-purple-500/25 text-purple-200 border border-purple-400/30 px-1.5 py-0.5 rounded truncate max-w-[160px]">
                        {sublocation}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-300 shrink-0">
                      ({isLoading ? '...' : items.length} pcs)
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleShortlistTray?.(items)}
                        title={
                          allTrayShortlisted
                            ? 'Unshortlist all items in this tray'
                            : 'Shortlist all items in this tray'
                        }
                        className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                          allTrayShortlisted
                            ? 'bg-amber-400/25 text-amber-300 hover:bg-amber-400/35'
                            : 'bg-white/10 text-slate-200 hover:bg-white/20 hover:text-amber-300'
                        }`}
                      >
                        <Star
                          size={12}
                          className={allTrayShortlisted ? 'fill-amber-400 text-amber-400' : ''}
                        />
                        <span>{allTrayShortlisted ? 'All Starred' : 'Star All'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveTray(tray)}
                      title="Remove tray"
                      className="p-1 rounded hover:bg-white/20 text-slate-300 hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Photo-Only Grid */}
                <div className="p-2.5 max-h-[520px] overflow-y-auto bg-slate-50/40">
                  {isLoading ? (
                    <div className={`grid ${gridColsClass} gap-1.5`}>
                      {Array.from({ length: 15 }).map((_, i) => (
                        <div key={i} className="aspect-square bg-slate-100 rounded-md animate-pulse" />
                      ))}
                    </div>
                  ) : items.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">No items in this tray</div>
                  ) : (
                    <div className={`grid ${gridColsClass} gap-1.5`}>
                      {items.map((item) => (
                        <PhotoOnlyTile
                          key={item['RFID CODE']}
                          item={item}
                          onZoom={onZoomItem}
                          isShortlisted={shortlistedRfidSet.has(item['RFID CODE'])}
                          onToggleShortlist={onToggleShortlistItem}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}