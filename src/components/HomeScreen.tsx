import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  HeartPulse,
  Loader2,
  Navigation,
  PhoneCall,
  Search,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  isActiveDispatchStatus,
  subscribeUserDispatches,
} from '../services/dispatchService';
import type { UserPrivateProfile } from '../services/userProfileService';
import type { AmbulanceTierId, DispatchRecord } from '../types/dispatch';
import { formatUserFriendlyError } from '../utils/userFriendlyError';
import { AMBULANCE_TIERS } from './DispatchBottomSheet';
import { AmbulanceVehicleIcon } from './AmbulanceVehicleIcon';
import { AuthenticatedProfile } from './AuthenticatedProfile';
import { BrandHeader } from './BrandHeader';
import { DispatchMapScreen } from './DispatchMapScreen';
import { TIER_EQUIPMENT_DETAILS } from './SlideToRequestSlider';

export type HomeSubView = 'home' | 'tiers' | 'medical-id' | 'history';

interface HomeScreenProps {
  user: User;
  profile: UserPrivateProfile | null;
  loadingProfile: boolean;
  onProfileSaved: (saved: UserPrivateProfile) => void;
  activeView?: HomeSubView;
  onNavigate?: (view: HomeSubView) => void;
  selectedTier?: AmbulanceTierId;
  onSelectTier?: (tier: AmbulanceTierId) => void;
}

interface DispatchLaunchOptions {
  tier?: AmbulanceTierId;
  openSearch?: boolean;
  useGps?: boolean;
  activeDispatch?: DispatchRecord | null;
}

type GpsLockState =
  | { status: 'idle' }
  | { status: 'locking' }
  | { status: 'locked'; accuracyMeters: number | null; lat?: number; lng?: number }
  | { status: 'error'; message: string };

const SEARCH_GLOW_STYLES = `
@keyframes resqSearchGlowSpin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}
.resq-search-glow-spin {
  animation: resqSearchGlowSpin 6.5s linear infinite;
  will-change: transform;
}
.resq-3d-tab-shell {
  transition: transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
  transform-origin: center center;
  backface-visibility: hidden;
}
.resq-3d-tab-obsidian {
  transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity;
}
.resq-3d-tab-content {
  transition: opacity 260ms ease;
  will-change: opacity;
}
.resq-3d-tab-press {
  transition: transform 150ms ease-out;
}
@keyframes resq-gps-tile-route-pulse {
  0% {
    stroke-dashoffset: 18;
    opacity: 0;
  }
  12% {
    opacity: 0.95;
  }
  72% {
    opacity: 0.9;
  }
  90%,
  100% {
    stroke-dashoffset: -102;
    opacity: 0;
  }
}
@keyframes resq-gps-tile-streak {
  0% {
    stroke-dashoffset: 18;
    opacity: 0;
  }
  12% {
    opacity: 0.85;
  }
  68% {
    opacity: 0.78;
  }
  88%,
  100% {
    stroke-dashoffset: -102;
    opacity: 0;
  }
}
@keyframes resq-gps-tile-ripple {
  0% {
    transform: scale(0.55);
    opacity: 0.85;
  }
  75% {
    opacity: 0.22;
  }
  100% {
    transform: scale(2.8);
    opacity: 0;
  }
}
@keyframes resq-gps-tile-beacon {
  0%,
  100% {
    transform: scale(1);
  }
  20% {
    transform: scale(1.16);
  }
  40% {
    transform: scale(1);
  }
}
.resq-gps-tile-route-pulse {
  animation: resq-gps-tile-route-pulse 3.4s linear infinite;
  will-change: stroke-dashoffset, opacity;
}
.resq-gps-tile-streak {
  animation-name: resq-gps-tile-streak;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: stroke-dashoffset, opacity;
}
.resq-gps-tile-ripple {
  animation: resq-gps-tile-ripple 3.2s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  transform-origin: 0px 0px;
  will-change: transform, opacity;
}
.resq-gps-tile-beacon {
  animation: resq-gps-tile-beacon 4.8s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  transform-origin: 0px 0px;
  will-change: transform;
}
@keyframes resqMapPrismSpin {
  from {
    transform: translate(-50%, -50%) rotate(0deg);
  }
  to {
    transform: translate(-50%, -50%) rotate(360deg);
  }
}
.resq-map-prism-spin {
  animation: resqMapPrismSpin 12s linear infinite;
  will-change: transform;
}
@media (prefers-reduced-motion: reduce) {
  .resq-search-glow-spin {
    animation: none !important;
    transform: translate(-50%, -50%) rotate(38deg) !important;
  }
  .resq-map-prism-spin {
    animation: none !important;
    transform: translate(-50%, -50%) rotate(-28deg) !important;
  }
  .resq-3d-tab-shell,
  .resq-3d-tab-obsidian,
  .resq-3d-tab-content,
  .resq-3d-tab-press {
    transition: none !important;
  }
  .resq-gps-tile-route-pulse,
  .resq-gps-tile-streak,
  .resq-gps-tile-ripple,
  .resq-gps-tile-beacon {
    animation: none !important;
  }
}
`;

const MAP_PRISM_CONIC_GRADIENT =
  'conic-gradient(from 0deg, rgba(255,255,255,0.12) 0deg, transparent 26deg, transparent 52deg, rgba(139,92,246,0.85) 68deg, #2563EB 80deg, #38BDF8 92deg, #FFFFFF 104deg, #FDE047 115deg, #F97316 125deg, #FF2D78 136deg, transparent 156deg, rgba(255,255,255,0.14) 195deg, transparent 225deg, rgba(139,92,246,0.80) 244deg, #2563EB 256deg, #22D3EE 268deg, #FFFFFF 280deg, #FACC15 291deg, #FB923C 302deg, #EF4444 313deg, transparent 334deg, rgba(255,255,255,0.12) 360deg)';

const GPS_U_STREETS = [-30, -4, 22, 50, 78, 106, 134, 162, 194, 224, 252, 280, 307, 336, 364, 392];
const GPS_V_STREETS = [-70, -50, -30, -10, 8, 26, 43, 60, 82, 102, 122, 142, 162, 182];
const GPS_BLOCK_SHADES = ['#151A22', '#191F29', '#1D2430', '#212936'] as const;

const GPS_MAP_BLOCKS = (() => {
  const blocks: Array<{ x: number; y: number; w: number; h: number; fill: string }> = [];
  const gap = 3.2;
  const halfGap = gap / 2;
  for (let i = 0; i < GPS_U_STREETS.length - 1; i++) {
    for (let j = 0; j < GPS_V_STREETS.length - 1; j++) {
      const w = GPS_U_STREETS[i + 1] - GPS_U_STREETS[i] - gap;
      const h = GPS_V_STREETS[j + 1] - GPS_V_STREETS[j] - gap;
      if (w > 2 && h > 2) {
        const isParkPatch = (i === 10 && (j === 5 || j === 6)) || (i === 4 && j === 8);
        blocks.push({
          x: GPS_U_STREETS[i] + halfGap,
          y: GPS_V_STREETS[j] + halfGap,
          w,
          h,
          fill: isParkPatch
            ? '#13241D'
            : GPS_BLOCK_SHADES[(i * 7 + j * 13) % GPS_BLOCK_SHADES.length],
        });
      }
    }
  }
  return blocks;
})();

const GPS_AMBIENT_STREAKS = [
  { d: 'M 78 -10 L 78 60', dash: '14 86', dur: '4.4s', delay: '-0.8s' },
  { d: 'M 162 8 L 162 43 L 224 43', dash: '15 85', dur: '4.9s', delay: '-2.3s' },
  { d: 'M 252 102 L 252 142 L 307 142', dash: '14 86', dur: '4.2s', delay: '-1.5s' },
] as const;

const GPS_PREVIEW_ROUTE_PATH = 'M 134 60 L 224 60 L 224 82 L 307 82';

