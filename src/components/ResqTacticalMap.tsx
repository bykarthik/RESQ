import React, { memo, useEffect, useId, useMemo, useRef } from 'react';
import {
  Map as GoogleMap,
  RenderingType,
  useMap,
} from '@vis.gl/react-google-maps';
import { Cross } from 'lucide-react';
import type {
  DispatchStage,
  HospitalResult,
  LatLngPoint,
  RouteTelemetry,
} from '../types/dispatch';
import {
  computeBearingDeg,
  sampleRouteAtProgress,
  projectPointOntoRoute,
  smoothBearingDeg,
  type RouteSample,
} from '../utils/routeGeometry';
import { HtmlMapMarker, type HtmlMapMarkerHandle } from './HtmlMapMarker';
import { TacticalRouteRenderer } from './TacticalRouteRenderer';

const TRANSIT_DURATION_SECONDS = 18;

const OverheadAmbulanceMarker: React.FC<{
  initialHeading: number;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  arrived?: boolean;
}> = ({ initialHeading, svgRef, arrived = false }) => {
  const glowId = useId();

  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-[#111113]/95 shadow-[0_6px_18px_rgba(0,0,0,0.8)]">
      <svg
        ref={(el) => {
          if (svgRef) {
            svgRef.current = el;
            if (el && !el.style.transform) {
              el.style.transform = `rotate(${initialHeading}deg)`;
            }
          } else if (el) {
            el.style.transform = `rotate(${initialHeading}deg)`;
          }
        }}
        width="30"
        height="30"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{
          transformOrigin: '50% 50%',
          willChange: 'transform',
        }}
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={arrived ? '#34D399' : '#FF2D78'}
              stopOpacity="0.65"
            />
            <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft ground contact shadow */}
        <ellipse cx="20.6" cy="21.8" rx="9" ry="15" fill="#000000" fillOpacity="0.55" />

        {/* Side mirrors */}
        <rect x="9.6" y="10.8" width="2.2" height="1.5" rx="0.6" fill="#27272A" />
        <rect x="28.2" y="10.8" width="2.2" height="1.5" rx="0.6" fill="#27272A" />

        {/* Matte charcoal front & rear bumpers */}
        <rect x="13.5" y="4" width="13" height="2.4" rx="1.1" fill="#18181B" />
        <rect x="13.5" y="34" width="13" height="2.2" rx="1" fill="#18181B" />

        {/* Extruded 3D lower chassis bevel */}
        <rect
          x="11.8"
          y="5.2"
          width="16.4"
          height="29.6"
          rx="3.8"
          fill="#A19B88"
          stroke="#09090B"
          strokeWidth="0.7"
        />

        {/* Warm alabaster body deck */}
        <rect x="12.5" y="5.5" width="15" height="28.8" rx="3.4" fill="#E8E3D3" />

        {/* Surgical #FF2D78 side stripes visible along flanks */}
        <rect x="12.1" y="9.8" width="1.5" height="23.4" rx="0.6" fill="#FF2D78" />
        <rect x="26.4" y="9.8" width="1.5" height="23.4" rx="0.6" fill="#FF2D78" />

        {/* Front amber headlamps & rear crimson tail lamps */}
        <rect x="13.2" y="5.2" width="2.4" height="1.3" rx="0.5" fill="#FDE68A" />
        <rect x="24.4" y="5.2" width="2.4" height="1.3" rx="0.5" fill="#FDE68A" />
        <rect x="13.4" y="33.7" width="2.3" height="1.1" rx="0.5" fill="#DC2626" />
        <rect x="24.3" y="33.7" width="2.3" height="1.1" rx="0.5" fill="#DC2626" />

        {/* Front hood */}
        <path
          d="M13.6 8.5C13.6 6.8 14.9 5.7 16.6 5.7H23.4C25.1 5.7 26.4 6.8 26.4 8.5V10.4H13.6V8.5Z"
          fill="#F5F1E6"
        />

        {/* Smoked panoramic windshield */}
        <path
          d="M13.7 10.6C13.7 9.7 14.4 9.1 15.3 9.1H24.7C25.6 9.1 26.3 9.7 26.3 10.6L25.7 13.7H14.3L13.7 10.6Z"
          fill="#09090B"
        />
        <path
          d="M14.8 9.8H21.2L19.4 13H14.7L14.8 9.8Z"
          fill="#FFFFFF"
          fillOpacity="0.16"
        />

        {/* Raised medical compartment roof */}
        <rect
          x="13.8"
          y="14.2"
          width="12.4"
          height="19.1"
          rx="2.1"
          fill="#F7F4EB"
          stroke="#C2BBA8"
          strokeWidth="0.7"
        />
        <path
          d="M14.4 33.1H25.6"
          stroke="#8E8878"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Lightbar radial #FF2D78 / emerald glow */}
        <circle cx="20" cy="13.2" r="5.5" fill={`url(#${glowId})`} />

        {/* Surgical #FF2D78 / amber emergency lightbar */}
        <rect x="15.2" y="12.3" width="9.6" height="2" rx="1" fill="#18181B" />
        <rect
          x="15.5"
          y="12.5"
          width="3.6"
          height="1.6"
          rx="0.7"
          fill={arrived ? '#34D399' : '#FF2D78'}
        />
        <rect x="20.9" y="12.5" width="3.6" height="1.6" rx="0.7" fill="#F59E0B" />

        {/* Surgical #FF2D78 Star of Life roof emblem */}
        <g stroke="#FF2D78" strokeWidth="2.3" strokeLinecap="round">
          <line x1="20" y1="19.8" x2="20" y2="27.4" />
          <line x1="16.7" y1="21.7" x2="23.3" y2="25.5" />
          <line x1="23.3" y1="21.7" x2="16.7" y2="25.5" />
        </g>
        <line
          x1="20"
          y1="21.6"
          x2="20"
          y2="25.6"
          stroke="#FFFFFF"
          strokeWidth="0.7"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

