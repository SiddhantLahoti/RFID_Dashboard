import React, { useState, useEffect } from 'react';
import { fetchRangeLayout } from '../api/stockApi';
import TrayDrawer from './TrayDrawer';
import { Box, Layers } from 'lucide-react';

export default function RangeLayoutView({ onSelectTray }) {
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
          Loading Showroom Range Matrix...
        </div>
      </div>
    );
  }

  const { columns, rows, matrix } = layoutData;

  const handleCellClick = (col, row, origin) => {
    const cell = matrix[col]?.[row]?.[origin];
    if (!cell || cell.total_pcs === 0) return;
    setSelectedCell({
      column: col,
      row: row,
      origin: origin,
      trays: cell.trays,
      totalPcs: cell.total_pcs
    });
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-auto h-[calc(100vh-93px)] p-5 bg-slate-100/70">
      {/* Top Filter & Legend Bar */}
      <div className="flex items-center justify-between mb-4 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3">
          <Layers size={16} className="text-blue-600" />
          <h2 className="text-sm font-bold text-slate-800 tracking-tight">
            Market-Wise Range Shelves Layout
          </h2>
          <span className="text-xs text-slate-400">| 7 Columns × 5 Rows</span>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Show Origin:</span>
          {['ALL', 'Mined', 'LGD'].map((opt) => (
            <button
              key={opt}
              onClick={() => setOriginFilter(opt)}
              className={`px-3 py-1 rounded-md font-semibold transition-all ${
                originFilter === opt
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>

      {/* 7x5 Cabinet Table */}
      <div className="min-w-[1100px] bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="grid grid-cols-[160px_repeat(7,1fr)] bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
          <div className="p-3 border-r border-slate-200 text-slate-400 uppercase tracking-wider text-[11px]">
            Category / Shelf
          </div>
          {columns.map((col) => (
            <div key={col} className="p-3 text-center border-r last:border-r-0 border-slate-200 truncate">
              {col}
            </div>
          ))}
        </div>

        {/* Rows */}
        {rows.map((rowName) => (
          <div
            key={rowName}
            className="grid grid-cols-[160px_repeat(7,1fr)] border-b last:border-b-0 border-slate-200 text-xs"
          >
            {/* Row Label */}
            <div className="p-3 bg-slate-50/60 border-r border-slate-200 font-bold text-slate-800 flex flex-col justify-center">
              <span>{rowName}</span>
              {rowName === 'Bangle/Bracelet/Necklace' && (
                <span className="text-[10px] text-slate-400 font-normal">Rolls / Pouches</span>
              )}
            </div>

            {/* Matrix Cells */}
            {columns.map((colName) => {
              const cellData = matrix[colName]?.[rowName] || {};
              const mined = cellData['Mined'] || { total_pcs: 0, trays: [] };
              const lgd = cellData['LGD'] || { total_pcs: 0, trays: [] };

              return (
                <div
                  key={colName}
                  className="p-1.5 border-r last:border-r-0 border-slate-200 flex flex-col gap-1.5 justify-center min-h-[90px]"
                >
                  {/* Mined Compartment */}
                  {(originFilter === 'ALL' || originFilter === 'Mined') && (
                    <div
                      onClick={() => handleCellClick(colName, rowName, 'Mined')}
                      className={`p-1.5 rounded-md border text-[11px] transition-all ${
                        mined.total_pcs > 0
                          ? 'bg-slate-50 border-slate-200 hover:border-slate-400 hover:bg-slate-100 cursor-pointer shadow-2xs'
                          : 'bg-white border-dashed border-slate-200 opacity-40 cursor-default'
                      }`}
                    >
                      <div className="flex justify-between items-center text-slate-700 font-semibold">
                        <span>Mined</span>
                        <span className="font-mono text-[10px] bg-slate-200/80 px-1 rounded">
                          {mined.trays.length}T
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                        {mined.total_pcs} pcs
                      </div>
                    </div>
                  )}

                  {/* LGD Compartment */}
                  {(originFilter === 'ALL' || originFilter === 'LGD') && (
                    <div
                      onClick={() => handleCellClick(colName, rowName, 'LGD')}
                      className={`p-1.5 rounded-md border text-[11px] transition-all ${
                        lgd.total_pcs > 0
                          ? 'bg-teal-50/70 border-teal-200 hover:border-teal-400 hover:bg-teal-100/70 cursor-pointer shadow-2xs'
                          : 'bg-white border-dashed border-slate-200 opacity-40 cursor-default'
                      }`}
                    >
                      <div className="flex justify-between items-center text-teal-900 font-semibold">
                        <span>LGD</span>
                        <span className="font-mono text-[10px] bg-teal-200/70 text-teal-800 px-1 rounded">
                          {lgd.trays.length}T
                        </span>
                      </div>
                      <div className="text-[10px] text-teal-700 font-medium mt-0.5">
                        {lgd.total_pcs} pcs
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Slide-Over Drawer for Tray Inspection */}
      <TrayDrawer
        isOpen={Boolean(selectedCell)}
        onClose={() => setSelectedCell(null)}
        cellData={selectedCell}
        onSelectTray={onSelectTray}
      />
    </div>
  );
}