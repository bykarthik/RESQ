import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import type { User } from 'firebase/auth';
import { ArrowLeft, Crosshair, User as UserIcon, X } from 'lucide-react';
import { useNearbyHospitals } from '../hooks/useNearbyHospitals';
import {
  createDispatchRecord,
  isActiveDispatchStatus,
  matchAmbulanceUnit,
  updateDispatchLifecycle,
} from '../services/dispatchService';
import type { UserPrivateProfile } from '../services/userProfileService';
import type {
  AmbulanceTierId,
  DispatchRecord,
  DispatchStage,
  HospitalResult,
  LatLngPoint,
  PickupLocationMeta,
  RouteTelemetry,
} from '../types/dispatch';
import { formatUserFriendlyError } from '../utils/userFriendlyError';
import { assessLocationQuality } from '../utils/validation';
import { AuthenticatedProfile } from './AuthenticatedProfile';
import { BrandHeader } from './BrandHeader';
import { DispatchBottomSheet } from './DispatchBottomSheet';
import { PickupSearchOverlay } from './PickupSearchOverlay';
import { ResqPinLoaderMark } from './PostLoginLoader';
import { ResqTacticalMap } from './ResqTacticalMap';

const DEFAULT_CENTER: LatLngPoint = { lat: 19.076, lng: 72.8777 };

interface DispatchMapScreenProps {
  user: User;
  profile: UserPrivateProfile | null;
  loadingProfile: boolean;
  onProfileSaved: (saved: UserPrivateProfile) => void;
  initialTier?: AmbulanceTierId;
  initialOpenSearch?: boolean;
  initialUseGps?: boolean;
  initialPickupCoords?: LatLngPoint | null;
  initialPickupAccuracy?: number | null;
  activeDispatch?: DispatchRecord | null;
  onBack?: () => void;
}

