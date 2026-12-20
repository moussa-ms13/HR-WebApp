import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, Loader2 } from 'lucide-react';
import ActionTooltip, { dismissAllTooltips } from './ActionTooltip';

const INLINE_VARIANT_STYLES = {
  default:
    'text-slate-500 hover:text-blue-600 hover:bg-blue-50/80 focus-visible:ring-2 focus-visible:ring-blue-500/30',
  primary:
    'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500/30',
  print:
    'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500/30',
  danger:
    'text-slate-400 hover:text-rose-600 hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500/30',
};

const MENU_ITEM_VARIANT_STYLES = {
  default: 'text-slate-700 hover:bg-slate-50 hover:text-slate-900',
  primary: 'text-emerald-700 font-semibold hover:bg-emerald-50',
  print: 'text-emerald-700 hover:bg-emerald-50',
  danger: 'text-rose-600 hover:bg-rose-50',
};

/**
 * RowActions — ReUI Standardized Table Action Column:
 *   - Filters out `hidden` (unauthorized/inapplicable) actions FIRST.
 *   - Renders up to `maxVisible` (default 3) crisp `w-8 h-8` inline icon buttons with `ActionTooltip`.
 *   - Renders `•••` (`MoreHorizontal`) portal dropdown ONLY when `> maxVisible` authorized actions exist.
 *   - Renders subtle `—` when 0 authorized actions remain.
 */
export default function RowActions({
  actions = [],
  maxVisible = 3,
  moreLabel = 'المزيد من الإجراءات',
  align = 'center',
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const moreBtnRef = useRef(null);
  const menuRef = useRef(null);

  // 1. Permission-first filtering
  const authorizedActions = (actions || []).filter((a) => a && !a.hidden);
  const inlineActions = authorizedActions.slice(0, maxVisible);
  const overflowActions = authorizedActions.slice(maxVisible);

  const computeMenuPosition = useCallback(() => {
    const btn = moreBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuW = menuRef.current?.offsetWidth || 192;
    const menuH = menuRef.current?.offsetHeight || overflowActions.length * 38 + 16;

    // Action column sits on the left side in RTL tables: anchor from button left & clamp inside viewport
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuW - 8));
    const flipUp = rect.bottom + menuH + 10 > window.innerHeight && rect.top > menuH + 10;
    const top = flipUp ? rect.top - menuH - 6 : rect.bottom + 6;

    setMenuPos({ top, left });
  }, [overflowActions.length]);

  useEffect(() => {
    if (!menuOpen) return;
    dismissAllTooltips();
    computeMenuPosition();
    const raf = requestAnimationFrame(computeMenuPosition);

    const handleOutsideMouseDown = (e) => {
      if (
        menuRef.current?.contains(e.target) ||
        moreBtnRef.current?.contains(e.target)
      ) {
        return;
      }
      setMenuOpen(false);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    const handleScrollOrResize = () => setMenuOpen(false);

    document.addEventListener('mousedown', handleOutsideMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handleOutsideMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [menuOpen, computeMenuPosition]);

  const justifyClass =
    align === 'end'
      ? 'justify-end'
      : align === 'start'
      ? 'justify-start'
      : 'justify-center';

  if (authorizedActions.length === 0) {
    return (
      <div className={`flex items-center ${justifyClass} h-8`}>
        <span className="text-slate-300 text-xs select-none">—</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center ${justifyClass} gap-1 h-8`}
      onClick={(e) => e.stopPropagation()}
    >
      {inlineActions.map((action) => {
        const Icon = action.icon;
        const variantClass =
          INLINE_VARIANT_STYLES[action.variant || 'default'] ||
          INLINE_VARIANT_STYLES.default;

        return (
          <ActionTooltip key={action.key} label={action.label}>
            <button
              type="button"
              disabled={action.disabled || action.loading}
              onClick={(e) => {
                e.stopPropagation();
                dismissAllTooltips();
                if (!action.disabled && !action.loading) {
                  action.onClick?.(e);
                }
              }}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors outline-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 ${variantClass}`}
            >
              {action.loading ? (
                <Loader2 size={15} className="animate-spin" />
              ) : Icon ? (
                <Icon size={16} />
              ) : null}
            </button>
          </ActionTooltip>
        );
      })}

      {overflowActions.length > 0 && (
        <>
          <ActionTooltip label={moreLabel} disabled={menuOpen}>
            <button
              ref={moreBtnRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={(e) => {
                e.stopPropagation();
                dismissAllTooltips();
                if (!menuOpen) computeMenuPosition();
                setMenuOpen((prev) => !prev);
              }}
              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors outline-none cursor-pointer shrink-0 ${
                menuOpen
                  ? 'bg-slate-100 text-slate-800'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
              }`}
            >
              <MoreHorizontal size={16} />
            </button>
          </ActionTooltip>

          {menuOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={menuRef}
                role="menu"
                dir="rtl"
                style={{
                  position: 'fixed',
                  top: `${menuPos.top}px`,
                  left: `${menuPos.left}px`,
                }}
                onClick={(e) => e.stopPropagation()}
                className="min-w-[188px] bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-[9998] font-sans"
              >
                {overflowActions.map((action, idx) => {
                  const Icon = action.icon;
                  const isDanger = action.variant === 'danger';
                  const needsDivider =
                    idx > 0 && (action.dividerBefore || isDanger);
                  const itemStyle =
                    MENU_ITEM_VARIANT_STYLES[action.variant || 'default'] ||
                    MENU_ITEM_VARIANT_STYLES.default;

                  return (
                    <React.Fragment key={action.key}>
                      {needsDivider && (
                        <div className="my-1 border-t border-slate-100" />
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        disabled={action.disabled || action.loading}
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissAllTooltips();
                          setMenuOpen(false);
                          if (!action.disabled && !action.loading) {
                            action.onClick?.(e);
                          }
                        }}
                        className={`w-full text-right px-3.5 py-2 text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${itemStyle}`}
                      >
                        {action.loading ? (
                          <Loader2 size={14} className="animate-spin shrink-0" />
                        ) : Icon ? (
                          <Icon
                            size={14}
                            className={`shrink-0 ${
                              isDanger
                                ? 'text-rose-500'
                                : action.variant === 'primary' || action.variant === 'print'
                                ? 'text-emerald-600'
                                : 'text-slate-400'
                            }`}
                          />
                        ) : null}
                        <span className="truncate">{action.label}</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>,
              document.body
            )}
        </>
      )}
    </div>
  );
}
