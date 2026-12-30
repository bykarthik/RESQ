import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  installAutoUnlock,
  playButtonClick,
  playButtonDown,
  playButtonUp,
  playCelebrationFanfare,
  playRibbonSwipe,
  playShareChime,
  playSparkleShimmer,
  playSpeedWhoosh,
  playStatPop,
  setAudioMuted,
  startEmberAmbientBed,
  stopAllCelebrationSounds,
  stopEmberAmbientBed,
  unlockAudioContext,
} from '../utils/soundEffects';

export interface ResqMilestoneCelebrationProps {
  /** Ride milestone reached (e.g., 5, 10, 15). Defaults to 5. */
  milestoneCount?: number;
  /** On-time percentage metric (0–100). Defaults to 100. */
  onTimePercent?: number;
  /** Average ETA string formatted as "M:SS". Defaults to "3:40". */
  avgEta?: string;
  /** Subtitle beneath the headline. Defaults to "You're on fire, responder." */
  subtitle?: string;
  /** Called when driver taps "BACK TO DISPATCH". */
  onContinue?: () => void;
  /** Called when driver taps the Share button. */
  onShare?: () => void;
  /** Initial sound mute state. Defaults to false. */
  defaultMuted?: boolean;
  /** Show floating Replay/Mute/Sound audition dev controls. Defaults to false. */
  showDevControls?: boolean;
  /** Optional className override for wrapper element. */
  className?: string;
}

const TIMELINE = {
  fanfareStart: 0.15,
  ribbonOut: 1.18,
  sparklesStart: 1.24,
  subtitleIn: 1.32,
  bottomBarIn: 1.82,
  card1Pop: 2.2,
  card2Pop: 2.7,
  card3Pop: 3.2,
  idleBedStart: 3.8,
} as const;

interface SparkleSpec {
  id: string;
  x: number;
  y: number;
  size: number;
  color: string;
  delay: number;
  loopDur: number;
  loopDelay: number;
  hollow?: boolean;
}

const HERO_SPARKLES: SparkleSpec[] = [
  { id: 'sp-1', x: 16, y: 18, size: 18, color: '#FF9500', delay: 0.0, loopDur: 2.2, loopDelay: 0.2 },
  { id: 'sp-2', x: 85, y: 12, size: 22, color: '#FFD60A', delay: 0.08, loopDur: 1.9, loopDelay: 0.6 },
  { id: 'sp-3', x: 92, y: 42, size: 14, color: '#FF3B30', delay: 0.14, loopDur: 2.5, loopDelay: 0.1 },
  { id: 'sp-4', x: 8, y: 54, size: 15, color: '#FF3B30', delay: 0.18, loopDur: 2.1, loopDelay: 0.8 },
  { id: 'sp-5', x: 14, y: 84, size: 20, color: '#FFD60A', delay: 0.22, loopDur: 2.4, loopDelay: 0.3 },
  { id: 'sp-6', x: 82, y: 82, size: 16, color: '#FF9500', delay: 0.26, loopDur: 2.0, loopDelay: 0.9 },
  { id: 'sp-7', x: 35, y: 8, size: 12, color: '#FF5E1A', delay: 0.12, loopDur: 2.3, loopDelay: 0.45, hollow: true },
  { id: 'sp-8', x: 70, y: 88, size: 11, color: '#FFC800', delay: 0.3, loopDur: 1.85, loopDelay: 0.15 },
];

interface EmberSpec {
  id: string;
  cx: number;
  cy: number;
  r: number;
  color: string;
  dx: number;
  dy: number;
  dur: string;
  delay: string;
}

const EMBERS: EmberSpec[] = [
  { id: 'e1', cx: 118, cy: 110, r: 4.5, color: '#FFD60A', dx: -68, dy: -46, dur: '1.15s', delay: '0s' },
  { id: 'e2', cx: 98, cy: 142, r: 5.5, color: '#FF9500', dx: -76, dy: -22, dur: '1.35s', delay: '0.28s' },
  { id: 'e3', cx: 112, cy: 174, r: 4, color: '#FF3B30', dx: -64, dy: 12, dur: '1.22s', delay: '0.52s' },
  { id: 'e4', cx: 138, cy: 84, r: 3.8, color: '#FFF4B8', dx: -52, dy: -42, dur: '1.08s', delay: '0.7s' },
  { id: 'e5', cx: 88, cy: 124, r: 3.2, color: '#FF5E1A', dx: -62, dy: -32, dur: '1.42s', delay: '0.94s' },
  { id: 'e6', cx: 126, cy: 196, r: 3.6, color: '#FFD60A', dx: -70, dy: -8, dur: '1.18s', delay: '0.16s' },
  { id: 'e7', cx: 158, cy: 68, r: 3.4, color: '#FF9500', dx: -44, dy: -34, dur: '1.28s', delay: '0.42s' },
  { id: 'e8', cx: 74, cy: 158, r: 2.8, color: '#FFF4B8', dx: -54, dy: -24, dur: '0.98s', delay: '0.82s' },
  { id: 'e9', cx: 106, cy: 192, r: 4.2, color: '#FF5E1A', dx: -66, dy: 16, dur: '1.32s', delay: '0.62s' },
];

interface BurstDotSpec {
  id: string;
  angleDeg: number;
  distance: number;
  size: number;
  color: string;
  isStar?: boolean;
}

const CARD1_BURST: BurstDotSpec[] = [
  { id: 'b1', angleDeg: -145, distance: 66, size: 7, color: '#E52521' },
  { id: 'b2', angleDeg: -108, distance: 58, size: 9, color: '#EA580C', isStar: true },
  { id: 'b3', angleDeg: -72, distance: 62, size: 6, color: '#FF9500' },
  { id: 'b4', angleDeg: -34, distance: 68, size: 8, color: '#E52521', isStar: true },
  { id: 'b5', angleDeg: 14, distance: 64, size: 6, color: '#EA580C' },
  { id: 'b6', angleDeg: 52, distance: 58, size: 8, color: '#DC2626' },
  { id: 'b7', angleDeg: 108, distance: 60, size: 6, color: '#E52521' },
  { id: 'b8', angleDeg: 152, distance: 64, size: 8, color: '#EA580C', isStar: true },
  { id: 'b9', angleDeg: 185, distance: 58, size: 5.5, color: '#FF9500' },
  { id: 'b10', angleDeg: -16, distance: 72, size: 5, color: '#F97316' },
];

/**
 * Sharp 4-point cartoon sparkle SVG.
 */
