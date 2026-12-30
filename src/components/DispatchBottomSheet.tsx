import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { TIER_CATALOG } from '../services/dispatchService';
import type { UserPrivateProfile } from '../services/userProfileService';
import type {
  AmbulanceTier,
  AmbulanceTierId,
  DispatchStage,
  HospitalResult,
  RouteTelemetry,
} from '../types/dispatch';
import { AmbulanceVehicleIcon } from './AmbulanceVehicleIcon';
import {
  SlideToRequestSlider,
  TIER_EQUIPMENT_DETAILS,
} from './SlideToRequestSlider';

export const AMBULANCE_TIERS: AmbulanceTier[] = [
  TIER_CATALOG.bls,
  TIER_CATALOG.als,
  TIER_CATALOG.icu,
];

interface DispatchBottomSheetProps {
  pickupLabel: string;
  pickupWarning?: string | null;
  gpsError?: string | null;
  dispatchError?: string | null;
  onOpenPickupSearch: () => void;
  hospitals: HospitalResult[];
  hospitalsLoading: boolean;
  hospitalsError: string | null;
  onRetryHospitals: () => void;
  selectedHospital: HospitalResult | null;
  onSelectHospital: (hospital: HospitalResult) => void;
  selectedTier: AmbulanceTierId;
  onSelectTier: (tier: AmbulanceTierId) => void;
  routeTelemetry: RouteTelemetry | null;
  routeError: string | null;
  dispatchStage: DispatchStage;
  isSubmittingDispatch?: boolean;
  assignedUnitCode?: string;
  assignedVehiclePlate?: string;
  onRequestDispatch: () => void;
  onConfirmArrival?: () => void;
  onCompleteHandoff?: () => void;
  onStartNewRequest?: () => void;
  onBackToHome?: () => void;
  onCancelDispatch: () => void;
  profile: UserPrivateProfile | null;
  onOpenProfile: () => void;
  unitEtaSeconds: number;
  dispatchPin: string;
  collapsed: boolean;
  onToggleCollapse: (next?: boolean) => void;
}

