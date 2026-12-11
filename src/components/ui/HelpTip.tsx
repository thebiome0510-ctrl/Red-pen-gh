import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';

interface HelpTipProps {
  title: string;
  body: string;
  label?: string;
  onDarkSurface?: boolean;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  arrowLeft: number;
  placement: 'above' | 'below';
}

export function HelpTip({
  title,
  body,
  label,
  onDarkSurface = false,
}: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();

  const updatePosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const width = Math.min(320, vw - margin * 2);

    const centerX = rect.left + rect.width / 2;
    const rawLeft = centerX - width / 2;
    const clampedLeft = Math.max(margin, Math.min(vw - width - margin, rawLeft));
    const arrowLeft = Math.max(16, Math.min(width - 24, centerX - clampedLeft - 6));

    const popoverHeight = popoverRef.current?.offsetHeight ?? 148;
    const spaceBelow = vh - rect.bottom;
    const placement: 'above' | 'below' =
      spaceBelow < popoverHeight + 18 && rect.top > popoverHeight + 18 ? 'above' : 'below';

    const top =
      placement === 'below'
        ? Math.min(vh - popoverHeight - margin, rect.bottom + 8)
        : Math.max(margin, rect.top - popoverHeight - 8);

    setCoords({
      top,
      left: clampedLeft,
      width,
      arrowLeft,
      placement,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition, { passive: true });
    window.addEventListener('scroll', handleReposition, { passive: true, capture: true });

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, { capture: true });
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={label ?? `Explain ${title}`}
        className={`min-w-[44px] min-h-[44px] -my-2 -mx-1 inline-flex items-center justify-center rounded-full active:scale-[0.97] transition-transform duration-100 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] ${
          onDarkSurface
            ? 'text-slate-200 hover:text-white hover:bg-white/10'
            : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-200/70'
        }`}
      >
        <HelpCircle className="w-[18px] h-[18px]" aria-hidden="true" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
            style={
              coords
                ? {
                    top: `${coords.top}px`,
                    left: `${coords.left}px`,
                    width: `${coords.width}px`,
                  }
                : { top: '80px', left: '12px', width: 'calc(100vw - 24px)', maxWidth: '320px' }
            }
            className="fixed z-[75] bg-[#0F172A] text-white rounded-2xl border border-white/15 shadow-2xl p-4"
          >
            {coords && (
              <span
                aria-hidden="true"
                style={{ left: `${coords.arrowLeft}px` }}
                className={`absolute w-3 h-3 bg-[#0F172A] border-white/15 rotate-45 ${
                  coords.placement === 'below'
                    ? '-top-1.5 border-l border-t'
                    : '-bottom-1.5 border-r border-b'
                }`}
              />
            )}

            <div className="flex items-start justify-between gap-2">
              <h3
                id={titleId}
                className="text-sm font-bold text-white leading-snug pt-1"
              >
                {title}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                aria-label={`Close ${title} explanation`}
                className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 rounded-xl text-slate-200 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 active:scale-[0.97] transition-transform duration-100"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed mt-1">
              {body}
            </p>
          </div>,
          document.body
        )}
    </>
  );
}
