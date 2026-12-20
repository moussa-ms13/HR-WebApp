import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

const HOVER_DELAY_MS = 120;

// ── Module-Level Singleton Registry ──────────────────────────
// Mathematically guarantees at most ONE tooltip timer or open tooltip
// can ever exist across the entire application at any instant.
let activeCloseFn = null;
let activeTimerId = null;
let activeInstanceId = null;

export function dismissAllTooltips() {
  if (activeTimerId !== null) {
    clearTimeout(activeTimerId);
    activeTimerId = null;
  }
  const closeFn = activeCloseFn;
  activeCloseFn = null;
  activeInstanceId = null;
  if (typeof closeFn === 'function') {
    closeFn();
  }
}

/**
 * ActionTooltip — Portal-rendered hover/keyboard-focus tooltip.
 * Uses a module-level singleton controller so fast mouse sweeps across
 * table rows or clicks on action / overflow buttons never leave multiple
 * or stuck tooltips on screen.
 */
export default function ActionTooltip({ label, children, disabled = false }) {
  const [coords, setCoords] = useState(null);
  const instanceIdRef = useRef(Symbol('ActionTooltip'));
  const triggerRef = useRef(null);
  const tooltipRef = useRef(null);
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const closeSelf = useCallback(() => {
    if (activeInstanceId === instanceIdRef.current) {
      if (activeTimerId !== null) {
        clearTimeout(activeTimerId);
        activeTimerId = null;
      }
      activeCloseFn = null;
      activeInstanceId = null;
    }
    setCoords((prev) => (prev === null ? null : null));
  }, []);

  const computeCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || !document.body.contains(el)) {
      closeSelf();
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      closeSelf();
      return;
    }
    const tipW =
      tooltipRef.current?.offsetWidth ||
      Math.max(64, String(label || '').length * 7 + 20);
    const tipH = tooltipRef.current?.offsetHeight || 26;

    const placeBelow = rect.top < tipH + 14;
    const top = placeBelow ? rect.bottom + 7 : rect.top - tipH - 7;
    const rawLeft = rect.left + rect.width / 2 - tipW / 2;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - tipW - 8));

    setCoords({ top, left });
  }, [label, closeSelf]);

  const openNow = useCallback(() => {
    if (disabledRef.current || !label) return;
    dismissAllTooltips();
    activeInstanceId = instanceIdRef.current;
    activeCloseFn = () => setCoords(null);
    computeCoords();
  }, [label, computeCoords]);

  const scheduleOpen = useCallback(() => {
    if (disabledRef.current || !label) return;
    dismissAllTooltips();
    activeInstanceId = instanceIdRef.current;
    activeCloseFn = () => setCoords(null);
    activeTimerId = setTimeout(() => {
      activeTimerId = null;
      if (activeInstanceId !== instanceIdRef.current) return;
      if (disabledRef.current || !triggerRef.current || !document.body.contains(triggerRef.current)) {
        dismissAllTooltips();
        return;
      }
      computeCoords();
    }, HOVER_DELAY_MS);
  }, [label, computeCoords]);

  // Immediately close if `disabled` flips to true (e.g. `•••` dropdown opens)
  useEffect(() => {
    if (disabled) {
      closeSelf();
    }
  }, [disabled, closeSelf]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      closeSelf();
    };
  }, [closeSelf]);

  // Global safety net listeners while open
  useEffect(() => {
    if (!coords) return;
    const raf = requestAnimationFrame(computeCoords);

    const handleGlobalDismiss = () => dismissAllTooltips();
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') dismissAllTooltips();
    };

    window.addEventListener('scroll', handleGlobalDismiss, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', handleGlobalDismiss);
    window.addEventListener('pointerdown', handleGlobalDismiss, { capture: true });
    window.addEventListener('blur', handleGlobalDismiss);
    window.addEventListener('keydown', handleKeyDown, { capture: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', handleGlobalDismiss, { capture: true });
      window.removeEventListener('resize', handleGlobalDismiss);
      window.removeEventListener('pointerdown', handleGlobalDismiss, { capture: true });
      window.removeEventListener('blur', handleGlobalDismiss);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [Boolean(coords), computeCoords]);

  if (!label) return children;

  const child = React.Children.only(children);
  const mergedTrigger = React.cloneElement(child, {
    ref: (node) => {
      triggerRef.current = node;
      const { ref } = child;
      if (typeof ref === 'function') ref(node);
      else if (ref && typeof ref === 'object') ref.current = node;
    },
    'aria-label': child.props['aria-label'] || label,
    onMouseEnter: (e) => {
      scheduleOpen();
      child.props.onMouseEnter?.(e);
    },
    onMouseLeave: (e) => {
      closeSelf();
      child.props.onMouseLeave?.(e);
    },
    onPointerLeave: (e) => {
      closeSelf();
      child.props.onPointerLeave?.(e);
    },
    onPointerDown: (e) => {
      dismissAllTooltips();
      child.props.onPointerDown?.(e);
    },
    onFocus: (e) => {
      // Only show tooltip on keyboard navigation (:focus-visible), NEVER on mouse click focus
      try {
        if (e.currentTarget?.matches?.(':focus-visible')) {
          openNow();
        }
      } catch (_) {}
      child.props.onFocus?.(e);
    },
    onBlur: (e) => {
      closeSelf();
      child.props.onBlur?.(e);
    },
    onClick: (e) => {
      dismissAllTooltips();
      child.props.onClick?.(e);
    },
  });

  return (
    <>
      {mergedTrigger}
      {coords &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            dir="rtl"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
            }}
            className="bg-slate-900 text-white text-xs font-medium px-2.5 py-1 rounded-md shadow-lg whitespace-nowrap pointer-events-none select-none z-[9995]"
          >
            {label}
          </div>,
          document.body
        )}
    </>
  );
}
