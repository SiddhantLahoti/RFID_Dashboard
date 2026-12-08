import React, { useState } from 'react';
import { X, Search, ExternalLink, Box, Plus, Check } from 'lucide-react';

export default function TrayDrawer({
  isOpen,
  onClose,
  cellData,
  onSelectTray,
  compareTrays = [],
  onToggleCompareTray,
}) {
  const [traySearch, setTraySearch] = useState('');

  if (!isOpen || !cellData) return null;

  const { shelfNo, slot, color, market, category, trayRange, trays, totalPcs } = cellData;
  const filteredTrays = (trays || []).filter(
    (t) =>
      t.location.toLowerCase().includes(traySearch.toLowerCase()) ||
      (t.sublocation || '').toLowerCase().includes(traySearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />

      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 border-l border-slate-200">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="text-[11px] font-bold px-2 py-0.5 rounded text-slate-900 border border-black/10"
                  style={{ backgroundColor: color }}
                >
                  Shelf {shelfNo} • Row {slot}
                </span>
                {market && (
                  <span className="text-xs font-bold text-slate-600 uppercase">{market}</span>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900">
                {category || 'Unassigned Slot'}
                {trayRange && <span className="text-xs font-normal text-slate-500 ml-2">({trayRange})</span>}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {trays.length} Trays • {totalPcs} Total Designs
              </p>
            </div>
            <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200">
              <X size={18} />
            </button>
          </div>

          {/* Bulk View Button */}
          <button
            onClick={() => onSelectTray(shelfNo, slot, null)}
            className="mt-3 w-full py-1.5 px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5"
          >
            <span>View All {totalPcs} Designs in Shelf {shelfNo}-{slot}</span>
            <ExternalLink size={12} />
          </button>
        </div>

        {/* Tray Search */}
        <div className="p-3 border-b border-slate-100 bg-white">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search tray code..."
              value={traySearch}
              onChange={(e) => setTraySearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Tray List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filteredTrays.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">No matching trays in this row</div>
          ) : (
            filteredTrays.map((t) => {
              const isAdded = compareTrays.some(
                (ct) =>
                  ct.location === t.location &&
                  String(ct.shelfNo || '') === String(shelfNo || '') &&
                  (ct.slot || '') === (slot || '')
              );

              return (
                <div
                  key={t.location}
                  onClick={() => onSelectTray(shelfNo, slot, t.location)}
                  className="group p-3 border border-slate-200 rounded-lg hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between gap-2 bg-white"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600 shrink-0">
                      <Box size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600 font-mono truncate">
                        {t.location}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] text-slate-400">{t.count} items stored</span>
                        {t.sublocation && (
                          <span className="bg-purple-50 text-purple-700 border border-purple-200/70 text-[10px] font-semibold px-1.5 py-0.2 rounded truncate max-w-[160px]">
                            {t.sublocation}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCompareTray?.({
                          location: t.location,
                          shelfNo,
                          slot,
                          count: t.count,
                          sublocation: t.sublocation || '',
                        });
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                        isAdded
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200'
                      }`}
                    >
                      {isAdded ? (
                        <>
                          <Check size={12} />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus size={12} />
                          <span>Compare</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}