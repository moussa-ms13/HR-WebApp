import React, { useState } from 'react';
import { X, Printer, FileText, Lock, ZoomIn, ZoomOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import MissionOrderDocument from '../../components/MissionOrders/MissionOrderDocument';
import {
  normalizeMissionOrderForDocument,
  printMissionOrderInIframe,
} from '../../components/MissionOrders/printMissionOrder';

export default function MissionOrderPrintModal({ isOpen, onClose, order }) {
  const { user, hasPermission } = useAuth();
  const canPrint =
    user?.role === 'Admin' ||
    (hasPermission('checkBoxMissionOrders') && hasPermission('checkBoxPrint'));
  const [scale, setScale] = useState(0.72);
  const [isPrinting, setIsPrinting] = useState(false);

  if (!isOpen || !order) return null;

  const normalizedOrder = normalizeMissionOrderForDocument(order);

  const handlePrint = async () => {
    setIsPrinting(true);
    try {
      await printMissionOrderInIframe(normalizedOrder);
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-3 sm:p-5"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Toolbar */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-800 truncate">
                  معاينة وطباعة أمر بمهمة رقم {normalizedOrder.OrderNumber}/{normalizedOrder.OrderYear}
                </h3>
                {order.isIssueDateLocked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <Lock size={11} />
                    تاريخ التحرير مقفل
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                الموظف: {normalizedOrder.EmployeeFullName || '—'} • الوجهة: {normalizedOrder.Destination || '—'} • صفحتان A4 (الوجه الأول + ملحق تنفيذ التنقل)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Zoom Controls */}
            <div className="hidden sm:flex items-center gap-1 bg-slate-100 rounded-lg p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.45, Number((s - 0.1).toFixed(2))))}
                className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                title="تصغير المعاينة"
              >
                <ZoomOut size={15} />
              </button>
              <span className="px-2 text-xs font-mono font-semibold text-slate-700">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(1.0, Number((s + 0.1).toFixed(2))))}
                className="p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                title="تكبير المعاينة"
              >
                <ZoomIn size={15} />
              </button>
            </div>

            {canPrint && (
              <button
                type="button"
                onClick={handlePrint}
                disabled={isPrinting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer"
              >
                <Printer size={16} />
                <span>{isPrinting ? 'جاري التحضير...' : 'طباعة الوثيقة (A4)'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Two-Page Document Viewport */}
        <div className="flex-1 overflow-y-auto overflow-x-auto bg-slate-100/90 pt-4 pb-6 px-4 sm:px-6 custom-scrollbar">
          <div className="flex flex-col items-center justify-start">
            <div
              dir="ltr"
              style={{
                width: `calc(210mm * ${scale})`,
                height: `calc((297mm * 2 + 24px) * ${scale})`,
                position: 'relative',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '210mm',
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
              >
                <MissionOrderDocument order={normalizedOrder} pageGap="24px" showShadow={true} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
