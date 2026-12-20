import React, { useState, useEffect, useRef } from 'react';
import MissionOrderDocument from './MissionOrderDocument';

// Exact CSS pixel dimensions of an A4 sheet (210mm × 297mm at 96 DPI: 1mm = 96 / 25.4 px)
const A4_WIDTH_PX = (210 * 96) / 25.4;  // 793.7008 px
const A4_HEIGHT_PX = (297 * 96) / 25.4; // 1122.5197 px

const VIEW_MODES = [
  { id: 'both', label: 'عرض الصفحتين معاً' },
  { id: 'page1', label: 'الوجه الأول (أمر بمهمة)' },
  { id: 'page2', label: 'الوجه الثاني (ملحق تابع)' },
];

/**
 * MissionOrderPreviewPane
 * True 1:1 fixed A4 (210mm × 297mm) WYSIWYG preview scaled dynamically via ResizeObserver.
 * Guarantees what the user sees in preview (Sakkal Majalla 15pt wrapping, flag ribbon,
 * vertical rotated dates on Page 2, and 10mm margins) matches printed A4 output 100%.
 */
export default function MissionOrderPreviewPane({
  order,
  zoomMultiplier = 1,
  initialViewMode = 'both',
}) {
  const [viewMode, setViewMode] = useState(initialViewMode);
  const [fitRatio, setFitRatio] = useState(0.68);
  const scrollContainerRef = useRef(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const computeRatio = () => {
      const innerWidth = el.clientWidth - 36; // 18px studio padding on each side
      if (innerWidth > 160) {
        const next = Math.min(1.0, Math.max(0.38, innerWidth / A4_WIDTH_PX));
        setFitRatio(Number(next.toFixed(4)));
      }
    };

    computeRatio();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(computeRatio);
      observer.observe(el);
      return () => observer.disconnect();
    } else {
      window.addEventListener('resize', computeRatio);
      return () => window.removeEventListener('resize', computeRatio);
    }
  }, []);

  const handleModeSwitch = (nextMode) => {
    setViewMode(nextMode);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const ratio = Math.min(1.15, Math.max(0.35, Number((fitRatio * zoomMultiplier).toFixed(4))));
  const scaledW = Math.round(A4_WIDTH_PX * ratio);
  const scaledH = Math.round(A4_HEIGHT_PX * ratio);

  const pagesToRender =
    viewMode === 'page1'
      ? [{ mode: 'page1', badge: 'الصفحة 1 من 2 — الوجه الأول (أمر بمهمة / Ordre de Mission)' }]
      : viewMode === 'page2'
      ? [{ mode: 'page2', badge: 'الصفحة 2 من 2 — الوجه الثاني (ملحق تنفيذ التنقل والتأشيرات)' }]
      : [
          { mode: 'page1', badge: 'الصفحة 1 من 2 — الوجه الأول (أمر بمهمة / Ordre de Mission)' },
          { mode: 'page2', badge: 'الصفحة 2 من 2 — الوجه الثاني (ملحق تنفيذ التنقل والتأشيرات)' },
        ];

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#eef2f6]" dir="rtl">
      {/* Sleek Top View-Switcher Pill Bar */}
      <div className="px-4 py-2.5 bg-white/85 backdrop-blur-xs border-b border-slate-200/90 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80">
          {VIEW_MODES.map((m) => {
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeSwitch(m.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-emerald-700 shadow-xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-mono font-semibold text-slate-500">
          A4 (210×297mm) • {Math.round(ratio * 100)}%
        </span>
      </div>

      {/* Scrollable Studio Canvas Starting Cleanly at Top of Page 1 */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto overflow-x-auto pt-4 pb-8 px-4 custom-scrollbar"
      >
        <div className="flex flex-col items-center justify-start gap-6">
          {pagesToRender.map((p) => (
            <div key={p.mode} className="flex flex-col items-center">
              <div className="mb-2 px-3 py-0.5 rounded-full bg-slate-200/80 text-slate-600 text-[11px] font-semibold select-none">
                {p.badge}
              </div>

              {/* Exact Scaled A4 Stage Box: Outer box matches scaled pixel dimensions 1:1 */}
              <div
                dir="ltr"
                style={{
                  width: `${scaledW}px`,
                  height: `${scaledH}px`,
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
                    height: '297mm',
                    transform: `scale(${ratio})`,
                    transformOrigin: 'top left',
                    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.14)',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                  }}
                >
                  <MissionOrderDocument
                    order={order}
                    pageGap={0}
                    showShadow={false}
                    viewMode={p.mode}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