function formatDispatchTimestamp(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return 'Just now';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

function formatStatusBadge(status: DispatchRecord['status']): {
  label: string;
  textClassName: string;
} {
  switch (status) {
    case 'searching':
      return {
        label: 'Searching',
        textClassName: 'text-[#B45309]',
      };
    case 'assigned':
      return {
        label: 'Unit Assigned',
        textClassName: 'text-[#047857]',
      };
    case 'en_route':
      return {
        label: 'En Route',
        textClassName: 'text-[#047857]',
      };
    case 'arrived':
      return {
        label: 'Arrived',
        textClassName: 'text-[#047857]',
      };
    case 'completed':
      return {
        label: 'Completed',
        textClassName: 'text-[#047857]',
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        textClassName: 'text-[#64748B]',
      };
  }
}

function getDispatchRouteClasses(status: DispatchRecord['status']): {
  fillWidthClass: string;
  markerLeftClass: string;
  arrived: boolean;
} {
  switch (status) {
    case 'arrived':
    case 'completed':
      return {
        fillWidthClass: 'w-[89%]',
        markerLeftClass: 'left-[89%]',
        arrived: true,
      };
    case 'en_route':
      return {
        fillWidthClass: 'w-[58%]',
        markerLeftClass: 'left-[58%]',
        arrived: false,
      };
    case 'assigned':
      return {
        fillWidthClass: 'w-[32%]',
        markerLeftClass: 'left-[32%]',
        arrived: false,
      };
    case 'searching':
    default:
      return {
        fillWidthClass: 'w-[16%]',
        markerLeftClass: 'left-[16%]',
        arrived: false,
      };
  }
}

const TierVehicleMark: React.FC<{
  tierId: AmbulanceTierId;
  selected: boolean;
}> = ({ tierId, selected }) => {
  const bodyFill = selected ? '#FFFFFF' : '#E2E8F0';
  const claddingFill = '#CBD5E1';
  const strokeColor = selected ? '#0F172A' : '#64748B';
  const strokeW = selected ? 1.35 : 1.2;
  const glassFill = selected ? '#0F172A' : '#475569';
  const tireFill = selected ? '#0F172A' : '#334155';
  const hubFill = selected ? '#CBD5E1' : '#94A3B8';
  const beaconFill = selected ? '#E11920' : '#94A3B8';
  const accentFill = selected ? '#E11920' : '#64748B';

  if (tierId === 'bls') {
    return (
      <svg
        width="44"
        height="25"
        viewBox="0 0.5 38 21.5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="max-w-full h-auto shrink-0"
      >
        <rect x="13.5" y="4.9" width="6.5" height="2" rx="1" fill={beaconFill} />
        <path
          d="M2.5 9.9C2.5 8.1 3.9 6.9 5.7 6.9H21.8C23.2 6.9 24.4 7.5 25.4 8.6L29.6 12.1H33.5C34.8 12.1 35.6 12.9 35.6 14.2V17.9C35.6 18.5 35.1 19 34.4 19H3.5C2.9 19 2.5 18.5 2.5 17.9V9.9Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <path d="M22.2 8.5H24.5L28.2 11.9H22.2V8.5Z" fill={glassFill} />
        <rect x="6" y="14.5" width="12.5" height="1.3" rx="0.65" fill={accentFill} opacity="0.85" />
        <path
          d="M10.4 9.8V13M8.8 11.4H12"
          stroke={accentFill}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="10.0" cy="19.0" r="2.9" fill={tireFill} />
        <circle cx="10.0" cy="19.0" r="1.15" fill={hubFill} />
        <circle cx="28.8" cy="19.0" r="2.9" fill={tireFill} />
        <circle cx="28.8" cy="19.0" r="1.15" fill={hubFill} />
      </svg>
    );
  }

  if (tierId === 'als') {
    return (
      <svg
        width="50"
        height="28"
        viewBox="0 0 50 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
        className="max-w-full h-auto shrink-0"
      >
        <rect x="4.5" y="4.0" width="5.5" height="2.2" rx="1.1" fill={beaconFill} />
        <rect x="24.5" y="4.0" width="7.2" height="2.2" rx="1.1" fill={beaconFill} />
        <rect
          x="2.2"
          y="6.2"
          width="30.8"
          height="17.8"
          rx="2"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
        />
        <path
          d="M32.4 10H38.8C40.1 10 41.2 10.7 41.9 11.8L44.4 15.6H46.5C47.5 15.6 48.2 16.4 48.2 17.4V22.8C48.2 23.5 47.6 24 46.9 24H32.4V10Z"
          fill={bodyFill}
          stroke={strokeColor}
          strokeWidth={strokeW}
          strokeLinejoin="round"
        />
        <path d="M34.2 11.7H38.9L42.2 15.6H34.2V11.7Z" fill={glassFill} />
        <rect
          x="4.5"
          y="19"
          width="5.5"
          height="3.2"
          rx="0.6"
          fill="none"
          stroke={strokeColor}
          strokeWidth="0.9"
          opacity="0.7"
        />
        <path
          d="M5.6 20.1H8.9M5.6 21.2H8.9"
          stroke={strokeColor}
          strokeWidth="0.8"
          strokeLinecap="round"
          opacity="0.65"
        />
        <path
          d="M4.5 15.6H13.5L15.1 12.9L16.8 17.9L18.3 15.6H29.5"
          fill="none"
          stroke={accentFill}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M24.5 8.9V13.1M22.4 11H26.6"
          stroke={accentFill}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path d="M12.0 24.2A4.5 4.5 0 0 1 21.0 24.2Z" fill={strokeColor} opacity="0.22" />
        <path d="M36.5 24.2A4.5 4.5 0 0 1 45.5 24.2Z" fill={strokeColor} opacity="0.22" />
        <circle cx="16.5" cy="24.4" r="3.5" fill={tireFill} />
        <circle cx="16.5" cy="24.4" r="1.4" fill={hubFill} />
        <circle cx="41.0" cy="24.4" r="3.5" fill={tireFill} />
        <circle cx="41.0" cy="24.4" r="1.4" fill={hubFill} />
      </svg>
    );
  }

  return (
    <svg
      width="64"
      height="32"
      viewBox="0 0 64 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
      aria-hidden="true"
      className="max-w-full h-auto shrink-0"
    >
      <path d="M5.2 6.2C5.2 4.8 6.5 4.1 8.0 4.1C9.5 4.1 10.8 4.8 10.8 6.2H5.2Z" fill={strokeColor} />
      <rect
        x="13.5"
        y="3.2"
        width="16.5"
        height="3"
        rx="0.9"
        fill={claddingFill}
        stroke={strokeColor}
        strokeWidth="1"
      />
      <rect x="33" y="3.6" width="11.2" height="2.4" rx="1" fill={beaconFill} />
      <path
        d="M4.2 6.2H39.8L41.4 7.8V27.4H2.4V8.2L4.2 6.2Z"
        fill={bodyFill}
        stroke={strokeColor}
        strokeWidth={strokeW}
        strokeLinejoin="round"
      />
      <path
        d="M14.2 6.6V23M28.8 6.6V23"
        stroke={strokeColor}
        strokeWidth="0.85"
        opacity="0.45"
      />
      <rect x="6.5" y="9.2" width="5.4" height="2.4" rx="0.8" fill={glassFill} />
      <rect x="31.5" y="9.2" width="6.2" height="2.4" rx="0.8" fill={glassFill} />
      <path
        d="M21.5 10L25.6 11.4V14.9C25.6 17.5 23.8 19.4 21.5 20.4C19.2 19.4 17.4 17.5 17.4 14.9V11.4L21.5 10Z"
        fill={accentFill}
        fillOpacity={selected ? 0.14 : 0.12}
        stroke={accentFill}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M21.5 12.9V17.1M19.4 15H23.6"
        stroke={accentFill}
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M41.4 8.8H50.8L52.6 10.6L56.8 17H59.6C60.6 17 61.3 17.7 61.3 18.7V27.4H41.4V8.8Z"
        fill={bodyFill}
        stroke={strokeColor}
        strokeWidth={strokeW}
        strokeLinejoin="round"
      />
      <path d="M43.4 11.2H49.6L53.4 16.8H43.4V11.2Z" fill={glassFill} />
      <path
        d="M60.8 18.8H62.8V25.6H60.6"
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M61.2 22H62.8" stroke={strokeColor} strokeWidth="1.2" strokeLinecap="round" />
      <rect x="2.6" y="22.6" width="58.4" height="4.8" rx="0.8" fill={claddingFill} />
      <line x1="2.6" y1="22.6" x2="61" y2="22.6" stroke={strokeColor} strokeWidth="1" opacity="0.7" />
      <rect
        x="3.2"
        y="26"
        width="57.6"
        height="1.6"
        rx="0.6"
        fill={selected ? '#334155' : '#475569'}
      />
      <path
        d="M5.4 27.6L7.4 22.8H22.8L24.8 27.6H5.4Z"
        fill={selected ? '#1E293B' : '#475569'}
      />
      <path
        d="M45.8 27.6L47.6 22.8H54.6L56.4 27.6H45.8Z"
        fill={selected ? '#1E293B' : '#475569'}
      />
      <circle cx="10.4" cy="28.1" r="3.8" fill={tireFill} />
      <circle cx="10.4" cy="28.1" r="1.5" fill={hubFill} />
      <circle cx="19.8" cy="28.1" r="3.8" fill={tireFill} />
      <circle cx="19.8" cy="28.1" r="1.5" fill={hubFill} />
      <circle cx="51.1" cy="28.1" r="3.8" fill={tireFill} />
      <circle cx="51.1" cy="28.1" r="1.5" fill={hubFill} />
    </svg>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  user,
  profile,
  loadingProfile,
  onProfileSaved,
  activeView: controlledView,
  onNavigate,
  selectedTier: controlledTier,
  onSelectTier,
}) => {
  const [internalView, setInternalView] = useState<HomeSubView>('home');
  const [internalTier, setInternalTier] = useState<AmbulanceTierId>('als');
  const activeView = controlledView ?? internalView;
  const selectedTier = controlledTier ?? internalTier;

  const navigate = useCallback(
    (view: HomeSubView) => {
      setProfileMenuOpen(false);
      if (onNavigate) {
        onNavigate(view);
      } else {
        setInternalView(view);
      }
    },
    [onNavigate]
  );

  const chooseTier = (tier: AmbulanceTierId) => {
    if (onSelectTier) {
      onSelectTier(tier);
    } else {
      setInternalTier(tier);
    }
  };

  const [dispatchLaunch, setDispatchLaunch] =
    useState<DispatchLaunchOptions | null>(null);
  const [launchingDispatch, setLaunchingDispatch] = useState(false);
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [dispatchesLoading, setDispatchesLoading] = useState(true);
  const [dispatchesError, setDispatchesError] = useState<string | null>(null);
  const [inspectedDispatch, setInspectedDispatch] =
    useState<DispatchRecord | null>(null);
  const [gpsLock, setGpsLock] = useState<GpsLockState>({ status: 'idle' });
  const [homeTab, setHomeTab] = useState<'emergency' | 'hospitals' | 'scheduled'>('emergency');
  const [scheduleWindow, setScheduleWindow] = useState<'+30 min' | 'Today' | 'Tomorrow'>('+30 min');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const tabClockMaskId = useId();
  const mapsBaseClipId = useId();
  const gpsGlowFilterId = useId();
  const nearestSkyGlassGradId = useId();
  const savedSteelGlassGradId = useId();
  const savedAmberLobbyGradId = useId();

  useEffect(() => {
    if (activeView !== 'home') {
      setIsHeaderScrolled(false);
      return;
    }
    const syncScroll = () => {
      const containerScroll = mainScrollRef.current?.scrollTop ?? 0;
      const windowScroll = typeof window !== 'undefined' ? window.scrollY : 0;
      setIsHeaderScrolled(Math.max(containerScroll, windowScroll) > 6);
    };
    syncScroll();
    const el = mainScrollRef.current;
    el?.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('scroll', syncScroll, { passive: true });
    return () => {
      el?.removeEventListener('scroll', syncScroll);
      window.removeEventListener('scroll', syncScroll);
    };
  }, [activeView]);

  useEffect(() => {
    if (!user.uid || !user.emailVerified) {
      setDispatches([]);
      setDispatchesLoading(false);
      return;
    }
    setDispatchesLoading(true);
    setDispatchesError(null);
    const unsub = subscribeUserDispatches(
      user.uid,
      (records) => {
        setDispatches(records);
        setDispatchesLoading(false);
      },
      (err) => {
        setDispatchesLoading(false);
        setDispatchesError(
          formatUserFriendlyError(err, 'Unable to load dispatch history.')
        );
      }
    );
    return () => unsub();
  }, [user.uid, user.emailVerified]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handlePointerDownOutside = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDownOutside);
    return () =>
      window.removeEventListener('mousedown', handlePointerDownOutside);
  }, [profileMenuOpen]);

  useEffect(() => {
    if (!inspectedDispatch && !profileMenuOpen && activeView === 'home') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedDispatch) {
          setInspectedDispatch(null);
        } else if (profileMenuOpen) {
          setProfileMenuOpen(false);
        } else if (activeView !== 'home') {
          navigate('home');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedDispatch, profileMenuOpen, activeView, navigate]);

  const activeDispatch = useMemo(
    () => dispatches.find((d) => isActiveDispatchStatus(d.status)) ?? null,
    [dispatches]
  );

  const historyDispatches = useMemo(
    () => dispatches.filter((d) => !isActiveDispatchStatus(d.status)),
    [dispatches]
  );

  const selectedTierObj = useMemo(
    () => AMBULANCE_TIERS.find((t) => t.id === selectedTier) ?? AMBULANCE_TIERS[1],
    [selectedTier]
  );

  const handleQuickGpsProbe = () => {
    if (activeDispatch) {
      setDispatchLaunch({ activeDispatch });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsLock({
        status: 'error',
        message: 'GPS unavailable — enter pickup address.',
      });
      return;
    }
    setGpsLock({ status: 'locking' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLock({
          status: 'locked',
          accuracyMeters: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null,
          lat: Number.isFinite(pos.coords.latitude) ? pos.coords.latitude : undefined,
          lng: Number.isFinite(pos.coords.longitude) ? pos.coords.longitude : undefined,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsLock({
            status: 'error',
            message: 'Location blocked — tap pickup field to search.',
          });
        } else {
          setGpsLock({
            status: 'error',
            message: 'GPS signal weak — enter address or retry.',
          });
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 20000 }
    );
  };

  const launchInstantDispatch = () => {
    if (launchingDispatch) return;
    setLaunchingDispatch(true);
    setProfileMenuOpen(false);
    setDispatchLaunch(
      activeDispatch
        ? { activeDispatch }
        : { useGps: true, tier: selectedTier }
    );
  };

  const lockedCoords =
    gpsLock.status === 'locked' &&
    typeof gpsLock.lat === 'number' &&
    typeof gpsLock.lng === 'number'
      ? { lat: gpsLock.lat, lng: gpsLock.lng }
      : null;

  if (dispatchLaunch) {
    return (
      <DispatchMapScreen
        user={user}
        profile={profile}
        loadingProfile={loadingProfile}
        onProfileSaved={onProfileSaved}
        initialTier={dispatchLaunch.tier}
        initialOpenSearch={dispatchLaunch.openSearch}
        initialUseGps={dispatchLaunch.useGps}
        initialPickupCoords={dispatchLaunch.useGps ? lockedCoords : null}
        initialPickupAccuracy={
          dispatchLaunch.useGps && gpsLock.status === 'locked'
            ? gpsLock.accuracyMeters
            : null
        }
        activeDispatch={dispatchLaunch.activeDispatch ?? null}
        onBack={() => {
          setLaunchingDispatch(false);
          setDispatchLaunch(null);
        }}
      />
    );
  }

  const rawName = (profile?.fullName || user.displayName || '').trim();
  const userInitial = (rawName || user.email || 'R').charAt(0).toUpperCase();

  const hasBloodGroup = Boolean(
    profile?.bloodGroup && profile.bloodGroup !== 'Unknown'
  );
  const hasEmergencyContact = Boolean(profile?.emergencyContact?.trim());
  const vaultReady = hasBloodGroup && hasEmergencyContact;

  const activeBadge = activeDispatch
    ? formatStatusBadge(activeDispatch.status)
    : null;
  const activeRouteClasses = activeDispatch
    ? getDispatchRouteClasses(activeDispatch.status)
    : null;

  const subScreenMeta: Record<
    Exclude<HomeSubView, 'home'>,
    { title: string; subtitle: string }
  > = {
    tiers: {
      title: 'Support Tiers',
      subtitle: 'Select response unit & clinical equipment level',
    },
    'medical-id': {
      title: 'Medical ID',
      subtitle: 'Blood group and emergency contact synced with responders',
    },
    history: {
      title: 'Dispatch History',
      subtitle: 'Logged emergency responses and unit dispatches',
    },
  };

  return (
    <div className="resq-fade-in relative flex h-full w-full flex-col overflow-hidden bg-[#CFD8E3] bg-[linear-gradient(180deg,#CFD8E3_0%,#DDE4EE_55%,#C8D3E0_100%)] text-[#0F172A]">
      <style>{SEARCH_GLOW_STYLES}</style>
      {/* Architectural Daylight City Street-Grid Backdrop (fades into lower mist) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.85)_0%,rgba(0,0,0,0.45)_42%,transparent_72%)] [-webkit-mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.85)_0%,rgba(0,0,0,0.45)_42%,transparent_72%)]"
      >
        <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern
              id="resq-city-street-grid"
              width="96"
              height="96"
              patternUnits="userSpaceOnUse"
            >
              {/* Secondary cross-block streets */}
              <path
                d="M32 0V96M64 0V96M0 32H96M0 64H96"
                fill="none"
                stroke="rgba(15, 23, 42, 0.045)"
                strokeWidth="0.75"
              />
              {/* Primary arterial grid */}
              <path
                d="M96 0H0V96"
                fill="none"
                stroke="rgba(15, 23, 42, 0.07)"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#resq-city-street-grid)" />
        </svg>
      </div>

      {/* Whisper-Quiet Concentric Radar Pulse in Open Upper-Right Corner */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 top-[calc(3.25rem+env(safe-area-inset-top))] z-0 flex h-44 w-44 items-center justify-center sm:right-6 lg:right-14"
      >
        <span className="absolute h-40 w-40 rounded-full border border-slate-900/10" />
        <span className="absolute h-28 w-28 rounded-full border border-emerald-600/20 motion-safe:animate-[ping_3.6s_cubic-bezier(0,0,0.2,1)_infinite]" />
        <span className="absolute h-16 w-16 rounded-full border border-emerald-600/20" />
        <span className="h-2 w-2 rounded-full bg-emerald-600/25" />
      </div>

      {/* Top Navigation Bar (Sub-screen header stays pinned above <main>) */}
      {activeView !== 'home' && (
        <header className="relative z-20 mx-auto flex w-full max-w-4xl shrink-0 items-center justify-between gap-2.5 px-3 pt-[calc(0.85rem+env(safe-area-inset-top))] pb-3 sm:px-6 lg:pt-[calc(1.25rem+env(safe-area-inset-top))]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-label="Back to Home"
              className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300/75 bg-white/85 px-3.5 text-[13px] font-semibold text-[#0F172A] shadow-[0_4px_16px_rgba(15,23,42,0.05)] backdrop-blur-md transition-colors hover:bg-white active:scale-[0.98] cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back</span>
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] sm:text-[18px] font-semibold tracking-tight text-[#0F172A]">
                {subScreenMeta[activeView].title}
              </h1>
              <p className="hidden sm:block truncate text-[12px] text-[#475569]">
                {subScreenMeta[activeView].subtitle}
              </p>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Area (balanced Home layout with sticky frosted header, or dedicated sub-screen) */}
      <main
        ref={mainScrollRef}
        onScroll={(e) => {
          if (activeView === 'home') {
            setIsHeaderScrolled(
              Math.max(e.currentTarget.scrollTop, window.scrollY) > 6
            );
          }
        }}
        className={`no-scrollbar relative z-10 flex flex-1 min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain ${
          activeView === 'home'
            ? 'pb-0'
            : 'px-2.5 sm:px-6 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:py-4'
        }`}
      >
        {activeView === 'home' && (
          <>
            <header
              style={{
                backgroundColor: isHeaderScrolled
                  ? 'rgba(221, 228, 238, 0.48)'
                  : 'rgba(215, 224, 235, 0.14)',
                backdropFilter: isHeaderScrolled
                  ? 'blur(12px) saturate(145%)'
                  : 'blur(4px)',
                WebkitBackdropFilter: isHeaderScrolled
                  ? 'blur(12px) saturate(145%)'
                  : 'blur(4px)',
                borderBottom: isHeaderScrolled
                  ? '1px solid rgba(255, 255, 255, 0.48)'
                  : '1px solid transparent',
                boxShadow: isHeaderScrolled
                  ? '0 1px 0 rgba(15, 23, 42, 0.06), 0 8px 24px -10px rgba(15, 23, 42, 0.12)'
                  : 'none',
              }}
              className="sticky top-0 z-40 w-full shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 lg:pt-[max(1.1rem,env(safe-area-inset-top))] transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 motion-reduce:transition-none"
            >
              {isHeaderScrolled && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.02) 100%)',
                  }}
                />
              )}

              <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
                <div className="flex min-h-[44px] min-w-0 shrink-0 items-center whitespace-nowrap">
                  <BrandHeader variant="light" size="prominent" />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href="tel:112"
                    aria-label="Call emergency 112"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E11920]/30 bg-[#E11920] px-2.5 sm:px-3 text-[11.5px] font-bold tracking-[0.06em] text-white whitespace-nowrap shadow-[0_4px_12px_rgba(225,25,32,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 hover:bg-[#C8141B] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11920] focus-visible:ring-offset-2 focus-visible:ring-offset-[#DDE4EE] cursor-pointer shrink-0"
                  >
                    <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>SOS 112</span>
                  </a>

                  <div ref={profileMenuRef} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setProfileMenuOpen((prev) => !prev)}
                      aria-label="Account, Medical ID, and Dispatch History"
                      aria-haspopup="menu"
                      aria-expanded={profileMenuOpen}
                      className="group flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center cursor-pointer"
                    >
                      <span
                        className={`relative flex h-9 w-9 items-center justify-center rounded-full border text-[14px] font-bold leading-none text-[#0F172A] shadow-[0_2px_8px_rgba(15,23,42,0.06)] backdrop-blur-md transition group-hover:bg-white group-active:scale-95 ${
                          isHeaderScrolled
                            ? 'border-white/75 bg-white/95'
                            : 'border-slate-300/80 bg-white/88'
                        }`}
                      >
                        {userInitial || <UserIcon className="h-4 w-4" aria-hidden="true" />}
                        <span
                          aria-hidden="true"
                          className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#CFD8E3] ${
                            vaultReady ? 'bg-[#059669]' : 'bg-[#D97706]'
                          }`}
                        />
                      </span>
                    </button>

                    {profileMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Account menu"
                        className="resq-fade-up absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-300/75 bg-white/95 backdrop-blur-md shadow-[0_12px_32px_rgba(15,23,42,0.12)]"
                      >
                        <div className="border-b border-slate-200/80 px-4 py-3">
                          <p className="truncate text-[13px] font-semibold text-[#0F172A]">
                            {rawName || 'RESQ Member'}
                          </p>
                          <p className="truncate text-[11.5px] text-[#475569]">
                            {user.email}
                          </p>
                        </div>

                        <div className="divide-y divide-slate-200/80">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => navigate('medical-id')}
                            className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50/90 cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <HeartPulse
                                className="h-4 w-4 text-[#E11920] shrink-0"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-medium text-[#0F172A]">
                                  Medical ID
                                </p>
                                <p
                                  className={`text-[11px] font-medium ${
                                    vaultReady ? 'text-[#047857]' : 'text-[#B45309]'
                                  }`}
                                >
                                  {vaultReady ? 'Vault Ready' : 'Setup incomplete'}
                                </p>
                              </div>
                            </div>
                            <ChevronRight
                              className="h-4 w-4 text-[#64748B] shrink-0"
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => navigate('history')}
                            className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50/90 cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Clock
                                className="h-4 w-4 text-[#475569] shrink-0"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-medium text-[#0F172A]">
                                  Dispatch History
                                </p>
                                <p className="text-[11px] text-[#475569] tabular-nums">
                                  {dispatchesLoading
                                    ? 'Syncing…'
                                    : `${historyDispatches.length} logged`}
                                </p>
                              </div>
                            </div>
                            <ChevronRight
                              className="h-4 w-4 text-[#64748B] shrink-0"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </header>

            <div className="mx-auto flex w-full max-w-none flex-1 flex-col justify-between gap-3 px-2.5 pt-1 pb-2 sm:max-w-[540px] sm:px-6 lg:my-auto lg:flex-none lg:max-w-5xl lg:grid lg:grid-cols-[1.12fr_0.88fr] lg:items-end lg:gap-8 lg:py-3">
            <div className="space-y-2.5">
              {/* Compact Hero Readout (preserved active-dispatch copy OR live split arrival readout) */}
              {activeDispatch ? (
                <div className="resq-fade-up resq-stagger-1 space-y-0.5 px-0.5">
                  <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#475569]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#059669]"
                    />
                    <span>{`Live dispatch · ${activeDispatch.unitCode}`}</span>
                  </div>

                  <h1 className="text-[25px] sm:text-[28px] font-semibold tracking-tight text-[#0F172A] leading-[1.12] text-balance">
                    Ambulance in minutes
                  </h1>
                </div>
              ) : (
                (() => {
                  const parsedTierMinutes = Number.parseInt(
                    String(selectedTierObj.etaMinutes).replace(/[^\d]/g, ''),
                    10
                  );
                  const safeTierMinutes =
                    Number.isFinite(parsedTierMinutes) && parsedTierMinutes > 0
                      ? parsedTierMinutes
                      : 6;
                  const readoutKey =
                    homeTab === 'emergency'
                      ? `emergency-${selectedTierObj.id}`
                      : homeTab === 'scheduled'
                        ? `scheduled-${scheduleWindow}`
                        : 'hospitals';

                  const leftFigure =
                    homeTab === 'emergency'
                      ? String(safeTierMinutes)
                      : homeTab === 'hospitals'
                        ? 'ER'
                        : scheduleWindow === '+30 min'
                          ? '+30'
                          : scheduleWindow;

                  const leftTopLabel =
                    homeTab === 'emergency'
                      ? 'min'
                      : homeTab === 'hospitals'
                        ? 'LIVE'
                        : 'PLAN';

                  const leftBottomLabel =
                    homeTab === 'emergency'
                      ? 'away'
                      : homeTab === 'hospitals'
                        ? '24/7'
                        : scheduleWindow === '+30 min'
                          ? 'min'
                          : 'slot';

                  const leftTopLabelClass =
                    homeTab === 'emergency'
                      ? 'text-[13px] font-bold tracking-[-0.01em] text-[#047857]'
                      : 'text-[10px] font-semibold uppercase tracking-[0.1em] text-[#64748B]';

                  const leftBottomLabelClass =
                    homeTab === 'emergency'
                      ? 'text-[11px] font-semibold tracking-[0.01em] text-[#64748B]'
                      : 'text-[13px] font-bold tracking-[-0.01em] text-[#047857] tabular-nums';

                  const leftFigureClass =
                    homeTab === 'scheduled' && scheduleWindow !== '+30 min'
                      ? 'text-[24px] font-bold tracking-[-0.03em] leading-[0.95] text-[#0F172A] whitespace-nowrap'
                      : homeTab === 'hospitals'
                        ? 'text-[34px] sm:text-[36px] font-bold tracking-[-0.04em] leading-[0.9] text-[#0F172A]'
                        : 'text-[42px] sm:text-[44px] font-bold tracking-[-0.045em] leading-[0.9] text-[#0F172A] tabular-nums';

                  const primaryLine =
                    homeTab === 'emergency'
                      ? `${selectedTierObj.name} standing by`
                      : homeTab === 'hospitals'
                        ? historyDispatches[0]?.hospitalName
                          ? `${historyDispatches[0].hospitalName} ER route`
                          : 'Hospital ER routing'
                        : 'Scheduled pickup preview';

                  const secondaryLine =
                    homeTab === 'scheduled'
                      ? gpsLock.status === 'locked'
                        ? `Pickup locked · ${scheduleWindow} window`
                        : `Window · ${scheduleWindow} pickup`
                      : gpsLock.status === 'locked'
                        ? 'Pickup locked · ready to dispatch'
                        : 'Tap GPS for exact arrival';

                  return (
                    <div className="resq-fade-up resq-stagger-1 flex min-h-[48px] min-w-0 items-center gap-3.5 px-0.5">
                      <div
                        key={`figure-${readoutKey}`}
                        className="flex shrink-0 items-center gap-2 motion-safe:animate-[resq-fade-up_150ms_cubic-bezier(0.16,1,0.3,1)_both]"
                      >
                        <span className={leftFigureClass}>{leftFigure}</span>
                        <span
                          className={`flex flex-col gap-0.5 leading-none ${
                            homeTab === 'emergency' ? 'justify-center' : 'justify-between'
                          }`}
                        >
                          <span className={leftTopLabelClass}>
                            {leftTopLabel}
                          </span>
                          <span className={leftBottomLabelClass}>
                            {leftBottomLabel}
                          </span>
                        </span>
                      </div>

                      <span
                        aria-hidden="true"
                        className="h-9 w-px shrink-0 bg-slate-400/50"
                      />

                      <div
                        key={`context-${readoutKey}-${gpsLock.status}`}
                        className="flex min-w-0 flex-1 flex-col gap-0.5 motion-safe:animate-[resq-fade-up_150ms_cubic-bezier(0.16,1,0.3,1)_both]"
                      >
                        <h1 className="truncate text-[15px] sm:text-[16px] font-bold leading-tight tracking-[-0.02em] text-[#0F172A]">
                          {primaryLine}
                        </h1>
                        <p className="truncate text-[12.5px] font-medium leading-snug text-[#475569]">
                          {secondaryLine}
                        </p>
                      </div>
                    </div>
                  );
                })()
              )}

              {/* Search Pickup + Inline GPS Bar (dual-layer hovering red & obsidian edge glow) */}
              <div className="resq-fade-up resq-stagger-1 group relative z-10 overflow-visible rounded-[20px]">
                {/* Layer 1: Outer luminous hovering aura (blur lives outside overflow-hidden so halo spills cleanly) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-[3px] z-0 opacity-[0.78] transition-opacity duration-300 group-hover:opacity-[0.92] group-focus-within:opacity-[0.92]"
                  style={{ filter: 'blur(13px)' }}
                >
                  <div className="relative h-full w-full overflow-hidden rounded-[22px]">
                    <div
                      className="resq-search-glow-spin"
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: '160%',
                        minWidth: '560px',
                        aspectRatio: '1 / 1',
                        background:
                          'conic-gradient(from 0deg, transparent 0deg, transparent 200deg, rgba(15, 23, 42, 0.28) 235deg, rgba(153, 27, 27, 0.65) 262deg, #E11920 296deg, #FF3B42 322deg, rgba(251, 113, 133, 0.85) 340deg, transparent 360deg)',
                      }}
                    />
                  </div>
                </div>

                {/* Layer 2: Razor-sharp 2px red & obsidian perimeter rim */}
                <div className="relative z-10 overflow-hidden rounded-[20px] bg-slate-300/70 p-[2px] shadow-[0_8px_24px_rgba(15,23,42,0.07)]">
                  <div
                    aria-hidden="true"
                    className="resq-search-glow-spin pointer-events-none"
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      width: '160%',
                      minWidth: '560px',
                      aspectRatio: '1 / 1',
                      background:
                        'conic-gradient(from 0deg, transparent 0deg, transparent 205deg, rgba(15, 23, 42, 0.88) 245deg, #0F172A 268deg, #991B1B 292deg, #E11920 318deg, #FF4D54 338deg, transparent 360deg)',
                    }}
                  />

                  {/* Layer 3: Pure crisp white interior (zero color bleed) */}
                  <div className="relative z-10 flex items-center gap-2 rounded-[18px] bg-white p-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDispatchLaunch(
                          activeDispatch
                            ? { activeDispatch }
                            : { openSearch: true, tier: selectedTier }
                        )
                      }
                      className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 text-left transition-colors hover:bg-slate-50/90 cursor-pointer"
                    >
                      <Search
                        className="h-4 w-4 shrink-0 text-[#047857]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-[#0F172A]">
                          {activeDispatch
                            ? 'Resume live dispatch'
                            : 'Where is the pickup?'}
                        </span>
                        <span className="block truncate text-[11.5px] text-[#475569]">
                          {gpsLock.status === 'locked'
                            ? gpsLock.accuracyMeters !== null
                              ? `GPS locked (±${gpsLock.accuracyMeters}m)`
                              : 'GPS coordinates locked'
                            : gpsLock.status === 'locking'
                              ? 'Acquiring GPS coordinates…'
                              : gpsLock.status === 'error'
                                ? gpsLock.message
                                : 'Search address or tap GPS'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleQuickGpsProbe}
                      disabled={gpsLock.status === 'locking'}
                      title="Use current GPS location"
                      aria-label="Use current GPS location"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center shrink-0 rounded-xl transition-transform duration-150 hover:bg-slate-100/80 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4] disabled:opacity-60 cursor-pointer"
                    >
                      <svg
                        width="28"
                        height="26"
                        viewBox="0 0 32 30"
                        fill="none"
                        shapeRendering="geometricPrecision"
                        overflow="visible"
                        aria-hidden="true"
                        className={gpsLock.status === 'locking' ? 'animate-pulse opacity-75' : ''}
                      >
                        <defs>
                          <clipPath id={mapsBaseClipId}>
                            <path d="M 5.6 17.0 H 26.4 Q 27.6 17.0 27.9 18.15 L 30.3 27.35 Q 30.6 28.5 29.35 28.5 H 2.65 Q 1.4 28.5 1.7 27.35 L 4.1 18.15 Q 4.4 17.0 5.6 17.0 Z" />
                          </clipPath>
                        </defs>
                        <g clipPath={`url(#${mapsBaseClipId})`}>
                          <polygon points="5.4,16.5 17.0,16.5 17.0,24.65" fill="#4285F4" />
                          <polygon points="1.5,16.5 5.4,16.5 10.6,20.15 1.5,24.1" fill="#FBBC04" />
                          <polygon points="1.5,24.1 10.6,20.15 23.2,29.0 1.0,29.0" fill="#34A853" />
                          <polygon points="16.0,16.5 30.0,16.5 29.2,18.8 16.0,21.8" fill="#FBBC04" />
                          <polygon points="14.2,22.68 16.0,21.8 29.2,18.8 31.5,29.0 23.2,29.0" fill="#4285F4" />
                          <line
                            x1="5.4"
                            y1="16.5"
                            x2="23.2"
                            y2="29.0"
                            stroke="#FFFFFF"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                          />
                          <line
                            x1="1.5"
                            y1="24.1"
                            x2="10.6"
                            y2="20.15"
                            stroke="#FFFFFF"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                          />
                          <line
                            x1="16.0"
                            y1="21.8"
                            x2="29.2"
                            y2="18.8"
                            stroke="#FFFFFF"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 16 1.9 A 6.3 6.3 0 0 0 9.7 8.2 C 9.7 12.2 13.4 17.4 15.35 21.4 C 15.65 22.0 16.35 22.0 16.65 21.4 C 18.6 17.4 22.3 12.2 22.3 8.2 A 6.3 6.3 0 0 0 16 1.9 Z"
                            fill="#FFFFFF"
                            stroke="#FFFFFF"
                            strokeWidth="3"
                            strokeLinejoin="round"
                          />
                        </g>
                        <path
                          d="M 16 1.9 A 6.3 6.3 0 0 0 9.7 8.2 C 9.7 12.2 13.4 17.4 15.35 21.4 C 15.65 22.0 16.35 22.0 16.65 21.4 C 18.6 17.4 22.3 12.2 22.3 8.2 A 6.3 6.3 0 0 0 16 1.9 Z"
                          fill="#EA4335"
                        />
                        <circle cx="16" cy="8.2" r="2.65" fill="#FFFFFF" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              {/* Segmented Filter Pill Row (3D volumetric glossy pills + smoked ambient blend) */}
              <div className="resq-fade-up resq-stagger-1 relative overflow-visible">
                {/* Atmospheric dark mist blend (strictly behind tabs, never clips) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-6 -inset-y-5 z-0"
                >
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(62% 70% at 50% 50%, rgba(15, 23, 42, 0.22) 0%, rgba(15, 23, 42, 0.13) 48%, rgba(15, 23, 42, 0.04) 76%, transparent 100%)',
                      filter: 'blur(10px)',
                    }}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, rgba(15, 23, 42, 0.12) 0%, transparent 28%, transparent 72%, rgba(15, 23, 42, 0.12) 100%)',
                      maskImage:
                        'linear-gradient(to bottom, transparent 0%, black 38%, black 62%, transparent 100%)',
                      WebkitMaskImage:
                        'linear-gradient(to bottom, transparent 0%, black 38%, black 62%, transparent 100%)',
                    }}
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Dispatch mode"
                  className="relative z-10 flex min-h-[44px] w-full items-center gap-2"
                >
                {(
                  [
                    { id: 'emergency', label: 'Emergency' },
                    { id: 'hospitals', label: 'Hospitals' },
                    { id: 'scheduled', label: 'Scheduled' },
                  ] as const
                ).map((tab) => {
                  const isActive = homeTab === tab.id;

                  const obsidianRimStyle: React.CSSProperties = {
                    background:
                      'linear-gradient(135deg, rgba(15, 23, 42, 0.92) 0%, rgba(71, 85, 105, 0.55) 38%, rgba(148, 163, 184, 0.85) 68%, rgba(226, 232, 240, 0.96) 86%, rgba(100, 116, 139, 0.72) 100%)',
                    boxShadow:
                      '0 12px 26px -4px rgba(15, 23, 42, 0.52), 0 4px 10px rgba(15, 23, 42, 0.24)',
                  };

                  const obsidianFaceStyle: React.CSSProperties = {
                    background:
                      'radial-gradient(95% 110% at 88% 88%, rgba(203, 213, 225, 0.34) 0%, rgba(100, 116, 139, 0.24) 28%, rgba(30, 41, 59, 0.18) 54%, transparent 74%), radial-gradient(85% 95% at 18% 22%, #020408 0%, #060911 45%, #0B1120 100%)',
                    boxShadow:
                      'inset 1.5px 1.5px 5px rgba(0, 0, 0, 0.82), inset -3px -4px 10px rgba(203, 213, 225, 0.24), inset -1px -1px 3px rgba(248, 250, 252, 0.32)',
                  };

                  const coloredRimStyle: React.CSSProperties =
                    tab.id === 'emergency'
                      ? {
                          background:
                            'linear-gradient(135deg, rgba(69, 10, 10, 0.92) 0%, rgba(185, 28, 28, 0.72) 42%, rgba(239, 68, 68, 0.92) 72%, rgba(254, 202, 202, 0.95) 88%, rgba(251, 146, 60, 0.82) 100%)',
                          boxShadow: '0 4px 12px -4px rgba(185, 28, 28, 0.28)',
                        }
                      : tab.id === 'hospitals'
                        ? {
                            background:
                              'linear-gradient(135deg, rgba(2, 44, 34, 0.92) 0%, rgba(4, 120, 87, 0.72) 42%, rgba(16, 185, 129, 0.92) 72%, rgba(167, 243, 208, 0.95) 88%, rgba(110, 231, 183, 0.88) 100%)',
                            boxShadow: '0 4px 12px -4px rgba(4, 120, 87, 0.28)',
                          }
                        : {
                            background:
                              'linear-gradient(135deg, rgba(15, 23, 66, 0.92) 0%, rgba(29, 78, 216, 0.76) 40%, rgba(6, 182, 212, 0.92) 70%, rgba(103, 232, 249, 0.96) 85%, rgba(134, 239, 172, 0.94) 100%)',
                            boxShadow: '0 4px 12px -4px rgba(29, 78, 216, 0.28)',
                          };

                  const coloredFaceStyle: React.CSSProperties =
                    tab.id === 'emergency'
                      ? {
                          background:
                            'radial-gradient(92% 112% at 88% 86%, rgba(254, 202, 202, 0.44) 0%, rgba(239, 68, 68, 0.42) 26%, rgba(153, 27, 27, 0.35) 52%, transparent 74%), radial-gradient(85% 95% at 18% 22%, #1A0406 0%, #3B080D 46%, #7F1D1D 100%)',
                          boxShadow:
                            'inset 1.5px 1.5px 5px rgba(20, 2, 4, 0.75), inset -3px -4px 10px rgba(254, 202, 202, 0.26), inset -1px -1px 3px rgba(254, 226, 226, 0.36)',
                        }
                      : tab.id === 'hospitals'
                        ? {
                            background:
                              'radial-gradient(92% 112% at 88% 86%, rgba(167, 243, 208, 0.44) 0%, rgba(16, 185, 129, 0.40) 26%, rgba(4, 120, 87, 0.35) 52%, transparent 74%), radial-gradient(85% 95% at 18% 22%, #02140E 0%, #052E21 46%, #065F46 100%)',
                            boxShadow:
                              'inset 1.5px 1.5px 5px rgba(1, 20, 14, 0.75), inset -3px -4px 10px rgba(167, 243, 208, 0.26), inset -1px -1px 3px rgba(209, 250, 229, 0.36)',
                          }
                        : {
                            background:
                              'radial-gradient(92% 112% at 88% 86%, rgba(165, 243, 252, 0.46) 0%, rgba(34, 211, 238, 0.38) 24%, rgba(37, 99, 235, 0.42) 50%, transparent 74%), radial-gradient(85% 95% at 18% 22%, #03071E 0%, #0A194E 46%, #1E3A8A 100%)',
                            boxShadow:
                              'inset 1.5px 1.5px 5px rgba(2, 6, 30, 0.78), inset -3px -4px 10px rgba(103, 232, 249, 0.28), inset -1px -1px 3px rgba(167, 243, 208, 0.34)',
                          };

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setHomeTab(tab.id)}
                      className={`flex-1 min-w-0 min-h-[44px] flex items-center justify-center relative rounded-full cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0F172A]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#DDE4EE] ${
                        isActive ? 'z-20' : 'z-10'
                      }`}
                    >
                      <span className="resq-3d-tab-press flex w-full items-center justify-center rounded-full motion-safe:active:scale-[0.97]">
                        <span
                          className={`resq-3d-tab-shell relative h-[40px] w-full rounded-full ${
                            isActive ? 'z-20' : 'z-10'
                          }`}
                          style={{
                            transform: isActive
                              ? 'translate3d(0, -1px, 0) scale(1.05)'
                              : 'translate3d(0, 0, 0) scale(0.955)',
                          }}
                        >
                          {/* Layer 1: Colored Fresnel rim + eclipse face */}
                          <span
                            aria-hidden="true"
                            style={coloredRimStyle}
                            className="pointer-events-none absolute inset-0 rounded-full p-[1.5px]"
                          >
                            <span
                              style={coloredFaceStyle}
                              className="block h-full w-full rounded-full"
                            />
                          </span>

                          {/* Layer 2: Obsidian-black active layer (opacity-only cross-fade) */}
                          <span
                            aria-hidden="true"
                            style={{
                              ...obsidianRimStyle,
                              opacity: isActive ? 1 : 0,
                            }}
                            className="resq-3d-tab-obsidian pointer-events-none absolute inset-0 rounded-full p-[1.5px]"
                          >
                            <span
                              style={obsidianFaceStyle}
                              className="block h-full w-full rounded-full"
                            />
                          </span>

                          {/* Layer 3: Fixed-geometry icon + label (opacity-only sharpen) */}
                          <span
                            className="resq-3d-tab-content relative z-10 flex items-center justify-center gap-1.5 h-full w-full px-2 text-[12px] sm:text-[12.5px] font-semibold leading-none tracking-[-0.01em] text-white whitespace-nowrap"
                            style={{ opacity: isActive ? 1 : 0.88 }}
                          >
                            {tab.id === 'emergency' && (
                              <svg
                                width={14}
                                height={14}
                                viewBox="0 0 20 20"
                                fill="none"
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0"
                              >
                                <path
                                  d="M10 2.6V4.2M4.8 4.9L5.9 6M15.2 4.9L14.1 6"
                                  stroke="#FFFFFF"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="M6.4 12.6L7.25 7.9C7.55 6.45 8.55 5.6 10 5.6C11.45 5.6 12.45 6.45 12.75 7.9L13.6 12.6H6.4Z"
                                  fill="#FFFFFF"
                                  stroke="#FFFFFF"
                                  strokeWidth="1.2"
                                  strokeLinejoin="round"
                                />
                                <rect x="4.2" y="13.8" width="11.6" height="2.8" rx="1.4" fill="#FFFFFF" />
                              </svg>
                            )}
                            {tab.id === 'hospitals' && (
                              <svg
                                width={14}
                                height={14}
                                viewBox="0 0 20 20"
                                fill="none"
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0"
                              >
                                <rect x="8" y="3.5" width="4" height="13" rx="2" fill="#FFFFFF" />
                                <rect x="3.5" y="8" width="13" height="4" rx="2" fill="#FFFFFF" />
                              </svg>
                            )}
                            {tab.id === 'scheduled' && (
                              <svg
                                width={14}
                                height={14}
                                viewBox="0 0 20 20"
                                fill="none"
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0"
                              >
                                <mask id={tabClockMaskId}>
                                  <rect x="0" y="0" width="20" height="20" fill="#FFFFFF" />
                                  <path
                                    d="M10 6.2V10L12.6 11.6"
                                    stroke="#000000"
                                    strokeWidth="2.1"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </mask>
                                <circle
                                  cx="10"
                                  cy="10"
                                  r="6.8"
                                  fill="#FFFFFF"
                                  mask={`url(#${tabClockMaskId})`}
                                />
                              </svg>
                            )}
                            <span>{tab.label}</span>
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
                </div>
              </div>

              {/* Hero Card: Preserved Active Dispatch OR Tier Picker + CTA */}
              {activeDispatch && activeBadge && activeRouteClasses ? (
                <div className="resq-fade-up resq-stagger-2 relative z-10 overflow-hidden rounded-3xl border border-slate-300/75 bg-white/90 p-4 pl-5 space-y-2.5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] backdrop-blur-md">
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-0 bottom-0 w-1 bg-[#059669]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11.5px] font-semibold ${activeBadge.textClassName}`}
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{activeBadge.label}</span>
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#0F172A] tabular-nums">
                      PIN #{activeDispatch.dispatchPin}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                        {activeDispatch.unitCode} · {activeDispatch.vehiclePlate}
                      </p>
                      <p className="truncate text-[12px] text-[#475569]">
                        {activeDispatch.pickupLabel} → {activeDispatch.hospitalName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDispatchLaunch({ activeDispatch })}
                      className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] active:scale-[0.985] cursor-pointer"
                    >
                      <span>Track</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Compact Live Route Progress Strip */}
                  <div
                    aria-hidden="true"
                    className="relative flex h-5 w-full items-center overflow-hidden px-1.5"
                  >
                    <div
                      className={`relative h-[2px] w-full rounded-full ${
                        activeRouteClasses.arrived ? 'bg-[#E2E8F0]' : 'bg-transparent'
                      }`}
                    >
                      {!activeRouteClasses.arrived && (
                        <div className="absolute inset-x-0 top-0 border-t-2 border-dashed border-[#CBD5E1]" />
                      )}
                      <div
                        className={`relative h-[2px] rounded-full bg-[#059669] transition-[width] duration-700 ${activeRouteClasses.fillWidthClass}`}
                      />
                    </div>
                    <span className="absolute left-1 h-2 w-2 rounded-full border border-white bg-[#059669]" />
                    <span className="absolute right-1 flex h-4 w-4 items-center justify-center">
                      {activeRouteClasses.arrived && (
                        <span className="absolute h-4 w-4 rounded-full border border-[#059669]/50 motion-safe:animate-[ping_2.8s_cubic-bezier(0,0,0.2,1)_infinite]" />
                      )}
                      <span className="relative h-2.5 w-2.5 rounded-full border border-white bg-[#E11920]" />
                    </span>
                    <span
                      className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-700 ${activeRouteClasses.markerLeftClass} ${
                        !activeRouteClasses.arrived
                          ? 'motion-safe:animate-[pulse_2.4s_ease-in-out_infinite]'
                          : ''
                      }`}
                    >
                      <svg
                        width="20"
                        height="12"
                        viewBox="0 0 24 14"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <rect x="8.5" y="0.5" width="4" height="1.6" rx="0.8" fill="#E11920" />
                        <path
                          d="M1.5 4.2C1.5 3.1 2.4 2.2 3.5 2.2H14.2C15 2.2 15.7 2.6 16.2 3.2L18.6 6.2H21.2C22.1 6.2 22.8 6.9 22.8 7.8V10.6C22.8 11.3 22.2 11.8 21.5 11.8H2.8C2.1 11.8 1.5 11.2 1.5 10.5V4.2Z"
                          fill="#0F172A"
                        />
                        <path d="M15.2 3.6H13.4V6.4H17.6L15.2 3.6Z" fill="#E2E8F0" />
                        <circle cx="6.2" cy="11.8" r="2" fill="#0F172A" />
                        <circle cx="6.2" cy="11.8" r="0.8" fill="#CBD5E1" />
                        <circle cx="17.8" cy="11.8" r="2" fill="#0F172A" />
                        <circle cx="17.8" cy="11.8" r="0.8" fill="#CBD5E1" />
                      </svg>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="resq-fade-up resq-stagger-2 relative z-10 rounded-3xl border border-slate-300/75 bg-white/90 p-3.5 sm:p-4 shadow-[0_6px_24px_rgba(15,23,42,0.06)] backdrop-blur-md space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-[#059669]"
                      />
                      <span>
                        {homeTab === 'hospitals'
                          ? 'Hospital routing'
                          : homeTab === 'scheduled'
                            ? `Pickup · ${scheduleWindow}`
                            : 'Ready for dispatch'}
                      </span>
                    </span>
                    <span className="rounded-full border border-slate-200/80 bg-slate-100 px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#475569]">
                      {selectedTierObj.code}
                    </span>
                  </div>

                  {homeTab === 'emergency' && (
                    <div
                      role="radiogroup"
                      aria-label="Select ambulance tier"
                      className="grid grid-cols-3 gap-2"
                    >
                      {AMBULANCE_TIERS.map((tier) => {
                        const isSelected = selectedTier === tier.id;
                        const shortLabel =
                          tier.id === 'bls'
                            ? 'BLS'
                            : tier.id === 'als'
                              ? 'Cardiac ALS'
                              : 'ICU';
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={`${tier.name} · ${tier.etaMinutes} min · ${tier.rateLabel}`}
                            onClick={() => chooseTier(tier.id)}
                            className={`flex min-w-0 flex-col items-start rounded-2xl border px-2.5 py-2.5 text-left transition-all duration-150 active:scale-[0.985] cursor-pointer ${
                              isSelected
                                ? 'border-[#0F172A] bg-slate-900/[0.04] ring-1 ring-[#0F172A]/10'
                                : 'border-slate-200/90 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white'
                            }`}
                          >
                            <div className="flex h-[34px] w-full shrink-0 items-end justify-start">
                              <TierVehicleMark tierId={tier.id} selected={isSelected} />
                            </div>

                            <p className="mt-1.5 w-full truncate whitespace-nowrap text-[12.5px] sm:text-[13px] font-bold leading-tight tracking-[-0.015em] text-[#0F172A]">
                              {shortLabel}
                            </p>

                            <div className="mt-1 flex w-full min-w-0 flex-col gap-0.5">
                              <span
                                className={`truncate text-[12px] font-semibold leading-tight tabular-nums ${
                                  isSelected ? 'text-[#0F172A]' : 'text-[#334155]'
                                }`}
                              >
                                {tier.rateLabel}
                              </span>
                              <span
                                className={`truncate text-[11px] font-medium leading-tight tabular-nums ${
                                  isSelected ? 'text-[#047857]' : 'text-[#64748B]'
                                }`}
                              >
                                {tier.etaMinutes} min
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {homeTab === 'hospitals' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDispatchLaunch({ useGps: true, tier: selectedTier })
                        }
                        className="group relative min-h-[112px] overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-[#FFFFFF] to-[#F1F5F9] text-left transition hover:border-slate-300 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/70 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer"
                      >
                        <div className="relative z-10 flex max-w-[78%] flex-col items-start gap-1 p-3">
                          <span className="inline-flex items-center rounded-full border border-[#A7F3D0]/80 bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#047857]">
                            Auto
                          </span>
                          <p className="text-[13px] font-bold leading-tight tracking-[-0.015em] text-[#0F172A]">
                            Nearest Hospital
                          </p>
                        </div>

                        {/* Cropped Architectural Emerald & Sky-Glass Wing */}
                        <svg
                          viewBox="0 0 120 74"
                          preserveAspectRatio="xMaxYMax meet"
                          shapeRendering="geometricPrecision"
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0 right-0 z-0 h-[68px] w-[76%]"
                        >
                          <defs>
                            <linearGradient id={nearestSkyGlassGradId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#7DD3FC" />
                              <stop offset="100%" stopColor="#38BDF8" />
                            </linearGradient>
                          </defs>
                          <rect
                            x="6"
                            y="72.2"
                            width="114"
                            height="1.8"
                            rx="0.9"
                            fill="#CBD5E1"
                            fillOpacity="0.7"
                          />
                          <polygon points="44,21 58,14 58,72.5 44,72.5" fill="#E2E8F0" />
                          <polygon points="58,14 120,8 120,72.5 58,72.5" fill="#F8FAFC" />
                          <line x1="58" y1="14" x2="58" y2="72.5" stroke="#CBD5E1" strokeWidth="0.9" />

                          {/* Emerald roof parapet fascia & crisp white cornice edge */}
                          <polygon points="44,21 58,14 58,17.2 44,24" fill="#047857" />
                          <polygon points="58,14 120,8 120,11.4 58,17.2" fill="#059669" />
                          <polyline
                            points="44,21 58,14 120,8"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />

                          {/* Shaded side-return sky-tinted window slits */}
                          <rect x="47.5" y="25.5" width="7" height="6.8" rx="0.9" fill="#38BDF8" fillOpacity="0.72" />
                          <rect x="47.5" y="36.5" width="7" height="6.8" rx="0.9" fill="#38BDF8" fillOpacity="0.72" />

                          {/* Sunlit sky-blue tinted glass windows with thin white mullions */}
                          <rect x="82" y="21.5" width="15" height="8" rx="1" fill={`url(#${nearestSkyGlassGradId})`} />
                          <line x1="89.5" y1="21.5" x2="89.5" y2="29.5" stroke="#FFFFFF" strokeWidth="0.85" strokeOpacity="0.9" />
                          <rect x="101" y="20" width="19" height="8.5" rx="1" fill={`url(#${nearestSkyGlassGradId})`} />
                          <line x1="110.5" y1="20" x2="110.5" y2="28.5" stroke="#FFFFFF" strokeWidth="0.85" strokeOpacity="0.9" />
                          <polygon points="83.5,21.5 87.5,21.5 84.5,29.5 82,29.5" fill="#FFFFFF" fillOpacity="0.35" />
                          <polygon points="103,20 107.5,20 104.5,28.5 101,28.5" fill="#FFFFFF" fillOpacity="0.35" />

                          <rect x="64" y="34.5" width="14" height="8" rx="1" fill={`url(#${nearestSkyGlassGradId})`} />
                          <line x1="71" y1="34.5" x2="71" y2="42.5" stroke="#FFFFFF" strokeWidth="0.85" strokeOpacity="0.9" />
                          <rect x="82" y="34.5" width="15" height="8" rx="1" fill={`url(#${nearestSkyGlassGradId})`} />
                          <line x1="89.5" y1="34.5" x2="89.5" y2="42.5" stroke="#FFFFFF" strokeWidth="0.85" strokeOpacity="0.9" />
                          <rect x="101" y="34" width="19" height="8.5" rx="1" fill={`url(#${nearestSkyGlassGradId})`} />
                          <line x1="110.5" y1="34" x2="110.5" y2="42.5" stroke="#FFFFFF" strokeWidth="0.85" strokeOpacity="0.9" />
                          <polygon points="65.5,34.5 69,34.5 66.5,42.5 64,42.5" fill="#FFFFFF" fillOpacity="0.3" />
                          <polygon points="83.5,34.5 87.5,34.5 84.5,42.5 82,42.5" fill="#FFFFFF" fillOpacity="0.3" />

                          {/* Calm emerald hospital cross emblem */}
                          <rect
                            x="63"
                            y="18.5"
                            width="12"
                            height="12"
                            rx="3"
                            fill="#ECFDF5"
                            stroke="#A7F3D0"
                            strokeWidth="0.7"
                          />
                          <path
                            d="M69 21.5V27.5M66 24.5H72"
                            stroke="#059669"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                          />

                          {/* Ground-level deep slate-teal entrance bay & lower wing glazing */}
                          <rect x="60" y="54" width="26" height="18.5" fill="#1E293B" />
                          <rect x="66.5" y="56.5" width="13" height="16" fill="#0F172A" />
                          <rect x="67.5" y="57.5" width="5" height="15" fill="#38BDF8" fillOpacity="0.28" />
                          <rect x="73.5" y="57.5" width="5" height="15" fill="#38BDF8" fillOpacity="0.22" />
                          <line x1="73" y1="56.5" x2="73" y2="72.5" stroke="#94A3B8" strokeWidth="0.85" />
                          <rect x="93" y="55.5" width="27" height="7.5" rx="0.9" fill={`url(#${nearestSkyGlassGradId})`} />
                          <line x1="106.5" y1="55.5" x2="106.5" y2="63" stroke="#FFFFFF" strokeWidth="0.85" strokeOpacity="0.9" />

                          {/* Cantilevered emerald drop-off canopy & support post */}
                          <rect x="23" y="54.2" width="2.2" height="18.3" fill="#64748B" />
                          <polygon points="14,50.5 89,48.5 89,53.8 17,54.8" fill="#059669" />
                          <polygon points="17,54.2 89,53.1 89,54.1 17,55.1" fill="#047857" />
                          <line
                            x1="14"
                            y1="50.5"
                            x2="89"
                            y2="48.5"
                            stroke="#FFFFFF"
                            strokeWidth="1.25"
                            strokeLinecap="round"
                          />

                          {/* Subtle soft lawn accent strip along bottom curb edge */}
                          <rect x="88" y="69.2" width="32" height="3.3" rx="1.6" fill="#D1FAE5" />
                          <rect x="91" y="68.3" width="12" height="3.5" rx="1.75" fill="#A7F3D0" fillOpacity="0.8" />
                          <rect x="28" y="69.5" width="26" height="3" rx="1.5" fill="#D1FAE5" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setDispatchLaunch({ openSearch: true, tier: selectedTier })
                        }
                        className="group relative min-h-[112px] overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-[#FFFFFF] to-[#F1F5F9] text-left transition hover:border-slate-300 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/70 motion-reduce:transition-none motion-reduce:active:scale-100 cursor-pointer"
                      >
                        <ChevronRight
                          className="pointer-events-none absolute right-2.5 top-3 z-10 h-3.5 w-3.5 text-slate-400"
                          aria-hidden="true"
                        />

                        <div className="relative z-10 flex max-w-[82%] flex-col items-start gap-1 p-3">
                          <span className="text-[10px] font-semibold leading-none text-[#64748B]">
                            {historyDispatches[0]?.hospitalName ? 'Saved' : 'Hospital'}
                          </span>
                          <p className="w-full truncate text-[13px] font-bold leading-tight tracking-[-0.015em] text-[#0F172A]">
                            {historyDispatches[0]?.hospitalName || 'Choose Hospital'}
                          </p>
                        </div>

                        {/* Cropped Stepped 2-Tier Warm Crimson-Accented Medical Tower */}
                        <svg
                          viewBox="0 0 124 78"
                          preserveAspectRatio="xMaxYMax meet"
                          shapeRendering="geometricPrecision"
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-0 right-0 z-0 h-[68px] w-[76%]"
                        >
                          <defs>
                            <linearGradient id={savedSteelGlassGradId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#93C5FD" />
                              <stop offset="100%" stopColor="#60A5FA" />
                            </linearGradient>
                            <linearGradient id={savedAmberLobbyGradId} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#FEF3C7" />
                              <stop offset="100%" stopColor="#FDE68A" />
                            </linearGradient>
                          </defs>
                          <rect
                            x="14"
                            y="76.2"
                            width="110"
                            height="1.8"
                            rx="0.9"
                            fill="#CBD5E1"
                            fillOpacity="0.7"
                          />

                          {/* Taller rear tower flush with right edge */}
                          <polygon points="58,9 68,4 68,76.5 58,76.5" fill="#F1F5F9" />
                          <rect x="68" y="4" width="56" height="72.5" fill="#FFFDFB" />

                          {/* Crimson / signal-red architectural corner accent stripe */}
                          <polygon points="65,5.5 68,4 68,42 65,42" fill="#B91C1C" />
                          <rect x="68" y="4" width="3.5" height="38" fill="#E11920" />

                          <polyline
                            points="58,9 68,4 124,4"
                            fill="none"
                            stroke="#CBD5E1"
                            strokeWidth="1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <line x1="68" y1="4" x2="124" y2="4" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
                          <line x1="58" y1="9" x2="58" y2="76.5" stroke="#CBD5E1" strokeWidth="0.9" />

                          {/* Cool steel-blue ribbon glazing columns with architectural floor slabs */}
                          <rect x="93" y="13" width="9" height="44" rx="1" fill={`url(#${savedSteelGlassGradId})`} />
                          <rect x="107" y="13" width="11" height="44" rx="1" fill={`url(#${savedSteelGlassGradId})`} />
                          <polygon points="94.5,13 98,13 94.5,35 93,35" fill="#FFFFFF" fillOpacity="0.34" />
                          <polygon points="108.5,13 113,13 108.5,38 107,38" fill="#FFFFFF" fillOpacity="0.38" />
                          <rect x="72" y="25.5" width="52" height="2.4" fill="#E2E8F0" />
                          <rect x="72" y="38.5" width="52" height="2.4" fill="#E2E8F0" />
                          <rect x="72" y="51" width="52" height="2.4" fill="#E2E8F0" />

                          {/* Signal-red hospital cross badge on upper tower */}
                          <rect
                            x="75"
                            y="12"
                            width="13"
                            height="13"
                            rx="3"
                            fill="#FFFFFF"
                            stroke="#FECACA"
                            strokeWidth="0.8"
                          />
                          <path
                            d="M81.5 15.3V21.7M78.3 18.5H84.7"
                            stroke="#E11920"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                          />

                          {/* Shorter stepped front clinic wing */}
                          <polygon points="19,39 27,36 27,76.5 19,76.5" fill="#F1F5F9" />
                          <rect x="27" y="36" width="48" height="40.5" fill="#FFFDFB" />
                          <polyline
                            points="19,39 27,36 75,36 75,76.5"
                            fill="none"
                            stroke="#CBD5E1"
                            strokeWidth="1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <line x1="27" y1="36" x2="75" y2="36" stroke="#FFFFFF" strokeWidth="1.2" />

                          {/* Upper clinic ribbon glazing with crisp mullions */}
                          <rect x="32" y="42.5" width="37" height="7.5" rx="1" fill={`url(#${savedSteelGlassGradId})`} />
                          <line x1="44" y1="42.5" x2="44" y2="50" stroke="#FFFFFF" strokeWidth="0.9" strokeOpacity="0.9" />
                          <line x1="57" y1="42.5" x2="57" y2="50" stroke="#FFFFFF" strokeWidth="0.9" strokeOpacity="0.9" />
                          <polygon points="34,42.5 39,42.5 36,50 32,50" fill="#FFFFFF" fillOpacity="0.3" />

                          {/* Main lobby recessed entrance with warm amber-lit interior glow */}
                          <rect x="33" y="54.5" width="36" height="2" rx="1" fill="#CBD5E1" />
                          <line x1="33" y1="54.5" x2="69" y2="54.5" stroke="#FFFFFF" strokeWidth="0.9" />
                          <path
                            d="M38 76.5V61.5C38 59.3 39.8 57.5 42 57.5H60C62.2 57.5 64 59.3 64 61.5V76.5H38Z"
                            fill="#1E293B"
                          />
                          <path
                            d="M41.5 76.5V62.5C41.5 60.8 42.8 59.5 44.5 59.5H57.5C59.2 59.5 60.5 60.8 60.5 62.5V76.5H41.5Z"
                            fill={`url(#${savedAmberLobbyGradId})`}
                          />
                          <polygon points="43,59.5 47.5,59.5 43.5,76.5 41.5,76.5" fill="#FFFFFF" fillOpacity="0.45" />
                          <line x1="51" y1="59.5" x2="51" y2="76.5" stroke="#1E293B" strokeWidth="1" strokeOpacity="0.65" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {homeTab === 'scheduled' && (
                    <div className="space-y-2">
                      <div
                        role="radiogroup"
                        aria-label="Scheduled pickup window preview"
                        className="grid grid-cols-3 gap-2"
                      >
                        {(['+30 min', 'Today', 'Tomorrow'] as const).map((win) => {
                          const isWinSelected = scheduleWindow === win;
                          return (
                            <button
                              key={win}
                              type="button"
                              role="radio"
                              aria-checked={isWinSelected}
                              onClick={() => setScheduleWindow(win)}
                              className={`flex min-h-[46px] items-center justify-center rounded-xl border px-2.5 text-[12.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                                isWinSelected
                                  ? 'border-[#0F172A] bg-slate-900/[0.05] text-[#0F172A]'
                                  : 'border-slate-200/90 bg-[#F8FAFC] text-[#475569] hover:border-slate-300 hover:bg-white'
                              }`}
                            >
                              {win}
                            </button>
                          );
                        })}
                      </div>
                      <p className="px-0.5 text-[11.5px] text-[#475569] tabular-nums">
                        Preview ({scheduleWindow}) · {selectedTierObj.name} ({selectedTierObj.rateLabel}). Live request dispatches immediately.
                      </p>
                    </div>
                  )}

                  {/* Compact Selected Tier Equipment & Readiness Strip */}
                  <div
                    key={`tier-info-${selectedTierObj.id}`}
                    className="motion-safe:animate-[resq-fade-up_150ms_cubic-bezier(0.16,1,0.3,1)_both] rounded-2xl border border-slate-200/85 bg-[#F8FAFC]/90 px-3.5 py-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                        <ShieldCheck
                          className="h-3.5 w-3.5 shrink-0 text-[#059669]"
                          aria-hidden="true"
                        />
                        <span className="truncate">Onboard · {TIER_EQUIPMENT_DETAILS[selectedTierObj.id].shortLabel}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#A7F3D0]/85 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857] tabular-nums">
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#059669]"
                        />
                        <span>
                          {selectedTierObj.etaMinutes} min ·{' '}
                          {TIER_EQUIPMENT_DETAILS[selectedTierObj.id].readinessLabel}
                        </span>
                      </span>
                    </div>
                    <p className="text-[12px] font-medium leading-snug text-[#334155]">
                      {TIER_EQUIPMENT_DETAILS[selectedTierObj.id].equipment}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Lower Half: Crisp Quick-Access Live GPS Preview */}
            <section aria-label="Quick access" className="resq-fade-up resq-stagger-3 space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[12.5px] font-semibold text-[#475569]">
                  Quick access
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setDispatchLaunch(
                      activeDispatch
                        ? { activeDispatch }
                        : { useGps: true, tier: selectedTier }
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-1 pl-2 text-[12.5px] font-semibold text-[#0F172A] hover:text-[#047857] transition-colors cursor-pointer"
                >
                  <span>Live map</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Full-Width Horizontal Page 2 Tactical Map Preview */}
              {(() => {
                  const gpsPreviewTitle = activeDispatch?.pickupLabel?.trim() || 'LIVE GPS';
                  const gpsPreviewSub =
                    gpsLock.status === 'locked' &&
                    typeof gpsLock.lat === 'number' &&
                    typeof gpsLock.lng === 'number'
                      ? `${Math.abs(gpsLock.lat).toFixed(4)}° ${gpsLock.lat >= 0 ? 'N' : 'S'}, ${Math.abs(gpsLock.lng).toFixed(4)}° ${gpsLock.lng >= 0 ? 'E' : 'W'}`
                      : activeDispatch &&
                          Number.isFinite(activeDispatch.pickupLat) &&
                          Number.isFinite(activeDispatch.pickupLng)
                        ? `${Math.abs(activeDispatch.pickupLat).toFixed(4)}° ${activeDispatch.pickupLat >= 0 ? 'N' : 'S'}, ${Math.abs(activeDispatch.pickupLng).toFixed(4)}° ${activeDispatch.pickupLng >= 0 ? 'E' : 'W'}`
                        : 'Tap to track →';
                  const rawHospitalLabel =
                    activeDispatch?.hospitalName ||
                    historyDispatches[0]?.hospitalName ||
                    'Nearest ER';
                  const hospitalChipLabel =
                    rawHospitalLabel.length > 14
                      ? `${rawHospitalLabel.slice(0, 13)}…`
                      : rawHospitalLabel;

                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setDispatchLaunch(
                          activeDispatch
                            ? { activeDispatch }
                            : { useGps: true, tier: selectedTier }
                        )
                      }
                      className="group relative block w-full rounded-[24px] p-[4px] text-left transition-transform duration-150 motion-safe:active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] cursor-pointer"
                      style={{
                        background:
                          'linear-gradient(145deg, rgba(255,255,255,0.48) 0%, rgba(30,41,59,0.18) 42%, rgba(15,23,42,0.34) 100%)',
                        backdropFilter: 'blur(8px)',
                        WebkitBackdropFilter: 'blur(8px)',
                        border: '1px solid rgba(255,255,255,0.52)',
                        boxShadow:
                          '0 10px 26px -8px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.65), inset 0 -1px 0 rgba(15,23,42,0.18)',
                      }}
                    >
                      {/* Layer 2: Inner Prismatic Dispersion Rim */}
                      <span className="relative block w-full overflow-hidden rounded-[20px] bg-[#0D1117] p-[2px]">
                        {/* Tight specular glass bloom */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{ filter: 'blur(4px)', opacity: 0.45 }}
                        >
                          <span
                            className="resq-map-prism-spin block"
                            style={{
                              position: 'absolute',
                              left: '50%',
                              top: '50%',
                              width: '150%',
                              minWidth: '560px',
                              aspectRatio: '1 / 1',
                              background: MAP_PRISM_CONIC_GRADIENT,
                            }}
                          />
                        </span>

                        {/* Razor-crisp double-burst prism rim */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{ opacity: 0.55 }}
                        >
                          <span
                            className="resq-map-prism-spin block"
                            style={{
                              position: 'absolute',
                              left: '50%',
                              top: '50%',
                              width: '150%',
                              minWidth: '560px',
                              aspectRatio: '1 / 1',
                              background: MAP_PRISM_CONIC_GRADIENT,
                            }}
                          />
                        </span>

                        {/* Static diagonal top-left curved glass sheen */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-[20px]"
                          style={{
                            background:
                              'linear-gradient(135deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 24%, transparent 52%)',
                          }}
                        />

                        {/* Layer 3: Pure Opaque Map Window (zero prism bleed) */}
                        <span
                          className="relative z-10 flex h-[116px] sm:h-[124px] w-full flex-col justify-end overflow-hidden rounded-[18px] bg-[#080A0E] p-3.5"
                          style={{
                            boxShadow:
                              'inset 0 0 0 1px rgba(255,255,255,0.14), inset 0 1px 0 rgba(255,255,255,0.22)',
                          }}
                        >
                      <svg
                        viewBox="0 0 360 120"
                        preserveAspectRatio="xMidYMid slice"
                        shapeRendering="geometricPrecision"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        <defs>
                          <filter
                            id={gpsGlowFilterId}
                            filterUnits="userSpaceOnUse"
                            x="-80"
                            y="-80"
                            width="520"
                            height="300"
                          >
                            <feGaussianBlur stdDeviation="1.35" />
                          </filter>
                        </defs>

                        <rect width="360" height="120" fill="#07090E" />

                        <g transform="rotate(-18 180 60)">
                          {/* Dense Page 2 dark hybrid blocks & muted emerald park patches */}
                          {GPS_MAP_BLOCKS.map((block, idx) => (
                            <rect
                              key={idx}
                              x={block.x}
                              y={block.y}
                              width={block.w}
                              height={block.h}
                              rx="1.2"
                              fill={block.fill}
                            />
                          ))}

                          {/* Subtle ambient blue street activity on background roads */}
                          {GPS_AMBIENT_STREAKS.map((streak, idx) => (
                            <g key={idx}>
                              <path
                                d={streak.d}
                                fill="none"
                                stroke="#3B82F6"
                                strokeWidth="2.6"
                                strokeOpacity="0.34"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pathLength={100}
                                strokeDasharray={streak.dash}
                                filter={`url(#${gpsGlowFilterId})`}
                                className="resq-gps-tile-streak"
                                style={{
                                  animationDuration: streak.dur,
                                  animationDelay: streak.delay,
                                }}
                              />
                              <path
                                d={streak.d}
                                fill="none"
                                stroke="#BAE6FD"
                                strokeWidth="1.15"
                                strokeOpacity="0.78"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pathLength={100}
                                strokeDasharray={streak.dash}
                                className="resq-gps-tile-streak"
                                style={{
                                  animationDuration: streak.dur,
                                  animationDelay: streak.delay,
                                }}
                              />
                            </g>
                          ))}

                          {/* Calm Electric Blue Tactical Route Polyline + travelling light pulse */}
                          <path
                            d={GPS_PREVIEW_ROUTE_PATH}
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="6.2"
                            strokeOpacity="0.28"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            filter={`url(#${gpsGlowFilterId})`}
                          />
                          <path
                            d={GPS_PREVIEW_ROUTE_PATH}
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="3.2"
                            strokeOpacity="0.95"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d={GPS_PREVIEW_ROUTE_PATH}
                            fill="none"
                            stroke="#E0F2FE"
                            strokeWidth="1.45"
                            strokeOpacity="0.92"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            pathLength={100}
                            strokeDasharray="16 84"
                            className="resq-gps-tile-route-pulse"
                          />

                          {/* Pickup Origin Dot + Expanding Radar Ripples (ResqTacticalMap style) */}
                          <g transform="translate(134, 60)">
                            <circle
                              cx="0"
                              cy="0"
                              r="9"
                              fill="rgba(59,130,246,0.22)"
                              stroke="rgba(147,197,253,0.44)"
                              strokeWidth="1"
                              className="resq-gps-tile-ripple"
                            />
                            <circle
                              cx="0"
                              cy="0"
                              r="9"
                              fill="rgba(59,130,246,0.22)"
                              stroke="rgba(147,197,253,0.44)"
                              strokeWidth="1"
                              className="resq-gps-tile-ripple"
                              style={{ animationDelay: '1.6s' }}
                            />
                            <circle
                              cx="0"
                              cy="0"
                              r="4.2"
                              fill="#09090B"
                              stroke="#FFFFFF"
                              strokeWidth="1.8"
                              className="resq-gps-tile-beacon"
                            />
                          </g>

                          {/* Miniature Overhead Alabaster/Signal-Red Ambulance Marker along route */}
                          <g transform="translate(182, 60) rotate(90)">
                            <circle
                              cx="0"
                              cy="0"
                              r="7.4"
                              fill="#111113"
                              fillOpacity="0.95"
                              stroke="rgba(255,255,255,0.28)"
                              strokeWidth="0.9"
                            />
                            <rect
                              x="-3.1"
                              y="-4.8"
                              width="6.2"
                              height="9.6"
                              rx="1.6"
                              fill="#E8E3D3"
                            />
                            <rect x="-3.3" y="-2.5" width="0.8" height="6.8" rx="0.4" fill="#E11920" />
                            <rect x="2.5" y="-2.5" width="0.8" height="6.8" rx="0.4" fill="#E11920" />
                            <rect x="-2.3" y="-3.3" width="4.6" height="1.5" rx="0.5" fill="#09090B" />
                            <rect x="-2.1" y="-1.3" width="1.9" height="0.9" rx="0.4" fill="#E11920" />
                            <rect x="0.2" y="-1.3" width="1.9" height="0.9" rx="0.4" fill="#38BDF8" />
                          </g>
                        </g>

                        {/* Upright Destination Hospital Pin + Mini Tag at Route End (307.6, 41.7) */}
                        <circle
                          cx="307.6"
                          cy="41.7"
                          r="7.5"
                          fill="rgba(56,189,248,0.4)"
                          filter={`url(#${gpsGlowFilterId})`}
                        />
                        <circle
                          cx="307.6"
                          cy="41.7"
                          r="4.2"
                          fill="#38BDF8"
                          stroke="#FFFFFF"
                          strokeWidth="1.7"
                        />
                        <line
                          x1="307.6"
                          y1="36.2"
                          x2="307.6"
                          y2="30.5"
                          stroke="rgba(255,255,255,0.45)"
                          strokeWidth="1"
                        />
                        <rect
                          x="258"
                          y="12"
                          width="90"
                          height="18"
                          rx="5"
                          fill="rgba(17,17,19,0.94)"
                          stroke="rgba(255,255,255,0.22)"
                          strokeWidth="0.9"
                        />
                        <circle
                          cx="269"
                          cy="21"
                          r="5"
                          fill="rgba(56,189,248,0.18)"
                          stroke="rgba(56,189,248,0.45)"
                          strokeWidth="0.7"
                        />
                        <path
                          d="M 269 18.4 V 23.6 M 266.4 21 H 271.6"
                          stroke="#38BDF8"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                        <text
                          x="278"
                          y="23.8"
                          fill="#FFFFFF"
                          fontSize="8.5"
                          fontWeight="600"
                          fontFamily="var(--font-sans)"
                        >
                          {hospitalChipLabel}
                        </text>
                      </svg>

                      {/* Bottom-left soft dark gradient scrim for crisp floating white text */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(12deg, rgba(6,8,12,0.94) 0%, rgba(6,8,12,0.72) 34%, rgba(6,8,12,0.18) 62%, transparent 82%)',
                        }}
                      />

                      <span className="relative z-10 block max-w-[56%]">
                        <span className="block truncate text-[12.5px] font-bold uppercase tracking-[0.06em] text-white">
                          {gpsPreviewTitle}
                        </span>
                        <span className="mt-0.5 block truncate text-[11.5px] font-medium tabular-nums text-white/80">
                          {gpsPreviewSub}
                        </span>
                      </span>
                    </span>
                  </span>
                </button>
                  );
                })()}
            </section>
          </div>

            {/* Bottom-Anchored Frosted Glassmorphism Continue-to-Dispatch Dock */}
            <div
              style={{
                background:
                  'linear-gradient(180deg, rgba(221, 228, 238, 0.34) 0%, rgba(207, 216, 227, 0.56) 100%)',
                backdropFilter: 'blur(14px) saturate(150%)',
                WebkitBackdropFilter: 'blur(14px) saturate(150%)',
                borderTop: '1px solid rgba(255, 255, 255, 0.58)',
                boxShadow:
                  '0 -8px 28px -8px rgba(15, 23, 42, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.72)',
              }}
              className="sticky bottom-0 z-30 w-full shrink-0 rounded-t-[26px] px-3 sm:px-6 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-t-[26px]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.02) 48%, transparent 100%)',
                }}
              />
              <div className="relative z-10">
                <button
                  type="button"
                  disabled={launchingDispatch}
                  onClick={launchInstantDispatch}
                  aria-label={
                    activeDispatch
                      ? `Track ${activeDispatch.unitCode} on live map`
                      : `Continue to Dispatch · ${TIER_EQUIPMENT_DETAILS[selectedTierObj.id].shortLabel} · ${selectedTierObj.rateLabel}`
                  }
                  style={{
                    background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                    boxShadow:
                      'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 26px -8px rgba(225,25,32,0.34), 0 6px 16px -4px rgba(15,23,42,0.34)',
                  }}
                  className="mx-auto flex h-[54px] w-full max-w-none sm:max-w-[440px] items-center justify-center gap-2.5 rounded-full border border-white/15 px-5 text-[15px] font-bold tracking-[-0.01em] text-white transition-all duration-150 hover:brightness-110 active:scale-[0.985] disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11920] focus-visible:ring-offset-2 focus-visible:ring-offset-[#C8D3E0]"
                >
                  {launchingDispatch ? (
                    <>
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white" aria-hidden="true" />
                      <span className="truncate whitespace-nowrap">
                        {activeDispatch ? 'Opening live map…' : 'Opening dispatch…'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="truncate whitespace-nowrap tabular-nums">
                        {activeDispatch
                          ? `Track ${activeDispatch.unitCode} · Live Map`
                          : `Continue to Dispatch · ${selectedTierObj.rateLabel}`}
                      </span>
                      <ArrowRight className="h-4.5 w-4.5 shrink-0 text-[#E11920]" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {/* Dedicated Support Tiers Screen */}
        {activeView === 'tiers' && (
          <div className="resq-fade-up mx-auto w-full max-w-2xl space-y-4 py-2">
            <p className="px-1 text-[13px] text-[#475569]">
              Select the clinical unit configured for your emergency dispatch. Your selection updates immediately.
            </p>

            <div
              role="radiogroup"
              aria-label="Select ambulance tier"
              className="space-y-2.5"
            >
              {AMBULANCE_TIERS.map((tier) => {
                const isSelected = selectedTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => chooseTier(tier.id)}
                    className={`relative flex min-h-[76px] w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left shadow-[0_4px_16px_rgba(15,23,42,0.05)] backdrop-blur-md transition-all duration-150 active:scale-[0.99] cursor-pointer overflow-hidden ${
                      isSelected
                        ? 'bg-white/92 border-[#047857] ring-1 ring-[#047857]/20'
                        : 'bg-white/85 border-slate-300/75 hover:bg-white'
                    }`}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full bg-[#059669]"
                      />
                    )}
                    <div className="flex items-center gap-3.5 min-w-0">
                      <AmbulanceVehicleIcon tier={tier.id} active={isSelected} variant="light" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-semibold text-[#0F172A]">
                            {tier.name}
                          </span>
                          <span className="rounded-md bg-[#FEF2F2] px-1.5 py-0.5 text-[11px] font-semibold text-[#B91C1C] tabular-nums">
                            {tier.code}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12.5px] text-[#475569]">
                          {tier.subtitle} · {tier.crewSummary}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[15px] font-semibold text-[#0F172A] tabular-nums">
                        {tier.rateLabel}
                      </p>
                      <p className="text-[11.5px] text-[#64748B] tabular-nums">
                        {tier.etaMinutes} min ETA
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={launchInstantDispatch}
                disabled={launchingDispatch}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-[14.5px] font-semibold text-white transition-all duration-150 hover:bg-[#1E293B] active:scale-[0.985] disabled:opacity-65 disabled:cursor-not-allowed cursor-pointer"
              >
                <span className="truncate">
                  {launchingDispatch
                    ? 'Dispatching live unit…'
                    : activeDispatch
                      ? 'Open Live Tracking'
                      : `Request ${selectedTierObj.name} Now`}
                </span>
                {launchingDispatch ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-4 w-4 shrink-0 text-white" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}

        {/* Dedicated Medical ID Screen */}
        {activeView === 'medical-id' && (
          <div className="resq-fade-up mx-auto w-full max-w-xl space-y-4 py-2">
            <div className="rounded-2xl border border-slate-300/75 bg-white/85 backdrop-blur-md p-4 sm:p-6 space-y-4 shadow-[0_4px_16px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                  <HeartPulse className="h-4 w-4 text-[#E11920]" aria-hidden="true" />
                  <span>Responder Sync Status</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-medium ${
                    vaultReady
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : 'bg-[#FFFBEB] text-[#B45309]'
                  }`}
                >
                  {vaultReady && (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{vaultReady ? 'Ready' : 'Incomplete'}</span>
                </span>
              </div>

              <div className="rounded-xl bg-[#111113] p-4 text-white">
                <AuthenticatedProfile
                  user={user}
                  profile={profile}
                  loadingProfile={loadingProfile}
                  onProfileSaved={onProfileSaved}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('history')}
              className="flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border border-slate-300/75 bg-white/85 backdrop-blur-md px-4 py-3 text-left shadow-[0_4px_16px_rgba(15,23,42,0.05)] transition-colors hover:bg-white cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Clock className="h-4 w-4 text-[#475569] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[14px] font-semibold text-[#0F172A]">
                      Dispatch History
                    </span>
                    <span className="text-[11.5px] text-[#64748B] tabular-nums">
                      {dispatchesLoading
                        ? 'Syncing…'
                        : `${historyDispatches.length} logged`}
                    </span>
                  </div>
                  <p className="truncate text-[12px] text-[#475569]">
                    {dispatchesError
                      ? dispatchesError
                      : historyDispatches.length > 0
                        ? `Latest: ${historyDispatches[0].unitCode} · ${historyDispatches[0].hospitalName}`
                        : 'View past emergency dispatch logs'}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#64748B] shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300/75 bg-white/85 backdrop-blur-md text-[13.5px] font-medium text-[#0F172A] shadow-[0_4px_16px_rgba(15,23,42,0.05)] hover:bg-white cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Home</span>
            </button>
          </div>
        )}

        {/* Dedicated Dispatch History Screen */}
        {activeView === 'history' && (
          <div className="resq-fade-up mx-auto w-full max-w-2xl space-y-4 py-2">
            {activeDispatch && activeBadge && (
              <div className="relative overflow-hidden rounded-2xl border border-slate-300/75 bg-white/85 backdrop-blur-md p-4 pl-5 flex items-center justify-between gap-3 shadow-[0_4px_16px_rgba(15,23,42,0.05)]">
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-0 bottom-0 w-1 bg-[#059669]"
                />
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${activeBadge.textClassName}`}
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeBadge.label} · PIN #{activeDispatch.dispatchPin}</span>
                  </span>
                  <p className="mt-1 truncate text-[14px] font-semibold text-[#0F172A]">
                    {activeDispatch.unitCode} · {activeDispatch.hospitalName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDispatchLaunch({ activeDispatch })}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#0F172A] px-3.5 text-[13px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
                >
                  <span>Live Map</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="rounded-2xl border border-slate-300/75 bg-white/85 backdrop-blur-md overflow-hidden shadow-[0_4px_16px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/80">
                <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0F172A]">
                  <Clock className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                  <span>Recent Dispatches</span>
                </span>
                <span className="text-[11.5px] text-[#64748B] tabular-nums">
                  {dispatchesLoading
                    ? 'Syncing…'
                    : `${historyDispatches.length} logged`}
                </span>
              </div>

              {dispatchesError && (
                <div
                  role="status"
                  className="flex items-center gap-2 border-b border-slate-200/80 bg-[#FFFBEB] px-4 py-2.5 text-[12px] text-[#B45309]"
                >
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-[#D97706]"
                    aria-hidden="true"
                  />
                  <span>{dispatchesError}</span>
                </div>
              )}

              {dispatchesLoading ? (
                <div className="space-y-2.5 p-4">
                  <div className="h-12 w-full rounded-xl bg-slate-200/60" />
                  <div className="h-12 w-full rounded-xl bg-slate-200/60" />
                  <div className="h-12 w-3/4 rounded-xl bg-slate-200/60" />
                </div>
              ) : historyDispatches.length === 0 ? (
                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                    <div className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5">
                      <span className="block text-[11px] text-[#64748B]">
                        Hospital routing
                      </span>
                      <span className="mt-0.5 inline-flex items-center gap-1 font-medium text-[#047857]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Auto-matched</span>
                      </span>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5">
                      <span className="block text-[11px] text-[#64748B]">
                        Default dispatch unit
                      </span>
                      <span className="mt-0.5 block font-medium text-[#0F172A] tabular-nums">
                        {selectedTierObj.code} · {selectedTierObj.etaMinutes} min ETA
                      </span>
                    </div>
                  </div>
                  <p className="text-[13px] text-[#475569]">
                    No completed or cancelled trips recorded yet.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setDispatchLaunch(
                        activeDispatch
                          ? { activeDispatch }
                          : { tier: selectedTier }
                      )
                    }
                    className="flex h-11 w-full items-center justify-between rounded-xl bg-[#0F172A] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#1E293B] cursor-pointer"
                  >
                    <span>Open Live Map</span>
                    <ArrowRight className="h-4 w-4 text-white" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80">
                  {historyDispatches.map((item) => {
                    const badge = formatStatusBadge(item.status);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setInspectedDispatch(item)}
                        className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/75 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13.5px] font-medium text-[#0F172A]">
                              {item.hospitalName}
                            </span>
                            <span
                              className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${badge.textClassName}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11.5px] text-[#475569] tabular-nums">
                            {item.unitCode} · {item.pickupLabel} ·{' '}
                            {formatDispatchTimestamp(item.createdAtMs)}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-[#64748B] shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300/75 bg-white/85 backdrop-blur-md text-[13.5px] font-medium text-[#0F172A] shadow-[0_4px_16px_rgba(15,23,42,0.05)] hover:bg-white cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Home</span>
            </button>
          </div>
        )}
      </main>

      {/* Dispatch Record Inspection Modal */}
      {inspectedDispatch && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setInspectedDispatch(null);
            }
          }}
          className="resq-fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/45 sm:px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Dispatch Record Details"
        >
          <div className="resq-sheet-up no-scrollbar relative max-h-[90dvh] w-full overflow-y-auto sm:max-w-md rounded-t-[24px] sm:rounded-2xl border-t sm:border border-[#E2E8F0] bg-white p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4 shadow-[0_20px_50px_rgba(15,23,42,0.18)]">
            <button
              type="button"
              onClick={() => setInspectedDispatch(null)}
              aria-label="Close dispatch details"
              className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="pr-10">
              <span
                className={`inline-block text-[11.5px] font-semibold ${
                  formatStatusBadge(inspectedDispatch.status).textClassName
                }`}
              >
                {formatStatusBadge(inspectedDispatch.status).label}
              </span>
              <h2 className="mt-1 text-lg font-semibold text-[#0F172A]">
                {inspectedDispatch.unitCode} · {inspectedDispatch.vehiclePlate}
              </h2>
              <p className="text-xs text-[#64748B]">
                {formatDispatchTimestamp(inspectedDispatch.createdAtMs)} · PIN #
                {inspectedDispatch.dispatchPin}
              </p>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] divide-y divide-[#E2E8F0] px-3.5 text-[13px] text-[#0F172A]">
              <p className="py-2.5">
                <span className="text-[#64748B]">Pickup:</span>{' '}
                {inspectedDispatch.pickupLabel}
              </p>
              <div className="py-2.5">
                <p>
                  <span className="text-[#64748B]">Hospital:</span>{' '}
                  {inspectedDispatch.hospitalName}
                </p>
                {inspectedDispatch.hospitalAddress && (
                  <p className="mt-0.5 text-xs text-[#475569]">
                    {inspectedDispatch.hospitalAddress}
                  </p>
                )}
              </div>
              <p className="py-2.5">
                <span className="text-[#64748B]">Patient:</span>{' '}
                {inspectedDispatch.patientName} ({inspectedDispatch.bloodGroup})
              </p>
              {inspectedDispatch.emergencyContact && (
                <p className="py-2.5">
                  <span className="text-[#64748B]">Emergency Contact:</span>{' '}
                  {inspectedDispatch.emergencyContact}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setInspectedDispatch(null)}
              className="h-11 w-full rounded-xl bg-[#0F172A] text-[14px] font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
