import React from 'react';
import { Search, RotateCw, CheckCircle2 } from 'lucide-react';

export default function Header({
  search,
  onSearchChange,
  onSearchSubmit,
  totalItems = 0,
  compareCount = 0,
  syncStatus,
  onRefresh,
  activeTab,
  onTabChange
}) {
  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between gap-4 shadow-xs">
      <div className="flex items-center gap-5">
        <h1 className="text-lg font-bold text-slate-900 tracking-tight">
          Range Dashboard
        </h1>

        {/* Tab Switcher */}
        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/80 text-xs font-semibold">
          <button
            onClick={() => onTabChange('designs')}
            className={`px-3 py-1 rounded-md transition-all ${
              activeTab === 'designs'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Explore Designs
          </button>
          <button
            onClick={() => onTabChange('range_layout')}
            className={`px-3 py-1 rounded-md transition-all ${
              activeTab === 'range_layout'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Range Layout (35 Shelves)
          </button>

          <button
            onClick={() => onTabChange('tray_compare')}
            className={`px-3 py-1 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'tray_compare'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Tray Compare</span>
            {compareCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-blue-600 text-white">
                {compareCount}
              </span>
            )}
          </button>
        </div>

        {/* Sticky Design Counter */}
        {activeTab === 'designs' && (
          <div className="hidden md:flex items-center gap-1.5 bg-blue-50 text-blue-800 border border-blue-200/80 px-3 py-1 rounded-full text-xs font-semibold">
            <span>Showing</span>
            <span className="font-extrabold text-blue-950">{totalItems.toLocaleString()}</span>
            <span>designs</span>
          </div>
        )}
      </div>

      {/* Search Bar (Press Enter to search) */}
      <div className="flex items-center gap-2 w-1/3 max-w-md">
        <div className="relative w-full">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search Design, Bag #, RFID... (Press Enter)"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSearchSubmit?.();
            }}
            className="w-full pl-8 pr-14 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white transition-all shadow-inner"
          />
          <button
            type="button"
            onClick={() => onSearchSubmit?.()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-semibold bg-slate-200/80 hover:bg-blue-600 hover:text-white text-slate-600 rounded transition-colors"
          >
            Enter
          </button>
        </div>
      </div>
    </header>
  );
}