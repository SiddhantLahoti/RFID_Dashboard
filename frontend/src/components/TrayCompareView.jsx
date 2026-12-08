import React, { useState, useEffect, useRef } from 'react';
import { fetchProducts, fetchRangeLayout } from '../api/stockApi';
import { Plus, X, Trash2, Search, Gem, Grid3X3, LayoutGrid } from 'lucide-react';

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

function PhotoOnlyTile({ item, onZoom }) {
  const [imgError, setImgError] = useState(false);
  const designNo = item['DesignNo'] || '-';
  const imageSource = item['image_source'] || 'none';
  const imageUrl = `/api/image/${encodeURIComponent(designNo)}`;

  return (
    <button
      type="button"
      onClick={() => onZoom(item)}
      title={`${designNo} • RFID: ${item['RFID CODE'] || '-'}`}
      className="bg-white border border-slate-200/80 rounded-md overflow-hidden flex flex-col hover:border-blue-400 hover:shadow-xs transition-all cursor-zoom-in group"
    >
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

      <div className="w-full px-1 py-0.5 bg-slate-50 border-t border-slate-100 text-[9px] font-mono font-semibold text-slate-700 truncate text-center">
        {designNo}
      </div>
    </button>
  );
}

export default function TrayCompareView({
  compareTrays,
  onAddTray,
  onRemoveTray,
  onClearTrays,
  onZoomItem,
}) {
  const [allTrays, setAllTrays] = useState([]);
  const [trayItemsMap, setTrayItemsMap] = useState({});
  const [loadingMap, setLoadingMap] = useState({});
  const [density, setDensity] = useState('5x5'); // '6x6' | '5x5' | '3x3'
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [traySearch, setTraySearch] = useState('');
  const dropdownRef = useRef(null);

  // Load full list of trays from Range Layout for the quick-add dropdown
  useEffect(() => {
    async function loadTraysList() {
      try {
        const data = await fetchRangeLayout();
        const flat = [];
        for (const shelf of data.shelves || []) {
          for (const slotKey of ['A', 'B', 'C', 'D']) {
            const slotObj = shelf.slots?.[slotKey];
            for (const t of slotObj?.trays || []) {
              flat.push({
                location: t.location,
                shelfNo: shelf.shelf_no,
                slot: slotKey,
                count: t.count,
                sublocation: t.sublocation || '',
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

  // Close quick-add dropdown on outside click
  useEffect(() => {
    function handleOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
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

  const gridColsClass =
    density === '6x6'
      ? 'grid-cols-6'
      : density === '3x3'
      ? 'grid-cols-3'
      : 'grid-cols-5';

  const pinnedLocations = new Set(compareTrays.map((t) => t.location));
  const filteredDropdownTrays = allTrays.filter(
    (t) =>
      !pinnedLocations.has(t.location) &&
      t.location.toLowerCase().includes(traySearch.toLowerCase())
  );

  return (
    <div className="flex-1 overflow-y-auto h-[calc(100vh-93px)] p-4 bg-slate-100/70">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <LayoutGrid size={16} className="text-blue-600" />
            <h2 className="text-sm font-bold text-slate-800">
              Side-by-Side Tray Compare ({compareTrays.length})
            </h2>
          </div>

          {/* Quick-Add Tray Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors"
            >
              <Plus size={14} />
              <span>Add Tray</span>
            </button>

            {dropdownOpen && (
              <div className="absolute left-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-lg shadow-xl z-40 overflow-hidden">
                <div className="p-2 border-b border-slate-100">
                  <div className="flex items-center px-2 py-1 bg-slate-50 rounded border border-slate-200">
                    <Search size={12} className="text-slate-400 mr-1.5 shrink-0" />
                    <input
                      type="text"
                      placeholder="Search tray code..."
                      value={traySearch}
                      onChange={(e) => setTraySearch(e.target.value)}
                      className="w-full bg-transparent text-xs focus:outline-none"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-64 overflow-y-auto py-1">
                  {filteredDropdownTrays.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">
                      No matching unpinned trays
                    </div>
                  ) : (
                    filteredDropdownTrays.map((t) => (
                      <button
                        key={`${t.shelfNo}-${t.slot}-${t.location}`}
                        type="button"
                        onClick={() => {
                          onAddTray(t);
                          setTraySearch('');
                          setDropdownOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center justify-between text-xs border-b border-slate-50 last:border-0"
                      >
                        <div>
                          <div className="font-bold text-slate-800 font-mono">{t.location}</div>
                          <div className="text-[10px] text-slate-400">
                            Shelf {t.shelfNo} • Slot {t.slot}
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                          {t.count} pcs
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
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
            Click <strong>+ Add Tray</strong> above, or open any slot in{' '}
            <strong>Range Layout (35 Shelves)</strong> and click <strong>+ Compare</strong> on the trays you want to inspect side by side.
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
                  <button
                    type="button"
                    onClick={() => onRemoveTray(tray)}
                    title="Remove tray"
                    className="p-1 rounded hover:bg-white/20 text-slate-300 hover:text-white shrink-0"
                  >
                    <X size={14} />
                  </button>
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