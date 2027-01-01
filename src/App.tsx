import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Eye, EyeOff, Moon, PanelLeftClose, PanelLeftOpen, Pause, Play, Sun, Type } from 'lucide-react';
import { AudioAnalyzer } from './audio/AudioAnalyzer';
import { StudioCanvas } from './components/StudioCanvas';
import { LightingConsole } from './components/LightingConsole';
import { createDefaultAudioProfile, validateAudioProfile } from './audio/audioPresets';
import {
  AccentPalette,
  AudioAnalysisFrame,
  LightLevel,
  LightingVibe,
  LuxuryStudioState,
  RED_LOOK_IDS,
  RedFixtureTintMap,
  RedLookId,
  STUDIO_TEXT_FONT_FAMILIES,
  STUDIO_TEXT_FONT_IDS,
  StudioOverlayText,
  StudioOverlayTextMap,
  StudioSceneId,
  StudioTextFontId,
} from './types';
import {
  createDefaultRedFixtureGains,
  createDefaultRedFixtureTints,
  RED_COLOR_GRADE_MAX,
  RED_COLOR_GRADE_MIN,
  RED_FIXTURE_GAIN_MAX,
  RED_FIXTURE_GAIN_MIN,
  RED_LOOK_FIXTURE_IDS,
  RED_TRIM_LIMITS,
} from './scene/redLightingLooks';

const STUDIO_STATE_STORAGE_KEY = 'greek-studio-lighting-state-v1';
const STUDIO_TEXT_STORAGE_KEY_LEGACY = 'greek-studio-overlay-text-v1';
const STUDIO_TEXT_STORAGE_KEY = 'greek-studio-overlay-text-v2';
const STUDIO_THEME_STORAGE_KEY = 'greek-studio-theme-v1';
const ZOOM_PRESETS = [50, 75, 100, 125, 150];

type UiTheme = 'light' | 'dark';

const INITIAL_STUDIO_STATE: LuxuryStudioState = {
  activeScene: 'greek',
  redPetalsOn: true,
  redRugOn: false,
  redDummyOn: false,
  redLook: 'auto',
  redHideFixtures: true,
  redCenterSpotOn: true,
  redCenterFloorWashOn: true,
  woodRimOn: true,
  redConeManual: false,
  redAutoContrast: true,
  redCinematicFx: true,
  redColorGrade: true,
  redColorGradeStrength: 1,
  redKeyTrim: 1,
  redAmbientTrim: 1,
  redFogTrim: 1,
  redExposureTrim: 1,
  redFixtureGains: createDefaultRedFixtureGains(),
  redFixtureTints: createDefaultRedFixtureTints(),
  ambientLightOn: true,
  keyLightOn: true,
  leftCornerLightOn: true,
  fillLightOn: true,
  columnLightsOn: true,
  topLightOn: true,
  rimLightOn: true,
  backdropLightOn: true,
  backdropColor: '#fff3d6',
  backdropPowerLumens: 160,
  backdropBeamAngle: Math.PI / 6,
  backdropPenumbra: 0.85,
  backdropDistance: 3.2,
  cameraZoomPercent: 100,
  fadeDurationMs: 1500,
  lanternLightOn: true,
  shadowsEnabled: true,
  lightBeamsOn: false,
  autoCycleOn: false,
  // Always-On Audio Reactive Lighting: fixed ON, no manual disable toggle.
  audioSyncOn: true,
  audioSensitivity: 1,
  audioSmoothing: 58,
  audioProfile: createDefaultAudioProfile('luxuryBright'),
  accentLightsOn: false,
  accentPalette: 'bluePink',
  vibe: 'neutral',
  level: 'bright',
};

const DEFAULT_STUDIO_TEXT_MAP: StudioOverlayTextMap = {
  greek: {
    eyebrow: 'Luxury 3D Studio Stage',
    heading: 'Greek Ionic Columns & Marble Floor',
    font: 'playfair',
    eyebrowSize: 12,
    headingSize: 56,
    posX: 50,
    posY: 13,
  },
  redLivestream: {
    eyebrow: '',
    heading: 'S-WORLD 001',
    font: 'cinzel',
    eyebrowSize: 12,
    headingSize: 54,
    posX: 50,
    posY: 9,
  },
};

const AUTO_LIGHTING_SEQUENCE: Pick<LuxuryStudioState, 'vibe' | 'level'>[] = [
  { vibe: 'neutral', level: 'bright' },
  { vibe: 'warm', level: 'medium' },
  { vibe: 'cool', level: 'dark' },
  { vibe: 'sunset', level: 'medium' },
];