const DispatchMapContent: React.FC<DispatchMapScreenProps> = ({
  user,
  profile,
  loadingProfile,
  onProfileSaved,
  initialTier = 'als',
  initialOpenSearch = false,
  initialUseGps = false,
  initialPickupCoords = null,
  initialPickupAccuracy = null,
  activeDispatch = null,
  onBack,
}) => {
  const [pickupMeta, setPickupMeta] = useState<PickupLocationMeta>(() =>
    activeDispatch
      ? {
          coords: {
            lat: activeDispatch.pickupLat,
            lng: activeDispatch.pickupLng,
          },
          label: activeDispatch.pickupLabel,
          source: 'gps',
          accuracyMeters:
            activeDispatch.pickupAccuracyMeters >= 0
              ? activeDispatch.pickupAccuracyMeters
              : null,
          capturedAt: activeDispatch.locationCapturedAt,
        }
      : initialPickupCoords
        ? {
            coords: initialPickupCoords,
            label: 'Current GPS location',
            source: 'gps',
            accuracyMeters: initialPickupAccuracy,
            capturedAt: Date.now(),
          }
        : {
            coords: DEFAULT_CENTER,
            label: 'Mumbai Central',
            source: 'default',
            accuracyMeters: null,
            capturedAt: Date.now(),
          }
  );
  const [recenterSignal, setRecenterSignal] = useState(0);

  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(
    !activeDispatch && initialOpenSearch
  );
  const [profileOpen, setProfileOpen] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [selectedHospital, setSelectedHospital] =
    useState<HospitalResult | null>(null);
  const [selectedTier, setSelectedTier] = useState<AmbulanceTierId>(
    activeDispatch?.tier ?? initialTier
  );
  const [routeTelemetry, setRouteTelemetry] = useState<RouteTelemetry | null>(
    null
  );
  const [routeError, setRouteError] = useState<string | null>(null);

  const [currentDispatchId, setCurrentDispatchId] = useState<string | null>(
    activeDispatch?.id ?? null
  );
  const [dispatchStage, setDispatchStage] = useState<DispatchStage>(
    activeDispatch && isActiveDispatchStatus(activeDispatch.status)
      ? activeDispatch.status
      : 'idle'
  );
  const [unitEtaSeconds, setUnitEtaSeconds] = useState(
    activeDispatch?.etaSeconds ?? matchAmbulanceUnit(initialTier).etaMinutes * 60
  );
  const [dispatchPin, setDispatchPin] = useState(
    activeDispatch?.dispatchPin ?? '4829'
  );
  const [assignedUnitCode, setAssignedUnitCode] = useState<string | undefined>(
    activeDispatch?.unitCode
  );
  const [assignedVehiclePlate, setAssignedVehiclePlate] = useState<
    string | undefined
  >(activeDispatch?.vehiclePlate);
  const [isSubmittingDispatch, setIsSubmittingDispatch] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const dispatchSubmittingRef = useRef(false);
  const completingHandoffRef = useRef(false);
  const cancellingRef = useRef(false);
  const cancelledRef = useRef(false);
  const assignTimerRef = useRef<number | null>(null);
  const enRouteTimerRef = useRef<number | null>(null);
  const arrivalPersistedRef = useRef(false);

  const clearDispatchTimers = useCallback(() => {
    if (assignTimerRef.current !== null) {
      window.clearTimeout(assignTimerRef.current);
      assignTimerRef.current = null;
    }
    if (enRouteTimerRef.current !== null) {
      window.clearTimeout(enRouteTimerRef.current);
      enRouteTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearDispatchTimers();
    };
  }, [clearDispatchTimers]);

  // Sync if an activeDispatch is passed in from HomeScreen (skip redundant reset for own just-created id)
  useEffect(() => {
    if (!activeDispatch || !isActiveDispatchStatus(activeDispatch.status)) return;
    if (currentDispatchId === activeDispatch.id) return;
    setCurrentDispatchId(activeDispatch.id);
    setDispatchStage(activeDispatch.status);
    setSelectedTier(activeDispatch.tier);
    setDispatchPin(activeDispatch.dispatchPin);
    setAssignedUnitCode(activeDispatch.unitCode);
    setAssignedVehiclePlate(activeDispatch.vehiclePlate);
    setUnitEtaSeconds(activeDispatch.etaSeconds);
    setPickupMeta({
      coords: {
        lat: activeDispatch.pickupLat,
        lng: activeDispatch.pickupLng,
      },
      label: activeDispatch.pickupLabel,
      source: 'gps',
      accuracyMeters:
        activeDispatch.pickupAccuracyMeters >= 0
          ? activeDispatch.pickupAccuracyMeters
          : null,
      capturedAt: activeDispatch.locationCapturedAt,
    });
    setRecenterSignal((s) => s + 1);
  }, [activeDispatch?.id, currentDispatchId]);

  // Resume progression if user re-opened an active dispatch still in 'searching' or 'assigned'
  useEffect(() => {
    if (!currentDispatchId || cancelledRef.current) return;
    if (dispatchSubmittingRef.current) return;
    if (dispatchStage !== 'searching' && dispatchStage !== 'assigned') return;
    if (assignTimerRef.current !== null || enRouteTimerRef.current !== null) return;

    const etaSecs = matchAmbulanceUnit(selectedTier).etaMinutes * 60;
    if (dispatchStage === 'searching') {
      assignTimerRef.current = window.setTimeout(() => {
        assignTimerRef.current = null;
        if (cancelledRef.current) return;
        setDispatchStage('assigned');
        updateDispatchLifecycle(user.uid, currentDispatchId, {
          status: 'assigned',
          etaSeconds: etaSecs,
        }).catch(() => {});
      }, 700);
    } else {
      enRouteTimerRef.current = window.setTimeout(() => {
        enRouteTimerRef.current = null;
        if (cancelledRef.current) return;
        setDispatchStage('en_route');
        updateDispatchLifecycle(user.uid, currentDispatchId, {
          status: 'en_route',
          etaSeconds: etaSecs,
        }).catch(() => {});
      }, 900);
    }
  }, [currentDispatchId, dispatchStage, selectedTier, user.uid]);

  const {
    hospitals,
    isLoading: hospitalsLoading,
    error: hospitalsError,
    retry: retryHospitals,
  } = useNearbyHospitals(pickupMeta.coords);

  useEffect(() => {
    if (hospitals.length === 0) {
      if (activeDispatch?.hospitalName) {
        setSelectedHospital((prev) =>
          prev ?? {
            id: activeDispatch.hospitalId || 'nearest-emergency-center',
            name: activeDispatch.hospitalName,
            address: activeDispatch.hospitalAddress || 'Emergency Medical Center',
            location: pickupMeta.coords,
            straightLineMeters: 1200,
          }
        );
      } else if (!hospitalsLoading && !activeDispatch) {
        setSelectedHospital(null);
      }
      return;
    }
    setSelectedHospital((prev) => {
      if (prev && hospitals.some((h) => h.id === prev.id)) return prev;
      if (activeDispatch?.hospitalId) {
        const matched = hospitals.find((h) => h.id === activeDispatch.hospitalId);
        if (matched) return matched;
      }
      return hospitals[0];
    });
  }, [
    hospitals,
    hospitalsLoading,
    activeDispatch?.hospitalId,
    activeDispatch?.hospitalName,
    activeDispatch?.hospitalAddress,
    pickupMeta.coords,
  ]);

  const initialEnRouteProgress = useMemo(() => {
    if (!activeDispatch || activeDispatch.status !== 'en_route') return 0;
    const totalSecs = Math.max(
      60,
      matchAmbulanceUnit(activeDispatch.tier).etaMinutes * 60
    );
    const ratio = 1 - activeDispatch.etaSeconds / totalSecs;
    return Number.isFinite(ratio) ? Math.max(0, Math.min(0.9, ratio)) : 0;
  }, [activeDispatch]);

  // Clean 1Hz ETA display countdown while en_route (motion is driven separately by RAF in ResqTacticalMap)
  useEffect(() => {
    if (dispatchStage !== 'en_route') return;

    const etaIntervalId = window.setInterval(() => {
      setUnitEtaSeconds((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);

    return () => {
      window.clearInterval(etaIntervalId);
    };
  }, [dispatchStage]);

  useEffect(() => {
    if (!profileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [profileOpen]);

  const handleUseCurrentGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser. Search or tap the map to set pickup.');
      return;
    }
    setLocatingGps(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        setPickupMeta({
          coords: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
          label: 'Current GPS location',
          source: 'gps',
          accuracyMeters: Number.isFinite(pos.coords.accuracy)
            ? pos.coords.accuracy
            : null,
          capturedAt: Date.now(),
        });
        setRecenterSignal((s) => s + 1);
        setSearchOpen(false);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Location permission declined. Search your address or tap the map to place a pickup pin.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            'GPS timed out. Search your address or tap the map to place a pin.'
          );
        } else {
          setGpsError(
            'GPS unavailable right now. Search your address or tap the map.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  }, []);

  const autoGpsTriggeredRef = useRef(false);

  useEffect(() => {
    if (
      !activeDispatch &&
      initialUseGps &&
      !initialPickupCoords &&
      !autoGpsTriggeredRef.current
    ) {
      autoGpsTriggeredRef.current = true;
      handleUseCurrentGps();
    }
  }, [activeDispatch, initialPickupCoords, initialUseGps, handleUseCurrentGps]);

  const handleMapClick = useCallback((coords: LatLngPoint) => {
    setGpsError(null);
    setPickupMeta({
      coords,
      label: `Pinned (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
      source: 'map_pin',
      accuracyMeters: null,
      capturedAt: Date.now(),
    });
    setRecenterSignal((s) => s + 1);
  }, []);

  const handleRequestDispatch = useCallback(async () => {
    if (dispatchSubmittingRef.current || dispatchStage !== 'idle') return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setDispatchError(
        'You appear to be offline. Reconnect to dispatch via RESQ or call 112 immediately.'
      );
      setSheetCollapsed(false);
      return;
    }

    dispatchSubmittingRef.current = true;
    cancelledRef.current = false;
    arrivalPersistedRef.current = false;
    clearDispatchTimers();
    setDispatchError(null);
    setIsSubmittingDispatch(true);
    setDispatchStage('searching');

    const tierUnit = matchAmbulanceUnit(selectedTier);

    try {
      const record = await createDispatchRecord({
        uid: user.uid,
        tier: selectedTier,
        pickup: pickupMeta,
        hospital: selectedHospital,
        profile,
        fallbackName: user.displayName || user.email || undefined,
      });

      if (cancelledRef.current) {
        updateDispatchLifecycle(user.uid, record.id, {
          status: 'cancelled',
        }).catch(() => {});
        return;
      }

      setCurrentDispatchId(record.id);
      setDispatchPin(record.dispatchPin);
      setAssignedUnitCode(record.unitCode);
      setAssignedVehiclePlate(record.vehiclePlate);
      setUnitEtaSeconds(tierUnit.etaMinutes * 60);

      assignTimerRef.current = window.setTimeout(() => {
        if (cancelledRef.current) return;
        setDispatchStage('assigned');
        setSheetCollapsed(false);
        updateDispatchLifecycle(user.uid, record.id, {
          status: 'assigned',
          etaSeconds: tierUnit.etaMinutes * 60,
        }).catch((err) => {
          console.error('Assigned stage sync error:', err);
        });

        enRouteTimerRef.current = window.setTimeout(() => {
          if (cancelledRef.current) return;
          setDispatchStage('en_route');
          updateDispatchLifecycle(user.uid, record.id, {
            status: 'en_route',
            etaSeconds: tierUnit.etaMinutes * 60,
          }).catch((err) => {
            console.error('En-route stage sync error:', err);
          });
        }, 1000);
      }, 800);
    } catch (err) {
      if (!cancelledRef.current) {
        setDispatchStage('idle');
        setSheetCollapsed(false);
        setDispatchError(
          formatUserFriendlyError(
            err,
            'Could not create dispatch request. Check connection or call 112.'
          )
        );
      }
    } finally {
      dispatchSubmittingRef.current = false;
      setIsSubmittingDispatch(false);
    }
  }, [
    dispatchStage,
    selectedTier,
    user.uid,
    user.displayName,
    user.email,
    pickupMeta,
    selectedHospital,
    profile,
    clearDispatchTimers,
  ]);

  const handleConfirmArrival = useCallback(async () => {
    if (arrivalPersistedRef.current && dispatchStage === 'arrived') return;
    clearDispatchTimers();
    arrivalPersistedRef.current = true;
    setDispatchStage('arrived');
    setUnitEtaSeconds(0);
    setDispatchError(null);

    if (currentDispatchId) {
      try {
        await updateDispatchLifecycle(user.uid, currentDispatchId, {
          status: 'arrived',
          etaSeconds: 0,
        });
      } catch (err) {
        setDispatchError(
          formatUserFriendlyError(err, 'Could not sync arrival status.')
        );
      }
    }
  }, [clearDispatchTimers, currentDispatchId, dispatchStage, user.uid]);

  const handleCompleteHandoff = useCallback(async () => {
    if (completingHandoffRef.current || dispatchStage === 'completed') return;
    completingHandoffRef.current = true;
    clearDispatchTimers();
    setDispatchError(null);
    try {
      if (currentDispatchId) {
        await updateDispatchLifecycle(user.uid, currentDispatchId, {
          status: 'completed',
          etaSeconds: 0,
          completedAt: Date.now(),
        });
      }
      setDispatchStage('completed');
    } catch (err) {
      setDispatchError(
        formatUserFriendlyError(err, 'Could not complete handoff. Retry.')
      );
    } finally {
      completingHandoffRef.current = false;
    }
  }, [clearDispatchTimers, currentDispatchId, dispatchStage, user.uid]);

  const handleCancelDispatch = useCallback(async () => {
    if (cancellingRef.current) return;
    cancellingRef.current = true;
    cancelledRef.current = true;
    clearDispatchTimers();
    setDispatchError(null);
    const idToCancel = currentDispatchId;

    setDispatchStage('idle');
    setCurrentDispatchId(null);
    arrivalPersistedRef.current = false;

    try {
      if (idToCancel) {
        await updateDispatchLifecycle(user.uid, idToCancel, {
          status: 'cancelled',
        });
      }
    } catch (err) {
      setDispatchError(
        formatUserFriendlyError(err, 'Cancelled locally; cloud sync delayed.')
      );
    } finally {
      cancellingRef.current = false;
    }
  }, [clearDispatchTimers, currentDispatchId, user.uid]);

  const handleStartNewRequest = useCallback(() => {
    clearDispatchTimers();
    cancelledRef.current = false;
    arrivalPersistedRef.current = false;
    setCurrentDispatchId(null);
    setDispatchStage('idle');
    setUnitEtaSeconds(matchAmbulanceUnit(selectedTier).etaMinutes * 60);
    setDispatchError(null);
  }, [clearDispatchTimers, selectedTier]);

  const locationQuality = useMemo(
    () =>
      assessLocationQuality(pickupMeta.accuracyMeters, pickupMeta.capturedAt),
    [pickupMeta.accuracyMeters, pickupMeta.capturedAt]
  );

  const userInitial = (profile?.fullName || user.displayName || user.email || 'R')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="resq-fade-in relative h-full w-full overflow-hidden bg-black text-white">
      <div className="absolute inset-0">
        <ResqTacticalMap
          pickup={pickupMeta.coords}
          pickupLabel={pickupMeta.label}
          hospitals={hospitals}
          selectedHospital={selectedHospital}
          onSelectHospital={setSelectedHospital}
          onMapClick={handleMapClick}
          recenterSignal={recenterSignal}
          dispatchStage={dispatchStage}
          initialProgress={initialEnRouteProgress}
          routeTelemetry={routeTelemetry}
          onTelemetryChange={setRouteTelemetry}
          onRouteError={setRouteError}
          onArrivalReached={handleConfirmArrival}
        />
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 pt-[calc(0.85rem+env(safe-area-inset-top))] sm:px-5 lg:px-6">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Home"
              className="uber-floating pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 active:scale-[0.98] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <div className="uber-floating pointer-events-auto flex h-11 shrink-0 items-center rounded-full px-3.5">
            <BrandHeader compact />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Account and Medical ID"
            className="uber-floating flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white transition-colors hover:bg-white/10 active:scale-[0.98] cursor-pointer"
          >
            {userInitial || <UserIcon className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </header>

      <button
        type="button"
        onClick={handleUseCurrentGps}
        disabled={locatingGps}
        title="Use current GPS"
        aria-label="Center on current GPS location"
        className="uber-floating hidden lg:flex fixed bottom-6 right-6 z-20 h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
      >
        {locatingGps ? (
          <ResqPinLoaderMark width={22} height={25} tone="dark" />
        ) : (
          <Crosshair className="h-4 w-4 text-white" aria-hidden="true" />
        )}
      </button>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col justify-end lg:inset-x-auto lg:bottom-auto lg:left-6 lg:top-[80px] lg:w-[392px]">
        <div className="flex shrink-0 justify-end px-3 pb-2.5 lg:hidden">
          <button
            type="button"
            onClick={handleUseCurrentGps}
            disabled={locatingGps}
            title="Use current GPS"
            aria-label="Center on current GPS location"
            className="uber-floating pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {locatingGps ? (
              <ResqPinLoaderMark width={22} height={25} tone="dark" />
            ) : (
              <Crosshair className="h-4 w-4 text-white" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="pointer-events-auto w-full overflow-hidden">
          <DispatchBottomSheet
            pickupLabel={pickupMeta.label}
            pickupWarning={locationQuality.warning}
            gpsError={gpsError}
            dispatchError={dispatchError}
            onOpenPickupSearch={() => setSearchOpen(true)}
            hospitals={hospitals}
            hospitalsLoading={hospitalsLoading}
            hospitalsError={hospitalsError}
            onRetryHospitals={retryHospitals}
            selectedHospital={selectedHospital}
            onSelectHospital={(h) => setSelectedHospital(h)}
            selectedTier={selectedTier}
            onSelectTier={(tier) => setSelectedTier(tier)}
            routeTelemetry={routeTelemetry}
            routeError={routeError}
            dispatchStage={dispatchStage}
            isSubmittingDispatch={isSubmittingDispatch}
            assignedUnitCode={assignedUnitCode}
            assignedVehiclePlate={assignedVehiclePlate}
            onRequestDispatch={handleRequestDispatch}
            onConfirmArrival={handleConfirmArrival}
            onCompleteHandoff={handleCompleteHandoff}
            onStartNewRequest={handleStartNewRequest}
            onBackToHome={onBack}
            onCancelDispatch={handleCancelDispatch}
            profile={profile}
            onOpenProfile={() => setProfileOpen(true)}
            unitEtaSeconds={unitEtaSeconds}
            dispatchPin={dispatchPin}
            collapsed={sheetCollapsed}
            onToggleCollapse={(next) =>
              setSheetCollapsed((prev) => (typeof next === 'boolean' ? next : !prev))
            }
          />
        </div>
      </div>

      <PickupSearchOverlay
        open={searchOpen}
        currentCenter={pickupMeta.coords}
        onClose={() => setSearchOpen(false)}
        onSelectLocation={(coords, label) => {
          setGpsError(null);
          setPickupMeta({
            coords,
            label,
            source: 'search',
            accuracyMeters: null,
            capturedAt: Date.now(),
          });
          setRecenterSignal((s) => s + 1);
        }}
        onUseCurrentGps={handleUseCurrentGps}
        locatingGps={locatingGps}
        gpsError={gpsError}
      />

      {profileOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setProfileOpen(false);
            }
          }}
          className="resq-fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 sm:px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Account and Medical ID"
        >
          <div className="resq-sheet-up uber-sheet no-scrollbar relative max-h-[90dvh] w-full overflow-y-auto sm:max-w-md rounded-t-[24px] sm:rounded-2xl border-t sm:border p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setProfileOpen(false)}
              aria-label="Close Medical ID"
              className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-[#1B1B1E] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <AuthenticatedProfile
              user={user}
              profile={profile}
              loadingProfile={loadingProfile}
              onProfileSaved={onProfileSaved}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const DispatchMapScreen: React.FC<DispatchMapScreenProps> = (props) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-black px-3 sm:px-6 text-center text-white">
        <div className="resq-card max-w-sm rounded-2xl p-6 space-y-3">
          <h1 className="text-base font-semibold text-white">
            Maps configuration required
          </h1>
          <p className="text-sm text-zinc-400">
            Google Maps API key is missing in this environment. Verify{' '}
            <code>VITE_GOOGLE_MAPS_API_KEY</code>.
          </p>
          {props.onBack && (
            <button
              type="button"
              onClick={props.onBack}
              className="mt-2 h-11 w-full rounded-xl bg-white text-sm font-semibold text-black hover:bg-zinc-200 cursor-pointer"
            >
              Back to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={['places', 'routes']}
      language="en"
      region="IN"
    >
      <DispatchMapContent {...props} />
    </APIProvider>
  );
};
