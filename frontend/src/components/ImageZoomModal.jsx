import React, { useState, useEffect } from 'react';
import { X, ZoomIn, ZoomOut, RotateCcw, Gem } from 'lucide-react';

export default function ImageZoomModal({ item, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setImgError(false);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const designNo = item['DesignNo'] || '-';
  const rfid = item['RFID CODE'] || '-';
  const location = item['LOCATION'] || '-';
  const shelf = item['SHELF'] || '-';
  const slot = item['SELF LOCATION'] || '-';
  const metalKt = item['MetalKt'] || '-';
  const grossWt = Number(item['GROSSWT'] || 0).toFixed(3);
  const diaWt = Number(item['DIA WT.'] || 0).toFixed(3);
  const imageSource = item['image_source'] || 'none';

  const fullImageUrl = `/api/image/${encodeURIComponent(designNo)}?full=true`;

  const updateZoom = (delta) => {
    setZoom((prev) => {
      const next = Math.min(4, Math.max(0.5, Number((prev + delta).toFixed(2))));
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e) => {
    e.preventDefault();
    updateZoom(e.deltaY < 0 ? 0.25 : -0.25);
  };

  const handleMouseDown = (e) => {
    if (zoom <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold text-slate-900 font-mono">{designNo}</span>
            <span className="text-[11px] font-mono bg-slate-800 text-white px-2 py-0.5 rounded">
              RFID: {rfid}
            </span>
            {shelf !== '-' && (
              <span className="text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded">
                Shelf {shelf}{slot !== '-' ? ` • ${slot}` : ''}
              </span>
            )}
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => updateZoom(-0.25)}
              title="Zoom Out"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <ZoomOut size={16} />
            </button>
            <span className="text-xs font-mono font-semibold text-slate-700 w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => updateZoom(0.25)}
              title="Zoom In"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700"
            >
              <ZoomIn size={16} />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Reset Zoom"
              className="p-1.5 rounded hover:bg-slate-200 text-slate-700 mr-2"
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              className="p-1.5 rounded hover:bg-red-50 text-slate-500 hover:text-red-600"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Interactive Image Canvas */}
        <div
          onWheel={handleWheel}
          onMouseDown={handleWheel && handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className={`relative h-[62vh] bg-white flex items-center justify-center overflow-hidden select-none ${
            zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
          }`}
          onDoubleClick={() => (zoom > 1 ? resetView() : updateZoom(1))}
        >
          {imageSource !== 'none' && !imgError ? (
            <img
              src={fullImageUrl}
              alt={designNo}
              onError={() => setImgError(true)}
              draggable={false}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transition: isDragging ? 'none' : 'transform 120ms ease-out',
              }}
              className="max-h-full max-w-full object-contain mix-blend-multiply"
            />
          ) : (
            <div className="flex flex-col items-center text-slate-400 gap-2">
              <Gem size={48} className="text-blue-400 opacity-75" />
              <span className="text-xs font-mono">No high-resolution image available</span>
            </div>
          )}

          <span className="absolute bottom-2 right-3 text-[10px] text-slate-400 bg-white/90 px-2 py-0.5 rounded border border-slate-100">
            Scroll or double-click to zoom • Drag to pan
          </span>
        </div>

        {/* Compact Details Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            <span className="text-slate-400">Location:</span>{' '}
            <span className="font-semibold text-slate-800 font-mono">{location}</span>
          </div>
          <div className="flex items-center gap-4">
            <span>
              <span className="text-slate-400">Metal:</span>{' '}
              <strong className="text-slate-800">{metalKt}</strong>
            </span>
            <span>
              <span className="text-slate-400">Gross:</span>{' '}
              <strong className="text-slate-800">{grossWt}g</strong>
            </span>
            <span>
              <span className="text-slate-400">Dia:</span>{' '}
              <strong className="text-slate-800">{diaWt}ct</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}