// 2-layer long/short energy director for dark / medium / bright cường độ tổng.
// 1600–2400ms between normal level changes; strong sudden drops may break cooldown.
const AUTO_LEVEL_COOLDOWN_MS = 2000;
const AUTO_LEVEL_COOLDOWN_MIN_MS = 1600;
const AUTO_LEVEL_COOLDOWN_MAX_MS = 2400;
const SHORT_ENERGY_RESPONSE_MS = 220;
const LONG_ENERGY_RESPONSE_MS = 2000;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function emaAlpha(responseMs: number, elapsedMs: number): number {
  if (!(elapsedMs > 0) || !(responseMs > 0)) return 1;
  return 1 - Math.exp(-elapsedMs / responseMs);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLightingVibe(value: unknown): value is LightingVibe {
  return value === 'neutral' || value === 'warm' || value === 'cool' || value === 'sunset';
}

function isLightLevel(value: unknown): value is LightLevel {
  return value === 'dark' || value === 'medium' || value === 'bright';
}

function isAccentPalette(value: unknown): value is AccentPalette {
  return value === 'bluePink' || value === 'violet' || value === 'cyan';
}

function isStudioSceneId(value: unknown): value is StudioSceneId {
  return value === 'greek' || value === 'redLivestream';
}

function isRedLookId(value: unknown): value is RedLookId {
  return typeof value === 'string' && (RED_LOOK_IDS as readonly string[]).includes(value);
}

function isStudioTextFontId(value: unknown): value is StudioTextFontId {
  return typeof value === 'string' && (STUDIO_TEXT_FONT_IDS as readonly string[]).includes(value);
}

function loadPersistedTheme(): UiTheme {
  try {
    const saved = window.localStorage.getItem(STUDIO_THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

function loadPersistedStudioState(): LuxuryStudioState {
  let serializedState: string | null;
  try {
    serializedState = window.localStorage.getItem(STUDIO_STATE_STORAGE_KEY);
  } catch (error) {
    console.error('Unable to read saved studio lighting settings.', error);
    return INITIAL_STUDIO_STATE;
  }
  if (!serializedState) return INITIAL_STUDIO_STATE;

  let savedState: unknown;
  try {
    savedState = JSON.parse(serializedState);
  } catch (error) {
    console.error('Saved studio lighting settings are not valid JSON.', error);
    return INITIAL_STUDIO_STATE;
  }
  if (!isRecord(savedState)) {
    console.warn('Saved studio lighting settings have an invalid shape; using defaults.');
    return INITIAL_STUDIO_STATE;
  }

  let hasInvalidValue = false;
  const readBoolean = (key: string, fallback: boolean) => {
    const value = savedState[key];
    if (typeof value === 'boolean') return value;
    hasInvalidValue = true;
    return fallback;
  };
  const readNumber = (key: string, fallback: number, min: number, max: number) => {
    const value = savedState[key];
    if (
      typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max
    ) {
      return value;
    }
    hasInvalidValue = true;
    return fallback;
  };
  const readChoice = <T extends string,>(
    _key: string,
    value: unknown,
    isValid: (candidate: unknown) => candidate is T,
    fallback: T
  ): T => {
    if (isValid(value)) return value;
    hasInvalidValue = true;
    return fallback;
  };

  const savedZoom = savedState.cameraZoomPercent;
  let cameraZoomPercent = INITIAL_STUDIO_STATE.cameraZoomPercent;
  if (typeof savedZoom === 'number' && ZOOM_PRESETS.includes(savedZoom)) {
    cameraZoomPercent = savedZoom;
  } else {
    hasInvalidValue = true;
  }

  const savedBackdropColor = savedState.backdropColor;
  let backdropColor = INITIAL_STUDIO_STATE.backdropColor;
  if (typeof savedBackdropColor === 'string' && /^#[\da-f]{6}$/i.test(savedBackdropColor)) {
    backdropColor = savedBackdropColor;
  } else {
    hasInvalidValue = true;
  }

  const readOptionalBoolean = (key: string, fallback: boolean) => {
    if (!(key in savedState) || savedState[key] === undefined) return fallback;
    return readBoolean(key, fallback);
  };

  const readOptionalChoice = <T extends string,>(
    key: string,
    isValid: (candidate: unknown) => candidate is T,
    fallback: T
  ): T => {
    if (!(key in savedState) || savedState[key] === undefined) return fallback;
    return readChoice(key, savedState[key], isValid, fallback);
  };

  const readOptionalNumber = (key: string, fallback: number, min: number, max: number) => {
    if (!(key in savedState) || savedState[key] === undefined) return fallback;
    return readNumber(key, fallback, min, max);
  };

  const redFixtureGains = createDefaultRedFixtureGains();
  const savedFixtureGains = isRecord(savedState.redFixtureGains)
    ? savedState.redFixtureGains
    : null;
  if (savedFixtureGains) {
    for (const id of RED_LOOK_FIXTURE_IDS) {
      const rawGain = savedFixtureGains[id];
      if (
        typeof rawGain === 'number' &&
        Number.isFinite(rawGain) &&
        rawGain >= RED_FIXTURE_GAIN_MIN &&
        rawGain <= RED_FIXTURE_GAIN_MAX
      ) {
        redFixtureGains[id] = rawGain;
      } else if (id in savedFixtureGains && savedFixtureGains[id] !== undefined) {
        hasInvalidValue = true;
      }
    }
  } else if (savedState.redFixtureGains !== undefined) {
    hasInvalidValue = true;
  }

  const redFixtureTints: RedFixtureTintMap = {};
  const savedFixtureTints = isRecord(savedState.redFixtureTints)
    ? savedState.redFixtureTints
    : null;
  if (savedFixtureTints) {
    for (const id of RED_LOOK_FIXTURE_IDS) {
      const rawTint = savedFixtureTints[id];
      if (rawTint === undefined || rawTint === '') continue;
      if (typeof rawTint === 'string' && /^#[\da-f]{6}$/i.test(rawTint)) {
        redFixtureTints[id] = rawTint;
      } else {
        hasInvalidValue = true;
      }
    }
  } else if (savedState.redFixtureTints !== undefined) {
    hasInvalidValue = true;
  }

  const restoredState: LuxuryStudioState = {
    activeScene:
      'activeScene' in savedState && savedState.activeScene !== undefined
        ? readChoice(
            'activeScene',
            savedState.activeScene,
            isStudioSceneId,
            INITIAL_STUDIO_STATE.activeScene
          )
        : INITIAL_STUDIO_STATE.activeScene,
    redPetalsOn: readOptionalBoolean('redPetalsOn', INITIAL_STUDIO_STATE.redPetalsOn),
    redRugOn: readOptionalBoolean('redRugOn', INITIAL_STUDIO_STATE.redRugOn),
    redDummyOn: readOptionalBoolean('redDummyOn', INITIAL_STUDIO_STATE.redDummyOn),
    redLook: readOptionalChoice(
      'redLook',
      isRedLookId,
      INITIAL_STUDIO_STATE.redLook
    ),
    redHideFixtures: readOptionalBoolean(
      'redHideFixtures',
      INITIAL_STUDIO_STATE.redHideFixtures
    ),
    redCenterSpotOn: readOptionalBoolean(
      'redCenterSpotOn',
      INITIAL_STUDIO_STATE.redCenterSpotOn
    ),
    redCenterFloorWashOn: readOptionalBoolean(
      'redCenterFloorWashOn',
      INITIAL_STUDIO_STATE.redCenterFloorWashOn
    ),
    woodRimOn: readOptionalBoolean('woodRimOn', INITIAL_STUDIO_STATE.woodRimOn),
    redConeManual: readOptionalBoolean('redConeManual', INITIAL_STUDIO_STATE.redConeManual),
    redAutoContrast: readOptionalBoolean(
      'redAutoContrast',
      INITIAL_STUDIO_STATE.redAutoContrast
    ),
    redCinematicFx: readOptionalBoolean(
      'redCinematicFx',
      INITIAL_STUDIO_STATE.redCinematicFx
    ),
    redColorGrade: readOptionalBoolean(
      'redColorGrade',
      INITIAL_STUDIO_STATE.redColorGrade
    ),
    redColorGradeStrength: readOptionalNumber(
      'redColorGradeStrength',
      INITIAL_STUDIO_STATE.redColorGradeStrength,
      RED_COLOR_GRADE_MIN,
      RED_COLOR_GRADE_MAX
    ),
    redKeyTrim: readOptionalNumber(
      'redKeyTrim',
      INITIAL_STUDIO_STATE.redKeyTrim,
      RED_TRIM_LIMITS.key.min,
      RED_TRIM_LIMITS.key.max
    ),
    redAmbientTrim: readOptionalNumber(
      'redAmbientTrim',
      INITIAL_STUDIO_STATE.redAmbientTrim,
      RED_TRIM_LIMITS.ambient.min,
      RED_TRIM_LIMITS.ambient.max
    ),
    redFogTrim: readOptionalNumber(
      'redFogTrim',
      INITIAL_STUDIO_STATE.redFogTrim,
      RED_TRIM_LIMITS.fog.min,
      RED_TRIM_LIMITS.fog.max
    ),
    redExposureTrim: readOptionalNumber(
      'redExposureTrim',
      INITIAL_STUDIO_STATE.redExposureTrim,
      RED_TRIM_LIMITS.exposure.min,
      RED_TRIM_LIMITS.exposure.max
    ),
    redFixtureGains,
    redFixtureTints,
    ambientLightOn: readBoolean('ambientLightOn', INITIAL_STUDIO_STATE.ambientLightOn),
    keyLightOn: readBoolean('keyLightOn', INITIAL_STUDIO_STATE.keyLightOn),
    leftCornerLightOn: readBoolean(
      'leftCornerLightOn',
      INITIAL_STUDIO_STATE.leftCornerLightOn
    ),
    fillLightOn: readBoolean('fillLightOn', INITIAL_STUDIO_STATE.fillLightOn),
    columnLightsOn: readBoolean('columnLightsOn', INITIAL_STUDIO_STATE.columnLightsOn),
    topLightOn: readBoolean('topLightOn', INITIAL_STUDIO_STATE.topLightOn),
    rimLightOn: readBoolean('rimLightOn', INITIAL_STUDIO_STATE.rimLightOn),
    backdropLightOn: readBoolean('backdropLightOn', INITIAL_STUDIO_STATE.backdropLightOn),
    backdropColor,
    backdropPowerLumens: readNumber('backdropPowerLumens', INITIAL_STUDIO_STATE.backdropPowerLumens, 0, 1200),
    backdropBeamAngle: readNumber(
      'backdropBeamAngle',
      INITIAL_STUDIO_STATE.backdropBeamAngle,
      Math.PI / 8,
      Math.PI / 3
    ),
    backdropPenumbra: readNumber('backdropPenumbra', INITIAL_STUDIO_STATE.backdropPenumbra, 0.1, 1),
    backdropDistance: readNumber('backdropDistance', INITIAL_STUDIO_STATE.backdropDistance, 1.5, 6),
    cameraZoomPercent,
    fadeDurationMs: readNumber('fadeDurationMs', INITIAL_STUDIO_STATE.fadeDurationMs, 100, 5000),
    lanternLightOn: readBoolean('lanternLightOn', INITIAL_STUDIO_STATE.lanternLightOn),
    shadowsEnabled: readBoolean('shadowsEnabled', INITIAL_STUDIO_STATE.shadowsEnabled),
    lightBeamsOn: readBoolean('lightBeamsOn', INITIAL_STUDIO_STATE.lightBeamsOn),
    autoCycleOn: readBoolean('autoCycleOn', INITIAL_STUDIO_STATE.autoCycleOn),
    // Always-On: ignore any legacy persisted `audioSyncOn: false`.
    audioSyncOn: true,
    audioSensitivity: readNumber(
      'audioSensitivity',
      INITIAL_STUDIO_STATE.audioSensitivity,
      0.5,
      2.5
    ),
    audioSmoothing: readNumber(
      'audioSmoothing',
      INITIAL_STUDIO_STATE.audioSmoothing,
      0,
      100
    ),
    audioProfile: validateAudioProfile(savedState.audioProfile),
    accentLightsOn: readBoolean('accentLightsOn', INITIAL_STUDIO_STATE.accentLightsOn),
    accentPalette: readChoice(
      'accentPalette',
      savedState.accentPalette,
      isAccentPalette,
      INITIAL_STUDIO_STATE.accentPalette
    ),
    vibe: readChoice('vibe', savedState.vibe, isLightingVibe, INITIAL_STUDIO_STATE.vibe),
    level: readChoice('level', savedState.level, isLightLevel, INITIAL_STUDIO_STATE.level),
  };

  if (hasInvalidValue) {
    console.warn('Some saved studio lighting values were invalid and have been reset.');
  }
  return restoredState;
}

function sanitizeStudioTextEntry(
  raw: unknown,
  fallback: StudioOverlayText
): StudioOverlayText {
  if (!isRecord(raw)) return fallback;
  const readClamped = (value: unknown, fb: number, min: number, max: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? clamp(value, min, max)
      : fb;

  return {
    eyebrow:
      typeof raw.eyebrow === 'string' && raw.eyebrow.length <= 48
        ? raw.eyebrow
        : fallback.eyebrow,
    heading:
      typeof raw.heading === 'string' && raw.heading.length <= 80
        ? raw.heading
        : fallback.heading,
    font: isStudioTextFontId(raw.font) ? raw.font : fallback.font,
    eyebrowSize: Math.round(readClamped(raw.eyebrowSize, fallback.eyebrowSize, 8, 32)),
    headingSize: Math.round(readClamped(raw.headingSize, fallback.headingSize, 18, 120)),
    posX: Number(readClamped(raw.posX, fallback.posX, 5, 95).toFixed(1)),
    posY: Number(readClamped(raw.posY, fallback.posY, 4, 92).toFixed(1)),
  };
}

function loadPersistedStudioTexts(): StudioOverlayTextMap {
  try {
    const serializedV2 = window.localStorage.getItem(STUDIO_TEXT_STORAGE_KEY);
    if (serializedV2) {
      const parsed: unknown = JSON.parse(serializedV2);
      if (isRecord(parsed)) {
        const redLivestream = sanitizeStudioTextEntry(
          parsed.redLivestream,
          DEFAULT_STUDIO_TEXT_MAP.redLivestream
        );
        const isUnmodifiedRedDefault =
          redLivestream.eyebrow === 'Luxury 3D Studio Stage' &&
          redLivestream.heading === 'S - W O R L D   0 0 1' &&
          redLivestream.font === 'cinzel' &&
          redLivestream.eyebrowSize === 12 &&
          redLivestream.headingSize === 64 &&
          redLivestream.posX === 50 &&
          redLivestream.posY === 13;
        return {
          greek: sanitizeStudioTextEntry(parsed.greek, DEFAULT_STUDIO_TEXT_MAP.greek),
          redLivestream: isUnmodifiedRedDefault
            ? DEFAULT_STUDIO_TEXT_MAP.redLivestream
            : redLivestream,
        };
      }
    }

    // One-time migration from legacy single-text storage into Greek Studio
    const serializedLegacy = window.localStorage.getItem(STUDIO_TEXT_STORAGE_KEY_LEGACY);
    if (serializedLegacy) {
      const parsedLegacy: unknown = JSON.parse(serializedLegacy);
      if (isRecord(parsedLegacy)) {
        return {
          greek: sanitizeStudioTextEntry(parsedLegacy, DEFAULT_STUDIO_TEXT_MAP.greek),
          redLivestream: DEFAULT_STUDIO_TEXT_MAP.redLivestream,
        };
      }
    }
  } catch (error) {
    console.error('Unable to read saved studio title text.', error);
  }
  return DEFAULT_STUDIO_TEXT_MAP;
}

export default function App() {
  const [studioState, setStudioState] = useState<LuxuryStudioState>(loadPersistedStudioState);
  const [fps, setFps] = useState<number | null>(null);
  const [studioTexts, setStudioTexts] = useState<StudioOverlayTextMap>(loadPersistedStudioTexts);
  const [textDragMode, setTextDragMode] = useState(false);
  const [theme, setTheme] = useState<UiTheme>(loadPersistedTheme);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [titleVisible, setTitleVisible] = useState(true);
  const [allUiHidden, setAllUiHidden] = useState(false);
  const [showRestoreHint, setShowRestoreHint] = useState(false);
  const stageMainRef = useRef<HTMLElement>(null);
  const textDraggingRef = useRef(false);
  const [audioAnalyzer, setAudioAnalyzer] = useState<AudioAnalyzer | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioListening, setAudioListening] = useState(false);
  const [audioAnalysis, setAudioAnalysis] = useState<AudioAnalysisFrame | null>(null);
  const [peakDropTriggerId, setPeakDropTriggerId] = useState(0);

  const handleTriggerBrightPeak = useCallback(() => {
    setPeakDropTriggerId((id) => id + 1);
  }, []);

  const handlePeakDropComplete = useCallback(() => {
    setStudioState((prev) => (prev.level === 'bright' ? { ...prev, level: 'dark' } : prev));
  }, []);

  const manualSnapshotRef = useRef<{
    vibe: LightingVibe;
    level: LightLevel;
  } | null>(null);
  const lastVibeJumpRef = useRef(0);
  const lastLevelJumpRef = useRef(0);
  const levelDirectorRef = useRef<{
    initialized: boolean;
    shortEnergy: number;
    longEnergy: number;
    activeLevel: LightLevel;
    lastFrameMs: number;
  }>({ initialized: false, shortEnergy: 0, longEnergy: 0, activeLevel: 'bright', lastFrameMs: 0 });
  const dropLevelActiveRef = useRef(false);
  const lastBeatVibeRef = useRef(-1);
  const lastPhaseRef = useRef<AudioAnalysisFrame['phase']>('intro');
  const vibeCycleIndexRef = useRef(0);
  const autoJumpActiveRef = useRef(false);
  const lastPresetRef = useRef(studioState.audioProfile.preset);
  const studioStateRef = useRef(studioState);
  studioStateRef.current = studioState;

  const autoJumpActive =
    studioState.audioSyncOn &&
    audioListening &&
    (studioState.audioProfile.preset === 'cinematicContrast' ||
      studioState.audioProfile.preset === 'stageGroove');

  useEffect(() => {
    const presetChanged = studioState.audioProfile.preset !== lastPresetRef.current;
    if (autoJumpActive && !autoJumpActiveRef.current) {
      // Save manual vibe & level before automatic beat mode starts updating them
      // Note: NEVER override the user's fadeDurationMs (ms delay setting)
      manualSnapshotRef.current = {
        vibe: studioStateRef.current.vibe,
        level: studioStateRef.current.level,
      };
      lastVibeJumpRef.current = 0;
      lastLevelJumpRef.current = 0;
      lastBeatVibeRef.current = -1;
      dropLevelActiveRef.current = false;
    } else if (!autoJumpActive && autoJumpActiveRef.current) {
      // Restore manual vibe & level when disabling sync, pausing, or returning to Default.
      // Reset both EMA samples so stale pre-pause energy cannot influence the next run.
      levelDirectorRef.current.initialized = false;
      levelDirectorRef.current.shortEnergy = 0;
      levelDirectorRef.current.longEnergy = 0;
      levelDirectorRef.current.lastFrameMs = 0;
      const snapshot = manualSnapshotRef.current;
      manualSnapshotRef.current = null;
      dropLevelActiveRef.current = false;
      if (snapshot) {
        setStudioState((prev) => ({
          ...prev,
          vibe: snapshot.vibe,
          level: snapshot.level,
        }));
      }
    } else if (
      autoJumpActive &&
      presetChanged &&
      studioState.audioProfile.preset !== 'stageGroove' &&
      dropLevelActiveRef.current
    ) {
      // Leaving Linh hoạt while in Drop must restore the user's manual level immediately
      dropLevelActiveRef.current = false;
      const savedLevel = manualSnapshotRef.current?.level;
      if (savedLevel) {
        setStudioState((prev) => ({ ...prev, level: savedLevel }));
      }
    }
    lastPresetRef.current = studioState.audioProfile.preset;
    autoJumpActiveRef.current = autoJumpActive;
  }, [autoJumpActive, studioState.audioProfile.preset]);

  const handleAudioPlaybackChange = useCallback((playing: boolean) => {
    setAudioPlaying(playing);
  }, []);

  const handleAudioAnalysis = useCallback((analysis: AudioAnalysisFrame) => {
    setAudioAnalysis({ ...analysis });

    const current = studioStateRef.current;
    const preset = current.audioProfile.preset;
    if (
      !current.audioSyncOn ||
      !autoJumpActiveRef.current ||
      (preset !== 'cinematicContrast' && preset !== 'stageGroove')
    ) {
      return;
    }

    const now = performance.now();
    const smoothVibes: LightingVibe[] = ['warm', 'neutral', 'cool', 'sunset'];
    const dynamicVibes: LightingVibe[] = ['cool', 'warm', 'sunset', 'neutral'];

    let nextVibe: LightingVibe | null = null;
    let nextLevel: LightLevel | null = null;

    if (preset === 'cinematicContrast') {
      // Êm dịu — slow vibe shift (>= 4000ms cooldown), never changes Cường độ tổng
      const phaseChanged = analysis.phase !== lastPhaseRef.current;
      const beatReady =
        analysis.beatCount > 0 &&
        analysis.beatCount !== lastBeatVibeRef.current &&
        analysis.beatCount % 8 === 0;
      if (now - lastVibeJumpRef.current >= 4000 && (phaseChanged || beatReady)) {
        vibeCycleIndexRef.current = (vibeCycleIndexRef.current + 1) % smoothVibes.length;
        const targetVibe = smoothVibes[vibeCycleIndexRef.current];
        if (targetVibe !== current.vibe) {
          nextVibe = targetVibe;
          lastVibeJumpRef.current = now;
          lastBeatVibeRef.current = analysis.beatCount;
        }
      }
    } else {
      // Linh hoạt — vibe shift on strong bar beats (>= 1800ms cooldown)
      const strongBarBeat =
        analysis.beatCount > 0 &&
        analysis.beatCount !== lastBeatVibeRef.current &&
        analysis.beatCount % 4 === 0;
      if (now - lastVibeJumpRef.current >= 1800 && strongBarBeat) {
        vibeCycleIndexRef.current = (vibeCycleIndexRef.current + 1) % dynamicVibes.length;
        const targetVibe = dynamicVibes[vibeCycleIndexRef.current];
        if (targetVibe !== current.vibe) {
          nextVibe = targetVibe;
          lastVibeJumpRef.current = now;
          lastBeatVibeRef.current = analysis.beatCount;
        }
      }

      // Two-layer energy director: short EMA detects break/drop timing; long EMA
      // identifies the music section. It only controls the 3 overall level states.
      const director = levelDirectorRef.current;
      const elapsedFrameMs = director.initialized
        ? clamp(now - director.lastFrameMs, 16, 1000)
        : 16;
      const instantEnergy = clamp01(
        0.48 * analysis.rmsEnvelope +
          0.34 * analysis.bass +
          0.18 * analysis.energy
      );
      const shortAlpha = emaAlpha(SHORT_ENERGY_RESPONSE_MS, elapsedFrameMs);
      const longAlpha = emaAlpha(LONG_ENERGY_RESPONSE_MS, elapsedFrameMs);
      if (!director.initialized) {
        director.shortEnergy = instantEnergy;
        director.longEnergy = instantEnergy;
        director.initialized = true;
        director.activeLevel = current.level;
      } else {
        director.shortEnergy += (instantEnergy - director.shortEnergy) * shortAlpha;
        director.longEnergy += (instantEnergy - director.longEnergy) * longAlpha;
      }
      director.lastFrameMs = now;

      const shortEnergy = clamp01(director.shortEnergy);
      const longEnergy = clamp01(director.longEnergy);
      const energyDelta = shortEnergy - longEnergy;
      const activeLevel = director.activeLevel;

      let targetLevel: LightLevel;
      if (activeLevel === 'bright') {
        // Bright has the 0.50 lower hysteresis boundary.
        targetLevel =
          longEnergy >= 0.50
            ? 'bright'
            : longEnergy >= 0.30
              ? 'medium'
              : 'dark';
      } else if (activeLevel === 'medium') {
        // Medium rises to bright at 0.58 and falls to dark below 0.23.
        targetLevel =
          longEnergy >= 0.58 ||
          (shortEnergy >= 0.68 && energyDelta > 0.16)
            ? 'bright'
            : longEnergy >= 0.23
              ? 'medium'
              : 'dark';
      } else {
        // Dark rises to medium at 0.30 and can jump bright only on a clear burst.
        targetLevel =
          longEnergy >= 0.58 ||
          (shortEnergy >= 0.68 && energyDelta > 0.16)
            ? 'bright'
            : longEnergy >= 0.30
              ? 'medium'
              : 'dark';
      }

      // A sudden break/stop is the only normal level change that may bypass cooldown.
      const suddenDrop = energyDelta < -0.18;
      const cooldown = clamp(
        AUTO_LEVEL_COOLDOWN_MS,
        AUTO_LEVEL_COOLDOWN_MIN_MS,
        AUTO_LEVEL_COOLDOWN_MAX_MS
      );
      const canChange = targetLevel !== activeLevel &&
        (suddenDrop || now - lastLevelJumpRef.current >= cooldown);

      if (canChange) {
        director.activeLevel = targetLevel;
        dropLevelActiveRef.current = targetLevel === 'bright';
        lastLevelJumpRef.current = now;
        nextLevel = targetLevel;
      }
    }

    lastPhaseRef.current = analysis.phase;

    if (nextVibe !== null || nextLevel !== null) {
      setStudioState((prev) => ({
        ...prev,
        ...(nextVibe !== null ? { vibe: nextVibe } : {}),
        ...(nextLevel !== null ? { level: nextLevel } : {}),
      }));
    }
  }, []);

  const handleQuickPlayToggle = useCallback(async () => {
    if (!audioAnalyzer) return;
    if (!audioAnalyzer.hasTrack) {
      setControlsVisible(true);
      return;
    }
    if (audioPlaying) {
      audioAnalyzer.pause();
    } else {
      try {
        await audioAnalyzer.play();
      } catch {
        setControlsVisible(true);
      }
    }
  }, [audioAnalyzer, audioPlaying]);

  const handleReset = useCallback(() => {
    manualSnapshotRef.current = null;
    setStudioState((prev) => ({
      ...INITIAL_STUDIO_STATE,
      activeScene: prev.activeScene,
    }));
  }, []);

  const handleSelectScene = useCallback((scene: StudioSceneId) => {
    setStudioState((prev) => (prev.activeScene === scene ? prev : { ...prev, activeScene: scene }));
  }, []);

  const handleUpdateActiveStudioText = useCallback((nextText: StudioOverlayText) => {
    const activeScene = studioStateRef.current.activeScene;
    setStudioTexts((prev) => ({ ...prev, [activeScene]: nextText }));
  }, []);

  const handleResetActiveStudioText = useCallback(() => {
    const activeScene = studioStateRef.current.activeScene;
    setStudioTexts((prev) => ({ ...prev, [activeScene]: DEFAULT_STUDIO_TEXT_MAP[activeScene] }));
  }, []);

  const handleStageTextPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!textDragMode) return;
      event.preventDefault();
      event.stopPropagation();
      textDraggingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [textDragMode]
  );

  const handleStageTextPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!textDraggingRef.current || !stageMainRef.current) return;
      const rect = stageMainRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const posX = Number(
        clamp(((event.clientX - rect.left) / rect.width) * 100, 5, 95).toFixed(1)
      );
      const posY = Number(
        clamp(((event.clientY - rect.top) / rect.height) * 100, 4, 92).toFixed(1)
      );
      const activeScene = studioStateRef.current.activeScene;
      setStudioTexts((prev) => ({
        ...prev,
        [activeScene]: {
          ...prev[activeScene],
          posX,
          posY,
        },
      }));
    },
    []
  );

  const handleStageTextPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!textDraggingRef.current) return;
    textDraggingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const hideAllUi = useCallback(() => {
    setTextDragMode(false);
    setAllUiHidden(true);
    setShowRestoreHint(true);
  }, []);

  const restoreAllUi = useCallback(() => {
    setAllUiHidden(false);
    setShowRestoreHint(false);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STUDIO_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  useEffect(() => {
    if (!showRestoreHint) return;
    const timer = window.setTimeout(() => setShowRestoreHint(false), 2400);
    return () => window.clearTimeout(timer);
  }, [showRestoreHint]);

  useEffect(() => {
    if (!allUiHidden) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        restoreAllUi();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [allUiHidden, restoreAllUi]);

  useEffect(() => {
    const analyzer = new AudioAnalyzer();
    setAudioAnalyzer(analyzer);
    return () => {
      analyzer.dispose();
    };
  }, []);

  // Keep lighting-sync permanently enabled (Always-On Audio Reactive Lighting).
  useEffect(() => {
    if (!studioState.audioSyncOn) {
      setStudioState((prev) => (prev.audioSyncOn ? prev : { ...prev, audioSyncOn: true }));
    }
  }, [studioState.audioSyncOn]);

  // Mirror the listener's active-source + Tracks playback state so the
  // canvas wake and quick play button stay accurate for ANY live source
  // (Tracks, Tab/System, input, mic), even while the console is hidden.
  useEffect(() => {
    if (!audioAnalyzer) {
      setAudioListening(false);
      setAudioPlaying(false);
      return;
    }
    const sync = () => {
      const snapshot = audioAnalyzer.getListenerSnapshot();
      setAudioListening(snapshot.isListening);
      setAudioPlaying(snapshot.trackPlaying);
    };
    sync();
    return audioAnalyzer.subscribeListener(sync);
  }, [audioAnalyzer]);

  // No live source -> clear telemetry so the UI never shows stale levels.
  useEffect(() => {
    if (!audioListening) setAudioAnalysis(null);
  }, [audioListening]);

  useEffect(() => {
    if (!studioState.autoCycleOn) return;

    let presetIndex = 0;
    const intervalId = window.setInterval(() => {
      const preset = AUTO_LIGHTING_SEQUENCE[presetIndex];
      presetIndex = (presetIndex + 1) % AUTO_LIGHTING_SEQUENCE.length;
      setStudioState((prev) => (prev.autoCycleOn ? { ...prev, ...preset } : prev));
    }, 3600);

    return () => window.clearInterval(intervalId);
  }, [studioState.autoCycleOn]);

  useEffect(() => {
    const saveState = () => {
      window.clearTimeout(timeoutId);
      try {
        window.localStorage.setItem(
          STUDIO_STATE_STORAGE_KEY,
          JSON.stringify(studioState)
        );
      } catch (error) {
        console.error('Unable to save studio lighting settings locally.', error);
      }
    };
    const timeoutId = window.setTimeout(saveState, 150);
    window.addEventListener('pagehide', saveState);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('pagehide', saveState);
    };
  }, [studioState]);

  useEffect(() => {
    const saveTexts = () => {
      window.clearTimeout(timeoutId);
      try {
        window.localStorage.setItem(STUDIO_TEXT_STORAGE_KEY, JSON.stringify(studioTexts));
      } catch (error) {
        console.error('Unable to save studio title text locally.', error);
      }
    };
    const timeoutId = window.setTimeout(saveTexts, 150);
    window.addEventListener('pagehide', saveTexts);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('pagehide', saveTexts);
    };
  }, [studioTexts]);

  const activeStudioText = studioTexts[studioState.activeScene];

  return (
    <div className="studio-marble-backdrop flex h-dvh w-screen flex-col-reverse overflow-hidden font-sans text-slate-800 transition-colors duration-200 select-none dark:text-slate-100 lg:flex-row">
      {!allUiHidden && controlsVisible && (
        <aside
          aria-label="Bảng điều khiển studio"
          className="z-20 flex h-[48dvh] w-full shrink-0 flex-col border-t border-slate-900/10 bg-white/75 shadow-[0_-8px_30px_rgba(15,23,42,0.06)] backdrop-blur-2xl dark:border-white/10 dark:bg-slate-900/80 dark:shadow-[0_-8px_30px_rgba(0,0,0,0.4)] lg:h-full lg:w-[392px] lg:border-t-0 lg:border-r lg:shadow-[12px_0_40px_rgba(15,23,42,0.06)] lg:dark:shadow-[12px_0_40px_rgba(0,0,0,0.4)] xl:w-[416px]"
        >
          <LightingConsole
            visible={controlsVisible}
            state={studioState}
            onChange={setStudioState}
            onReset={handleReset}
            titleText={activeStudioText}
            onTitleTextChange={handleUpdateActiveStudioText}
            onResetTitleText={handleResetActiveStudioText}
            textDragMode={textDragMode}
            onToggleTextDragMode={() => {
              setTitleVisible(true);
              setTextDragMode((prev) => !prev);
            }}
            fps={fps}
            audioAnalyzer={audioAnalyzer}
            audioAnalysis={audioAnalysis}
            audioListening={audioListening}
            onAudioAnalysis={handleAudioAnalysis}
            onAudioPlaybackChange={handleAudioPlaybackChange}
            onRequestClose={() => setControlsVisible(false)}
            onTriggerBrightPeak={handleTriggerBrightPeak}
            onSceneChange={handleSelectScene}
          />
        </aside>
      )}

      <main
        ref={stageMainRef}
        onDoubleClick={() => {
          if (allUiHidden) restoreAllUi();
        }}
        className="relative h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden bg-[#f8f9fb] dark:bg-slate-950"
      >
        <div className="h-full w-full">
          <StudioCanvas
            studioState={studioState}
            onFpsUpdate={setFps}
            audioAnalyzer={audioAnalyzer}
            audioListening={audioListening}
            onAudioAnalysis={handleAudioAnalysis}
            peakDropTriggerId={peakDropTriggerId}
            onPeakDropComplete={handlePeakDropComplete}
          />
        </div>

        {studioState.activeScene === 'redLivestream' && studioState.redCinematicFx && (
          <div className="red-cinematic-fx" aria-hidden="true">
            <div className="red-cinematic-vignette" />
            <div className="red-cinematic-grain" />
          </div>
        )}

        {!allUiHidden && titleVisible && (activeStudioText.eyebrow || activeStudioText.heading) && (() => {
          const lightInk =
            studioState.level === 'dark' || studioState.activeScene === 'redLivestream';
          const fontFamily = STUDIO_TEXT_FONT_FAMILIES[activeStudioText.font];
          const align =
            activeStudioText.posX < 34
              ? 'left'
              : activeStudioText.posX > 66
                ? 'right'
                : 'center';
          const itemsAlign =
            align === 'left'
              ? 'items-start'
              : align === 'right'
                ? 'items-end'
                : 'items-center';
          return (
            <div
              onPointerDown={handleStageTextPointerDown}
              onPointerMove={handleStageTextPointerMove}
              onPointerUp={handleStageTextPointerUp}
              onPointerCancel={handleStageTextPointerUp}
              style={{
                left: `${activeStudioText.posX}%`,
                top: `${activeStudioText.posY}%`,
                transform: `translate(-${activeStudioText.posX}%, -${activeStudioText.posY}%)`,
                textAlign: align,
                fontFamily,
              }}
              className={`absolute z-10 flex max-w-[92%] select-none flex-col px-3 py-1.5 transition-shadow ${itemsAlign} ${
                textDragMode
                  ? 'pointer-events-auto cursor-move touch-none rounded-2xl border border-dashed border-amber-400/90 bg-slate-950/20 ring-2 ring-amber-400/35 backdrop-blur-[2px]'
                  : 'pointer-events-none'
              }`}
            >
              {textDragMode && (
                <span className="mb-1 rounded-md bg-amber-500 px-1.5 py-0.5 font-sans text-[10px] font-bold tracking-wide text-slate-950 shadow-sm">
                  Kéo để đặt vị trí · X {Math.round(activeStudioText.posX)}% · Y {Math.round(activeStudioText.posY)}%
                </span>
              )}
              {activeStudioText.eyebrow && (
                <span
                  style={{
                    fontSize: `min(${activeStudioText.eyebrowSize}px, ${Math.max(9, Number((activeStudioText.eyebrowSize * 0.34).toFixed(2)))}vw)`,
                  }}
                  className={`max-w-[min(90vw,44rem)] font-medium uppercase leading-snug tracking-[0.38em] ${
                    lightInk
                      ? 'text-[#fff4e8]/85 drop-shadow-[0_1px_10px_rgba(0,0,0,0.65)]'
                      : 'text-slate-900/75 drop-shadow-[0_1px_8px_rgba(255,255,255,0.85)]'
                  }`}
                >
                  {activeStudioText.eyebrow}
                </span>
              )}
              {activeStudioText.heading && (
                <h1
                  style={{
                    fontSize: `min(${activeStudioText.headingSize}px, ${Math.max(14, Number((activeStudioText.headingSize * 0.145).toFixed(2)))}vw)`,
                  }}
                  className={`mt-1 max-w-[min(92vw,72rem)] whitespace-nowrap font-medium leading-none tracking-[0.14em] ${
                    lightInk
                      ? 'text-[#fff8f0] drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]'
                      : 'text-[#260609]/90 drop-shadow-[0_1px_12px_rgba(255,255,255,0.45)]'
                  }`}
                >
                  {activeStudioText.heading}
                </h1>
              )}
            </div>
          );
        })()}

        {!allUiHidden ? (
          <div className="absolute right-3 top-3 z-30 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-end gap-1.5 sm:right-5 sm:top-4 sm:gap-2">
            <button
              type="button"
              onClick={handleQuickPlayToggle}
              aria-pressed={audioPlaying}
              title={
                audioAnalyzer?.hasTrack
                  ? audioPlaying
                    ? 'Tạm dừng nhạc'
                    : 'Phát nhạc đồng bộ đèn'
                  : 'Mở bảng điều khiển để chọn file nhạc/video'
              }
              className={`flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-2 text-xs font-semibold shadow-sm backdrop-blur-md transition-all active:scale-[0.98] sm:px-3 ${
                audioPlaying
                  ? 'border-amber-500/70 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-slate-900/10 bg-white/80 text-slate-700 hover:bg-white hover:text-slate-900 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              {audioPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>{audioPlaying ? 'Tạm dừng' : 'Phát nhạc'}</span>
            </button>

            <button
              type="button"
              onClick={() => setControlsVisible((visible) => !visible)}
              aria-expanded={controlsVisible}
              aria-controls="lighting-console"
              title={controlsVisible ? 'Ẩn bảng điều khiển' : 'Hiện bảng điều khiển'}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition-all hover:bg-white hover:text-slate-900 active:scale-[0.98] dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white sm:px-3"
            >
              {controlsVisible ? (
                <PanelLeftClose className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
              ) : (
                <PanelLeftOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              )}
              <span className="hidden sm:inline">{controlsVisible ? 'Ẩn bảng' : 'Mở bảng'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTitleVisible((visible) => !visible)}
              aria-pressed={!titleVisible}
              title={titleVisible ? 'Ẩn chữ tiêu đề' : 'Hiện chữ tiêu đề'}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition-all hover:bg-white hover:text-slate-900 active:scale-[0.98] dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white sm:px-3"
            >
              <Type className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
              <span className="hidden sm:inline">{titleVisible ? 'Ẩn chữ' : 'Hiện chữ'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-md transition-all hover:bg-white hover:text-slate-900 active:scale-[0.98] dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white sm:px-3"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
            </button>

            <button
              type="button"
              onClick={hideAllUi}
              title="Ẩn toàn bộ UI (Nhấn Esc hoặc chạm đúp để hiện lại)"
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-sm backdrop-blur-md transition-all hover:bg-slate-800 active:scale-[0.98] dark:border-amber-400/30 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              <EyeOff className="h-3.5 w-3.5" />
              <span>Hide all UI</span>
            </button>
          </div>
        ) : (
          <>
            {/* Invisible corner hover/focus trigger so pure full-screen captures show zero UI when idle */}
            <div className="group absolute right-0 top-0 z-40 p-4">
              <button
                type="button"
                onClick={restoreAllUi}
                title="Hiện lại toàn bộ UI (Esc)"
                aria-label="Hiện lại toàn bộ UI"
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900/15 bg-white/90 px-3 py-2 text-xs font-semibold text-slate-800 opacity-0 shadow-md backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 dark:border-white/15 dark:bg-slate-900/90 dark:text-slate-100"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Hiện UI</span>
              </button>
            </div>

            {showRestoreHint && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none fixed bottom-5 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white/85 px-4 py-2 text-xs font-medium text-slate-800 shadow-lg backdrop-blur-md dark:border-white/15 dark:bg-slate-900/85 dark:text-slate-100"
              >
                Đã ẩn toàn bộ UI · Nhấn Esc hoặc chạm đúp để hiện lại
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
