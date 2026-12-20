import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

/**
 * ActionTooltip — Portal-rendered hover/focus tooltip (`z-[9999]`).
 * Escapes `overflow-x-auto` / `overflow-hidden` table containers in RTL layouts
 * and flips below the trigger automatically when close to the top viewport edge.
 */
export default function ActionTooltip({ label, children, disabled = false }) {
  const [coords, setCoords] = useState(null);
  const triggerRef = useRef(null);
  const tooltipRef = useRef(null);

  const hide = useCallback(() => setCoords(null), []);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tipW = tooltipRef.current?.offsetWidth || Math.max(64, String(label || '').length * 7 + 20);
    const tipH = tooltipRef.current?.offsetHeight || 26;

    const placeBelow = rect.top < tipH + 14;
    const top = placeBelow ? rect.bottom + 7 : rect.top - tipH - 7;
    const rawLeft = rect.left + rect.width / 2 - tipW / 2;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - tipW - 8));

    setCoords({ top, left });
  }, [label]);

  const show = useCallback(() => {
    if (disabled || !label) return;
    updatePosition();
  }, [disabled, label, updatePosition]);

  useEffect(() => {
    if (!coords) return;
    // Refine horizontal centering once actual tooltip DOM width is measured
    const raf = requestAnimationFrame(updatePosition);
    const handleDismiss = () => setCoords(null);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [Boolean(coords), updatePosition]);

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
      show();
      child.props.onMouseEnter?.(e);
    },
    onMouseLeave: (e) => {
      hide();
      child.props.onMouseLeave?.(e);
    },
    onFocus: (e) => {
      show();
      child.props.onFocus?.(e);
    },
    onBlur: (e) => {
      hide();
      child.props.onBlur?.(e);
    },
    onClick: (e) => {
      hide();
      child.props.onClick?.(e);
    },
  });

  return (
    <>
      {mergedTrigger}
      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            dir="rtl"
            style={{ position: 'fixed', top: `${coords.top}px`, left: `${coords.left}px` }}
            className="bg-slate-900 text-white text-xs font-medium px-2.5 py-1 rounded-md shadow-lg whitespace-nowrap pointer-events-none z-[9999] select-none"
          >
            {label}
          </div>,
          document.body
        )}
    </>
  );
}
