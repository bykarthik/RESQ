import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  LogOut,
  Navigation,
  PhoneCall,
  Power,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth } from '../firebase';
import { updateDispatchLifecycle } from '../services/dispatchService';
import {
  getDriverCompletedTrips,
  getDriverOnlineState,
  getSharedDriverDispatches,
  recordDriverCompletedTrip,
  setDriverOnlineState,
  subscribeSharedDriverDispatches,
  updateSharedDriverDispatch,
  type CompletedDriverTrip,
  type DriverTripStage,
  type SharedDriverDispatch,
} from '../services/portalRole';
import type { UserPrivateProfile } from '../services/userProfileService';
import type { AmbulanceTierId } from '../types/dispatch';
import { AcceptDispatchTransition } from './AcceptDispatchTransition';
import { BrandHeader } from './BrandHeader';
import ResqMilestoneCelebration from './ResqMilestoneCelebration';
import { unlockAudioContext } from '../utils/soundEffects';

interface DriverDashboardScreenProps {
  user: User;
  profile: UserPrivateProfile | null;
  onSwitchToUserMode: () => void;
}

type DriverTab = 'requests' | 'trips';
type PriorityTag = 'CRITICAL' | 'URGENT' | 'STANDARD';
type CardTransitionPhase = 'idle' | 'exiting' | 'entering';

interface DispatchCardMeta {
  code: string;
  priority: PriorityTag;
  sceneTags: readonly [string, string];
}

interface DispatchPoolTemplate {
  code: string;
  tier: AmbulanceTierId;
  priority: PriorityTag;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  hospitalName: string;
  hospitalAddress: string;
  patientName: string;
  patientPhone: string;
  bloodGroup: string;
  emergencyContact: string;
  distanceKm: number;
  etaMinutes: number;
  fareAmount: number;
  fareLabel: string;
  sceneTags: readonly [string, string];
}

const REQUEST_COUNTDOWN_SECONDS = 15;
const DRIVER_COMPLETED_RIDES_KEY = 'resq_driver_completed_rides_count';
const DRIVER_CONSECUTIVE_ACCEPTED_KEY = 'resq_driver_consecutive_accepted_count';

function readStoredCompletedRidesCount(fallbackMin: number): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallbackMin;
    const raw = window.localStorage.getItem(DRIVER_COMPLETED_RIDES_KEY);
    if (!raw) return fallbackMin;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return fallbackMin;
    return Math.max(parsed, fallbackMin);
  } catch {
    return fallbackMin;
  }
}

function writeStoredCompletedRidesCount(count: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(DRIVER_COMPLETED_RIDES_KEY, String(Math.max(0, Math.floor(count))));
  } catch {
    // Ignore storage quota errors
  }
}

function readStoredConsecutiveAcceptedCount(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const raw = window.localStorage.getItem(DRIVER_CONSECUTIVE_ACCEPTED_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return parsed;
  } catch {
    return 0;
  }
}

function writeStoredConsecutiveAcceptedCount(count: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      DRIVER_CONSECUTIVE_ACCEPTED_KEY,
      String(Math.max(0, Math.floor(count)))
    );
  } catch {
    // Ignore storage quota errors
  }
}

const DRIVER_COCKPIT_STYLES = `
@keyframes resqDriverPingRing {
  0% {
    transform: scale(0.85);
    opacity: 0.72;
  }
  75% {
    opacity: 0.18;
  }
  100% {
    transform: scale(2.45);
    opacity: 0;
  }
}
@keyframes resqDriverPrismSpin {
  from {
    transform: translate(-50%, -50%) rotate(0deg);
  }
  to {
    transform: translate(-50%, -50%) rotate(360deg);
  }
}
@keyframes resqDriverRoutePulse {
  0% {
    stroke-dashoffset: 18;
    opacity: 0;
  }
  15% {
    opacity: 0.92;
  }
  75% {
    opacity: 0.85;
  }
  92%,
  100% {
    stroke-dashoffset: -102;
    opacity: 0;
  }
}
@keyframes resqCardSlideIn {
  from {
    opacity: 0;
    transform: translate3d(20px, 8px, 0) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}
@keyframes resqCityUnitHalo {
  0%,
  100% {
    transform: scale(0.85);
    opacity: 0.24;
  }
  50% {
    transform: scale(1.65);
    opacity: 0.08;
  }
}
.resq-driver-countdown-bar {
  will-change: width, background-color;
}
.resq-driver-ping-ring {
  animation: resqDriverPingRing 2.1s cubic-bezier(0.16, 1, 0.3, 1) infinite;
  will-change: transform, opacity;
}
.resq-city-unit-halo {
  animation: resqCityUnitHalo 3.2s ease-in-out infinite;
  transform-box: fill-box;
  transform-origin: center;
  will-change: transform, opacity;
}
.resq-city-static-units {
  display: none;
}
.resq-driver-prism-spin {
  animation: resqDriverPrismSpin 14s linear infinite;
  will-change: transform;
}
.resq-driver-route-pulse {
  animation: resqDriverRoutePulse 3.2s linear infinite;
  will-change: stroke-dashoffset, opacity;
}
.resq-driver-card-enter {
  animation: resqCardSlideIn 280ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.resq-driver-card-exit {
  opacity: 0;
  transform: translate3d(-22px, 0, 0) scale(0.98);
  transition: opacity 200ms ease, transform 200ms cubic-bezier(0.4, 0, 1, 1);
}
@media (prefers-reduced-motion: reduce) {
  .resq-driver-countdown-bar {
    animation: none !important;
  }
  .resq-driver-ping-ring {
    animation: none !important;
    opacity: 0 !important;
  }
  .resq-driver-route-pulse {
    animation: none !important;
  }
  .resq-city-unit-halo {
    animation: none !important;
    transform: none !important;
    opacity: 0.16 !important;
  }
  .resq-city-live-units {
    display: none;
  }
  .resq-city-static-units {
    display: inline;
  }
  .resq-driver-prism-spin {
    animation: none !important;
    transform: translate(-50%, -50%) rotate(-24deg) !important;
  }
  .resq-driver-card-enter,
  .resq-driver-card-exit {
    animation: none !important;
    transition: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
`;

const DRIVER_MAP_PRISM_GRADIENT =
  'conic-gradient(from 0deg, rgba(255,255,255,0.14) 0deg, transparent 28deg, rgba(56,189,248,0.68) 72deg, #38BDF8 90deg, #FFFFFF 106deg, rgba(225,25,32,0.72) 124deg, transparent 154deg, rgba(255,255,255,0.14) 196deg, rgba(56,189,248,0.62) 248deg, #38BDF8 266deg, #FFFFFF 282deg, rgba(225,25,32,0.72) 304deg, transparent 336deg, rgba(255,255,255,0.14) 360deg)';

const DARK_CITY_BLOCKS: ReadonlyArray<{ x: number; y: number; w: number; h: number; fill: string }> = [
  { x: 10, y: 8, w: 44, h: 20, fill: '#151A22' },
  { x: 68, y: 8, w: 72, h: 20, fill: '#191F29' },
  { x: 154, y: 8, w: 72, h: 20, fill: '#1D2430' },
  { x: 240, y: 8, w: 64, h: 20, fill: '#151A22' },
  { x: 318, y: 8, w: 34, h: 20, fill: '#191F29' },
  { x: 10, y: 40, w: 44, h: 32, fill: '#191F29' },
  { x: 68, y: 40, w: 72, h: 32, fill: '#1D2430' },
  { x: 154, y: 40, w: 72, h: 32, fill: '#151A22' },
  { x: 240, y: 40, w: 64, h: 32, fill: '#212936' },
  { x: 318, y: 40, w: 34, h: 32, fill: '#151A22' },
  { x: 10, y: 84, w: 44, h: 28, fill: '#1D2430' },
  { x: 68, y: 84, w: 72, h: 28, fill: '#151A22' },
  { x: 154, y: 84, w: 72, h: 28, fill: '#191F29' },
  { x: 240, y: 84, w: 64, h: 28, fill: '#151A22' },
  { x: 318, y: 84, w: 34, h: 28, fill: '#1D2430' },
  { x: 10, y: 124, w: 44, h: 20, fill: '#151A22' },
  { x: 68, y: 124, w: 72, h: 20, fill: '#191F29' },
  { x: 154, y: 124, w: 72, h: 20, fill: '#1D2430' },
  { x: 240, y: 124, w: 64, h: 20, fill: '#191F29' },
  { x: 318, y: 124, w: 34, h: 20, fill: '#151A22' },
];

const TIER_BADGE_META: Record<
  AmbulanceTierId,
  { short: string; label: string; badgeClass: string }
> = {
  bls: {
    short: 'BLS',
    label: 'Basic Support',
    badgeClass: 'bg-emerald-50/90 text-[#047857] border-emerald-200/90',
  },
  als: {
    short: 'Cardiac ALS',
    label: 'Cardiac ALS',
    badgeClass: 'bg-red-50/90 text-[#B91C1C] border-red-200/90',
  },
  icu: {
    short: 'ICU',
    label: 'Critical ICU',
    badgeClass: 'bg-[#0B0F17] text-white border-slate-800',
  },
};

const URGENCY_DOT_CLASS: Record<PriorityTag, { dot: string; text: string }> = {
  CRITICAL: { dot: 'bg-[#E11920]', text: 'text-[#B91C1C]' },
  URGENT: { dot: 'bg-[#D97706]', text: 'text-[#B45309]' },
  STANDARD: { dot: 'bg-[#10B981]', text: 'text-[#047857]' },
};

