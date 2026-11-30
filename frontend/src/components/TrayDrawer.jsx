import React, { useState } from 'react';
import { X, Search, ExternalLink, Box } from 'lucide-react';

export default function TrayDrawer({ isOpen, onClose, cellData, onSelectTray }) {
  const [traySearch, setTraySearch] = useState('');

  if (!isOpen || !cellData) return null;

  const { column, row, origin, trays, totalPcs } = cellData;
  const filteredTrays = (trays || []).filter((t) =>
    t.location.toLowerCase().includes(traySearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Body */}
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 border-l border-slate-200">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 flex items-start justify-between bg-slate-50">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded tracking-wide ${
                  origin === 'LGD' ? 'bg-teal-100 text-teal-800' : 'bg-slate-200 text-slate-800'
                }`}
              >
                {origin}
              </span>
              <span className="text-xs font-semibold text-slate-500 uppercase">{column}</span>
            </div>
            <h2 className="text-base font-bold text-slate-900">{row}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {trays.length} Trays • {totalPcs} Total Designs
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tray Filter Input */}
        <div className="p-3 border-b border-slate-100 bg-white">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search tray code (e.g. AUP-BN-03)..."
              value={traySearch}
              onChange={(e) => setTraySearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Tray List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filteredTrays.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              No matching trays in this shelf
            </div>
          ) : (
            filteredTrays.map((t) => (
              <div
                key={t.location}
                onClick={() => onSelectTray(t.location)}
                className="group p-3 border border-slate-200 rounded-lg hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer flex items-center justify-between bg-white"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-md bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                    <Box size={16} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors font-mono">
                      {t.location}
                    </div>
                    <div className="text-[11px] text-slate-400">{t.count} items stored</div>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-[11px] font-medium text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span>View Designs</span>
                  <ExternalLink size={12} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}