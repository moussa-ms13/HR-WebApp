import React from 'react';

/**
 * Computes exact expected skeleton row count so pagination footer does not jump vertically:
 *   - Initial load (total unknown): `pageSize`
 *   - Known `total`: `Math.min(pageSize, Math.max(1, total - (page - 1) * pageSize))`
 *   - Fallback to `previousCount` when refreshing a known slice
 */
export function computeSkeletonRowCount({
  page = 1,
  pageSize = 25,
  total = null,
  previousCount = 0,
}) {
  if (previousCount > 0) return previousCount;
  if (typeof total === 'number' && Number.isFinite(total) && total > 0) {
    const remaining = total - (Math.max(1, page) - 1) * pageSize;
    if (remaining > 0) {
      return Math.min(pageSize, remaining);
    }
  }
  return pageSize;
}

/**
 * Slim top progress bar shown during background SWR revalidation (`isValidating && hasData`)
 * so existing rows remain mounted with zero flash or layout shift.
 */
export function TableRevalidatingBar({ active = false }) {
  if (!active) return null;
  return (
    <div
      aria-hidden="true"
      className="absolute top-0 inset-x-0 h-0.5 bg-emerald-100 overflow-hidden z-20 pointer-events-none"
    >
      <div className="h-full w-1/3 bg-emerald-500 animate-pulse rounded-full" />
    </div>
  );
}

/**
 * TableSkeletonRows — Matched-Geometry Grey Skeleton Rows (`animate-pulse`).
 * Supported column shapes (`col.shape`):
 *   - `'text'` (single line `h-5` container)
 *   - `'two-line'` (primary + sub-label `h-[38px]` container matching two-line cells)
 *   - `'avatar-text'` (circle + two lines)
 *   - `'badge'` (pill `h-6 w-20 rounded-full`)
 *   - `'date'` (compact date bar `h-5` or `'two-line-date'` `h-[38px]`)
 *   - `'actions'` (`h-8` container with `actionCount` `w-8 h-8` rounded-lg squares)
 */
export default function TableSkeletonRows({
  rowCount = 25,
  columns = [],
  cellPaddingClass = 'py-3 px-4',
  rowHeightClass = '',
}) {
  const safeCount = Math.max(1, Number(rowCount) || 10);

  return (
    <>
      {Array.from({ length: safeCount }).map((_, rowIdx) => (
        <tr
          key={`tbl-skel-${rowIdx}`}
          className={`animate-pulse bg-white ${rowHeightClass}`}
        >
          {columns.map((col, colIdx) => {
            const shape = typeof col === 'string' ? col : col.shape || 'text';
            const align = typeof col === 'object' ? col.align || 'right' : 'right';
            const barWidth =
              (typeof col === 'object' && col.barWidth) ||
              (rowIdx % 2 === 0 ? 'w-3/4' : 'w-2/3');
            const subBarWidth =
              (typeof col === 'object' && col.subBarWidth) || 'w-1/2';
            const actionCount =
              typeof col === 'object' && col.actionCount ? col.actionCount : 3;

            const alignFlex =
              align === 'center'
                ? 'justify-center items-center'
                : align === 'left'
                ? 'justify-end items-end'
                : 'justify-start items-start';

            return (
              <td
                key={`tbl-skel-td-${rowIdx}-${colIdx}`}
                className={`${cellPaddingClass} ${
                  align === 'center' ? 'text-center' : ''
                }`}
              >
                {shape === 'actions' ? (
                  <div
                    className={`flex items-center ${
                      align === 'left'
                        ? 'justify-end'
                        : align === 'right'
                        ? 'justify-start'
                        : 'justify-center'
                    } gap-1 h-8`}
                  >
                    {Array.from({ length: actionCount }).map((__, aIdx) => (
                      <div
                        key={aIdx}
                        className="w-8 h-8 rounded-lg bg-slate-200/75 shrink-0"
                      />
                    ))}
                  </div>
                ) : shape === 'two-line' ? (
                  <div className={`h-[38px] flex flex-col justify-center gap-1.5 ${alignFlex}`}>
                    <div className={`h-3.5 bg-slate-200/85 rounded ${barWidth}`} />
                    <div className={`h-2.5 bg-slate-200/65 rounded ${subBarWidth}`} />
                  </div>
                ) : shape === 'avatar-text' ? (
                  <div className="h-[38px] flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-slate-200/80 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className={`h-3.5 bg-slate-200/85 rounded ${barWidth}`} />
                      <div className={`h-2.5 bg-slate-200/65 rounded ${subBarWidth}`} />
                    </div>
                  </div>
                ) : shape === 'badge' ? (
                  <div
                    className={`h-5 flex items-center ${
                      align === 'center' ? 'justify-center' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`h-6 rounded-full bg-slate-200/80 ${
                        (typeof col === 'object' && col.barWidth) || 'w-20'
                      }`}
                    />
                  </div>
                ) : shape === 'date' ? (
                  <div
                    className={`h-5 flex items-center ${
                      align === 'center' ? 'justify-center' : 'justify-start'
                    }`}
                  >
                    <div
                      className={`h-3.5 rounded bg-slate-200/80 ${
                        (typeof col === 'object' && col.barWidth) || 'w-20'
                      }`}
                    />
                  </div>
                ) : (
                  <div
                    className={`h-5 flex items-center ${
                      align === 'center' ? 'justify-center' : 'justify-start'
                    }`}
                  >
                    <div className={`h-3.5 bg-slate-200/80 rounded ${barWidth}`} />
                  </div>
                )}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
