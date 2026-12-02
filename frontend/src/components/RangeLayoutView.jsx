import React, { useState, useEffect } from 'react';
import { fetchRangeLayout } from '../api/stockApi';
import TrayDrawer from './TrayDrawer';
import { Box, Layers } from 'lucide-react';


export default function RangeLayoutView({
  onSelectTray,
  compareTrays = [],
  onToggleCompareTray,
}) {
  const [layoutData, setLayoutData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCell, setSelectedCell] = useState(null);
  const [originFilter, setOriginFilter] = useState('ALL'); // 'ALL' | 'Mined' | 'LGD'

  useEffect(() => {
    async function load() {
      try {
        const data = await fetchRangeLayout();
        setLayoutData(data);
      } catch (e) {
        console.error('Failed to load range layout:', e);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  if (isLoading || !layoutData) {
    return (
      <div className="flex-1 flex items-center justify-center h-[calc(100vh-93px)] bg-slate-100/70">
        <div className="text-xs font-medium text-slate-500 animate-pulse">
          Loading Range room 35-Shelf Layout...
        </div>
      </div>
    );
  }

  // Map shelves by number for 5x7 showroom grid (Columns: 1-5, 6-10, ..., 31-35)
  const shelfMap = Object.fromEntries((layoutData.shelves || []).map((s) => [s.shelf_no, s]));
  const GRID_ROWS = [
    [1, 6, 11, 16, 21, 26, 31],
    [2, 7, 12, 17, 22, 27, 32],
    [3, 8, 13, 18, 23, 28, 33],
    [4, 9, 14, 19, 24, 29, 34],
    [5, 10, 15, 20, 25, 30, 35],
  ];

  const MARKET_FILTERS = ['ALL', 'Basic', 'ROW', 'AUP', 'AUR', 'USM', 'EU FR', 'Color', 'R & D', 'Collection', 'MD - US', 'New PD'];

  const handleRowClick = (shelfNo, slotData) => {
    if (!slotData || slotData.total_pcs === 0) return;
    setSelectedCell({
      shelfNo,
      slot: slotData.slot,
      color: slotData.color,
      market: slotData.market,
      category: slotData.category,
      trayRange: slotData.tray_range,
      trays: slotData.trays,
      totalPcs: slotData.total_pcs,
    });
  };

  const matchesFilter = (slotData) => {
    if (originFilter === 'ALL') return true;
    const hay = `${slotData.market} ${slotData.category}`.toLowerCase();
    return hay.includes(originFilter.toLowerCase());
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-auto h-[calc(100vh-93px)] p-4 bg-slate-100/70">
      {/* Top Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2.5">
          <Layers size={16} className="text-blue-600" />
          <h2 className="text-sm font-bold text-slate-800">Range room 35-Shelf Layout</h2>
          <span className="text-xs text-slate-400">|</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {MARKET_FILTERS.map((tag) => (
            <button
              key={tag}
              onClick={() => setOriginFilter(tag)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                originFilter === tag
                  ? 'bg-slate-800 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* 5 Rows x 7 Columns = 35 Shelves */}
      <div className="min-w-[1380px] space-y-3">
        {GRID_ROWS.map((rowShelves, rIdx) => (
          <div key={rIdx} className="grid grid-cols-7 gap-2.5">
            {rowShelves.map((shelfNo) => {
              const shelf = shelfMap[shelfNo];
              if (!shelf) return null;

              return (
                <div
                  key={shelfNo}
                  className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col"
                >
                  {/* Shelf Header */}
                  <div className="px-2.5 py-1.5 bg-slate-800 text-white flex items-center justify-between">
                    <span className="text-xs font-extrabold tracking-wide">SHELF {shelfNo}</span>
                    <span className="text-[10px] font-mono bg-white/15 px-1.5 py-0.5 rounded">
                      {shelf.total_pcs} pcs
                    </span>
                  </div>

                  {/* Slots A, B, C, D */}
                  <div className="p-1.5 space-y-1 flex-1">
                    {['A', 'B', 'C', 'D'].map((slotKey) => {
                      const s = shelf.slots[slotKey];
                      const hasStock = s.total_pcs > 0;
                      const isHighlighted = matchesFilter(s);

                      return (
                        <div
                          key={slotKey}
                          onClick={() => handleRowClick(shelfNo, s)}
                          style={{ borderLeftColor: s.color, borderLeftWidth: '5px' }}
                          className={`px-2 py-1 rounded border border-slate-200/80 transition-all text-[10px] ${
                            hasStock
                              ? 'cursor-pointer hover:shadow-xs hover:border-slate-400 bg-white'
                              : 'opacity-45 bg-slate-50/60 cursor-default'
                          } ${!isHighlighted ? 'opacity-20' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-4 h-4 rounded-xs text-[9px] font-extrabold flex items-center justify-center shrink-0 text-slate-900 border border-black/10"
                                style={{ backgroundColor: s.color }}
                              >
                                {slotKey}
                              </span>
                              <span className="font-bold text-slate-800 truncate">
                                {s.market || '—'}
                              </span>
                            </div>

                            <span
                              className={`font-mono text-[9px] px-1 rounded shrink-0 ${
                                hasStock
                                  ? 'bg-blue-50 text-blue-700 font-bold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {s.total_pcs}
                            </span>
                          </div>

                          {(s.category || s.tray_range) && (
                            <div className="flex items-center justify-between text-[9px] text-slate-500 mt-0.5 pl-5.5 gap-1">
                              <span className="truncate">{s.category}</span>
                              {s.tray_range && (
                                <span className="text-slate-400 shrink-0 font-mono">
                                  [{s.tray_range}]
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Slide-Over Drawer */}
      <TrayDrawer
        isOpen={Boolean(selectedCell)}
        onClose={() => setSelectedCell(null)}
        cellData={selectedCell}
        onSelectTray={onSelectTray}
        compareTrays={compareTrays}
        onToggleCompareTray={onToggleCompareTray}
      />
    </div>
  );
}