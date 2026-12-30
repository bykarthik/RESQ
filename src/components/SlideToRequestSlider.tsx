import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronRight, Loader2 } from 'lucide-react';
import type { AmbulanceTierId } from '../types/dispatch';

export const TIER_EQUIPMENT_DETAILS: Record<
  AmbulanceTierId,
  {
    shortLabel: string;
    equipment: string;
    readinessLabel: string;
  }
> = {
  bls: {
    shortLabel: 'BLS',
    equipment: 'Basic First Aid · Oxygen · Stretcher',
    readinessLabel: 'Unit Ready',
  },
  als: {
    shortLabel: 'Cardiac ALS',
    equipment: 'Monitor, AED · Oxygen · Paramedic · Defibrillator',
    readinessLabel: 'Unit Ready',
  },
  icu: {
    shortLabel: 'ICU',
    equipment: 'Ventilator · ICU Doctor · Infusion Pumps · Life Support',
    readinessLabel: 'Unit Ready',
  },
};

export interface SlideToRequestSliderProps {
  label: string;
  fareLabel?: string;
  confirmingLabel?: string;
  disabled?: boolean;
  activeConfirming?: boolean;
  compact?: boolean;
  onConfirm: () => void;
}

export const SlideToRequestSlider: React.FC<SlideToRequestSliderProps> = ({
  label,
  fareLabel,
  confirmingLabel = 'Dispatching unit…',
  disabled = false,
  activeConfirming = false,
  compact = false,
  onConfirm,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const trailRef = useRef<HTMLSpanElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);

  const thumbSize = compact ? 44 : 48;
  const thumbHorizontalTotal = thumbSize + 8;

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startClientX: number;
    trackWidth: number;
    maxTravel: number;
    dx: number;
    rafId: number | null;
    pendingClientX: number | null;
  }>({
    active: false,
    pointerId: null,
    startClientX: 0,
    trackWidth: 380,
    maxTravel: 380 - thumbHorizontalTotal,
    dx: 0,
    rafId: null,
    pendingClientX: null,
  });

  const resetTimerRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);
  const activeConfirmingRef = useRef(activeConfirming);
  activeConfirmingRef.current = activeConfirming;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const [isDragging, setIsDragging] = useState(false);
  const [internalConfirmed, setInternalConfirmed] = useState(false);

  const confirmed = internalConfirmed || activeConfirming;

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const applyPositions = useCallback(
    (dx: number, trackWidth: number, maxTravel: number, animate: boolean) => {
      const thumbEl = thumbRef.current;
      const trailEl = trailRef.current;
      const transitionValue = animate
        ? 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';

      if (thumbEl) {
        thumbEl.style.transition = transitionValue;
        thumbEl.style.transform = `translate3d(${dx}px, 0, 0)`;
      }
      if (trailEl) {
        trailEl.style.transition = transitionValue;
        if (dx <= 0.5) {
          trailEl.style.transform = 'translate3d(-100%, 0, 0)';
        } else {
          const coveredSpan = Math.max(1, trackWidth - thumbSize / 2);
          const ratio = Math.min(1, Math.max(0, dx / Math.max(1, maxTravel)));
          const trailX = -coveredSpan + ratio * coveredSpan;
          trailEl.style.transform = `translate3d(${trailX}px, 0, 0)`;
        }
      }
    },
    [thumbSize]
  );

  const resetSliderToOrigin = useCallback(() => {
    const rect = trackRef.current?.getBoundingClientRect();
    const width = rect?.width && rect.width > 0 ? rect.width : dragRef.current.trackWidth;
    const maxTravel = Math.max(1, width - thumbHorizontalTotal);
    dragRef.current.trackWidth = width;
    dragRef.current.maxTravel = maxTravel;
    dragRef.current.dx = 0;
    triggeredRef.current = false;
    setInternalConfirmed(false);
    applyPositions(0, width, maxTravel, true);
  }, [applyPositions, thumbHorizontalTotal]);

  const triggerDispatch = useCallback(() => {
    if (triggeredRef.current || disabledRef.current) return;
    triggeredRef.current = true;
    const rect = trackRef.current?.getBoundingClientRect();
    const width = rect?.width && rect.width > 0 ? rect.width : dragRef.current.trackWidth;
    const maxTravel = Math.max(1, width - thumbHorizontalTotal);
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    dragRef.current.trackWidth = width;
    dragRef.current.maxTravel = maxTravel;
    dragRef.current.dx = maxTravel;
    setIsDragging(false);
    setInternalConfirmed(true);
    applyPositions(maxTravel, width, maxTravel, true);

    onConfirm();

    clearResetTimer();
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      if (!activeConfirmingRef.current && !disabledRef.current) {
        resetSliderToOrigin();
      }
    }, 550);
  }, [applyPositions, clearResetTimer, onConfirm, resetSliderToOrigin, thumbHorizontalTotal]);

  useEffect(() => {
    if (activeConfirming) {
      clearResetTimer();
      const rect = trackRef.current?.getBoundingClientRect();
      const width = rect?.width && rect.width > 0 ? rect.width : dragRef.current.trackWidth;
      const maxTravel = Math.max(1, width - thumbHorizontalTotal);
      dragRef.current.trackWidth = width;
      dragRef.current.maxTravel = maxTravel;
      applyPositions(maxTravel, width, maxTravel, true);
      return;
    }

    if (!disabled && triggeredRef.current) {
      clearResetTimer();
      resetSliderToOrigin();
    }
  }, [activeConfirming, applyPositions, clearResetTimer, disabled, resetSliderToOrigin, thumbHorizontalTotal]);

  useEffect(() => {
    return () => {
      if (dragRef.current.rafId !== null) {
        window.cancelAnimationFrame(dragRef.current.rafId);
      }
      clearResetTimer();
    };
  }, [clearResetTimer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || confirmed || triggeredRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const trackEl = trackRef.current;
    if (!trackEl) return;

    const rect = trackEl.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const startedOnThumb = thumbRef.current?.contains(e.target as Node) ?? false;
    if (!startedOnThumb && localX > thumbSize + 20) return;

    const maxTravel = Math.max(1, rect.width - thumbHorizontalTotal);
    dragRef.current.active = true;
    dragRef.current.pointerId = e.pointerId;
    dragRef.current.startClientX = e.clientX;
    dragRef.current.trackWidth = rect.width;
    dragRef.current.maxTravel = maxTravel;
    dragRef.current.dx = 0;
    dragRef.current.pendingClientX = e.clientX;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture error on synthetic events
    }

    setIsDragging(true);
    applyPositions(0, rect.width, maxTravel, false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId || triggeredRef.current) {
      return;
    }

    state.pendingClientX = e.clientX;
    if (state.rafId !== null) return;

    state.rafId = window.requestAnimationFrame(() => {
      state.rafId = null;
      if (!state.active || state.pendingClientX === null || triggeredRef.current) {
        return;
      }
      const nextDx = Math.max(
        0,
        Math.min(state.maxTravel, state.pendingClientX - state.startClientX)
      );
      state.dx = nextDx;
      applyPositions(nextDx, state.trackWidth, state.maxTravel, false);

      if (nextDx / state.maxTravel >= 0.9) {
        triggerDispatch();
      }
    });
  };

  const finishDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    committed: boolean
  ) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    if (state.rafId !== null) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if capture was already released
    }

    const finalDx = Math.max(
      0,
      Math.min(state.maxTravel, e.clientX - state.startClientX)
    );
    state.active = false;
    state.pointerId = null;
    state.pendingClientX = null;
    setIsDragging(false);

    if (committed && !triggeredRef.current && finalDx / state.maxTravel >= 0.78) {
      triggerDispatch();
      return;
    }

    if (!triggeredRef.current) {
      state.dx = 0;
      applyPositions(0, state.trackWidth, state.maxTravel, true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || confirmed) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault();
      triggerDispatch();
    }
  };

  const fullAriaLabel = fareLabel ? `${label} · ${fareLabel}` : label;

  return (
    <>
      <style>{`
        @keyframes resqSlideShimmer {
          0% { background-position: 180% 0; }
          100% { background-position: -80% 0; }
        }
        .resq-slide-shimmer {
          background-image: linear-gradient(
            90deg,
            rgba(226, 232, 240, 0.74) 0%,
            rgba(248, 250, 252, 0.90) 38%,
            #FFFFFF 50%,
            rgba(248, 250, 252, 0.90) 62%,
            rgba(226, 232, 240, 0.74) 100%
          );
          background-size: 220% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          -webkit-text-fill-color: transparent;
          animation: resqSlideShimmer 3s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .resq-slide-shimmer {
            animation: none !important;
            background-image: none !important;
            color: #F8FAFC !important;
            -webkit-text-fill-color: #F8FAFC !important;
          }
        }
      `}</style>
      <div
        ref={trackRef}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={fullAriaLabel}
        aria-disabled={disabled || confirmed}
        aria-pressed={confirmed}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, true)}
        onPointerCancel={(e) => finishDrag(e, false)}
        onLostPointerCapture={(e) => finishDrag(e, false)}
        onKeyDown={handleKeyDown}
        style={{
          background:
            'linear-gradient(180deg, rgba(11, 15, 23, 0.92) 0%, rgba(22, 31, 48, 0.96) 100%)',
          backdropFilter: 'blur(18px) saturate(150%)',
          WebkitBackdropFilter: 'blur(18px) saturate(150%)',
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 28px -8px rgba(15,23,42,0.42)',
        }}
        className={`group relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-full border border-white/15 select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] focus-visible:ring-offset-2 ${
          compact
            ? 'h-[52px] focus-visible:ring-offset-white'
            : 'h-[56px] max-w-none sm:max-w-[440px] focus-visible:ring-offset-[#C8D3E0]'
        } ${
          disabled || confirmed ? 'cursor-wait opacity-90' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        {/* Subtle dark-glass inner highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background:
              'radial-gradient(90% 100% at 50% 0%, rgba(255,255,255,0.1) 0%, transparent 65%)',
          }}
        />

        {/* Dynamic Tier Slide Prompt + Fare */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-3.5 z-[5] flex items-center justify-center transition-opacity duration-150 ${
            compact ? 'left-[54px]' : 'left-[58px]'
          } ${confirmed ? 'opacity-0' : 'opacity-100'}`}
        >
          <span
            className={`inline-flex max-w-full items-center justify-center gap-1 truncate font-semibold tracking-[-0.01em] whitespace-nowrap ${
              compact ? 'text-[12px] sm:text-[13px]' : 'text-[12.5px] sm:text-[13.5px]'
            }`}
          >
            <span className="resq-slide-shimmer truncate">{label}</span>
            {fareLabel && (
              <span className="shrink-0 font-bold tabular-nums text-[#34D399]">
                · {fareLabel}
              </span>
            )}
          </span>
        </span>

        {/* Dynamic emerald fill trail synced 1:1 with thumb */}
        <span
          ref={trailRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-full"
          style={{
            background: 'linear-gradient(90deg, #065F46 0%, #059669 62%, #10B981 100%)',
            boxShadow: '0 0 18px rgba(16, 185, 129, 0.48)',
            transform: 'translate3d(-100%, 0, 0)',
            willChange: 'transform',
          }}
        />

        {/* Confirmed dispatch readout */}
        {confirmed && (
          <span
            aria-hidden="true"
            className="resq-fade-in pointer-events-none absolute inset-y-0 left-4 right-[56px] z-20 flex items-center justify-center gap-2 overflow-hidden text-[13px] sm:text-[13.5px] font-semibold text-white whitespace-nowrap"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white" aria-hidden="true" />
            <span className="min-w-0 truncate">{confirmingLabel}</span>
          </span>
        )}

        {/* Tactile circular slide thumb */}
        <span
          ref={thumbRef}
          aria-hidden="true"
          className={`absolute inset-y-1 left-1 z-30 flex items-center justify-center rounded-full shadow-[0_4px_14px_rgba(0,0,0,0.34)] ring-1 transition-colors duration-150 ${
            compact ? 'h-[44px] w-[44px]' : 'h-[48px] w-[48px]'
          } ${
            confirmed
              ? 'bg-white text-[#047857] ring-white'
              : isDragging
                ? 'bg-white text-[#0F172A] ring-white'
                : 'bg-white/95 text-[#0F172A] ring-white/85 group-hover:bg-white'
          }`}
          style={{
            transform: 'translate3d(0, 0, 0)',
            willChange: 'transform',
          }}
        >
          {confirmed ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#059669]" aria-hidden="true" />
          ) : (
            <span className="inline-flex items-center">
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              <ChevronRight className="-ml-1.5 h-3.5 w-3.5 opacity-60 shrink-0" aria-hidden="true" />
            </span>
          )}
        </span>
      </div>
    </>
  );
};