const DRAG_THRESHOLD_PX = 60;
const FLICK_MIN_DISTANCE_PX = 24;
const FLICK_VELOCITY_PX_PER_MS = 0.35;
const DRAG_SLOP_PX = 6;
const SNAP_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export const DispatchBottomSheet: React.FC<DispatchBottomSheetProps> = ({
  pickupLabel,
  pickupWarning,
  gpsError,
  dispatchError,
  onOpenPickupSearch,
  hospitals,
  hospitalsLoading,
  hospitalsError,
  onRetryHospitals,
  selectedHospital,
  onSelectHospital,
  selectedTier,
  onSelectTier,
  routeTelemetry,
  routeError,
  dispatchStage,
  isSubmittingDispatch = false,
  assignedUnitCode,
  assignedVehiclePlate,
  onRequestDispatch,
  onConfirmArrival,
  onCompleteHandoff,
  onStartNewRequest,
  onBackToHome,
  onCancelDispatch,
  profile,
  onOpenProfile,
  unitEtaSeconds,
  dispatchPin,
  collapsed,
  onToggleCollapse,
}) => {
  const [hospitalListOpen, setHospitalListOpen] = useState(false);
  const [dragTranslateY, setDragTranslateY] = useState(0);
  const [collapsedLiftPx, setCollapsedLiftPx] = useState(0);
  const [isDraggingHandle, setIsDraggingHandle] = useState(false);
  const [isSnappingCollapse, setIsSnappingCollapse] = useState(false);
  const sheetRef = useRef<HTMLElement | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    dy: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
    dy: 0,
    moved: false,
  });

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setDragTranslateY(0);
    setCollapsedLiftPx(0);
    setIsDraggingHandle(false);
  }, [collapsed]);

  const activeTierObj =
    AMBULANCE_TIERS.find((t) => t.id === selectedTier) ?? AMBULANCE_TIERS[1];

  const displayUnitCode = assignedUnitCode || activeTierObj.code;
  const displayPlate = assignedVehiclePlate || activeTierObj.vehiclePlate;
  const destinationName = selectedHospital?.name ?? 'Nearest Emergency Center';

  const formatDistanceKm = (meters: number): string => {
    const km = meters / 1000;
    if (!Number.isFinite(km) || km <= 0) return '0.1';
    return km < 0.1 ? '0.1' : km.toFixed(1);
  };

  const resolvedDistMeters =
    routeTelemetry?.distanceMeters && routeTelemetry.distanceMeters > 0
      ? routeTelemetry.distanceMeters
      : selectedHospital && selectedHospital.straightLineMeters > 0
        ? selectedHospital.straightLineMeters
        : null;

  const hospitalEtaMins = routeTelemetry?.durationMillis
    ? Math.max(1, Math.round(routeTelemetry.durationMillis / 60000))
    : selectedHospital
      ? Math.max(1, Math.round(selectedHospital.straightLineMeters / 420))
      : null;
  const hospitalDistKm =
    resolvedDistMeters !== null ? formatDistanceKm(resolvedDistMeters) : null;

  const etaMinDisplay = Math.max(1, Math.ceil(unitEtaSeconds / 60));
  const initialEtaTotal = activeTierObj.etaMinutes * 60;
  const progressPct =
    dispatchStage === 'arrived' || dispatchStage === 'completed'
      ? 100
      : dispatchStage === 'assigned'
        ? 15
        : Math.min(
            96,
            Math.max(
              18,
              Math.round(((initialEtaTotal - unitEtaSeconds) / initialEtaTotal) * 100)
            )
          );

  const isEnRouteOrAssigned =
    dispatchStage === 'assigned' || dispatchStage === 'en_route';
  const isActiveEmergency =
    dispatchStage === 'searching' ||
    isEnRouteOrAssigned ||
    dispatchStage === 'arrived';

  const clearSnapTimer = () => {
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    setIsSnappingCollapse(false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearSnapTimer();
    const now = performance.now();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
      dy: 0,
      moved: false,
    };
    setIsDraggingHandle(true);
    setDragTranslateY(0);
    setCollapsedLiftPx(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    const instantVelocity = (e.clientY - state.lastY) / dt;
    state.velocityY = state.velocityY * 0.4 + instantVelocity * 0.6;
    state.lastY = e.clientY;
    state.lastTime = now;

    const dy = e.clientY - state.startY;
    state.dy = dy;
    if (Math.abs(dy) > DRAG_SLOP_PX) {
      state.moved = true;
    }

    if (!collapsed) {
      const sheetHeight = sheetRef.current?.offsetHeight ?? 440;
      const maxDown = Math.max(180, sheetHeight - 56);
      const nextY =
        dy >= 0 ? Math.min(dy, maxDown) : Math.max(-14, dy * 0.16);
      setDragTranslateY(nextY);
    } else {
      if (dy <= 0) {
        setCollapsedLiftPx(Math.min(160, -dy));
        setDragTranslateY(0);
      } else {
        setCollapsedLiftPx(0);
        setDragTranslateY(Math.min(14, dy * 0.18));
      }
    }
  };

  const finishHandleDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    committed: boolean
  ) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const { dy, velocityY, moved } = state;
    dragRef.current = {
      active: false,
      pointerId: null,
      startY: 0,
      lastY: 0,
      lastTime: 0,
      velocityY: 0,
      dy: 0,
      moved: false,
    };

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer capture already ended
    }

    setIsDraggingHandle(false);

    if (moved) {
      suppressClickUntilRef.current = Date.now() + 350;
      if (committed) {
        if (
          !collapsed &&
          (dy >= DRAG_THRESHOLD_PX ||
            (dy >= FLICK_MIN_DISTANCE_PX && velocityY > FLICK_VELOCITY_PX_PER_MS))
        ) {
          const sheetHeight = sheetRef.current?.offsetHeight ?? 420;
          const snapDownPx = Math.max(dy, Math.min(340, Math.max(140, sheetHeight - 96)));
          setIsSnappingCollapse(true);
          setDragTranslateY(snapDownPx);
          snapTimerRef.current = window.setTimeout(() => {
            snapTimerRef.current = null;
            setIsSnappingCollapse(false);
            setDragTranslateY(0);
            onToggleCollapse(true);
          }, 210);
          return;
        }

        if (
          collapsed &&
          (-dy >= DRAG_THRESHOLD_PX ||
            (-dy >= FLICK_MIN_DISTANCE_PX && velocityY < -FLICK_VELOCITY_PX_PER_MS))
        ) {
          setCollapsedLiftPx(0);
          setDragTranslateY(0);
          onToggleCollapse(false);
          return;
        }
      }
    }

    setDragTranslateY(0);
    setCollapsedLiftPx(0);
  };

  const handleBarClick = () => {
    if (Date.now() < suppressClickUntilRef.current || isSnappingCollapse) return;
    clearSnapTimer();
    setDragTranslateY(0);
    setCollapsedLiftPx(0);
    onToggleCollapse(!collapsed);
  };

  return (
    <section
      ref={sheetRef}
      aria-label={
        isActiveEmergency ? 'Live Dispatch Status' : 'Request RESQ Ambulance'
      }
      style={{
        transform: `translateY(${dragTranslateY}px)`,
        paddingBottom:
          collapsed && collapsedLiftPx > 0
            ? `calc(1rem + env(safe-area-inset-bottom) + ${collapsedLiftPx}px)`
            : undefined,
        transition: isDraggingHandle
          ? 'none'
          : `transform ${isSnappingCollapse ? 210 : 300}ms ${SNAP_EASING}, padding-bottom 280ms ${SNAP_EASING}`,
        willChange: 'transform',
      }}
      className="flex w-full flex-col max-h-[85dvh] lg:max-h-[calc(100dvh-100px)] overflow-hidden rounded-t-[24px] lg:rounded-2xl border-t border-slate-200/80 lg:border lg:border-slate-200/80 bg-white text-[#0F172A] shadow-[0_-10px_30px_rgba(15,23,42,0.22)] px-3 sm:px-5 pt-1 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:px-5 lg:pt-2.5 lg:pb-4"
    >
      {/* Draggable & Tappable Sheet Grab Handle */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={!collapsed}
        aria-label={
          collapsed ? 'Show dispatch options' : 'Slide down for full map'
        }
        onClick={handleBarClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            clearSnapTimer();
            onToggleCollapse(!collapsed);
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishHandleDrag(e, true)}
        onPointerCancel={(e) => finishHandleDrag(e, false)}
        onLostPointerCapture={(e) => finishHandleDrag(e, false)}
        className="-mx-3 px-3 sm:-mx-5 sm:px-5 flex min-h-[48px] shrink-0 flex-col items-center justify-center py-2 touch-none select-none cursor-grab active:cursor-grabbing rounded-t-[20px]"
      >
        <div className="pointer-events-none h-1 w-10 rounded-full bg-[#CBD5E1]" />
        <span className="pointer-events-none mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#334155] transition-colors">
          {collapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-[#047857]" aria-hidden="true" />
              <span>Show dispatch options</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Slide down for full map</span>
            </>
          )}
        </span>
      </div>

      {collapsed ? (
        /* Collapsed Mini Summary Bar */
        <div className="shrink-0 space-y-2 pt-1 pb-1">
          {dispatchError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]"
            >
              <AlertTriangle
                className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#E11920]"
                aria-hidden="true"
              />
              <span>{dispatchError}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onToggleCollapse()}
            className="min-w-0 min-h-[44px] flex-1 text-left cursor-pointer"
          >
            {isEnRouteOrAssigned ? (
              <>
                <p className="truncate text-[14.5px] font-semibold tabular-nums text-[#0F172A]">
                  {dispatchStage === 'assigned'
                    ? `Unit assigned · PIN ${dispatchPin}`
                    : `Arriving in ${etaMinDisplay} min · PIN ${dispatchPin}`}
                </p>
                <p className="truncate text-[12px] text-[#475569]">
                  {displayUnitCode} → {destinationName}
                </p>
              </>
            ) : dispatchStage === 'arrived' ? (
              <>
                <p className="truncate text-[14.5px] font-semibold tabular-nums text-[#047857]">
                  Ambulance arrived · PIN {dispatchPin}
                </p>
                <p className="truncate text-[12px] text-[#475569]">
                  {displayUnitCode} ({displayPlate}) at {pickupLabel}
                </p>
              </>
            ) : dispatchStage === 'completed' ? (
              <>
                <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                  Handoff completed
                </p>
                <p className="truncate text-[12px] text-[#475569]">
                  {destinationName}
                </p>
              </>
            ) : (
              <>
                <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                  {pickupLabel} → {destinationName}
                </p>
                <p className="truncate text-[12px] tabular-nums text-[#475569]">
                  {activeTierObj.name} · {activeTierObj.rateLabel}
                  {hospitalEtaMins !== null ? ` · ${hospitalEtaMins} min` : ''}
                </p>
              </>
            )}
          </button>

          {dispatchStage === 'completed' ? (
            <button
              type="button"
              onClick={onStartNewRequest}
              className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.98] cursor-pointer"
            >
              New Request
            </button>
          ) : !isEnRouteOrAssigned && dispatchStage !== 'arrived' ? (
            <button
              type="button"
              onClick={onRequestDispatch}
              disabled={dispatchStage === 'searching' || isSubmittingDispatch}
              className="h-11 shrink-0 whitespace-nowrap rounded-xl bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {dispatchStage === 'searching' ? 'Dispatching…' : 'Request'}
            </button>
          ) : null}
          </div>
        </div>
      ) : (
        /* Expanded Sheet Layout: Scrollable Middle + Pinned Footer */
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {dispatchError && (
            <div
              role="alert"
              className="mb-2.5 shrink-0 flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] text-[#991B1B]"
            >
              <AlertTriangle
                className="h-4 w-4 shrink-0 mt-0.5 text-[#E11920]"
                aria-hidden="true"
              />
              <span>{dispatchError}</span>
            </div>
          )}

          {isEnRouteOrAssigned ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pt-1 pr-0.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
                      {dispatchStage === 'assigned'
                        ? 'Unit Assigned'
                        : 'En Route To Pickup'}
                    </span>
                    <h2 className="text-[20px] font-semibold tracking-tight text-[#0F172A] tabular-nums">
                      {dispatchStage === 'assigned'
                        ? `${displayUnitCode} assigned`
                        : `Arriving in ${etaMinDisplay} min`}
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] text-[#475569]">
                      {activeTierObj.name} · {activeTierObj.crewSummary}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-right shrink-0">
                    <span className="block text-[10px] font-medium text-[#047857]">PIN</span>
                    <span className="text-[14px] font-bold tracking-wider text-[#047857] tabular-nums">
                      {dispatchPin}
                    </span>
                  </div>
                </div>

                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-full bg-[#059669] transition-[width] duration-700 ease-linear"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <AmbulanceVehicleIcon tier={selectedTier} active variant="light" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        {displayPlate}
                      </p>
                      <p className="truncate text-[12.5px] tabular-nums text-[#475569]">
                        {displayUnitCode} · {pickupLabel}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#E2E8F0] pt-1 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate tabular-nums text-[#475569]">
                      To <strong className="font-semibold text-[#0F172A]">{destinationName}</strong>
                      {hospitalEtaMins !== null ? ` · ${hospitalEtaMins} min` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="inline-flex min-h-[44px] items-center font-semibold text-[#047857] hover:underline shrink-0 cursor-pointer"
                    >
                      {profile?.bloodGroup && profile.bloodGroup !== 'Unknown'
                        ? `ID · ${profile.bloodGroup}`
                        : 'Medical ID'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="shrink-0 pt-3 space-y-1">
                {onConfirmArrival && (
                  <button
                    type="button"
                    onClick={onConfirmArrival}
                    className="h-11 w-full whitespace-nowrap rounded-xl bg-[#0F172A] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                  >
                    Mark arrived
                  </button>
                )}

                <button
                  type="button"
                  onClick={onCancelDispatch}
                  className="flex min-h-[44px] w-full items-center justify-center text-center text-[13px] font-medium text-[#B91C1C] hover:text-[#991B1B] transition-colors cursor-pointer"
                >
                  Cancel dispatch
                </button>
              </div>
            </>
          ) : dispatchStage === 'arrived' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pt-1 pr-0.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#047857]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                      <span>On Scene</span>
                    </span>
                    <h2 className="text-[20px] font-semibold tracking-tight text-[#0F172A]">
                      Ambulance arrived
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] tabular-nums text-[#475569]">
                      Share PIN {dispatchPin} with paramedics · {displayUnitCode}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-right shrink-0">
                    <span className="block text-[10px] font-medium text-[#047857]">PIN</span>
                    <span className="text-[14px] font-bold tracking-wider text-[#047857] tabular-nums">
                      {dispatchPin}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <AmbulanceVehicleIcon tier={selectedTier} active variant="light" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#0F172A]">
                        {displayPlate}
                      </p>
                      <p className="truncate text-[12.5px] text-[#475569]">
                        Pickup: {pickupLabel}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-1 flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="truncate text-[#475569]">
                      Hospital: <strong className="font-semibold text-[#0F172A]">{destinationName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="inline-flex min-h-[44px] items-center font-semibold text-[#047857] hover:underline shrink-0 cursor-pointer"
                    >
                      Medical ID
                    </button>
                  </div>
                </div>
              </div>

              {onCompleteHandoff && (
                <div className="shrink-0 pt-3">
                  <button
                    type="button"
                    onClick={onCompleteHandoff}
                    className="h-11 w-full rounded-xl bg-[#0F172A] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                  >
                    Complete handoff
                  </button>
                </div>
              )}
            </>
          ) : dispatchStage === 'completed' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3.5 pt-1 pr-0.5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#A7F3D0] bg-[#ECFDF5] text-[#059669] shrink-0">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[18px] font-semibold tracking-tight text-[#0F172A]">
                      Hospital handoff complete
                    </h2>
                    <p className="mt-0.5 truncate text-[13px] tabular-nums text-[#475569]">
                      {displayUnitCode} ({displayPlate}) · {destinationName}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-[12.5px] tabular-nums text-[#334155] space-y-1">
                  <p className="truncate">
                    <span className="text-[#64748B]">Pickup:</span> {pickupLabel}
                  </p>
                  <p className="truncate">
                    <span className="text-[#64748B]">Hospital:</span> {destinationName}
                  </p>
                  <p>
                    <span className="text-[#64748B]">Dispatch PIN:</span> #{dispatchPin}
                  </p>
                </div>
              </div>

              <div className="shrink-0 pt-3 flex gap-2.5">
                {onBackToHome && (
                  <button
                    type="button"
                    onClick={onBackToHome}
                    className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[13.5px] font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 active:scale-[0.985] cursor-pointer"
                  >
                    Return Home
                  </button>
                )}
                {onStartNewRequest && (
                  <button
                    type="button"
                    onClick={onStartNewRequest}
                    className="h-11 flex-1 rounded-xl bg-[#0F172A] text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                  >
                    New Request
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Scrollable Middle: Route Card + Hospital Picker + Ambulance Tiers */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pt-1 pr-0.5">
                {(gpsError || pickupWarning) && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900"
                  >
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>{gpsError || pickupWarning}</span>
                  </div>
                )}

                {/* Unified Pickup -> Hospital Route Card */}
                <div className="relative rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[18.5px] top-[28px] h-[36px] w-px bg-[#CBD5E1]"
                  />
                  <button
                    type="button"
                    onClick={onOpenPickupSearch}
                    className="flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                  >
                    <span className="relative z-10 h-2.5 w-2.5 rounded-full bg-[#0F172A] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] text-[#64748B]">Pickup</span>
                      <span className="block truncate text-[13.5px] font-medium text-[#0F172A]">
                        {pickupLabel}
                      </span>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 text-[#64748B] shrink-0"
                      aria-hidden="true"
                    />
                  </button>

                  <div className="border-t border-[#E2E8F0] ml-9" />

                  <button
                    type="button"
                    onClick={() => setHospitalListOpen((prev) => !prev)}
                    aria-expanded={hospitalListOpen}
                    className="flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2 text-left hover:bg-slate-100/80 transition-colors cursor-pointer"
                  >
                    <span className="relative z-10 h-2.5 w-2.5 rounded-sm bg-[#E11920] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] text-[#64748B]">
                        {hospitalEtaMins !== null && hospitalDistKm !== null
                          ? `Hospital · ${hospitalEtaMins} min (${hospitalDistKm} km)`
                          : hospitalsLoading
                            ? 'Finding nearest hospital…'
                            : 'Destination hospital'}
                      </span>
                      <span className="block truncate text-[13.5px] font-medium text-[#0F172A]">
                        {selectedHospital
                          ? selectedHospital.name
                          : hospitalsLoading
                            ? 'Locating emergency centers…'
                            : 'Nearest Emergency Center'}
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 text-[#64748B] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 ${
                        hospitalListOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      hospitalListOpen
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="border-t border-[#E2E8F0] bg-white max-h-[164px] overflow-y-auto divide-y divide-[#E2E8F0]">
                        {hospitalsError ? (
                          <div className="flex items-center justify-between gap-2 px-4 py-1.5 text-[12.5px] text-[#B91C1C]">
                            <span className="min-w-0">{hospitalsError}</span>
                            <button
                              type="button"
                              onClick={onRetryHospitals}
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 px-2 font-semibold text-[#0F172A] cursor-pointer"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Retry</span>
                            </button>
                          </div>
                        ) : hospitals.length === 0 ? (
                          <p className="px-4 py-3 text-[12.5px] text-[#475569]">
                            {hospitalsLoading
                              ? 'Loading nearby hospitals…'
                              : 'Using nearest emergency hospital automatically.'}
                          </p>
                        ) : (
                          hospitals.map((hosp) => {
                            const active = selectedHospital?.id === hosp.id;
                            const km = formatDistanceKm(hosp.straightLineMeters);
                            return (
                              <button
                                key={hosp.id}
                                type="button"
                                onClick={() => {
                                  onSelectHospital(hosp);
                                  setHospitalListOpen(false);
                                }}
                                className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors hover:bg-[#F8FAFC] active:bg-slate-100 cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-medium text-[#0F172A]">
                                    {hosp.name}
                                  </p>
                                  <p className="truncate text-[11.5px] tabular-nums text-[#64748B]">
                                    {km} km away · {hosp.address}
                                  </p>
                                </div>
                                {active && (
                                  <Check
                                    className="h-4 w-4 text-[#047857] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {routeError && (
                  <p className="text-[12px] text-amber-700 px-1">{routeError}</p>
                )}

                {/* Ambulance Tier List */}
                <div
                  className="space-y-1.5 pb-1"
                  role="radiogroup"
                  aria-label="Ambulance support level"
                >
                  {AMBULANCE_TIERS.map((tier) => {
                    const active = selectedTier === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onSelectTier(tier.id)}
                        className={`relative flex min-h-[58px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.985] cursor-pointer overflow-hidden ${
                          active
                            ? 'border border-[#059669]/45 bg-[#ECFDF5]/60 shadow-[0_0_0_1px_rgba(5,150,105,0.12)]'
                            : 'border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100/70 hover:border-slate-300'
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-[#059669]"
                          />
                        )}
                        <div className="flex items-center gap-3 min-w-0">
                          <AmbulanceVehicleIcon tier={tier.id} active={active} variant="light" />
                          <div className="min-w-0">
                            <div className="flex items-baseline gap-2">
                              <span className="text-[14px] font-semibold text-[#0F172A]">
                                {tier.name}
                              </span>
                              <span className="text-[11.5px] font-medium tabular-nums text-[#64748B]">
                                {tier.etaMinutes} min
                              </span>
                            </div>
                            <p className="truncate text-[12px] text-[#475569]">
                              {tier.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-[14px] font-semibold text-[#0F172A] tabular-nums">
                            {tier.rateLabel}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 rounded-full transition-colors ${
                              active ? 'bg-[#059669]' : 'bg-[#CBD5E1]'
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                {/* Compact Selected Tier Equipment & Readiness Strip */}
                <div
                  key={`sheet-tier-info-${activeTierObj.id}`}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-[#059669]"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        Onboard · {TIER_EQUIPMENT_DETAILS[activeTierObj.id].shortLabel}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-semibold text-[#047857] tabular-nums">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[#059669]"
                      />
                      <span>
                        {activeTierObj.etaMinutes} min ·{' '}
                        {TIER_EQUIPMENT_DETAILS[activeTierObj.id].readinessLabel}
                      </span>
                    </span>
                  </div>
                  <p className="text-[11.5px] font-medium leading-snug text-[#334155]">
                    {TIER_EQUIPMENT_DETAILS[activeTierObj.id].equipment}
                  </p>
                </div>
              </div>

              {/* Pinned Footer: Medical ID + Dynamic Slide-to-Request Slider */}
              <div className="shrink-0 space-y-1.5 border-t border-[#E2E8F0] pt-1.5 mt-1">
                <div className="flex items-center justify-between gap-2 px-1 text-[12.5px]">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="inline-flex min-h-[44px] min-w-0 items-center truncate text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
                  >
                    <span className="truncate">
                      Medical ID:{' '}
                      <span className="font-semibold text-[#047857]">
                        {profile?.bloodGroup && profile.bloodGroup !== 'Unknown'
                          ? profile.bloodGroup
                          : profile?.fullName || 'Add details'}
                      </span>
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <SlideToRequestSlider
                      compact
                      label={`Slide to Request ${TIER_EQUIPMENT_DETAILS[activeTierObj.id].shortLabel}`}
                      fareLabel={activeTierObj.rateLabel}
                      confirmingLabel="Assigning nearest ambulance…"
                      disabled={dispatchStage === 'searching' || isSubmittingDispatch}
                      activeConfirming={
                        dispatchStage === 'searching' || isSubmittingDispatch
                      }
                      onConfirm={onRequestDispatch}
                    />
                  </div>
                  {dispatchStage === 'searching' && (
                    <button
                      type="button"
                      onClick={onCancelDispatch}
                      className="h-[52px] shrink-0 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-4 text-[13px] font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