interface MapCameraSyncProps {
  center: LatLngPoint;
  recenterSignal: number;
}

const MapCameraSync: React.FC<MapCameraSyncProps> = ({
  center,
  recenterSignal,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || recenterSignal === 0) return;
    map.panTo(center);
    if ((map.getZoom() ?? 15) < 15) {
      map.setZoom(15);
    }
  }, [map, center.lat, center.lng, recenterSignal]);

  return null;
};

interface ResqTacticalMapProps {
  pickup: LatLngPoint;
  pickupLabel: string;
  hospitals: HospitalResult[];
  selectedHospital: HospitalResult | null;
  onSelectHospital: (hospital: HospitalResult) => void;
  onMapClick?: (coords: LatLngPoint) => void;
  recenterSignal: number;
  dispatchStage: DispatchStage;
  initialProgress?: number;
  routeTelemetry: RouteTelemetry | null;
  onTelemetryChange: (telemetry: RouteTelemetry | null) => void;
  onRouteError: (message: string | null) => void;
  onArrivalReached?: () => void;
}

export const ResqTacticalMap: React.FC<ResqTacticalMapProps> = memo(({
  pickup,
  pickupLabel,
  hospitals,
  selectedHospital,
  onSelectHospital,
  onMapClick,
  recenterSignal,
  dispatchStage,
  initialProgress = 0,
  routeTelemetry,
  onTelemetryChange,
  onRouteError,
  onArrivalReached,
}) => {
  const geometry = routeTelemetry?.geometry ?? null;

  const fallbackHeading = useMemo(() => {
    if (selectedHospital) {
      return computeBearingDeg(pickup, selectedHospital.location);
    }
    return 0;
  }, [pickup, selectedHospital]);

  const routeStartPoint = useMemo(
    () => (geometry && geometry.path.length >= 1 ? geometry.path[0] : pickup),
    [geometry, pickup]
  );

  const routeEndPoint = useMemo(
    () =>
      geometry && geometry.path.length >= 1
        ? geometry.path[geometry.path.length - 1]
        : (selectedHospital?.location ?? pickup),
    [geometry, selectedHospital, pickup]
  );

  const etaMins = useMemo(() => {
    const ms = routeTelemetry?.durationMillis;
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
    return Math.max(1, Math.round(ms / 60000));
  }, [routeTelemetry]);

  const distKm = useMemo(() => {
    const meters = routeTelemetry?.distanceMeters;
    if (typeof meters !== 'number' || !Number.isFinite(meters) || meters <= 0) {
      return null;
    }
    const km = meters / 1000;
    return km < 0.1 ? '0.1' : km.toFixed(1);
  }, [routeTelemetry]);

  const showActiveUnit =
    dispatchStage === 'assigned' ||
    dispatchStage === 'en_route' ||
    dispatchStage === 'arrived';

  const ambulanceMarkerRef = useRef<HtmlMapMarkerHandle | null>(null);
  const ambulanceSvgRef = useRef<SVGSVGElement | null>(null);
  const progressRef = useRef<number>(
    dispatchStage === 'arrived' || dispatchStage === 'completed'
      ? 1
      : dispatchStage === 'en_route'
        ? Math.max(0, Math.min(0.95, initialProgress))
        : 0
  );
  const headingRef = useRef<number>(fallbackHeading);
  const lastSampleRef = useRef<RouteSample | null>(null);
  const prevStageRef = useRef<DispatchStage>(dispatchStage);
  const arrivalFiredRef = useRef<boolean>(dispatchStage === 'arrived');

  const onArrivalRef = useRef(onArrivalReached);
  useEffect(() => {
    onArrivalRef.current = onArrivalReached;
  });

  const applySampleToDom = (sample: RouteSample, headingDeg: number) => {
    lastSampleRef.current = sample;
    headingRef.current = headingDeg;
    ambulanceMarkerRef.current?.setPosition(sample.position);
    if (ambulanceSvgRef.current) {
      ambulanceSvgRef.current.style.transform = `rotate(${headingDeg}deg)`;
    }
  };

  // Re-project ambulance onto the updated route whenever geometry changes
  // so it never drifts or teleports off-route on hospital switches or re-centers.
  useEffect(() => {
    if (!geometry) {
      const sample = sampleRouteAtProgress(null, 0, pickup, fallbackHeading);
      applySampleToDom(sample, fallbackHeading);
      return;
    }

    if (dispatchStage === 'arrived' || dispatchStage === 'completed') {
      progressRef.current = 1;
      const sample = sampleRouteAtProgress(geometry, 1, pickup, fallbackHeading);
      applySampleToDom(sample, sample.heading);
      return;
    }

    if (dispatchStage === 'en_route' && lastSampleRef.current) {
      const projected = projectPointOntoRoute(
        geometry,
        lastSampleRef.current.position
      );
      if (projected) {
        progressRef.current = projected.t;
        const sample = sampleRouteAtProgress(
          geometry,
          projected.t,
          pickup,
          fallbackHeading
        );
        applySampleToDom(sample, sample.heading);
        return;
      }
    }

    if (
      dispatchStage === 'idle' ||
      dispatchStage === 'searching' ||
      dispatchStage === 'assigned' ||
      dispatchStage === 'cancelled'
    ) {
      progressRef.current = 0;
    }

    const sample = sampleRouteAtProgress(
      geometry,
      progressRef.current,
      pickup,
      fallbackHeading
    );
    applySampleToDom(sample, sample.heading);
  }, [geometry, pickup, fallbackHeading, dispatchStage]);

  // Drive ambulance motion strictly along NormalizedRouteGeometry using requestAnimationFrame
  // with delta-time clamping and shortest-path angular heading smoothing.
  useEffect(() => {
    const prevStage = prevStageRef.current;
    prevStageRef.current = dispatchStage;

    if (
      dispatchStage === 'idle' ||
      dispatchStage === 'searching' ||
      dispatchStage === 'assigned' ||
      dispatchStage === 'cancelled'
    ) {
      arrivalFiredRef.current = false;
      progressRef.current = 0;
      const sample = sampleRouteAtProgress(geometry, 0, pickup, fallbackHeading);
      applySampleToDom(sample, sample.heading);
      return;
    }

    if (dispatchStage === 'arrived' || dispatchStage === 'completed') {
      arrivalFiredRef.current = true;
      progressRef.current = 1;
      const sample = sampleRouteAtProgress(geometry, 1, pickup, fallbackHeading);
      applySampleToDom(sample, sample.heading);
      return;
    }

    // dispatchStage === 'en_route'
    if (prevStage !== 'en_route') {
      arrivalFiredRef.current = false;
      if (prevStage !== 'assigned') {
        progressRef.current = Math.max(0, Math.min(0.95, initialProgress));
      } else {
        progressRef.current = 0;
      }
    }

    const initialSample = sampleRouteAtProgress(
      geometry,
      progressRef.current,
      pickup,
      fallbackHeading
    );
    applySampleToDom(initialSample, initialSample.heading);

    if (!geometry || geometry.path.length < 2 || geometry.totalDistanceMeters <= 0) {
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      const intervalId = window.setInterval(() => {
        progressRef.current = Math.min(
          1,
          progressRef.current + 1 / TRANSIT_DURATION_SECONDS
        );
        const sample = sampleRouteAtProgress(
          geometry,
          progressRef.current,
          pickup,
          fallbackHeading
        );
        applySampleToDom(sample, sample.heading);
        if (progressRef.current >= 1 && !arrivalFiredRef.current) {
          arrivalFiredRef.current = true;
          window.clearInterval(intervalId);
          onArrivalRef.current?.();
        }
      }, 1000);
      return () => window.clearInterval(intervalId);
    }

    let rafId = 0;
    let lastTs: number | null = null;

    const tick = (now: number) => {
      if (lastTs === null) {
        lastTs = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      // Clamp delta time <= 0.1s so tab switches or frame stalls never cause teleportation
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      progressRef.current = Math.min(
        1,
        progressRef.current + dt / TRANSIT_DURATION_SECONDS
      );

      const sample = sampleRouteAtProgress(
        geometry,
        progressRef.current,
        pickup,
        fallbackHeading
      );
      const alpha = 1 - Math.exp(-10 * dt);
      const smoothedHeading = smoothBearingDeg(
        headingRef.current,
        sample.heading,
        alpha
      );

      applySampleToDom(sample, smoothedHeading);

      if (progressRef.current >= 1) {
        if (!arrivalFiredRef.current) {
          arrivalFiredRef.current = true;
          onArrivalRef.current?.();
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [dispatchStage, geometry, pickup, fallbackHeading, initialProgress]);

  const staticStartSample = useMemo(
    () => sampleRouteAtProgress(geometry, 0, pickup, fallbackHeading),
    [geometry, pickup, fallbackHeading]
  );

  const initialMarkerSample = useMemo(
    () =>
      sampleRouteAtProgress(
        geometry,
        dispatchStage === 'arrived' || dispatchStage === 'completed'
          ? 1
          : dispatchStage === 'en_route'
            ? progressRef.current
            : 0,
        pickup,
        fallbackHeading
      ),
    [geometry, dispatchStage, pickup, fallbackHeading]
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0D1117] [&_.gm-style]:!bg-[#0D1117] [&_.gm-style_img:not([alt='Google']):not(a_img)]:[filter:brightness(0.84)_contrast(1.08)_saturate(0.78)]">
      <GoogleMap
        renderingType={RenderingType.RASTER}
        mapTypeId="hybrid"
        defaultCenter={pickup}
        defaultZoom={15}
        gestureHandling="greedy"
        disableDefaultUI={true}
        clickableIcons={false}
        backgroundColor="#0D1117"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%', backgroundColor: '#0D1117' }}
        onClick={(e) => {
          if (dispatchStage !== 'idle' || !onMapClick || !e.detail.latLng) return;
          onMapClick({
            lat: e.detail.latLng.lat,
            lng: e.detail.latLng.lng,
          });
        }}
      >
        <MapCameraSync center={pickup} recenterSignal={recenterSignal} />

        <TacticalRouteRenderer
          origin={pickup}
          destination={selectedHospital?.location ?? null}
          onTelemetryChange={onTelemetryChange}
          onRouteError={onRouteError}
        />

        {/* Pickup Pin anchored strictly at routeStartPoint */}
        <HtmlMapMarker position={routeStartPoint} zIndex={90}>
          <div className="relative flex items-center justify-center pointer-events-none select-none">
            <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 rounded-lg border border-white/20 bg-[#111113]/95 px-2.5 py-1 text-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] whitespace-nowrap max-w-[176px]">
              <span className="block truncate text-[11px] font-semibold text-white">
                {pickupLabel}
              </span>
            </div>
            {showActiveUnit ? (
              <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-[#09090B] shadow-[0_0_12px_rgba(0,0,0,0.9)]" />
            ) : (
              <OverheadAmbulanceMarker initialHeading={staticStartSample.heading} />
            )}
          </div>
        </HtmlMapMarker>

        {/* Active Dispatched 3D Overhead Ambulance Marker driven at 60fps along geometry.path */}
        {showActiveUnit && (
          <HtmlMapMarker
            ref={ambulanceMarkerRef}
            position={initialMarkerSample.position}
            zIndex={120}
          >
            <div className="relative flex items-center justify-center pointer-events-none select-none">
              <OverheadAmbulanceMarker
                svgRef={ambulanceSvgRef}
                initialHeading={initialMarkerSample.heading}
                arrived={dispatchStage === 'arrived'}
              />
              <div
                className={`absolute top-full left-1/2 mt-1.5 -translate-x-1/2 rounded-full border px-2 py-0.5 text-[9px] font-bold tracking-[0.08em] shadow-[0_6px_16px_rgba(0,0,0,0.85)] whitespace-nowrap ${
                  dispatchStage === 'arrived'
                    ? 'border-emerald-400/50 bg-[#111113]/95 text-emerald-300'
                    : 'border-[#FF2D78]/50 bg-[#111113]/95 text-[#FF5C97]'
                }`}
              >
                {dispatchStage === 'arrived'
                  ? 'ARRIVED'
                  : dispatchStage === 'assigned'
                    ? 'ASSIGNED'
                    : 'AMBULANCE'}
              </div>
            </div>
          </HtmlMapMarker>
        )}

        {/* Nearby Hospital Pins (selected pin anchored to routeEndPoint so route meets pin exactly) */}
        {hospitals.map((hospital) => {
          const isSelected = selectedHospital?.id === hospital.id;
          const markerPos = isSelected ? routeEndPoint : hospital.location;
          return (
            <HtmlMapMarker
              key={hospital.id}
              position={markerPos}
              zIndex={isSelected ? 105 : 40}
            >
              {isSelected ? (
                <button
                  type="button"
                  onClick={() => onSelectHospital(hospital)}
                  className="relative flex items-center justify-center cursor-pointer select-none transition-transform active:scale-95"
                  title={hospital.name}
                >
                  <div className="absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 flex flex-col items-center">
                    <div className="flex items-center gap-2 rounded-lg border border-white/25 bg-[#111113]/95 px-2.5 py-1 text-left shadow-[0_8px_20px_rgba(0,0,0,0.9)] whitespace-nowrap">
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#FF2D78]/15 border border-[#FF2D78]/40 text-[#FF5C97] shrink-0">
                        <Cross className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 leading-tight">
                        <span className="block max-w-[144px] truncate text-[11px] font-semibold text-white">
                          {hospital.name}
                        </span>
                        {etaMins !== null && distKm !== null && (
                          <span className="block text-[10px] font-medium tabular-nums text-[#FF5C97]">
                            {etaMins} min · {distKm} km
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="h-2 w-px bg-white/40" />
                  </div>
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-white bg-[#FF2D78] shadow-[0_0_12px_rgba(255,45,120,0.7)]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectHospital(hospital)}
                  aria-label={`Select ${hospital.name}`}
                  title={hospital.name}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-[#111113]/92 text-zinc-200 shadow-[0_4px_12px_rgba(0,0,0,0.75)] transition-all duration-150 hover:scale-110 active:scale-95 hover:border-[#FF2D78] hover:text-[#FF5C97] cursor-pointer"
                >
                  <Cross className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </HtmlMapMarker>
          );
        })}
      </GoogleMap>

      {/* Subtle tactical edge vignette to keep dark telemetry legible over hybrid satellite tiles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 84% 78% at 50% 45%, transparent 55%, rgba(9, 13, 20, 0.22) 85%, rgba(9, 13, 20, 0.52) 100%)',
        }}
      />
    </div>
  );
});

ResqTacticalMap.displayName = 'ResqTacticalMap';