const ADNAN_PUNE_PICKUPS: ReadonlyArray<{
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  hospitalName: string;
  hospitalAddress: string;
  distanceKm: number;
  etaMinutes: number;
}> = [
  {
    pickupLabel: 'MG Road, Camp, Pune',
    pickupLat: 18.5158,
    pickupLng: 73.8794,
    hospitalName: 'Jehangir Hospital',
    hospitalAddress: '32 Sassoon Road, Sangamvadi, Pune',
    distanceKm: 2.1,
    etaMinutes: 5,
  },
  {
    pickupLabel: 'FC Road, Shivajinagar, Pune',
    pickupLat: 18.5229,
    pickupLng: 73.8412,
    hospitalName: 'Sahyadri Super Speciality Hospital',
    hospitalAddress: 'Plot 30C, Erandwane, Deccan Gymkhana, Pune',
    distanceKm: 1.8,
    etaMinutes: 4,
  },
  {
    pickupLabel: 'Lane 7, Koregaon Park, Pune',
    pickupLat: 18.5362,
    pickupLng: 73.8939,
    hospitalName: 'Ruby Hall Clinic',
    hospitalAddress: '40 Sassoon Road, Sangamvadi, Pune',
    distanceKm: 3.1,
    etaMinutes: 7,
  },
  {
    pickupLabel: 'Deccan Gymkhana, Pune',
    pickupLat: 18.5177,
    pickupLng: 73.8423,
    hospitalName: 'Jehangir Hospital',
    hospitalAddress: '32 Sassoon Road, Sangamvadi, Pune',
    distanceKm: 3.4,
    etaMinutes: 8,
  },
  {
    pickupLabel: 'Magarpatta Main Gate, Hadapsar, Pune',
    pickupLat: 18.5155,
    pickupLng: 73.9272,
    hospitalName: 'Noble Hospital & Research Centre',
    hospitalAddress: '153 Magarpatta Road, Hadapsar, Pune',
    distanceKm: 1.5,
    etaMinutes: 4,
  },
];

const DISPATCH_POOL: ReadonlyArray<DispatchPoolTemplate> = [
  {
    code: '#RQ-4821',
    tier: 'als',
    priority: 'URGENT',
    pickupLabel: 'FC Road, Shivajinagar, Pune',
    pickupLat: 18.5229,
    pickupLng: 73.8412,
    hospitalName: 'Jehangir Hospital',
    hospitalAddress: '32 Sassoon Road, Sangamvadi, Pune',
    patientName: 'Adnan Shaikh',
    patientPhone: '+91 9822014410',
    bloodGroup: 'O+',
    emergencyContact: 'Farhan Shaikh',
    distanceKm: 2.1,
    etaMinutes: 5,
    fareAmount: 2400,
    fareLabel: '₹2,400',
    sceneTags: ['Chest Pain', 'ER Pre-Alerted'],
  },
  {
    code: '#RQ-7394',
    tier: 'icu',
    priority: 'CRITICAL',
    pickupLabel: 'Balaji Nagar, Katraj, Pune',
    pickupLat: 18.4631,
    pickupLng: 73.8586,
    hospitalName: 'Bharati Hospital',
    hospitalAddress: 'Bharati Vidyapeeth Campus, Dhankawadi, Pune',
    patientName: 'Tanvi Jadhav',
    patientPhone: '+91 9823051924',
    bloodGroup: 'A+',
    emergencyContact: 'Suresh Jadhav',
    distanceKm: 1.9,
    etaMinutes: 5,
    fareAmount: 4200,
    fareLabel: '₹4,200',
    sceneTags: ['Oxygen Req', 'Ventilator Ready'],
  },
  {
    code: '#RQ-1952',
    tier: 'bls',
    priority: 'STANDARD',
    pickupLabel: 'Katraj Chowk, Pune',
    pickupLat: 18.4486,
    pickupLng: 73.8589,
    hospitalName: 'Sahyadri Super Speciality Hospital',
    hospitalAddress: 'Plot 30C, Erandwane, Deccan Gymkhana, Pune',
    patientName: 'Yash Gogawale',
    patientPhone: '+91 9765421803',
    bloodGroup: 'B+',
    emergencyContact: 'Prakash Gogawale',
    distanceKm: 3.6,
    etaMinutes: 8,
    fareAmount: 1200,
    fareLabel: '₹1,200',
    sceneTags: ['Trauma Kit', 'Direct ER'],
  },
  {
    code: '#RQ-6048',
    tier: 'icu',
    priority: 'CRITICAL',
    pickupLabel: 'Undri, Pune',
    pickupLat: 18.4567,
    pickupLng: 73.9082,
    hospitalName: 'Ruby Hall Clinic',
    hospitalAddress: '59/6 Azad Nagar, Wanowrie, Pune',
    patientName: 'Karthik Kharatmal',
    patientPhone: '+91 9890432711',
    bloodGroup: 'AB+',
    emergencyContact: 'Rohan Kharatmal',
    distanceKm: 4.1,
    etaMinutes: 9,
    fareAmount: 4200,
    fareLabel: '₹4,200',
    sceneTags: ['Stroke Alert', 'CT Bay Held'],
  },
  {
    code: '#RQ-8275',
    tier: 'als',
    priority: 'URGENT',
    pickupLabel: 'Handewadi Chowk, Pune',
    pickupLat: 18.4673,
    pickupLng: 73.9377,
    hospitalName: 'Noble Hospital & Research Centre',
    hospitalAddress: '153 Magarpatta Road, Hadapsar, Pune',
    patientName: 'Sanchit Nevhal',
    patientPhone: '+91 9850712639',
    bloodGroup: 'O-',
    emergencyContact: 'Snehal Nevhal',
    distanceKm: 2.8,
    etaMinutes: 6,
    fareAmount: 2400,
    fareLabel: '₹2,400',
    sceneTags: ['12-Lead ECG', 'Oxygen Ready'],
  },
];

const TRIP_STEPS: ReadonlyArray<{
  stage: Exclude<DriverTripStage, 'completed'>;
  statusTitle: string;
  actionLabel: string;
  nextStage: DriverTripStage;
}> = [
  {
    stage: 'accepted',
    statusTitle: 'Dispatch accepted · Ready to roll',
    actionLabel: 'Navigate to Pickup',
    nextStage: 'en_route',
  },
  {
    stage: 'en_route',
    statusTitle: 'Navigating to pickup point',
    actionLabel: 'I Have Arrived',
    nextStage: 'arrived',
  },
  {
    stage: 'arrived',
    statusTitle: 'Arrived at pickup location',
    actionLabel: 'Patient Onboard',
    nextStage: 'onboard',
  },
  {
    stage: 'onboard',
    statusTitle: 'Patient onboard · En route to hospital',
    actionLabel: 'Complete Trip',
    nextStage: 'completed',
  },
];

function pickRandomizedStandby(excludeIdx: number | null): {
  index: number;
  dispatch: SharedDriverDispatch;
  meta: DispatchCardMeta;
} {
  const candidates = DISPATCH_POOL.map((_, idx) => idx).filter((idx) => idx !== excludeIdx);
  const chosenIndex =
    candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
  const baseTpl = DISPATCH_POOL[chosenIndex];
  const adnanVariant =
    baseTpl.patientName === 'Adnan Shaikh'
      ? ADNAN_PUNE_PICKUPS[Math.floor(Math.random() * ADNAN_PUNE_PICKUPS.length)]
      : null;
  const tpl = adnanVariant ? { ...baseTpl, ...adnanVariant } : baseTpl;

  return {
    index: chosenIndex,
    dispatch: {
      id: `dsp_standby_${chosenIndex}_${Date.now().toString(36)}`,
      uid: 'standby_demo',
      tier: tpl.tier,
      unitCode: 'ALS-04',
      vehiclePlate: 'MH 01 EM 4092',
      pickupLabel: tpl.pickupLabel,
      pickupLat: tpl.pickupLat,
      pickupLng: tpl.pickupLng,
      hospitalName: tpl.hospitalName,
      hospitalAddress: tpl.hospitalAddress,
      patientName: tpl.patientName,
      patientPhone: tpl.patientPhone,
      bloodGroup: tpl.bloodGroup,
      emergencyContact: tpl.emergencyContact,
      distanceKm: tpl.distanceKm,
      etaMinutes: tpl.etaMinutes,
      fareAmount: tpl.fareAmount,
      fareLabel: tpl.fareLabel,
      status: 'searching',
      driverAccepted: false,
      driverSkipped: false,
      createdAtMs: Date.now(),
      isSimulated: true,
    },
    meta: {
      code: tpl.code,
      priority: tpl.priority,
      sceneTags: tpl.sceneTags,
    },
  };
}

function deriveCardMetaForDispatch(
  req: SharedDriverDispatch,
  standbyMeta: DispatchCardMeta | null
): DispatchCardMeta {
  if (req.isSimulated && standbyMeta) {
    return standbyMeta;
  }
  let hash = 0;
  for (let i = 0; i < req.id.length; i++) {
    hash = (hash * 31 + req.id.charCodeAt(i)) % 9000;
  }
  const codeNum = 1000 + Math.abs(hash);
  const priority: PriorityTag =
    req.tier === 'icu' ? 'CRITICAL' : req.tier === 'als' ? 'URGENT' : 'STANDARD';
  const sceneTags: readonly [string, string] =
    req.tier === 'icu'
      ? ['Ventilator Ready', 'ER Pre-Alerted']
      : req.tier === 'als'
        ? ['Oxygen Ready', 'ER Pre-Alerted']
        : ['Trauma Kit', 'Direct ER'];
  return {
    code: `#RQ-${codeNum}`,
    priority,
    sceneTags,
  };
}

function formatClockTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Today';
  }
}

function sanitizeTelHref(rawPhone: string): string | null {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
}

type RgbTuple = readonly [number, number, number];

const EMERALD_BAR_RGB: RgbTuple = [16, 185, 129]; // #10B981
const AMBER_BAR_RGB: RgbTuple = [245, 158, 11]; // #F59E0B
const RED_BAR_RGB: RgbTuple = [225, 25, 32]; // #E11920

const EMERALD_TEXT_RGB: RgbTuple = [4, 120, 87]; // #047857
const AMBER_TEXT_RGB: RgbTuple = [180, 83, 9]; // #B45309
const RED_TEXT_RGB: RgbTuple = [225, 25, 32]; // #E11920

function lerpRgb(from: RgbTuple, to: RgbTuple, t: number): RgbTuple {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    Math.round(from[0] + (to[0] - from[0]) * clamped),
    Math.round(from[1] + (to[1] - from[1]) * clamped),
    Math.round(from[2] + (to[2] - from[2]) * clamped),
  ];
}