function FourPointSparkle({
  size,
  color,
  hollow = false,
}: {
  size: number;
  color: string;
  hollow?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="block"
    >
      <path
        d="M12 1.5C12.5 7.4 16.6 11.5 22.5 12C16.6 12.5 12.5 16.6 12 22.5C11.5 16.6 7.4 12.5 1.5 12C7.4 11.5 11.5 7.4 12 1.5Z"
        fill={hollow ? '#FFFFFF' : color}
        stroke={hollow ? color : 'none'}
        strokeWidth={hollow ? 2.4 : 0}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Custom thick-outlined cartoon "Ambulance on Fire" hero SVG.
 * Faithfully inspired by chunky vector clipart with 3-layered animated flames,
 * flying embers, flashing red/blue roof beacons, and glossy sky-blue windows.
 */
function FlamingAmbulanceHero({
  reducedMotion,
  entranceSettled,
}: {
  reducedMotion: boolean;
  entranceSettled: boolean;
}) {
  const animateEffects = !reducedMotion && entranceSettled;
  const uid = useId().replace(/:/g, '');
  const bodyClipId = `resq-body-clip-${uid}`;
  const windshieldClipId = `resq-windshield-clip-${uid}`;
  const sideWinClipId = `resq-sidewin-clip-${uid}`;
  const flameOuterGradId = `resq-flame-outer-${uid}`;
  const flameMidGradId = `resq-flame-mid-${uid}`;
  const flameCoreGradId = `resq-flame-core-${uid}`;
  const beaconRedGradId = `resq-beacon-red-${uid}`;
  const beaconBlueGradId = `resq-beacon-blue-${uid}`;

  return (
    <svg
      viewBox="0 0 460 272"
      className="w-full h-auto max-w-[356px] overflow-visible select-none"
      role="img"
      aria-label="Cartoon ambulance blazing forward with bright animated flames"
    >
      <defs>
        {/* Fiery 3-layer flame gradients */}
        <linearGradient id={flameOuterGradId} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#FF3B30" />
          <stop offset="55%" stopColor="#FF4F1F" />
          <stop offset="100%" stopColor="#FF5E1A" />
        </linearGradient>

        <linearGradient id={flameMidGradId} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#FF7A00" />
          <stop offset="65%" stopColor="#FF9500" />
          <stop offset="100%" stopColor="#FFB800" />
        </linearGradient>

        <linearGradient id={flameCoreGradId} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#FFD60A" />
          <stop offset="65%" stopColor="#FFE96B" />
          <stop offset="100%" stopColor="#FFF4B8" />
        </linearGradient>

        {/* Soft beacon halos */}
        <radialGradient id={beaconRedGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF3B30" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#FF3B30" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FF3B30" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={beaconBlueGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1CB0F6" stopOpacity="0.72" />
          <stop offset="52%" stopColor="#1CB0F6" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#1CB0F6" stopOpacity="0" />
        </radialGradient>

        {/* Clip paths for crisp side stripe & glossy window streaks */}
        <clipPath id={bodyClipId}>
          <path d="M 192 71 L 340 70 C 356 70 366 77 375 91 L 395 128 C 409 132 420 143 421 159 L 421 177 C 421 183 416 188 410 189 L 306 201 L 160 197 C 153 196 149 189 150 181 L 159 102 C 162 81 173 71 192 71 Z" />
        </clipPath>

        <clipPath id={sideWinClipId}>
          <path d="M 263 97 C 263 91 267 88 273 88 L 288 89 C 294 89 298 93 299 99 L 304 128 C 304 134 300 138 294 138 L 269 137 C 264 137 262 133 262 128 Z" />
        </clipPath>

        <clipPath id={windshieldClipId}>
          <path d="M 311 91 C 309 86 313 83 318 83 L 365 83 C 371 83 375 86 379 92 L 398 124 C 400 128 397 133 391 133 L 327 135 C 321 135 318 131 317 126 Z" />
        </clipPath>
      </defs>

      {/* Soft elliptical ground shadow beneath the wheels */}
      <ellipse cx="282" cy="226" rx="134" ry="18" fill="#E8ECF0" />

      {/* Warm floor bounce light cast by the roaring rear fire */}
      <ellipse cx="118" cy="224" rx="74" ry="12" fill="#FF9500" opacity="0.16" />

      {/* ================================================================
       * BACK 3-LAYERED CARTOON FLAMES (Trailing roaring S-curved jet!)
       * ================================================================ */}
      <g>
        {/* Layer 1: Outer red-orange fiery aura */}
        <g className={animateEffects ? 'resq-flame-outer' : undefined}>
          <path
            d="M 180 79
               C 158 64, 134 62, 114 48
               C 118 65, 110 75, 84 72
               C 96 89, 86 100, 44 98
               C 66 114, 64 126, 20 135
               C 50 146, 56 157, 30 168
               C 64 173, 72 184, 54 198
               C 84 196, 100 202, 84 211
               C 118 214, 150 208, 178 197
               Z"
            fill={`url(#${flameOuterGradId})`}
          />
          {/* Organic sweeping roof flame plume */}
          <path
            className={animateEffects ? 'resq-flame-roof' : undefined}
            d="M 226 73
               C 202 58, 176 57, 152 44
               C 146 41, 140 36, 132 29
               C 134 45, 128 53, 109 53
               C 122 65, 136 72, 156 76
               C 178 81, 202 80, 224 76 Z"
            fill={`url(#${flameOuterGradId})`}
          />
        </g>

        {/* Layer 2: Mid bright orange tongues */}
        <g className={animateEffects ? 'resq-flame-mid' : undefined}>
          <path
            d="M 176 92
               C 154 80, 132 80, 112 68
               C 118 85, 108 96, 74 101
               C 93 114, 92 126, 52 137
               C 78 146, 80 157, 58 169
               C 88 172, 96 184, 80 194
               C 112 197, 146 194, 176 186
               Z"
            fill={`url(#${flameMidGradId})`}
          />
          <path
            d="M 212 74
               C 192 62, 170 61, 149 48
               C 151 60, 146 66, 131 67
               C 148 76, 172 80, 206 77 Z"
            fill="#FF9500"
          />
        </g>

        {/* Layer 3: Inner incandescent yellow-white core */}
        <g className={animateEffects ? 'resq-flame-core' : undefined}>
          <path
            d="M 174 106
               C 154 98, 136 100, 118 92
               C 125 109, 116 121, 90 129
               C 109 138, 109 148, 88 158
               C 114 162, 118 172, 106 182
               C 132 185, 154 184, 174 176
               Z"
            fill={`url(#${flameCoreGradId})`}
          />
        </g>
      </g>

      {/* ================================================================
       * ANIMATED BEACON GLOW HALOS (Behind Roof Bars)
       * ================================================================ */}
      <circle
        cx="319"
        cy="51"
        r="34"
        fill={`url(#${beaconRedGradId})`}
        className={animateEffects ? 'resq-beacon-glow-red' : undefined}
      />
      <circle
        cx="196"
        cy="66"
        r="24"
        fill={`url(#${beaconBlueGradId})`}
        className={animateEffects ? 'resq-beacon-glow-blue' : undefined}
      />

      {/* ================================================================
       * AMBULANCE VEHICLE BODY (Thick charcoal outline #1B1F24)
       * ================================================================ */}
      <g>
        {/* Far-side wheels peeking beneath undercarriage */}
        <ellipse cx="228" cy="208" rx="16" ry="13" fill="#181C21" />
        <ellipse cx="388" cy="212" rx="22" ry="15" fill="#181C21" />

        {/* Rear Roof Beacon (smaller dome on back-left edge) */}
        <path
          d="M 183 73 L 185 60 C 186 55 190 53 196 53 C 202 53 206 55 207 60 L 209 72 Z"
          fill="#E52521"
          stroke="#1B1F24"
          strokeWidth="5.5"
          strokeLinejoin="round"
        />
        <path d="M 189 59 C 191 56 196 56 199 57" stroke="#FF8A80" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />

        {/* Front Roof Beacon (larger prominent red lightbar dome) */}
        <path
          d="M 297 71 L 299 50 C 300 43 307 40 318 40 C 329 40 335 43 336 50 L 338 71 Z"
          fill="#E52521"
          stroke="#1B1F24"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d="M 299 61 L 337 61"
          stroke="#1B1F24"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M 307 47 C 312 44.5 322 44.5 328 47"
          stroke="#FF8A80"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* Far-right side mirror peeking past right windshield pillar */}
        <path
          d="M 392 103 L 401 103 C 405 103 407 106 407 110 L 406 123 C 406 127 403 129 399 129 L 392 128 Z"
          fill="#2B3036"
          stroke="#1B1F24"
          strokeWidth="5"
          strokeLinejoin="round"
        />

        {/* Small rear bumper stub at bottom-left */}
        <path
          d="M 152 178 L 147 179 C 143 180 142 184 142 189 L 143 196 C 144 200 148 202 153 202 L 160 201 Z"
          fill="#4A5158"
          stroke="#1B1F24"
          strokeWidth="5.5"
          strokeLinejoin="round"
        />

        {/* Main white rounded boxy ambulance shell */}
        <path
          d="M 192 71 L 340 70 C 356 70 366 77 375 91 L 395 128 C 409 132 420 143 421 159 L 421 177 C 421 183 416 188 410 189 L 306 201 L 160 197 C 153 196 149 189 150 181 L 159 102 C 162 81 173 71 192 71 Z"
          fill="#FFFFFF"
        />

        {/* Clipped interior styling: subtle shading + bold crimson side stripe + lower trim */}
        <g clipPath={`url(#${bodyClipId})`}>
          {/* Soft cool underside shading */}
          <path d="M 148 184 L 424 176 L 424 206 L 148 206 Z" fill="#E8EDF2" />
          {/* Gentle roof top highlight edge */}
          <path d="M 164 78 L 352 77 L 352 84 L 164 85 Z" fill="#F6F8FA" opacity="0.7" />
          {/* Bold crimson side stripe (#E52521) */}
          <path d="M 148 148 L 327 161 L 327 177 L 148 164 Z" fill="#E52521" />
        </g>

        {/* Crisp cargo box door seam */}
        <path
          d="M 255 86 L 255 198"
          stroke="#B5BDC6"
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Thick outer charcoal outline around entire body shell */}
        <path
          d="M 192 71 L 340 70 C 356 70 366 77 375 91 L 395 128 C 409 132 420 143 421 159 L 421 177 C 421 183 416 188 410 189 L 306 201 L 160 197 C 153 196 149 189 150 181 L 159 102 C 162 81 173 71 192 71 Z"
          fill="none"
          stroke="#1B1F24"
          strokeWidth="6"
          strokeLinejoin="round"
        />

        {/* Bold Red Medical Cross (+) on side cargo panel */}
        <g fill="#E52521">
          <rect x="200" y="99" width="14" height="44" rx="1.5" />
          <rect x="185" y="114" width="44" height="14" rx="1.5" />
        </g>

        {/* Smaller Red Medical Cross (+) on the sloped front hood */}
        <g transform="translate(370 146) skewX(24) scale(0.9 0.45)" fill="#E52521">
          <rect x="-5.5" y="-17" width="11" height="34" rx="1.2" />
          <rect x="-17" y="-5.5" width="34" height="11" rx="1.2" />
        </g>

        {/* Side Cab Window (sky-blue tinted + white diagonal glass reflections) */}
        <g>
          <path
            d="M 263 97 C 263 91 267 88 273 88 L 288 89 C 294 89 298 93 299 99 L 304 128 C 304 134 300 138 294 138 L 269 137 C 264 137 262 133 262 128 Z"
            fill="#89CFF0"
          />
          <g clipPath={`url(#${sideWinClipId})`}>
            <path d="M 258 131 L 308 131 L 308 142 L 258 142 Z" fill="#68B7DF" opacity="0.65" />
            <path d="M 261 114 L 285 83 L 293 83 L 267 121 Z" fill="#FFFFFF" opacity="0.6" />
            <path d="M 271 128 L 298 92 L 302 92 L 275 130 Z" fill="#FFFFFF" opacity="0.45" />
          </g>
          <path
            d="M 263 97 C 263 91 267 88 273 88 L 288 89 C 294 89 298 93 299 99 L 304 128 C 304 134 300 138 294 138 L 269 137 C 264 137 262 133 262 128 Z"
            fill="none"
            stroke="#1B1F24"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />
        </g>

        {/* Front Windshield (sky-blue + steering wheel silhouette + diagonal reflection streaks) */}
        <g>
          <path
            d="M 311 91 C 309 86 313 83 318 83 L 365 83 C 371 83 375 86 379 92 L 398 124 C 400 128 397 133 391 133 L 327 135 C 321 135 318 131 317 126 Z"
            fill="#89CFF0"
          />
          <g clipPath={`url(#${windshieldClipId})`}>
            {/* Subtle interior dashboard & steering wheel rim */}
            <path d="M 314 128 Q 354 118 400 126 L 400 140 L 314 140 Z" fill="#5CA8CE" opacity="0.68" />
            <ellipse cx="348" cy="129" rx="13" ry="7" fill="none" stroke="#3F7E9E" strokeWidth="3.5" opacity="0.65" />
            {/* Crisp diagonal white glass sheen streaks */}
            <path d="M 315 129 L 348 77 L 360 77 L 324 134 Z" fill="#FFFFFF" opacity="0.65" />
            <path d="M 340 134 L 372 79 L 380 79 L 347 136 Z" fill="#FFFFFF" opacity="0.48" />
          </g>
          <path
            d="M 311 91 C 309 86 313 83 318 83 L 365 83 C 371 83 375 86 379 92 L 398 124 C 400 128 397 133 391 133 L 327 135 C 321 135 318 131 317 126 Z"
            fill="none"
            stroke="#1B1F24"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />
        </g>

        {/* Left Side Mirror overlapping cab window edge */}
        <path
          d="M 294 116 L 304 116 C 308 116 311 119 311 124 L 310 138 C 310 142 307 144 303 144 L 295 144 C 291 144 289 141 289 137 L 289 122 C 289 118 291 116 294 116 Z"
          fill="#3A4149"
          stroke="#1B1F24"
          strokeWidth="5"
          strokeLinejoin="round"
        />

        {/* Cab door handle */}
        <rect x="260" y="160" width="15" height="6.5" rx="3.2" fill="#1B1F24" />

        {/* Front Grille (dark rounded housing with metallic slats) */}
        <rect
          x="355"
          y="156"
          width="39"
          height="21"
          rx="4.5"
          fill="#1F242A"
          stroke="#1B1F24"
          strokeWidth="4.5"
        />
        <line x1="360" y1="163" x2="389" y2="163" stroke="#8C96A1" strokeWidth="3" strokeLinecap="round" />
        <line x1="360" y1="170" x2="389" y2="170" stroke="#68727D" strokeWidth="2.8" strokeLinecap="round" />

        {/* Front Headlights */}
        <rect
          x="328"
          y="158"
          width="21"
          height="19"
          rx="5"
          fill="#F4FBFF"
          stroke="#1B1F24"
          strokeWidth="4.8"
        />
        <rect x="331.5" y="161.5" width="14" height="12" rx="3" fill="#D4EEFC" opacity="0.55" />

        <rect
          x="399"
          y="154"
          width="17"
          height="18"
          rx="4.5"
          fill="#F4FBFF"
          stroke="#1B1F24"
          strokeWidth="4.8"
        />
        <rect x="402" y="157" width="11" height="12" rx="2.5" fill="#D4EEFC" opacity="0.55" />

        {/* Heavy Dark Slate Front Bumper + License Plate */}
        <path
          d="M 307 185 L 420 175 C 424 175 426 178 426 183 L 424 196 C 423 201 418 204 412 205 L 312 211 C 306 211 303 207 303 201 L 304 191 C 304 187 305 185 307 185 Z"
          fill="#5E666E"
          stroke="#1B1F24"
          strokeWidth="5.8"
          strokeLinejoin="round"
        />
        <rect
          x="367"
          y="186"
          width="27"
          height="11"
          rx="2.5"
          fill="#FFFFFF"
          stroke="#3E444A"
          strokeWidth="1.5"
        />

        {/* Rear-Right Wheel */}
        <g>
          <ellipse
            cx="193"
            cy="198"
            rx="22"
            ry="27"
            fill="#23272C"
            stroke="#1B1F24"
            strokeWidth="6"
          />
          <path
            d="M 183 181 C 190 176 200 178 205 186"
            fill="none"
            stroke="#3C434B"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <ellipse
            cx="190"
            cy="199"
            rx="10.5"
            ry="13.5"
            fill="#9BA2AA"
            stroke="#1B1F24"
            strokeWidth="3.8"
          />
          <ellipse cx="188.5" cy="197" rx="4.5" ry="6" fill="#BFC5CC" opacity="0.7" />
        </g>

        {/* Front-Right Wheel (slightly larger for 3/4 perspective) */}
        <g>
          <ellipse
            cx="293"
            cy="204"
            rx="24"
            ry="28.5"
            fill="#23272C"
            stroke="#1B1F24"
            strokeWidth="6"
          />
          <path
            d="M 282 186 C 290 181 301 183 306 191"
            fill="none"
            stroke="#3C434B"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <ellipse
            cx="290"
            cy="205"
            rx="11.5"
            ry="14.5"
            fill="#9BA2AA"
            stroke="#1B1F24"
            strokeWidth="3.8"
          />
          <ellipse cx="288.5" cy="203" rx="5" ry="6.5" fill="#BFC5CC" opacity="0.7" />
        </g>
      </g>

      {/* ================================================================
       * FOREGROUND WRAP-AROUND FLAME LICKS (Tapered organic curves, clear of +)
       * ================================================================ */}
      <g className={animateEffects ? 'resq-flame-mid' : undefined}>
        <path
          d="M 164 114
             C 151 112, 138 117, 121 114
             C 133 123, 131 131, 114 136
             C 133 141, 148 142, 162 136 Z"
          fill="#FF9500"
          opacity="0.94"
        />
        <path
          d="M 162 121
             C 152 120, 143 123, 133 124
             C 141 129, 140 133, 131 136
             C 144 138, 154 137, 162 132 Z"
          fill="#FFD60A"
        />
        <path
          d="M 168 178
             C 154 176, 138 182, 118 180
             C 129 188, 128 196, 113 202
             C 132 204, 150 202, 169 194 Z"
          fill="#FF5E1A"
          opacity="0.95"
        />
        <path
          d="M 166 183
             C 155 182, 144 186, 131 187
             C 139 191, 139 195, 130 198
             C 144 199, 155 198, 166 193 Z"
          fill="#FFD60A"
        />
      </g>

      {/* ================================================================
       * FLYING GLOWING EMBERS & SPARKS (deferred until entrance settles)
       * ================================================================ */}
      {entranceSettled || reducedMotion ? (
        <g>
          {EMBERS.map((ember) => (
            <circle
              key={ember.id}
              cx={ember.cx}
              cy={ember.cy}
              r={ember.r}
              fill={ember.color}
              className={animateEffects ? 'resq-ember' : undefined}
              style={
                {
                  '--ember-dx': `${ember.dx}px`,
                  '--ember-dy': `${ember.dy}px`,
                  '--ember-dur': ember.dur,
                  '--ember-delay': ember.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </g>
      ) : null}
    </svg>
  );
}

/**
 * Compact stat card icons matching Duolingo's crisp chunky vector style.
 */
function FlameBoltIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.2 2.2C13.6 5.6 11.4 7.5 10.6 9.3C9.6 8.3 9.2 7.1 9.2 6C6.4 8.2 5 11.2 5 14C5 18.1 8.1 21.5 12 21.5C15.9 21.5 19 18.1 19 14C19 9.5 16.5 4.8 13.2 2.2Z"
        fill="#FF9500"
      />
      <path
        d="M12.1 10.8C12.8 12.2 14.3 13.3 14.3 15.2C14.3 17.2 13.2 18.6 11.9 18.6C10.4 18.6 9.4 17.3 9.4 15.7C9.4 13.8 10.9 12.5 12.1 10.8Z"
        fill="#FFE566"
      />
    </svg>
  );
}

function OnTimeCheckIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#1B1F24" />
      <path
        d="M7.6 12.3L10.6 15.3L16.5 9.2"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StopwatchIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9.5" y="2.2" width="5" height="2.4" rx="1.2" fill="#EA580C" />
      <circle cx="12" cy="13.2" r="8.2" fill="#EA580C" />
      <circle cx="12" cy="13.2" r="5.6" fill="#FFF7ED" />
      <path
        d="M12 9.6V13.2L14.5 14.7"
        stroke="#C2410C"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 15.5V4.5M12 4.5L7.5 9M12 4.5L16.5 9"
        stroke="#1B1F24"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 13.5V18C5 19.1 5.9 20 7 20H17C18.1 20 19 19.1 19 18V13.5"
        stroke="#1B1F24"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 12A7.5 7.5 0 1 1 6.7 17.3"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M4 7.5V12.2H8.7"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function VolumeOnIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 5.5L6.2 9.2H3V14.8H6.2L11 18.5V5.5Z"
        fill="currentColor"
      />
      <path
        d="M15.2 9C16.2 10 16.8 10.9 16.8 12C16.8 13.1 16.2 14 15.2 15"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M18 6.4C19.8 8 20.8 9.9 20.8 12C20.8 14.1 19.8 16 18 17.6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VolumeOffIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 5.5L6.2 9.2H3V14.8H6.2L11 18.5V5.5Z"
        fill="currentColor"
      />
      <path
        d="M15.5 9.2L20.5 14.8M20.5 9.2L15.5 14.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function parseEtaToSeconds(eta: string): number | null {
  const match = eta.trim().match(/^(\d+):([0-5]\d)$/);
  if (!match) return null;
  const minutes = Number.parseInt(match[1], 10);
  const seconds = Number.parseInt(match[2], 10);
  return minutes * 60 + seconds;
}

function formatSecondsToEta(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Smooth requestAnimationFrame counter hook synced to the card's pop-in delay.
 */
function useAnimatedValue(
  start: number,
  end: number,
  delayMs: number,
  durationMs: number,
  cycleKey: number,
  reducedMotion: boolean,
): number {
  const [value, setValue] = useState<number>(reducedMotion ? end : start);

  useEffect(() => {
    if (reducedMotion) {
      setValue(end);
      return;
    }

    setValue(start);
    let rafId = 0;

    const timerId = window.setTimeout(() => {
      const startTime = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - startTime) / durationMs);
        // Smooth ease-out cubic for snappy tactile lock-in
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(start + (end - start) * eased);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        } else {
          setValue(end);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [start, end, delayMs, durationMs, cycleKey, reducedMotion]);

  return value;
}

/**
 * Standalone, ultra-polished Duolingo-style Driver Milestone Celebration screen.
 * Triggers after every 5-ride milestone (5, 10, 15, ...).
 */
export function ResqMilestoneCelebration({
  milestoneCount = 5,
  onTimePercent = 100,
  avgEta = '3:40',
  subtitle = "You're on fire, responder.",
  onContinue,
  onShare,
  defaultMuted = false,
  showDevControls = false,
  className = '',
}: ResqMilestoneCelebrationProps) {
  const prefersReducedMotion = useReducedMotion() ?? false;
  const [cycleKey, setCycleKey] = useState<number>(0);
  const [entranceSettled, setEntranceSettled] = useState<boolean>(prefersReducedMotion);
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const [exitCleared, setExitCleared] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(defaultMuted);
  const [shareToast, setShareToast] = useState<boolean>(false);

  const isMutedRef = useRef<boolean>(defaultMuted);
  const shareToastTimerRef = useRef<number | null>(null);
  const exitClearTimerRef = useRef<number | null>(null);
  const exitDoneTimerRef = useRef<number | null>(null);
  const exitCompletedRef = useRef<boolean>(false);
  const ctaPointerActiveRef = useRef<boolean>(false);

  // Defer heavy SVG flame/beacon loops, ember particles, and idle bounce until 0.65s entrance settles
  useEffect(() => {
    if (prefersReducedMotion) {
      setEntranceSettled(true);
      return;
    }
    setEntranceSettled(false);
    const settleTimer = window.setTimeout(() => {
      setEntranceSettled(true);
    }, 650);
    return () => {
      window.clearTimeout(settleTimer);
    };
  }, [cycleKey, prefersReducedMotion]);

  // Sync module master mute state on mount/changes & auto-unlock on first user gesture
  useEffect(() => {
    isMutedRef.current = isMuted;
    setAudioMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    return installAutoUnlock();
  }, []);

  const safeMilestone = Math.max(1, Math.round(milestoneCount));
  const safeOnTime = Math.max(0, Math.min(100, Math.round(onTimePercent)));
  const startRideCount = Math.max(0, safeMilestone - 1);
  const startOnTime = Math.max(0, safeOnTime - 16);
  const targetEtaSeconds = useMemo(() => parseEtaToSeconds(avgEta), [avgEta]);
  const startEtaSeconds = targetEtaSeconds !== null ? targetEtaSeconds + 22 : null;

  // Animated counters synced to Phase 4 card pop-ins
  const displayedRides = useAnimatedValue(
    startRideCount,
    safeMilestone,
    TIMELINE.card1Pop * 1000 + 210,
    360,
    cycleKey,
    prefersReducedMotion,
  );
  const displayedOnTime = useAnimatedValue(
    startOnTime,
    safeOnTime,
    TIMELINE.card2Pop * 1000 + 110,
    540,
    cycleKey,
    prefersReducedMotion,
  );
  const displayedEtaSec = useAnimatedValue(
    startEtaSeconds ?? 0,
    targetEtaSeconds ?? 0,
    TIMELINE.card3Pop * 1000 + 110,
    560,
    cycleKey,
    prefersReducedMotion,
  );

  // Synced Studio Web Audio API + Haptics choreography timeline
  useEffect(() => {
    stopAllCelebrationSounds();

    const timers: number[] = [];
    const playOpts = () => ({ muted: isMutedRef.current });

    // A. Phase 1 (0.00s): Turbo wind/flame Doppler whoosh (L->R) + sub-bass hero slam
    const stopWhoosh = playSpeedWhoosh({ ...playOpts(), includeSlam: true });

    // B. 0.15s – 1.25s: Signature "RESQ Hero Fanfare" (Fmaj9 brass + FM marimba + siren shimmer)
    let stopFanfare: () => void = () => {};
    timers.push(
      window.setTimeout(() => {
        stopFanfare = playCelebrationFanfare(playOpts());
      }, TIMELINE.fanfareStart * 1000),
    );

    // Gentle celebratory haptic burst near headline slam (safe feature + user-activation detection)
    timers.push(
      window.setTimeout(() => {
        try {
          const nav = typeof navigator !== 'undefined' ? navigator : undefined;
          const userActivated =
            nav && 'userActivation' in nav
              ? (nav as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation
                  ?.hasBeenActive !== false
              : true;
          if (nav && userActivated && typeof nav.vibrate === 'function') {
            nav.vibrate([30, 20, 60]);
          }
        } catch {
          // Vibration API unavailable or blocked.
        }
      }, 170),
    );

    // C. Phase 2 (1.18s – 1.80s): Ribbon exit swipe + delicate glockenspiel sparkle pings
    if (!prefersReducedMotion) {
      timers.push(
        window.setTimeout(() => {
          playRibbonSwipe(playOpts());
        }, TIMELINE.ribbonOut * 1000),
      );
      timers.push(
        window.setTimeout(() => {
          playSparkleShimmer(playOpts());
        }, TIMELINE.sparklesStart * 1000),
      );
    }

    // D1. Phase 4a (2.20s): Card 1 pop (pan -0.35, C6 + 3-tick golden odometer ratchet)
    timers.push(
      window.setTimeout(() => {
        playStatPop(1, playOpts());
      }, TIMELINE.card1Pop * 1000),
    );

    // D2. Phase 4b (2.70s): Card 2 pop (pan 0.00, E6 + high-speed tick burst -> 100% lock)
    timers.push(
      window.setTimeout(() => {
        playStatPop(2, playOpts());
      }, TIMELINE.card2Pop * 1000),
    );

    // D3. Phase 4c (3.20s): Card 3 pop (pan +0.35, G6/C7 octave sparkle lock-in chime)
    timers.push(
      window.setTimeout(() => {
        playStatPop(3, playOpts());
      }, TIMELINE.card3Pop * 1000),
    );

    // E. Phase 5 (3.80s+): Subtle warm ember crackle idle bed
    timers.push(
      window.setTimeout(() => {
        startEmberAmbientBed(playOpts());
      }, TIMELINE.idleBedStart * 1000),
    );

    return () => {
      stopWhoosh();
      stopFanfare();
      stopAllCelebrationSounds();
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [cycleKey, prefersReducedMotion]);

  // Clean up transient share toast & exit wipe timers on unmount
  useEffect(() => {
    return () => {
      if (shareToastTimerRef.current !== null) {
        window.clearTimeout(shareToastTimerRef.current);
      }
      if (exitClearTimerRef.current !== null) {
        window.clearTimeout(exitClearTimerRef.current);
      }
      if (exitDoneTimerRef.current !== null) {
        window.clearTimeout(exitDoneTimerRef.current);
      }
    };
  }, []);

  const handleReplay = useCallback(() => {
    // Unlock AudioContext synchronously inside user gesture for zero-offset sync
    void unlockAudioContext().then(() => {
      stopAllCelebrationSounds();
      setCycleKey((k) => k + 1);
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      setAudioMuted(next);
      if (next) {
        stopAllCelebrationSounds();
      } else {
        void unlockAudioContext().then((ready) => {
          if (ready) {
            playButtonClick({ muted: false });
          }
        });
      }
      return next;
    });
  }, []);

  const handleAudition = useCallback(
    (sound: 'fanfare' | 'pop1' | 'pop2' | 'pop3' | 'whoosh' | 'click') => {
      void unlockAudioContext().then((ready) => {
        if (!ready) return;
        if (isMutedRef.current) {
          isMutedRef.current = false;
          setIsMuted(false);
          setAudioMuted(false);
        }
        const opts = { muted: false };
        switch (sound) {
          case 'fanfare':
            playCelebrationFanfare(opts);
            break;
          case 'pop1':
            playStatPop(1, opts);
            break;
          case 'pop2':
            playStatPop(2, opts);
            break;
          case 'pop3':
            playStatPop(3, opts);
            break;
          case 'whoosh':
            playSpeedWhoosh({ ...opts, includeSlam: true });
            break;
          case 'click':
            playButtonClick(opts);
            break;
        }
      });
    },
    [],
  );

  const handleContinuePointerDown = useCallback(() => {
    ctaPointerActiveRef.current = true;
    void unlockAudioContext();
    playButtonDown({ muted: isMutedRef.current });
  }, []);

  const handleContinuePointerUp = useCallback(() => {
    if (!ctaPointerActiveRef.current) return;
    playButtonUp({ muted: isMutedRef.current });
  }, []);

  const handleContinuePointerLeave = useCallback(() => {
    ctaPointerActiveRef.current = false;
  }, []);

  const finishExitTransition = useCallback(() => {
    if (exitCompletedRef.current) return;
    exitCompletedRef.current = true;
    stopAllCelebrationSounds();
    if (exitClearTimerRef.current !== null) {
      window.clearTimeout(exitClearTimerRef.current);
      exitClearTimerRef.current = null;
    }
    if (exitDoneTimerRef.current !== null) {
      window.clearTimeout(exitDoneTimerRef.current);
      exitDoneTimerRef.current = null;
    }
    onContinue?.();
  }, [onContinue]);

  const handleContinueClick = useCallback(() => {
    if (isExiting) return;
    void unlockAudioContext();
    stopEmberAmbientBed();
    if (ctaPointerActiveRef.current) {
      ctaPointerActiveRef.current = false;
    } else {
      playButtonClick({ muted: isMutedRef.current });
    }

    if (prefersReducedMotion) {
      finishExitTransition();
      return;
    }

    exitCompletedRef.current = false;
    setIsExiting(true);
    exitClearTimerRef.current = window.setTimeout(() => {
      exitClearTimerRef.current = null;
      setExitCleared(true);
    }, 340);
    exitDoneTimerRef.current = window.setTimeout(() => {
      exitDoneTimerRef.current = null;
      finishExitTransition();
    }, 760);
  }, [finishExitTransition, isExiting, prefersReducedMotion]);

  const handleShareClick = useCallback(() => {
    void unlockAudioContext();
    playShareChime({ muted: isMutedRef.current });

    if (onShare) {
      onShare();
      return;
    }

    const shareText = `RESQ Milestone: ${safeMilestone} Rides Completed! ${safeOnTime}% on-time · Avg ETA ${avgEta}.`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      void navigator.share({ title: 'RESQ Milestone', text: shareText }).catch(() => {
        // User dismissed share sheet.
      });
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(shareText).catch(() => {});
    }

    setShareToast(true);
    if (shareToastTimerRef.current !== null) {
      window.clearTimeout(shareToastTimerRef.current);
    }
    shareToastTimerRef.current = window.setTimeout(() => {
      setShareToast(false);
      shareToastTimerRef.current = null;
    }, 1700);
  }, [avgEta, onShare, safeMilestone, safeOnTime]);

  const rideCounterDisplay =
    displayedRides >= safeMilestone - 0.15 ? safeMilestone : Math.round(displayedRides);
  const etaDisplay =
    targetEtaSeconds !== null ? formatSecondsToEta(displayedEtaSec) : avgEta;

  return (
    <div
      className={`relative w-full min-h-screen overflow-hidden ${
        exitCleared ? 'bg-transparent pointer-events-none' : 'bg-[#FFFFFF]'
      } ${className}`}
    >
      {/* Full-Screen RESQ Crimson Wipe Exit Curtain (left -> hold -> right, no ambulance) */}
      {isExiting && !prefersReducedMotion ? (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[70] pointer-events-auto overflow-hidden"
        >
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: ['-100%', '0%', '0%', '100%'] }}
            transition={{
              duration: 0.72,
              times: [0, 0.42, 0.56, 1],
              ease: [0.65, 0, 0.35, 1],
            }}
            onAnimationComplete={finishExitTransition}
            className="h-full w-full"
            style={{
              background: 'linear-gradient(135deg, #E52521 0%, #DC2626 100%)',
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          />
        </div>
      ) : null}

      {!exitCleared ? (
        <>
          {/* Top-Right Subtle Floating Dev Controls (Replay + Mute/Unmute + Sound Test Bar) */}
          {showDevControls ? (
        <div className="fixed top-4 right-4 z-50 pointer-events-none flex flex-col items-end lg:flex-row-reverse lg:items-center gap-1.5 opacity-45 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReplay}
              title="Replay milestone celebration"
              aria-label="Replay celebration"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/90 border border-[#E5E5E5] text-[#4B5563] hover:text-[#111827] hover:border-[#CBD5E1] text-[12px] font-extrabold tracking-tight shadow-sm cursor-pointer active:scale-95 transition-transform"
            >
              <ReplayIcon />
              <span>Replay</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              title={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              aria-label={isMuted ? 'Unmute sound' : 'Mute sound'}
              aria-pressed={isMuted}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 border border-[#E5E5E5] text-[#4B5563] hover:text-[#111827] hover:border-[#CBD5E1] shadow-sm cursor-pointer active:scale-95 transition-transform"
            >
              {isMuted ? <VolumeOffIcon /> : <VolumeOnIcon />}
            </button>
          </div>

          {/* Compact Dev Sound Test Pill for auditioning individual layers */}
          <div
            role="group"
            aria-label="Sound layer audition controls"
            className="pointer-events-auto inline-flex items-center gap-0.5 h-8 px-1.5 rounded-full bg-white/90 border border-[#E5E5E5] shadow-sm"
          >
            {(
              [
                { id: 'fanfare', label: 'Fanfare', title: 'Audition RESQ Hero Fanfare' },
                { id: 'pop1', label: 'P1', title: 'Audition Card 1 Pop (C6 + Ratchet)' },
                { id: 'pop2', label: 'P2', title: 'Audition Card 2 Pop (E6 + Burst)' },
                { id: 'pop3', label: 'P3', title: 'Audition Card 3 Pop (G6/C7 Lock)' },
                { id: 'whoosh', label: 'Whoosh', title: 'Audition Doppler Whoosh + Slam' },
                { id: 'click', label: 'Click', title: 'Audition 2-Layer 3D Button Click' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleAudition(item.id)}
                title={item.title}
                aria-label={item.title}
                className="px-2 py-1 rounded-full text-[10.5px] leading-none font-extrabold text-[#4B5563] hover:bg-[#1B1F24] hover:text-white active:scale-95 transition-colors cursor-pointer whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Transient Share Feedback Toast */}
      {shareToast ? (
        <div className="fixed top-5 inset-x-0 z-50 flex justify-center pointer-events-none">
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="px-3.5 py-1.5 rounded-full bg-[#1B1F24] text-white text-[12px] font-extrabold shadow-lg"
          >
            Stats copied to clipboard
          </motion.div>
        </div>
      ) : null}

      {/* =================================================================
       * PHASE 1 -> 2: Full-Bleed Diagonal Speed-Line Ribbon (rotate -12deg)
       * Sweeps in at 0.00s and cleanly snaps/wipes off to the right at 1.18s
       * ================================================================= */}
      {!prefersReducedMotion ? (
        <div
          key={`ribbon-${cycleKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[20%] h-[320px] z-0 overflow-hidden"
          style={{
            transform: 'translateZ(0)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          <div
            className="absolute inset-x-[-28%] top-1/2 h-[168px]"
            style={{
              transform: 'translateY(-50%) rotate(-12deg) translateZ(0)',
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            <motion.div
              initial={{ x: '-115%', opacity: 1 }}
              animate={{
                x: ['-115%', '0%', '0%', '120%'],
                opacity: [1, 1, 1, 0],
              }}
              transition={{
                duration: 1.56,
                times: [0, 0.22, 0.76, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="w-full h-full flex flex-col justify-between overflow-hidden"
              style={{
                background:
                  'linear-gradient(90deg, #FF5E1A 0%, #FF8C00 45%, #FF9500 68%, #FFD60A 100%)',
                willChange: 'transform, opacity',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              {/* Upper subtle highlight band */}
              <div className="h-[22px] w-full bg-[#FFF4B8]/30" />

              {/* White high-speed motion streaks */}
              <div className="relative flex-1 w-full overflow-hidden">
                <div className="resq-ribbon-line absolute top-[18%] left-[12%] h-[10px] w-[190px] rounded-full bg-white/55" />
                <div
                  className="resq-ribbon-line absolute top-[46%] left-[38%] h-[16px] w-[280px] rounded-full bg-white/40"
                  style={{ animationDelay: '-0.22s' }}
                />
                <div
                  className="resq-ribbon-line absolute top-[72%] left-[8%] h-[7px] w-[160px] rounded-full bg-white/60"
                  style={{ animationDelay: '-0.4s' }}
                />
                <div
                  className="resq-ribbon-line absolute top-[30%] left-[64%] h-[9px] w-[220px] rounded-full bg-[#FFF4B8]/65"
                  style={{ animationDelay: '-0.12s' }}
                />
              </div>

              {/* Bottom warm-crimson accent band */}
              <div className="h-[24px] w-full bg-[#FF3B30]/35" />
            </motion.div>
          </div>
        </div>
      ) : null}

      {/* =================================================================
       * MAIN MOBILE-FIRST CELEBRATION CONTAINER
       * Exact layout requested: max-w-[430px] mx-auto min-h-screen
       * ================================================================= */}
      <main
        key={`celebration-${cycleKey}`}
        className="max-w-[430px] mx-auto min-h-screen flex flex-col justify-between px-4 py-6 overflow-hidden relative z-10"
      >
        {/* Top Breathing Space (keeps hero optically centered just like Duolingo) */}
        <div className="h-8 shrink-0" aria-hidden="true" />

        {/* Center Hero Stage + Headline + Subtitle (Zero Layout Shift) */}
        <section className="flex flex-col items-center justify-center my-auto pt-2 pb-4">
          {/* Fixed-height Hero Stage reserving exact space */}
          <div className="relative w-full max-w-[360px] h-[230px] flex items-center justify-center shrink-0">
            {/* Phase 2: Twinkling 4-Point Sparkles around the flaming ambulance */}
            {HERO_SPARKLES.map((sp) => (
              <motion.div
                key={sp.id}
                initial={
                  prefersReducedMotion
                    ? { scale: 1, opacity: 0.9 }
                    : { scale: 0, opacity: 0 }
                }
                animate={
                  prefersReducedMotion
                    ? { scale: 1, opacity: 0.9 }
                    : { scale: [0, 1.24, 1], opacity: [0, 1, 1] }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : {
                        delay: TIMELINE.sparklesStart + sp.delay,
                        duration: 0.36,
                        times: [0, 0.65, 1],
                        ease: 'easeOut',
                      }
                }
                className="pointer-events-none"
                style={{
                  position: 'absolute',
                  left: `${sp.x}%`,
                  top: `${sp.y}%`,
                  zIndex: sp.y < 30 ? 2 : 12,
                  marginLeft: -sp.size / 2,
                  marginTop: -sp.size / 2,
                  willChange: 'transform, opacity',
                }}
              >
                <div
                  className={prefersReducedMotion ? undefined : 'resq-sparkle-loop'}
                  style={
                    {
                      '--sp-dur': `${sp.loopDur}s`,
                      '--sp-delay': `${sp.loopDelay}s`,
                    } as React.CSSProperties
                  }
                >
                  <FourPointSparkle size={sp.size} color={sp.color} hollow={sp.hollow} />
                </div>
              </motion.div>
            ))}

            {/* Small flying golden diamond specks during Phase 1 entrance */}
            {!prefersReducedMotion ? (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
                {[
                  { x: '18%', y: '78%', color: '#FFD60A', rot: 22, tx: -32, ty: 24 },
                  { x: '78%', y: '76%', color: '#FF9500', rot: -18, tx: 34, ty: 20 },
                  { x: '44%', y: '18%', color: '#FF5E1A', rot: 35, tx: -12, ty: -26 },
                ].map((speck, i) => (
                  <motion.span
                    key={`speck-${i}`}
                    initial={{ scale: 0, x: 0, y: 0, opacity: 0, rotate: speck.rot }}
                    animate={{
                      scale: [0, 1.15, 0.85, 0],
                      x: [0, speck.tx],
                      y: [0, speck.ty],
                      opacity: [0, 1, 0.9, 0],
                      rotate: speck.rot + 55,
                    }}
                    transition={{
                      delay: 0.14 + i * 0.05,
                      duration: 0.78,
                      ease: 'easeOut',
                    }}
                    className="absolute block w-3 h-3 rounded-[3px]"
                    style={{ left: speck.x, top: speck.y, backgroundColor: speck.color }}
                  />
                ))}
              </div>
            ) : null}

            {/* Phase 1 Entrance + Phase 5 Idle Bounce/Rumble Wrapper */}
            <motion.div
              className="relative z-10 w-full flex items-center justify-center"
              style={{
                transformOrigin: '52% 84%',
                willChange: 'transform, opacity',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
              initial={
                prefersReducedMotion
                  ? { opacity: 0, x: 0, scale: 1 }
                  : { x: -220, scale: 0.92, opacity: 0 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1, x: 0, scale: 1 }
                  : { x: 0, scale: 1, opacity: 1 }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0.25 }
                  : {
                      type: 'spring',
                      stiffness: 280,
                      damping: 24,
                      opacity: { duration: 0.2, ease: 'easeOut' },
                    }
              }
            >
              <motion.div
                className="w-full flex items-center justify-center"
                style={{
                  transformOrigin: '50% 82%',
                  willChange: 'transform',
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                }}
                initial={{ y: 0, rotate: 0 }}
                animate={
                  prefersReducedMotion || !entranceSettled
                    ? { y: 0, rotate: 0 }
                    : {
                        y: [0, -5, 0, -2.5, 0],
                        rotate: [-1.5, 1.5, -1.1, 1.2, -1.5],
                      }
                }
                transition={
                  prefersReducedMotion || !entranceSettled
                    ? { duration: 0 }
                    : {
                        duration: 1.8,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                }
              >
                <FlamingAmbulanceHero
                  reducedMotion={prefersReducedMotion}
                  entranceSettled={entranceSettled}
                />
              </motion.div>
            </motion.div>
          </div>

          {/* Reserved Headline Slot — Phase 1 Slam ("You Saved 5 Lives Today!") */}
          <div className="min-h-[52px] flex items-center justify-center mt-2">
            <motion.h1
              initial={
                prefersReducedMotion
                  ? { opacity: 0, scale: 1 }
                  : { opacity: 0, scale: 0.6, y: 12 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1, scale: 1 }
                  : {
                      opacity: [0, 1, 1],
                      scale: [0.6, 1.08, 1],
                      y: [12, -3, 0],
                    }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0.25 }
                  : {
                      delay: 0.14,
                      duration: 0.48,
                      times: [0, 0.62, 1],
                      ease: [0.22, 1, 0.36, 1],
                    }
              }
              className="text-[22px] min-[375px]:text-[24px] sm:text-[27px] leading-[1.1] font-black tracking-[-0.02em] text-center text-[#DC2626] whitespace-nowrap select-none"
              style={{
                willChange: 'transform, opacity',
              }}
            >
              You Saved {safeMilestone} Lives Today!
            </motion.h1>
          </div>

          {/* Reserved Subtitle Slot — Phase 2 Reveal ("You're on fire, responder.") */}
          <div className="min-h-[30px] flex items-center justify-center mt-1.5">
            <motion.p
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.2 }
                  : { delay: TIMELINE.subtitleIn, duration: 0.38, ease: [0.22, 1, 0.36, 1] }
              }
              className="text-[17px] leading-snug font-bold text-[#475569] text-center select-none"
              style={{ willChange: 'transform, opacity' }}
            >
              {subtitle}
            </motion.p>
          </div>
        </section>

        {/* Bottom Stack: 3-Column Stat Cards + Tactile 3D Action Bar (Zero Layout Shift) */}
        <section className="w-full flex flex-col gap-5 shrink-0 pb-1">
          {/* Phase 4: Staggered Pop-In Stat Cards (Reserved Fixed Height) */}
          <div className="grid grid-cols-3 gap-2.5 w-full min-h-[86px]">
            {/* CARD 1 (2.2s): LIVES SAVED (Emergency Red #E52521) + Radial Burst */}
            <div className="relative h-[86px]">
              {/* Radial burst of golden dots/sparks */}
              {!prefersReducedMotion ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center z-0 overflow-visible"
                >
                  {CARD1_BURST.map((dot) => {
                    const rad = (dot.angleDeg * Math.PI) / 180;
                    const tx = Math.cos(rad) * dot.distance;
                    const ty = Math.sin(rad) * dot.distance;
                    return (
                      <motion.span
                        key={dot.id}
                        initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                        animate={{
                          x: [0, tx * 0.72, tx],
                          y: [0, ty * 0.72, ty],
                          scale: [0, 1.15, 0],
                          opacity: [0, 1, 0],
                        }}
                        transition={{
                          delay: TIMELINE.card1Pop + 0.02,
                          duration: 0.62,
                          times: [0, 0.42, 1],
                          ease: 'easeOut',
                        }}
                        className="absolute block"
                        style={{ willChange: 'transform, opacity' }}
                      >
                        {dot.isStar ? (
                          <FourPointSparkle size={dot.size + 4} color={dot.color} />
                        ) : (
                          <span
                            className="block rounded-full"
                            style={{
                              width: dot.size,
                              height: dot.size,
                              backgroundColor: dot.color,
                            }}
                          />
                        )}
                      </motion.span>
                    );
                  })}
                </div>
              ) : null}

              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22, scale: 0.88 }
                }
                animate={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : {
                        delay: TIMELINE.card1Pop,
                        type: 'spring',
                        stiffness: 320,
                        damping: 22,
                        mass: 0.85,
                      }
                }
                className="relative z-10 h-full w-full rounded-[16px] bg-[#E52521] p-[2.5px] flex flex-col select-none"
                style={{ willChange: 'transform, opacity' }}
              >
                <div className="py-[5px] text-center text-[11px] leading-none font-black uppercase tracking-[0.06em] text-white">
                  LIVES SAVED
                </div>
                <div className="flex-1 bg-white rounded-[13.5px] flex items-center justify-center gap-1.5 px-1">
                  <FlameBoltIcon />
                  <motion.span
                    key={`ride-val-${rideCounterDisplay}`}
                    initial={prefersReducedMotion ? false : { y: -6, opacity: 0.5 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="text-[20px] leading-none font-black text-[#E52521] tabular-nums"
                  >
                    {rideCounterDisplay}
                  </motion.span>
                </div>
              </motion.div>
            </div>

            {/* CARD 2 (2.7s): ON TIME (Deep Charcoal Slate #1B1F24) */}
            <div className="relative h-[86px]">
              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22, scale: 0.88 }
                }
                animate={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : {
                        delay: TIMELINE.card2Pop,
                        type: 'spring',
                        stiffness: 320,
                        damping: 22,
                        mass: 0.85,
                      }
                }
                className="relative z-10 h-full w-full rounded-[16px] bg-[#1B1F24] p-[2.5px] flex flex-col select-none"
                style={{ willChange: 'transform, opacity' }}
              >
                <div className="py-[5px] text-center text-[11px] leading-none font-black uppercase tracking-[0.06em] text-white">
                  ON TIME
                </div>
                <div className="flex-1 bg-white rounded-[13.5px] flex items-center justify-center gap-1 px-1">
                  <OnTimeCheckIcon />
                  <span className="text-[19px] leading-none font-black text-[#1B1F24] tabular-nums">
                    {Math.round(displayedOnTime)}%
                  </span>
                </div>
              </motion.div>
            </div>

            {/* CARD 3 (3.2s): AVG ETA (Flame Orange #EA580C) */}
            <div className="relative h-[86px]">
              {/* Tiny corner sparkle burst just like the Duolingo 3rd card */}
              {!prefersReducedMotion ? (
                <motion.div
                  aria-hidden="true"
                  initial={{ scale: 0, opacity: 0, rotate: -15 }}
                  animate={{ scale: [0, 1.25, 1, 0], opacity: [0, 1, 0.9, 0], rotate: 10 }}
                  transition={{ delay: TIMELINE.card3Pop + 0.08, duration: 0.9, ease: 'easeOut' }}
                  className="pointer-events-none absolute -top-2.5 -right-1.5 z-20"
                  style={{ willChange: 'transform, opacity' }}
                >
                  <FourPointSparkle size={16} color="#EA580C" />
                </motion.div>
              ) : null}

              <motion.div
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22, scale: 0.88 }
                }
                animate={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }
                }
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : {
                        delay: TIMELINE.card3Pop,
                        type: 'spring',
                        stiffness: 320,
                        damping: 22,
                        mass: 0.85,
                      }
                }
                className="relative z-10 h-full w-full rounded-[16px] bg-[#EA580C] p-[2.5px] flex flex-col select-none"
                style={{ willChange: 'transform, opacity' }}
              >
                <div className="py-[5px] text-center text-[11px] leading-none font-black uppercase tracking-[0.06em] text-white">
                  AVG ETA
                </div>
                <div className="flex-1 bg-white rounded-[13.5px] flex items-center justify-center gap-1 px-1">
                  <StopwatchIcon />
                  <span className="text-[19px] leading-none font-black text-[#EA580C] tabular-nums">
                    {etaDisplay}
                  </span>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Phase 3 (1.8s): Tactile 3D Bottom Action Bar */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 56 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.25 }
                : {
                    delay: TIMELINE.bottomBarIn,
                    type: 'spring',
                    stiffness: 360,
                    damping: 26,
                  }
            }
            className="flex items-stretch gap-3 w-full h-[54px]"
            style={{ willChange: 'transform, opacity' }}
          >
            {/* Left Square Tactile Share Button */}
            <button
              type="button"
              onClick={handleShareClick}
              aria-label="Share milestone stats"
              className="w-[54px] h-[54px] shrink-0 rounded-[16px] bg-white border-2 border-[#E2E8F0] border-b-[4px] border-b-[#CBD5E1] flex items-center justify-center cursor-pointer active:translate-y-[2px] active:border-b-2 transition-[transform,border-width] duration-75 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1F24] focus-visible:ring-offset-2"
            >
              <ShareIcon />
            </button>

            {/* Right Full-Width RESQ Emergency Red 3D Tactile CTA */}
            <button
              type="button"
              onPointerDown={handleContinuePointerDown}
              onPointerUp={handleContinuePointerUp}
              onPointerLeave={handleContinuePointerLeave}
              onClick={handleContinueClick}
              className="flex-1 h-[54px] rounded-[16px] bg-[#E52521] hover:bg-[#EF302C] border-b-[5px] border-[#B91C1C] text-white text-[15px] font-black uppercase tracking-[0.06em] flex items-center justify-center cursor-pointer active:translate-y-[4px] active:border-b-0 transition-[transform,border-width,background-color] duration-75 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E52521] focus-visible:ring-offset-2"
            >
              BACK TO DISPATCH
            </button>
          </motion.div>
        </section>
      </main>
        </>
      ) : null}
    </div>
  );
}

export default ResqMilestoneCelebration;