function formatRgb(rgb: RgbTuple, alpha?: number): string {
  return alpha === undefined
    ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
    : `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function computeContinuousCountdownTheme(secondsLeft: number) {
  const ratio = Math.max(0, Math.min(1, secondsLeft / REQUEST_COUNTDOWN_SECONDS));
  const barRgb =
    ratio >= 0.5
      ? lerpRgb(EMERALD_BAR_RGB, AMBER_BAR_RGB, (1 - ratio) / 0.5)
      : lerpRgb(AMBER_BAR_RGB, RED_BAR_RGB, (0.5 - ratio) / 0.5);
  const textRgb =
    ratio >= 0.5
      ? lerpRgb(EMERALD_TEXT_RGB, AMBER_TEXT_RGB, (1 - ratio) / 0.5)
      : lerpRgb(AMBER_TEXT_RGB, RED_TEXT_RGB, (0.5 - ratio) / 0.5);

  return {
    barColor: formatRgb(barRgb),
    pillBg: formatRgb(barRgb, 0.11),
    pillBorder: formatRgb(barRgb, 0.3),
    pillText: formatRgb(textRgb),
    frameBorderTint: formatRgb(barRgb, 0.35),
    frameShadowGlow: formatRgb(barRgb, 0.25),
    topEdgeGlow: formatRgb(barRgb, 0.12),
  };
}

/** Exact HomeScreen.tsx filled siren beacon micro-icon (unified driver/user app language). */
const HomeStyleSirenIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M10 2.6V4.2M4.8 4.9L5.9 6M15.2 4.9L14.1 6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M6.4 12.6L7.25 7.9C7.55 6.45 8.55 5.6 10 5.6C11.45 5.6 12.45 6.45 12.75 7.9L13.6 12.6H6.4Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <rect x="4.2" y="13.8" width="11.6" height="2.8" rx="1.4" fill="currentColor" />
  </svg>
);

/** Exact HomeScreen.tsx masked filled clock micro-icon. */
const HomeStyleClockIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4 shrink-0' }) => {
  const maskId = useId();
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <mask id={maskId}>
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
        fill="currentColor"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
};

interface StreetDistrictSpec {
  cx: number;
  cy: number;
  angleDeg: number;
  cols: number;
  rows: number;
  stepX: number;
  stepY: number;
  skipMod?: number;
}

function buildRotatedStreetCluster(spec: StreetDistrictSpec): string[] {
  const rad = (spec.angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = ((spec.cols - 1) * spec.stepX) / 2;
  const halfH = ((spec.rows - 1) * spec.stepY) / 2;

  const project = (lx: number, ly: number): [number, number] => [
    Math.round((spec.cx + lx * cos - ly * sin) * 10) / 10,
    Math.round((spec.cy + lx * sin + ly * cos) * 10) / 10,
  ];

  const paths: string[] = [];

  for (let r = 0; r < spec.rows; r++) {
    const y = -halfH + r * spec.stepY;
    const inset = spec.skipMod && r % spec.skipMod === 0 ? spec.stepX * 1.4 : 0;
    const [x1, y1] = project(-halfW + inset, y);
    const [x2, y2] = project(halfW - (r % 3 === 1 ? spec.stepX * 0.9 : 0), y);
    paths.push(`M${x1} ${y1}L${x2} ${y2}`);
  }

  for (let c = 0; c < spec.cols; c++) {
    const x = -halfW + c * spec.stepX;
    const inset = spec.skipMod && c % spec.skipMod === 1 ? spec.stepY * 1.2 : 0;
    const [x1, y1] = project(x, -halfH + inset);
    const [x2, y2] = project(x, halfH - (c % 2 === 0 ? spec.stepY * 0.7 : 0));
    paths.push(`M${x1} ${y1}L${x2} ${y2}`);
  }

  return paths;
}

const ARCHITECTURAL_STREET_PATHS: readonly string[] = [
  // Dense riverbend west-bank urban hub (visible on both mobile & desktop)
  ...buildRotatedStreetCluster({
    cx: 500,
    cy: 470,
    angleDeg: 28,
    cols: 11,
    rows: 10,
    stepX: 22,
    stepY: 20,
    skipMod: 4,
  }),
  // Historic north-riverbank terrace streets
  ...buildRotatedStreetCluster({
    cx: 590,
    cy: 195,
    angleDeg: -22,
    cols: 10,
    rows: 8,
    stepX: 24,
    stepY: 21,
    skipMod: 3,
  }),
  // East bank dense geometric neighborhood grid
  ...buildRotatedStreetCluster({
    cx: 815,
    cy: 430,
    angleDeg: -16,
    cols: 11,
    rows: 11,
    stepX: 23,
    stepY: 22,
    skipMod: 5,
  }),
  // South-central riverside commercial district
  ...buildRotatedStreetCluster({
    cx: 530,
    cy: 790,
    angleDeg: -31,
    cols: 10,
    rows: 9,
    stepX: 24,
    stepY: 21,
    skipMod: 4,
  }),
  // Outer west district avenues
  ...buildRotatedStreetCluster({
    cx: 245,
    cy: 580,
    angleDeg: 18,
    cols: 9,
    rows: 10,
    stepX: 26,
    stepY: 24,
    skipMod: 3,
  }),
  // Outer east district terraces
  ...buildRotatedStreetCluster({
    cx: 1030,
    cy: 685,
    angleDeg: 24,
    cols: 8,
    rows: 9,
    stepX: 26,
    stepY: 23,
    skipMod: 4,
  }),
  // Organic ridge & riverside feeder curves
  'M 110 140 Q 225 185 335 130 T 520 120',
  'M 160 220 Q 285 265 405 215',
  'M 860 110 Q 960 165 1095 140',
  'M 780 785 Q 890 835 1020 795',
  'M 140 855 Q 250 790 365 825',
];

const CITY_RIVER_MAIN_PATH =
  'M 760 -40 C 745 110, 635 190, 605 295 C 578 390, 685 475, 725 570 C 760 655, 650 760, 630 865 C 618 930, 675 995, 735 1050';
const CITY_RIVER_BRANCH_PATH =
  'M 718 552 C 835 585, 960 545, 1240 490';

const CITY_ARTERIAL_ROADS = {
  riverParkwayForward:
    'M 705 -40 C 660 135, 555 245, 575 405 C 595 560, 675 685, 615 845 C 585 925, 635 995, 685 1050',
  riverParkwayReverse:
    'M 685 1050 C 635 995, 585 925, 615 845 C 675 685, 595 560, 575 405 C 555 245, 660 135, 705 -40',
  crossExpresswayForward:
    'M 30 960 C 250 810, 410 675, 535 535 C 655 395, 825 275, 1190 115',
  crossExpresswayReverse:
    'M 1190 115 C 825 275, 655 395, 535 535 C 410 675, 250 810, 30 960',
  westRingForward:
    'M 425 -40 C 395 180, 445 350, 505 510 C 560 660, 480 840, 415 1050',
  midtownBridgeForward:
    'M -40 360 C 225 405, 420 350, 615 410 C 810 468, 995 400, 1240 345',
  midtownBridgeReverse:
    'M 1240 345 C 995 400, 810 468, 615 410 C 420 350, 225 405, -40 360',
} as const;

interface LiveTransportDotSpec {
  id: string;
  kind: 'resq' | 'emerald' | 'slate';
  path: string;
  dur: string;
  begin: string;
  staticX: number;
  staticY: number;
}

const CITY_LIVE_TRANSPORT_DOTS: readonly LiveTransportDotSpec[] = [
  {
    id: 'resq-parkway',
    kind: 'resq',
    path: CITY_ARTERIAL_ROADS.riverParkwayForward,
    dur: '22s',
    begin: '-6s',
    staticX: 579,
    staticY: 368,
  },
  {
    id: 'resq-express',
    kind: 'resq',
    path: CITY_ARTERIAL_ROADS.crossExpresswayForward,
    dur: '18s',
    begin: '-10s',
    staticX: 608,
    staticY: 462,
  },
  {
    id: 'resq-midtown',
    kind: 'resq',
    path: CITY_ARTERIAL_ROADS.midtownBridgeReverse,
    dur: '25s',
    begin: '-9s',
    staticX: 722,
    staticY: 422,
  },
  {
    id: 'ambient-river-emerald',
    kind: 'emerald',
    path: CITY_ARTERIAL_ROADS.riverParkwayReverse,
    dur: '26s',
    begin: '-14s',
    staticX: 648,
    staticY: 715,
  },
  {
    id: 'ambient-express-slate',
    kind: 'slate',
    path: CITY_ARTERIAL_ROADS.crossExpresswayReverse,
    dur: '20s',
    begin: '-4s',
    staticX: 438,
    staticY: 635,
  },
  {
    id: 'ambient-ring-emerald',
    kind: 'emerald',
    path: CITY_ARTERIAL_ROADS.westRingForward,
    dur: '28s',
    begin: '-16s',
    staticX: 486,
    staticY: 448,
  },
];

const LiveCityMapBackdrop: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#DDE5EF]"
  >
    {/* Static Architectural City Grid, River Bend & Arterial Roads */}
    <svg
      viewBox="0 0 1200 1000"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Winding River & Tributary */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d={CITY_RIVER_MAIN_PATH}
          stroke="#B9C7D8"
          strokeOpacity="0.58"
          strokeWidth="44"
        />
        <path
          d={CITY_RIVER_BRANCH_PATH}
          stroke="#B9C7D8"
          strokeOpacity="0.50"
          strokeWidth="22"
        />
        <path
          d={CITY_RIVER_MAIN_PATH}
          stroke="#8295AC"
          strokeOpacity="0.32"
          strokeWidth="1.2"
        />
      </g>

      {/* Fine Intersecting Neighborhood Street Grid */}
      <g
        fill="none"
        stroke="#7E8FA6"
        strokeOpacity="0.44"
        strokeWidth="0.95"
        strokeLinecap="round"
      >
        {ARCHITECTURAL_STREET_PATHS.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </g>

      {/* Sweeping Curved Arterial Highways & Ring-Roads */}
      <g fill="none" stroke="#4E5F75" strokeOpacity="0.64" strokeWidth="1.9" strokeLinecap="round">
        <path d={CITY_ARTERIAL_ROADS.riverParkwayForward} />
        <path d={CITY_ARTERIAL_ROADS.crossExpresswayForward} />
        <path d={CITY_ARTERIAL_ROADS.westRingForward} />
        <path d={CITY_ARTERIAL_ROADS.midtownBridgeForward} />
      </g>

      {/* Subtle Arterial Roundabout / Interchange Nodes */}
      <g fill="#DDE5EF" fillOpacity="0.88" stroke="#4E5F75" strokeOpacity="0.58" strokeWidth="1.3">
        <circle cx="577" cy="398" r="5" />
        <circle cx="535" cy="535" r="4.5" />
        <circle cx="676" cy="422" r="4.5" />
      </g>
    </svg>

    {/* Subtle Blended Cool-Slate Radial Edge Vignette */}
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(ellipse 84% 76% at 50% 48%, rgba(226, 232, 240, 0.14) 0%, rgba(203, 213, 225, 0.24) 68%, rgba(148, 163, 184, 0.34) 100%)',
      }}
    />

    {/* GPU-Only Calm Roaming Transport Points along Arterial Paths */}
    <svg
      viewBox="0 0 1200 1000"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g className="resq-city-live-units">
        {CITY_LIVE_TRANSPORT_DOTS.map((unit) => (
          <g key={unit.id}>
            {unit.kind === 'resq' ? (
              <>
                <circle
                  r="9.5"
                  fill="#E11920"
                  fillOpacity="0.28"
                  className="resq-city-unit-halo"
                />
                <circle
                  r="3.5"
                  fill="#E11920"
                  fillOpacity="0.96"
                  stroke="#FFFFFF"
                  strokeOpacity="0.92"
                  strokeWidth="1.2"
                />
              </>
            ) : unit.kind === 'emerald' ? (
              <circle
                r="3"
                fill="#10B981"
                fillOpacity="0.86"
                stroke="#FFFFFF"
                strokeOpacity="0.85"
                strokeWidth="1"
              />
            ) : (
              <circle
                r="3"
                fill="#0F172A"
                fillOpacity="0.72"
                stroke="#FFFFFF"
                strokeOpacity="0.8"
                strokeWidth="1"
              />
            )}
            <animateMotion
              path={unit.path}
              dur={unit.dur}
              begin={unit.begin}
              repeatCount="indefinite"
              calcMode="linear"
            />
          </g>
        ))}
      </g>

      {/* Static Fallback under prefers-reduced-motion: reduce */}
      <g className="resq-city-static-units">
        {CITY_LIVE_TRANSPORT_DOTS.map((unit) =>
          unit.kind === 'resq' ? (
            <g key={`${unit.id}-static`} transform={`translate(${unit.staticX}, ${unit.staticY})`}>
              <circle r="8.5" fill="#E11920" fillOpacity="0.22" />
              <circle
                r="3.5"
                fill="#E11920"
                fillOpacity="0.95"
                stroke="#FFFFFF"
                strokeOpacity="0.92"
                strokeWidth="1.2"
              />
            </g>
          ) : (
            <circle
              key={`${unit.id}-static`}
              cx={unit.staticX}
              cy={unit.staticY}
              r="3"
              fill={unit.kind === 'emerald' ? '#10B981' : '#0F172A'}
              fillOpacity={unit.kind === 'emerald' ? '0.84' : '0.7'}
              stroke="#FFFFFF"
              strokeOpacity="0.8"
              strokeWidth="1"
            />
          )
        )}
      </g>
    </svg>
  </div>
);

export const DriverDashboardScreen: React.FC<DriverDashboardScreenProps> = ({
  user,
  profile,
  onSwitchToUserMode,
}) => {
  const [activeTab, setActiveTab] = useState<DriverTab>('requests');
  const [isOnline, setIsOnline] = useState<boolean>(() => getDriverOnlineState());
  const [sharedDispatches, setSharedDispatches] = useState<SharedDriverDispatch[]>(
    () => getSharedDriverDispatches()
  );
  const [standbyRequest, setStandbyRequest] = useState<SharedDriverDispatch | null>(
    null
  );
  const [standbyMeta, setStandbyMeta] = useState<DispatchCardMeta | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(REQUEST_COUNTDOWN_SECONDS);
  const [cardTransition, setCardTransition] = useState<CardTransitionPhase>('idle');
  const [completedTrips, setCompletedTrips] = useState<CompletedDriverTrip[]>(() =>
    getDriverCompletedTrips()
  );
  const [completedRidesCount, setCompletedRidesCount] = useState<number>(() =>
    readStoredCompletedRidesCount(getDriverCompletedTrips().length)
  );
  const [consecutiveAcceptedCount, setConsecutiveAcceptedCount] = useState<number>(() =>
    readStoredConsecutiveAcceptedCount()
  );
  const [milestoneCelebrationCount, setMilestoneCelebrationCount] = useState<
    number | null
  >(null);
  const [tripToast, setTripToast] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [pendingAcceptDispatch, setPendingAcceptDispatch] =
    useState<SharedDriverDispatch | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);
  const lastPoolIndexRef = useRef<number | null>(null);
  const isAdvancingRef = useRef<boolean>(false);
  const pendingAcceptRef = useRef<SharedDriverDispatch | null>(null);
  const consecutiveAcceptedRef = useRef<number>(consecutiveAcceptedCount);
  const pendingCelebrationCountRef = useRef<number | null>(null);
  const lastAdvanceAttemptRef = useRef<{
    id: string;
    stage: DriverTripStage;
    ts: number;
  } | null>(null);
  const mountedRef = useRef<boolean>(true);
  const isOnlineRef = useRef<boolean>(isOnline);
  isOnlineRef.current = isOnline;
  const mapGlowFilterId = useId();

  const unitCode = 'ALS-04';
  const vehiclePlate = 'MH 01 EM 4092';
  const driverName = (profile?.fullName || user.displayName || 'Driver Unit').trim();

  const clearSwapTimers = useCallback(() => {
    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    isAdvancingRef.current = false;
  }, []);

  useEffect(() => {
    const syncList = (items: SharedDriverDispatch[]) => {
      setSharedDispatches(items);
    };
    syncList(getSharedDriverDispatches());
    return subscribeSharedDriverDispatches(syncList);
  }, []);

  useEffect(() => {
    setDriverOnlineState(isOnline);
  }, [isOnline]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      clearSwapTimers();
    };
  }, [clearSwapTimers]);

  // Derive active accepted trip (real user dispatch or standby demo dispatch)
  const activeTrip = useMemo(() => {
    const liveAccepted = sharedDispatches.find(
      (d) =>
        d.driverAccepted &&
        d.status !== 'completed' &&
        d.status !== 'cancelled' &&
        d.driverStage !== 'completed'
    );
    if (liveAccepted) return liveAccepted;
    if (
      standbyRequest &&
      standbyRequest.driverAccepted &&
      standbyRequest.driverStage !== 'completed'
    ) {
      return standbyRequest;
    }
    return null;
  }, [sharedDispatches, standbyRequest]);

  // Live pending requests from user app (always prioritized first)
  const livePendingRequests = useMemo(
    () =>
      sharedDispatches.filter(
        (d) =>
          !d.driverAccepted &&
          !d.driverSkipped &&
          d.status !== 'completed' &&
          d.status !== 'cancelled'
      ),
    [sharedDispatches]
  );

  // Derive next incoming request waiting for driver acceptance (real user requests first)
  const incomingRequest = useMemo(() => {
    if (!isOnline || activeTrip) return null;
    if (livePendingRequests.length > 0) return livePendingRequests[0];
    if (
      standbyRequest &&
      !standbyRequest.driverAccepted &&
      !standbyRequest.driverSkipped
    ) {
      return standbyRequest;
    }
    return null;
  }, [activeTrip, isOnline, livePendingRequests, standbyRequest]);

  const incomingCardMeta = useMemo(() => {
    if (!incomingRequest) return null;
    return deriveCardMetaForDispatch(incomingRequest, standbyMeta);
  }, [incomingRequest, standbyMeta]);

  // When Online with no real user request queued yet, gently surface a randomized standby request
  useEffect(() => {
    if (!isOnline || activeTrip) return;
    if (livePendingRequests.length > 0 || standbyRequest) return;

    const timer = window.setTimeout(() => {
      const next = pickRandomizedStandby(lastPoolIndexRef.current);
      lastPoolIndexRef.current = next.index;
      setStandbyMeta(next.meta);
      setStandbyRequest(next.dispatch);
      setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
    }, 500);

    return () => window.clearTimeout(timer);
  }, [activeTrip, isOnline, livePendingRequests.length, standbyRequest]);

  const showToastMessage = useCallback((message: string, durationMs = 3200) => {
    setTripToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setTripToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const updateConsecutiveAcceptedCount = useCallback((nextCount: number) => {
    const safeCount = Math.max(0, Math.floor(nextCount));
    consecutiveAcceptedRef.current = safeCount;
    setConsecutiveAcceptedCount(safeCount);
    writeStoredConsecutiveAcceptedCount(safeCount);
  }, []);

  // Smoothly cycle to a different randomized dispatch on Skip or 15s expiry
  const cycleToNextDispatch = useCallback(
    (req: SharedDriverDispatch) => {
      if (isAdvancingRef.current) return;
      isAdvancingRef.current = true;
      updateConsecutiveAcceptedCount(0);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const executeSwap = () => {
      if (!mountedRef.current || !isOnlineRef.current) {
        isAdvancingRef.current = false;
        return;
      }
      if (!req.isSimulated) {
        const updatedList = updateSharedDriverDispatch(req.id, (prev) => ({
          ...prev,
          driverSkipped: true,
        }));
        setSharedDispatches(updatedList);
      } else {
        const next = pickRandomizedStandby(lastPoolIndexRef.current);
        lastPoolIndexRef.current = next.index;
        setStandbyMeta(next.meta);
        setStandbyRequest(next.dispatch);
      }

      setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);

      if (prefersReducedMotion) {
        setCardTransition('idle');
        isAdvancingRef.current = false;
        return;
      }

      setCardTransition('entering');
      enterTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setCardTransition('idle');
        enterTimerRef.current = null;
        isAdvancingRef.current = false;
      }, 280);
    };

    if (prefersReducedMotion) {
      executeSwap();
      return;
    }

    setCardTransition('exiting');
    swapTimerRef.current = window.setTimeout(() => {
      swapTimerRef.current = null;
      executeSwap();
    }, 210);
  }, [updateConsecutiveAcceptedCount]);

  // Reset countdown cleanly whenever a new incoming request appears
  useEffect(() => {
    if (!incomingRequest) {
      setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
      return;
    }
    setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
  }, [incomingRequest?.id]);

  // Real 15s -> 0s countdown timer (paused while accept transition plays)
  useEffect(() => {
    if (!incomingRequest || activeTrip || !isOnline || pendingAcceptDispatch) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTrip, incomingRequest?.id, isOnline, pendingAcceptDispatch]);

  // Auto-cycle to next randomized request when timer reaches 0
  useEffect(() => {
    if (
      secondsLeft === 0 &&
      incomingRequest &&
      !activeTrip &&
      isOnline &&
      !pendingAcceptDispatch &&
      !isAdvancingRef.current
    ) {
      cycleToNextDispatch(incomingRequest);
    }
  }, [
    activeTrip,
    cycleToNextDispatch,
    incomingRequest,
    isOnline,
    pendingAcceptDispatch,
    secondsLeft,
  ]);

  const handleToggleOnline = () => {
    if (pendingAcceptRef.current) return;
    clearSwapTimers();
    setCardTransition('idle');
    setIsOnline((prev) => {
      const next = !prev;
      if (!next && !activeTrip) {
        setStandbyRequest(null);
        setStandbyMeta(null);
      }
      return next;
    });
  };

  const commitAcceptedDispatch = useCallback(
    (req: SharedDriverDispatch) => {
      clearSwapTimers();
      setCardTransition('idle');

      const nextAcceptedCount = consecutiveAcceptedRef.current + 1;
      updateConsecutiveAcceptedCount(nextAcceptedCount);
      pendingCelebrationCountRef.current =
        nextAcceptedCount > 0 && nextAcceptedCount % 3 === 0 ? nextAcceptedCount : null;

      if (req.isSimulated) {
        setStandbyRequest({
          ...req,
          status: 'assigned',
          driverAccepted: true,
          driverStage: 'accepted',
        });
        return;
      }

      const updatedList = updateSharedDriverDispatch(req.id, (prev) => ({
        ...prev,
        status: 'assigned',
        driverAccepted: true,
        driverSkipped: false,
        driverStage: 'accepted',
      }));
      setSharedDispatches(updatedList);

      if (req.uid === user.uid) {
        updateDispatchLifecycle(user.uid, req.id, {
          status: 'assigned',
          unitCode,
          vehiclePlate,
        }).catch(() => {});
      }
    },
    [clearSwapTimers, unitCode, updateConsecutiveAcceptedCount, user.uid, vehiclePlate]
  );

  const handleAcceptDispatch = (req: SharedDriverDispatch) => {
    if (pendingAcceptRef.current) return;
    void unlockAudioContext();
    clearSwapTimers();
    setCardTransition('idle');
    pendingAcceptRef.current = req;
    setPendingAcceptDispatch(req);
  };

  const handleAcceptMidpointSwap = useCallback(() => {
    const req = pendingAcceptRef.current;
    if (!req) return;
    commitAcceptedDispatch(req);
  }, [commitAcceptedDispatch]);

  const handleAcceptTransitionComplete = useCallback(() => {
    pendingAcceptRef.current = null;
    setPendingAcceptDispatch(null);
    const celebrationCount = pendingCelebrationCountRef.current;
    pendingCelebrationCountRef.current = null;
    if (celebrationCount !== null) {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setTripToast(null);
      setMilestoneCelebrationCount(celebrationCount);
    }
  }, []);

  const handleSkipDispatch = (req: SharedDriverDispatch) => {
    if (pendingAcceptRef.current || isAdvancingRef.current) return;
    cycleToNextDispatch(req);
  };

  const handleAdvanceTripStage = (trip: SharedDriverDispatch) => {
    const currentStage = trip.driverStage ?? 'accepted';
    const now = Date.now();
    const prevAttempt = lastAdvanceAttemptRef.current;
    if (
      prevAttempt &&
      prevAttempt.id === trip.id &&
      prevAttempt.stage === currentStage &&
      now - prevAttempt.ts < 450
    ) {
      return;
    }
    lastAdvanceAttemptRef.current = { id: trip.id, stage: currentStage, ts: now };

    const currentStep =
      TRIP_STEPS.find((s) => s.stage === currentStage) ?? TRIP_STEPS[0];
    const nextStage = currentStep.nextStage;

    if (nextStage === 'completed') {
      const completedRecord: CompletedDriverTrip = {
        id: trip.id,
        tier: trip.tier,
        unitCode: trip.unitCode || unitCode,
        pickupLabel: trip.pickupLabel,
        hospitalName: trip.hospitalName,
        patientName: trip.patientName,
        distanceKm: trip.distanceKm,
        fareAmount: trip.fareAmount,
        fareLabel: trip.fareLabel,
        completedAtMs: Date.now(),
      };
      const wasAlreadyRecorded = completedTrips.some((t) => t.id === trip.id);
      setCompletedTrips(recordDriverCompletedTrip(completedRecord));

      let nextRideCount = completedRidesCount;
      if (!wasAlreadyRecorded) {
        nextRideCount = completedRidesCount + 1;
        setCompletedRidesCount(nextRideCount);
        writeStoredCompletedRidesCount(nextRideCount);
      }

      if (trip.isSimulated) {
        setStandbyRequest(null);
        setStandbyMeta(null);
      } else {
        const updatedList = updateSharedDriverDispatch(trip.id, (prev) => ({
          ...prev,
          status: 'completed',
          driverStage: 'completed',
        }));
        setSharedDispatches(updatedList);
        if (trip.uid === user.uid) {
          updateDispatchLifecycle(user.uid, trip.id, {
            status: 'completed',
            etaSeconds: 0,
            completedAt: Date.now(),
          }).catch(() => {});
        }
      }

      showToastMessage(
        `Trip completed · ${trip.fareLabel} added to today's earnings`,
        3200
      );
      return;
    }

    const mappedFirestoreStatus: 'assigned' | 'en_route' | 'arrived' =
      nextStage === 'en_route'
        ? 'en_route'
        : nextStage === 'arrived' || nextStage === 'onboard'
          ? 'arrived'
          : 'assigned';

    if (trip.isSimulated) {
      setStandbyRequest({
        ...trip,
        status: mappedFirestoreStatus,
        driverStage: nextStage,
      });
    } else {
      const updatedList = updateSharedDriverDispatch(trip.id, (prev) => ({
        ...prev,
        status: mappedFirestoreStatus,
        driverStage: nextStage,
      }));
      setSharedDispatches(updatedList);
      if (trip.uid === user.uid) {
        updateDispatchLifecycle(user.uid, trip.id, {
          status: mappedFirestoreStatus,
          etaSeconds:
            nextStage === 'arrived' || nextStage === 'onboard' ? 0 : trip.etaMinutes * 60,
        }).catch(() => {});
      }
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut(auth);
    } finally {
      setSigningOut(false);
    }
  };

  const todayStats = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startMs = startOfDay.getTime();
    const todayTrips = completedTrips.filter((t) => t.completedAtMs >= startMs);
    const totalFare = todayTrips.reduce((sum, t) => sum + t.fareAmount, 0);
    return {
      count: todayTrips.length,
      earningsLabel: `₹${totalFare.toLocaleString('en-IN')}`,
    };
  }, [completedTrips]);

  const activeStepMeta = useMemo(() => {
    if (!activeTrip) return null;
    const stage = activeTrip.driverStage ?? 'accepted';
    const index = TRIP_STEPS.findIndex((s) => s.stage === stage);
    return {
      index: index >= 0 ? index : 0,
      step: TRIP_STEPS[index >= 0 ? index : 0],
    };
  }, [activeTrip]);

  const countdownTheme = useMemo(
    () => computeContinuousCountdownTheme(secondsLeft),
    [secondsLeft]
  );

  return (
    <div className="resq-fade-in relative flex h-full w-full flex-col overflow-hidden bg-[#DDE5EF] text-[#0F172A]">
      <style>{DRIVER_COCKPIT_STYLES}</style>

      {/* Subtle Living Architectural City-Map & Roaming Transport Network Backdrop */}
      <LiveCityMapBackdrop />

      {/* Scrollable Main Column + Sticky Header & Bottom Dock */}
      <main
        ref={mainScrollRef}
        onScroll={(e) => {
          setIsHeaderScrolled(e.currentTarget.scrollTop > 6);
        }}
        className="no-scrollbar relative z-10 flex flex-1 min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain"
      >
        {/* Sleek Translucent Frosted Glass Top Bar */}
        <header
          style={{
            backgroundColor: isHeaderScrolled
              ? 'rgba(255, 255, 255, 0.36)'
              : 'rgba(255, 255, 255, 0.26)',
            backdropFilter: 'blur(22px) saturate(165%)',
            WebkitBackdropFilter: 'blur(22px) saturate(165%)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.55)',
            boxShadow: isHeaderScrolled
              ? 'inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 12px 30px -12px rgba(15, 23, 42, 0.18)'
              : 'inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 8px 22px -12px rgba(15, 23, 42, 0.14)',
          }}
          className="sticky top-0 z-30 w-full shrink-0 pt-[max(0.6rem,env(safe-area-inset-top))] pb-2 lg:pt-[max(0.9rem,env(safe-area-inset-top))] transition-[background-color,box-shadow] duration-200"
        >
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2.5 px-3 sm:px-6">
            <div className="flex items-center min-w-0">
              <BrandHeader variant="light" size="prominent" />
            </div>

            {/* Smoked-Mist Eclipse Online / Offline Toggle */}
            <div
              className="inline-flex shrink-0 items-center rounded-full p-[3px]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.30)',
                backdropFilter: 'blur(22px) saturate(165%)',
                WebkitBackdropFilter: 'blur(22px) saturate(165%)',
                border: '1px solid rgba(255, 255, 255, 0.55)',
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 6px 16px -6px rgba(15, 23, 42, 0.14)',
              }}
            >
              <button
                type="button"
                onClick={handleToggleOnline}
                aria-pressed={isOnline}
                style={
                  isOnline
                    ? {
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 6px 14px -4px rgba(15,23,42,0.34)',
                      }
                    : {
                        background: 'rgba(255, 255, 255, 0.72)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.88), 0 2px 8px -3px rgba(15,23,42,0.12)',
                      }
                }
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-3.5 text-[12.5px] font-bold tracking-wide whitespace-nowrap transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#DDE4EE] ${
                  isOnline
                    ? 'text-white border border-white/15 focus-visible:ring-[#0F172A]'
                    : 'text-[#475569] border border-white/75 hover:bg-white/90 focus-visible:ring-slate-900'
                }`}
              >
                <span className="relative flex h-2 w-2 items-center justify-center" aria-hidden="true">
                  {isOnline && (
                    <span className="resq-driver-ping-ring absolute inset-0 rounded-full bg-[#10B981]" />
                  )}
                  <span
                    className={`relative h-2 w-2 rounded-full ${
                      isOnline
                        ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                        : 'bg-slate-400'
                    }`}
                  />
                </span>
                <span>{isOnline ? 'Online' : 'Offline'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Floating Non-Shifting Pill Toast (Trip Completion) */}
        {tripToast && (
          <div
            role="status"
            className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+78px)] lg:top-[calc(env(safe-area-inset-top)+84px)] z-40 flex justify-center"
          >
            <div
              className="resq-fade-up inline-flex items-center justify-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/85 px-4 py-2 text-[12.5px] font-semibold text-emerald-950 shadow-[0_14px_30px_-8px_rgba(5,150,105,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-md"
              style={{
                backdropFilter: 'blur(16px) saturate(155%)',
                WebkitBackdropFilter: 'blur(16px) saturate(155%)',
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{tripToast}</span>
            </div>
          </div>
        )}

        {/* Main Content Body */}
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-3 px-2.5 pt-1.5 pb-2.5 sm:px-6">

          {activeTab === 'requests' ? (
            <div className="my-auto w-full">
              {/* Active Trip State */}
              {activeTrip && activeStepMeta ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                  {/* Left Column (Desktop) / Top (Mobile): Double-Stepped Smoked-Glass Live Map Preview */}
                  <section
                    aria-label="Live trip route preview"
                    className="lg:col-span-6 rounded-[26px] p-[4px]"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(255,255,255,0.58) 0%, rgba(30,41,59,0.18) 44%, rgba(15,23,42,0.34) 100%)',
                      backdropFilter: 'blur(10px)',
                      WebkitBackdropFilter: 'blur(10px)',
                      border: '1px solid rgba(255,255,255,0.62)',
                      boxShadow:
                        '0 14px 32px -10px rgba(15,23,42,0.28), inset 0 1px 0 rgba(255,255,255,0.7)',
                    }}
                  >
                    <div className="relative overflow-hidden rounded-[22px] bg-[#0D1117] p-[2px]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{ opacity: 0.55 }}
                      >
                        <div
                          className="resq-driver-prism-spin"
                          style={{
                            position: 'absolute',
                            left: '50%',
                            top: '50%',
                            width: '155%',
                            minWidth: '520px',
                            aspectRatio: '1 / 1',
                            background: DRIVER_MAP_PRISM_GRADIENT,
                          }}
                        />
                      </div>

                      <div
                        className="relative z-10 overflow-hidden rounded-[20px] bg-[#080A0E] p-4 text-white"
                        style={{
                          boxShadow:
                            'inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.2)',
                        }}
                      >
                        <svg
                          viewBox="0 0 360 150"
                          preserveAspectRatio="xMidYMid slice"
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 h-full w-full"
                        >
                          <defs>
                            <filter
                              id={mapGlowFilterId}
                              filterUnits="userSpaceOnUse"
                              x="-40"
                              y="-40"
                              width="440"
                              height="230"
                            >
                              <feGaussianBlur stdDeviation="1.4" />
                            </filter>
                          </defs>
                          <rect width="360" height="150" fill="#07090E" />
                          {DARK_CITY_BLOCKS.map((block, idx) => (
                            <rect
                              key={idx}
                              x={block.x}
                              y={block.y}
                              width={block.w}
                              height={block.h}
                              rx="2"
                              fill={block.fill}
                            />
                          ))}
                          <path
                            d="M 56 76 Q 146 68 204 50 T 304 38"
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="7.5"
                            strokeOpacity="0.25"
                            strokeLinecap="round"
                            filter={`url(#${mapGlowFilterId})`}
                          />
                          <path
                            d="M 56 76 Q 146 68 204 50 T 304 38"
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth="3.2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M 56 76 Q 146 68 204 50 T 304 38"
                            fill="none"
                            stroke="#E0F2FE"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            pathLength={100}
                            strokeDasharray="16 84"
                            className="resq-driver-route-pulse"
                          />
                          {(() => {
                            const markerCoords = [
                              { x: 64, y: 75 },
                              { x: 158, y: 63 },
                              { x: 224, y: 47 },
                              { x: 280, y: 40 },
                            ][activeStepMeta.index] ?? { x: 64, y: 75 };
                            return (
                              <g transform={`translate(${markerCoords.x}, ${markerCoords.y})`}>
                                <circle r="14" fill="rgba(225,25,32,0.3)" />
                                <circle
                                  r="7"
                                  fill="#E11920"
                                  stroke="#FFFFFF"
                                  strokeWidth="2.2"
                                />
                              </g>
                            );
                          })()}
                          <g transform="translate(304, 38)">
                            <circle r="11" fill="rgba(56,189,248,0.26)" />
                            <circle
                              r="5.5"
                              fill="#38BDF8"
                              stroke="#FFFFFF"
                              strokeWidth="2"
                            />
                          </g>
                        </svg>

                        <div className="relative z-10 flex min-h-[164px] flex-col justify-between">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[12px] font-semibold text-sky-300 backdrop-blur-sm">
                              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="tabular-nums">
                                {activeTrip.distanceKm} km · {activeTrip.etaMinutes} min
                              </span>
                            </span>
                            <span className="rounded-full border border-white/15 bg-black/70 px-3 py-1 text-[12px] font-bold tabular-nums text-white backdrop-blur-sm">
                              {activeTrip.fareLabel}
                            </span>
                          </div>

                          <div className="mt-14 flex items-end justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-300">
                                {activeStepMeta.index < 3 ? 'Pickup target' : 'Hospital drop-off'}
                              </p>
                              <p className="block truncate text-[15px] font-bold text-white">
                                {activeStepMeta.index < 3
                                  ? activeTrip.pickupLabel
                                  : activeTrip.hospitalName}
                              </p>
                            </div>

                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                                activeStepMeta.index < 3
                                  ? `${activeTrip.pickupLat},${activeTrip.pickupLng}`
                                  : activeTrip.hospitalName
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 text-[12.5px] font-bold text-[#0F172A] shadow-md transition-transform active:scale-[0.97] whitespace-nowrap"
                            >
                              <span>Open Maps</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Right Column (Desktop) / Bottom (Mobile): Frosted Active Trip Controls */}
                  <section
                    aria-label="Active trip progress"
                    className="lg:col-span-6 rounded-[28px] p-[4px]"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.28) 52%, rgba(255,255,255,0.62) 100%)',
                      border: '1px solid rgba(255,255,255,0.72)',
                      boxShadow:
                        '0 16px 36px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.82)',
                    }}
                  >
                    <div className="rounded-[24px] bg-white/92 p-5 backdrop-blur-xl">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                            TIER_BADGE_META[activeTrip.tier].badgeClass
                          }`}
                        >
                          {TIER_BADGE_META[activeTrip.tier].short}
                        </span>
                        <span className="rounded-full border border-slate-200/80 bg-slate-100/90 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#475569]">
                          Step {activeStepMeta.index + 1} of 4
                        </span>
                      </div>

                      <div aria-hidden="true" className="mt-3 grid grid-cols-4 gap-1.5">
                        {TRIP_STEPS.map((stepItem, idx) => (
                          <div
                            key={stepItem.stage}
                            className={`h-2 rounded-full transition-colors ${
                              idx <= activeStepMeta.index
                                ? 'bg-[#E11920] shadow-[0_0_8px_rgba(225,25,32,0.35)]'
                                : 'bg-slate-200/85'
                            }`}
                          />
                        ))}
                      </div>

                      <h2 className="mt-4 font-[family-name:var(--font-display)] text-[19px] font-bold tracking-tight text-[#0F172A]">
                        {activeStepMeta.step.statusTitle}
                      </h2>

                      <div className="mt-4 space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)]">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[#64748B]">
                              Patient
                            </p>
                            <div className="mt-0.5 flex min-w-0 max-w-full flex-wrap items-center gap-2">
                              <p className="min-w-0 max-w-full truncate text-[16px] font-bold text-[#0F172A]">
                                {activeTrip.patientName}
                              </p>
                              {activeTrip.bloodGroup && activeTrip.bloodGroup !== 'Unknown' && (
                                <span className="inline-flex shrink-0 items-center rounded-full border border-red-200/80 bg-red-50 px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                                  Blood {activeTrip.bloodGroup}
                                </span>
                              )}
                            </div>
                          </div>

                          {(() => {
                            const telHref = sanitizeTelHref(activeTrip.patientPhone);
                            if (!telHref) return null;
                            return (
                              <a
                                href={telHref}
                                aria-label={`Call ${activeTrip.patientName}`}
                                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:brightness-105 active:scale-[0.95]"
                                style={{
                                  background:
                                    'linear-gradient(180deg, #10B981 0%, #059669 55%, #047857 100%)',
                                  boxShadow:
                                    'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px -4px rgba(5,150,105,0.48)',
                                }}
                              >
                                <PhoneCall className="h-5 w-5" aria-hidden="true" />
                              </a>
                            );
                          })()}
                        </div>

                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex items-stretch gap-3">
                          <div className="flex flex-col items-center py-1" aria-hidden="true">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#E11920] ring-4 ring-red-500/15" />
                            <span className="my-1 w-px flex-1 border-l-2 border-dashed border-[#CBD5E1]" />
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#059669] ring-4 ring-emerald-500/15" />
                          </div>
                            <div className="min-w-0 flex-1 space-y-2.5 text-[13.5px]">
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                                  Pickup
                                </p>
                                <p className="font-semibold leading-snug text-[#0F172A]">
                                  {activeTrip.pickupLabel}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                                  Hospital Drop-off
                                </p>
                                <p className="font-semibold leading-snug text-[#0F172A]">
                                  {activeTrip.hospitalName}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAdvanceTripStage(activeTrip)}
                        className="mt-4 flex min-h-[56px] w-full items-center justify-between rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                        style={{
                          background:
                            activeStepMeta.index === 3
                              ? 'linear-gradient(180deg, #059669 0%, #047857 100%)'
                              : 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                          boxShadow:
                            activeStepMeta.index === 3
                              ? 'inset 0 1px 0 rgba(255,255,255,0.24), 0 12px 26px -6px rgba(5,150,105,0.4)'
                              : 'inset 0 1px 0 rgba(255,255,255,0.2), 0 12px 26px -6px rgba(15,23,42,0.32)',
                        }}
                      >
                        <span>{activeStepMeta.step.actionLabel}</span>
                        <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                </div>
              ) : !isOnline ? (
                /* Offline State — Calm Double-Stepped Frosted Glass Card */
                <section
                  aria-label="Driver offline status"
                  className="mx-auto w-full max-w-2xl rounded-[30px] p-[4px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.26) 52%, rgba(255,255,255,0.62) 100%)',
                    border: '1px solid rgba(255,255,255,0.75)',
                    boxShadow:
                      '0 18px 40px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <div className="rounded-[26px] bg-white/88 p-5 sm:p-8 backdrop-blur-xl">
                    <div className="flex items-center justify-between gap-4">
                      <div className="relative flex h-20 w-24 items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/90 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                        <svg
                          viewBox="0 0 96 68"
                          className="h-16 w-20"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle cx="48" cy="34" r="30" stroke="rgba(15,23,42,0.07)" strokeWidth="1" />
                          <circle cx="48" cy="34" r="20" stroke="rgba(15,23,42,0.10)" strokeWidth="1" strokeDasharray="3 3" />
                          <path
                            d="M16 40V27C16 24.8 17.8 23 20 23H53C55.2 23 57 24.8 57 27V44H18C16.9 44 16 43.1 16 42Z"
                            fill="#0F172A"
                          />
                          <path
                            d="M57 29H68.5C70.2 29 71.8 29.9 72.7 31.4L77.2 38.6C77.7 39.4 78 40.3 78 41.3V44H57V29Z"
                            fill="#1E293B"
                          />
                          <path
                            d="M60 32H67.5L71.2 37.5H60V32Z"
                            fill="#CBD5E1"
                          />
                          <rect x="44" y="19.5" width="9" height="3.5" rx="1.75" fill="#E11920" />
                          <path
                            d="M35.5 29V38M31 33.5H40"
                            stroke="#E11920"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                          />
                          <circle cx="29" cy="45.5" r="5.2" fill="#334155" stroke="#FFFFFF" strokeWidth="1.8" />
                          <circle cx="66" cy="45.5" r="5.2" fill="#334155" stroke="#FFFFFF" strokeWidth="1.8" />
                        </svg>
                      </div>

                      <div className="text-right">
                        <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-100/90 px-3 py-1 text-[12px] font-bold tracking-wide tabular-nums text-[#334155]">
                          {vehiclePlate}
                        </span>
                        <p className="mt-1.5 text-[11.5px] font-semibold uppercase tracking-[0.07em] text-[#64748B]">
                          Standby · Shift Paused
                        </p>
                      </div>
                    </div>

                    <h1 className="mt-5 font-[family-name:var(--font-display)] text-[24px] sm:text-[26px] font-bold tracking-tight text-[#0F172A]">
                      Ready to start shift, {driverName.split(' ')[0]}?
                    </h1>
                    <p className="mt-2 text-[14.5px] leading-relaxed text-[#475569]">
                      You are currently offline. Go online to receive nearby emergency and scheduled ambulance requests.
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-2.5">
                      <div className="rounded-2xl border border-slate-200/80 bg-slate-100/75 px-4 py-3 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                          Today’s Trips
                        </p>
                        <p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-[#0F172A]">
                          {todayStats.count}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-emerald-200/75 bg-emerald-50/75 px-4 py-3 shadow-[inset_0_1px_2px_rgba(5,150,105,0.06)]">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#047857]">
                          Today’s Earnings
                        </p>
                        <p className="mt-0.5 text-[18px] font-extrabold tabular-nums text-[#059669]">
                          {todayStats.earningsLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleOnline}
                      className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[16px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 26px -6px rgba(15,23,42,0.32)',
                      }}
                    >
                      <Power className="h-5 w-5 text-[#22C55E]" aria-hidden="true" />
                      <span>Go Online to Receive Requests</span>
                    </button>
                  </div>
                </section>
              ) : incomingRequest && incomingCardMeta ? (
                /* Online — Hero Incoming Dispatch Card with Real 15s Countdown & Micro-Components */
                <section
                  key={incomingRequest.id}
                  aria-label="Incoming dispatch request"
                  className={`relative mx-auto w-full max-w-2xl overflow-hidden rounded-[28px] ${
                    cardTransition === 'exiting'
                      ? 'resq-driver-card-exit'
                      : cardTransition === 'entering'
                        ? 'resq-driver-card-enter'
                        : ''
                  }`}
                  style={{
                    background: 'rgba(255, 255, 255, 0.30)',
                    backdropFilter: 'blur(22px) saturate(165%)',
                    WebkitBackdropFilter: 'blur(22px) saturate(165%)',
                    border: '1px solid rgba(255, 255, 255, 0.55)',
                    boxShadow:
                      '0 22px 48px -14px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.78)',
                  }}
                >
                  {/* Subtle urgency ambient glow on top edge (emerald -> amber -> signal red) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 z-0 h-20 transition-opacity duration-300"
                    style={{
                      background: `radial-gradient(85% 100% at 50% 0%, ${countdownTheme.topEdgeGlow} 0%, transparent 100%)`,
                    }}
                  />

                  {/* Real 15-second continuous countdown bar (emerald -> amber -> signal red) */}
                  <div
                    role="progressbar"
                    aria-label="Dispatch response time remaining"
                    aria-valuemin={0}
                    aria-valuemax={REQUEST_COUNTDOWN_SECONDS}
                    aria-valuenow={secondsLeft}
                    className="relative z-10 h-1.5 w-full overflow-hidden bg-slate-200/60"
                  >
                    <div
                      className="resq-driver-countdown-bar h-full"
                      style={{
                        width: `${(Math.max(0, secondsLeft) / REQUEST_COUNTDOWN_SECONDS) * 100}%`,
                        backgroundColor: countdownTheme.barColor,
                        transition: 'background-color 1000ms linear, width 1000ms linear',
                      }}
                    />
                  </div>

                  <div className="relative z-10 p-4 sm:p-5">
                    {/* Header (1 crisp line): Tier badge + subtle urgency dot on left, interpolated countdown pill on right */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-bold ${
                            TIER_BADGE_META[incomingRequest.tier].badgeClass
                          }`}
                        >
                          {TIER_BADGE_META[incomingRequest.tier].short}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.07em] uppercase ${
                            URGENCY_DOT_CLASS[incomingCardMeta.priority].text
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-2 w-2 rounded-full ${
                              URGENCY_DOT_CLASS[incomingCardMeta.priority].dot
                            }`}
                          />
                          <span>{incomingCardMeta.priority}</span>
                        </span>
                      </div>

                      <div
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-extrabold tabular-nums"
                        style={{
                          backgroundColor: countdownTheme.pillBg,
                          border: `1px solid ${countdownTheme.pillBorder}`,
                          color: countdownTheme.pillText,
                          transition:
                            'background-color 1000ms linear, border-color 1000ms linear, color 1000ms linear',
                        }}
                      >
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{secondsLeft}s</span>
                      </div>
                    </div>

                    {/* Metrics Row: Clean 3-column DISTANCE · ETA · FARE tiles */}
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div
                        className="min-w-0 rounded-2xl px-2 py-2 sm:px-2.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_4px_12px_-6px_rgba(15,23,42,0.1)]"
                        style={{
                          background: 'rgba(255, 255, 255, 0.38)',
                          border: '1px solid rgba(255, 255, 255, 0.55)',
                        }}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#475569]">
                          Distance
                        </p>
                        <p className="mt-0.5 truncate text-[14.5px] sm:text-[16px] font-extrabold tabular-nums text-[#0F172A]">
                          {incomingRequest.distanceKm} km
                        </p>
                      </div>

                      <div
                        className="min-w-0 rounded-2xl px-2 py-2 sm:px-2.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_4px_12px_-6px_rgba(225,25,32,0.12)]"
                        style={{
                          background: 'rgba(255, 255, 255, 0.38)',
                          border: '1px solid rgba(255, 255, 255, 0.55)',
                        }}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#991B1B]">
                          ETA
                        </p>
                        <p className="mt-0.5 truncate text-[14.5px] sm:text-[16px] font-extrabold tabular-nums text-[#E11920]">
                          {incomingRequest.etaMinutes} min
                        </p>
                      </div>

                      <div
                        className="min-w-0 rounded-2xl px-2 py-2 sm:px-2.5 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_4px_12px_-6px_rgba(5,150,105,0.12)]"
                        style={{
                          background: 'rgba(255, 255, 255, 0.38)',
                          border: '1px solid rgba(255, 255, 255, 0.55)',
                        }}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#065F46]">
                          Fare
                        </p>
                        <p className="mt-0.5 truncate text-[14.5px] sm:text-[16px] font-extrabold tabular-nums text-[#059669]">
                          {incomingRequest.fareLabel}
                        </p>
                      </div>
                    </div>

                    {/* Route Block: Pickup address + Drop-off hospital with minimal dot connector */}
                    <div className="mt-3 flex items-stretch gap-3">
                      <div className="flex flex-col items-center py-1" aria-hidden="true">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#E11920] ring-4 ring-red-500/15" />
                        <span className="my-1 w-px flex-1 border-l-2 border-dashed border-[#94A3B8]/65" />
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white bg-[#059669] ring-4 ring-emerald-500/15" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#475569]">
                            Pickup Location
                          </p>
                          <h2 className="mt-0.5 break-words text-[16px] sm:text-[17.5px] font-bold leading-snug text-[#0F172A]">
                            {incomingRequest.pickupLabel}
                          </h2>
                        </div>

                        <div>
                          <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#475569]">
                            Drop-off Hospital
                          </p>
                          <p className="mt-0.5 break-words text-[13.5px] font-semibold text-[#1E293B]">
                            {incomingRequest.hospitalName}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Patient Row: Patient name + inline blood tag on left, circular emerald Call button on right */}
                    <div
                      className="mt-3 flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_4px_12px_-6px_rgba(15,23,42,0.08)]"
                      style={{
                        background: 'rgba(255, 255, 255, 0.38)',
                        border: '1px solid rgba(255, 255, 255, 0.55)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/75 bg-white/75 text-[#0F172A] shadow-xs">
                          <UserIcon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                          <p className="min-w-0 max-w-full truncate text-[14.5px] font-bold text-[#0F172A]">
                            {incomingRequest.patientName}
                          </p>
                          {incomingRequest.bloodGroup &&
                          incomingRequest.bloodGroup !== 'Unknown' && (
                            <span className="inline-flex shrink-0 items-center rounded-full border border-red-200/85 bg-red-50/90 px-2 py-0.5 text-[10.5px] font-bold text-[#B91C1C]">
                              {incomingRequest.bloodGroup}
                            </span>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const telHref = sanitizeTelHref(incomingRequest.patientPhone);
                        if (!telHref) return null;
                        return (
                          <a
                            href={telHref}
                            aria-label={`Call ${incomingRequest.patientName}`}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-150 hover:brightness-105 active:scale-[0.95]"
                            style={{
                              background:
                                'linear-gradient(180deg, #10B981 0%, #059669 55%, #047857 100%)',
                              boxShadow:
                                'inset 0 1px 0 rgba(255,255,255,0.34), 0 8px 18px -4px rgba(5,150,105,0.48)',
                            }}
                          >
                            <PhoneCall className="h-4 w-4" aria-hidden="true" />
                          </a>
                        );
                      })()}
                    </div>

                    {/* Tactile Primary Accept + Frosted Skip Pill Underneath */}
                    <div className="mt-3 flex flex-col gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(pendingAcceptDispatch)}
                        onClick={() => handleAcceptDispatch(incomingRequest)}
                        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-[15.5px] font-extrabold uppercase tracking-[0.06em] text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] focus-visible:ring-offset-2"
                        style={{
                          background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                          boxShadow:
                            'inset 0 1px 0 rgba(255,255,255,0.18), 0 12px 28px -8px rgba(225,25,32,0.38), 0 6px 16px -4px rgba(15,23,42,0.32)',
                        }}
                      >
                        <span>ACCEPT DISPATCH</span>
                        <ArrowRight className="h-5 w-5 text-[#E11920]" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(pendingAcceptDispatch)}
                        onClick={() => handleSkipDispatch(incomingRequest)}
                        className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-white/55 bg-white/38 px-5 text-[14px] font-semibold text-[#1E293B] backdrop-blur-sm transition-colors hover:bg-white/65 hover:text-[#0F172A] active:scale-[0.98] disabled:pointer-events-none cursor-pointer"
                      >
                        Skip
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
                /* Online — Waiting for Requests (Double-Stepped Frosted Glass Card) */
                <section
                  aria-label="Listening for dispatch requests"
                  className="mx-auto w-full max-w-2xl rounded-[30px] p-[4px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.26) 52%, rgba(255,255,255,0.62) 100%)',
                    border: '1px solid rgba(255,255,255,0.75)',
                    boxShadow:
                      '0 16px 38px -14px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <div className="rounded-[26px] bg-white/88 p-5 sm:p-8 text-center backdrop-blur-xl">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-200/80 bg-emerald-50/90 text-[#059669] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                      <HomeStyleSirenIcon className="h-7 w-7 shrink-0" />
                    </div>
                    <h2 className="mt-4 font-[family-name:var(--font-display)] text-[21px] font-bold text-[#0F172A]">
                      Listening for nearby dispatches
                    </h2>
                    <p className="mt-1.5 text-[14px] text-[#475569]">
                      Unit {unitCode} is online. New requests from patients or the dispatch grid will appear here right away.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const next = pickRandomizedStandby(lastPoolIndexRef.current);
                        lastPoolIndexRef.current = next.index;
                        setStandbyMeta(next.meta);
                        setStandbyRequest(next.dispatch);
                        setSecondsLeft(REQUEST_COUNTDOWN_SECONDS);
                      }}
                      className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/75 px-5 text-[14px] font-semibold text-[#0F172A] backdrop-blur-sm transition-colors hover:bg-white active:scale-[0.98] cursor-pointer"
                    >
                      <span>Refresh Nearby Queue</span>
                    </button>
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* Tab 2: Today's Trips + Earnings + Switch / Sign Out */
            <div className="mx-auto w-full max-w-3xl space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div
                  className="rounded-[24px] p-[3px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                    border: '1px solid rgba(255,255,255,0.72)',
                    boxShadow: '0 12px 28px -12px rgba(15,23,42,0.16)',
                  }}
                >
                  <div className="rounded-[21px] bg-white/90 p-4 sm:p-5 backdrop-blur-xl">
                    <p className="text-[11px] sm:text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                      Today’s Trips
                    </p>
                    <p className="mt-1 truncate font-[family-name:var(--font-display)] text-[24px] sm:text-[30px] font-extrabold tabular-nums text-[#0F172A]">
                      {todayStats.count}
                    </p>
                  </div>
                </div>

                <div
                  className="rounded-[24px] p-[3px]"
                  style={{
                    background:
                      'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(16,185,129,0.2) 100%)',
                    border: '1px solid rgba(255,255,255,0.72)',
                    boxShadow: '0 12px 28px -12px rgba(15,23,42,0.16)',
                  }}
                >
                  <div className="rounded-[21px] bg-white/90 p-4 sm:p-5 backdrop-blur-xl">
                    <p className="text-[11px] sm:text-[11.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                      Today’s Earnings
                    </p>
                    <p className="mt-1 truncate font-[family-name:var(--font-display)] text-[24px] sm:text-[30px] font-extrabold tabular-nums text-[#059669]">
                      {todayStats.earningsLabel}
                    </p>
                  </div>
                </div>
              </div>

              <section
                aria-label="Completed trips history"
                className="rounded-[26px] p-[3px]"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                  border: '1px solid rgba(255,255,255,0.72)',
                  boxShadow: '0 12px 28px -12px rgba(15,23,42,0.14)',
                }}
              >
                <div className="rounded-[23px] bg-white/90 p-5 backdrop-blur-xl">
                  <h2 className="text-[15px] font-bold text-[#0F172A]">
                    Recent completed trips
                  </h2>
                  {completedTrips.length === 0 ? (
                    <p className="mt-3 text-[13.5px] text-[#64748B]">
                      No trips completed yet today. Go online on the Requests tab to accept a dispatch.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-200/70">
                      {completedTrips.slice(0, 8).map((trip) => (
                        <li
                          key={trip.id}
                          className="flex items-center justify-between gap-3 py-3.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[14.5px] font-semibold text-[#0F172A]">
                              {trip.pickupLabel}
                            </p>
                            <p className="truncate text-[12.5px] text-[#64748B]">
                              {trip.hospitalName} · {TIER_BADGE_META[trip.tier].short} ·{' '}
                              {formatClockTime(trip.completedAtMs)}
                            </p>
                          </div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-[#059669]">
                            {trip.fareLabel}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* Easy Testing Role Switch & Sign Out */}
              <section
                aria-label="Account and portal mode"
                className="rounded-[26px] p-[3px]"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(148,163,184,0.24) 100%)',
                  border: '1px solid rgba(255,255,255,0.72)',
                  boxShadow: '0 12px 28px -12px rgba(15,23,42,0.14)',
                }}
              >
                <div className="space-y-3 rounded-[23px] bg-white/90 p-5 backdrop-blur-xl">
                  <div>
                    <p className="text-[14.5px] font-bold text-[#0F172A]">{driverName}</p>
                    <p className="text-[12.5px] text-[#64748B]">
                      {user.email} · Unit {unitCode}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={onSwitchToUserMode}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 text-[14.5px] font-bold text-white transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer"
                      style={{
                        background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255,255,255,0.18), 0 8px 18px -5px rgba(15,23,42,0.28)',
                      }}
                    >
                      <ShieldCheck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>Switch to User mode</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200/90 bg-white/75 px-4 text-[14.5px] font-bold text-[#0F172A] backdrop-blur-sm transition-colors hover:bg-white active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                    >
                      <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                      <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Translucent Frosted Glassmorphism 2-Tab Bottom Dock */}
        <div
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.26)',
            backdropFilter: 'blur(22px) saturate(165%)',
            WebkitBackdropFilter: 'blur(22px) saturate(165%)',
            borderTop: '1px solid rgba(255, 255, 255, 0.55)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 -14px 36px -12px rgba(15, 23, 42, 0.18)',
          }}
          className="sticky bottom-0 z-30 mt-auto shrink-0 rounded-t-[26px] px-3 sm:px-6 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
        >
          <nav
            aria-label="Driver navigation"
            style={{
              background: 'rgba(255, 255, 255, 0.32)',
              backdropFilter: 'blur(22px) saturate(165%)',
              WebkitBackdropFilter: 'blur(22px) saturate(165%)',
              border: '1px solid rgba(255, 255, 255, 0.55)',
              boxShadow:
                'inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 6px 18px -6px rgba(15, 23, 42, 0.14)',
            }}
            className="mx-auto grid max-w-md grid-cols-2 gap-2 rounded-[20px] p-1.5"
          >
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              aria-current={activeTab === 'requests' ? 'page' : undefined}
              style={
                activeTab === 'requests'
                  ? {
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.2), 0 8px 18px -5px rgba(15,23,42,0.34)',
                    }
                  : undefined
              }
              className={`relative flex min-h-[48px] items-center justify-center gap-2 rounded-[15px] px-4 text-[14.5px] font-bold transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'requests'
                  ? 'text-white'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <HomeStyleSirenIcon className="h-4 w-4 shrink-0" />
              <span>Requests</span>
              {(incomingRequest || activeTrip) && activeTab !== 'requests' && (
                <span
                  aria-label="Active request available"
                  className="h-2.5 w-2.5 rounded-full bg-[#E11920] shadow-[0_0_6px_rgba(225,25,32,0.55)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('trips')}
              aria-current={activeTab === 'trips' ? 'page' : undefined}
              style={
                activeTab === 'trips'
                  ? {
                      background: 'linear-gradient(180deg, #0B0F17 0%, #161F30 100%)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.2), 0 8px 18px -5px rgba(15,23,42,0.34)',
                    }
                  : undefined
              }
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[15px] px-4 text-[14.5px] font-bold transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A] ${
                activeTab === 'trips'
                  ? 'text-white'
                  : 'text-[#334155] hover:bg-white/60'
              }`}
            >
              <HomeStyleClockIcon className="h-4 w-4 shrink-0" />
              <span>Trips</span>
            </button>
          </nav>
        </div>
      </main>

      {pendingAcceptDispatch && (
        <AcceptDispatchTransition
          onMidpointSwap={handleAcceptMidpointSwap}
          onComplete={handleAcceptTransitionComplete}
        />
      )}

      {milestoneCelebrationCount !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Driver milestone celebration"
          className="fixed inset-0 z-50 overflow-y-auto font-[family-name:var(--font-display)]"
        >
          <ResqMilestoneCelebration
            milestoneCount={milestoneCelebrationCount}
            onTimePercent={100}
            avgEta="3:40"
            onContinue={() => setMilestoneCelebrationCount(null)}
          />
        </div>
      )}
    </div>
  );
};
