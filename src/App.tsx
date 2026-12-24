import React, { useState, useCallback, useEffect } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { AudioAnalyzer } from './audio/AudioAnalyzer';
import { StudioCanvas } from './components/StudioCanvas';
import { LightingConsole } from './components/LightingConsole';
import {
  AccentPalette,
  AudioAnalysisFrame,
  LightLevel,
  LightingVibe,
  LuxuryStudioState,
  StudioOverlayText,
} from './types';

const STUDIO_STATE_STORAGE_KEY = 'greek-studio-lighting-state-v1';
const STUDIO_TEXT_STORAGE_KEY = 'greek-studio-overlay-text-v1';
const ZOOM_PRESETS = [50, 75, 100, 125, 150];

const INITIAL_STUDIO_STATE: LuxuryStudioState = {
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
  audioSyncOn: false,
  audioSensitivity: 1,
  audioSmoothing: 58,
  accentLightsOn: false,
  accentPalette: 'bluePink',
  vibe: 'neutral',
  level: 'bright',
};

const INITIAL_STUDIO_TEXT: StudioOverlayText = {
  eyebrow: 'Luxury 3D Studio Stage',
  heading: 'Greek Ionic Columns & Marble Floor',
};

const AUTO_LIGHTING_SEQUENCE: Pick<LuxuryStudioState, 'vibe' | 'level'>[] = [
  { vibe: 'neutral', level: 'bright' },
  { vibe: 'warm', level: 'medium' },
  { vibe: 'cool', level: 'dark' },
  { vibe: 'sunset', level: 'medium' },
];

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
    key: string,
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

  const restoredState: LuxuryStudioState = {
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
    audioSyncOn: readBoolean('audioSyncOn', INITIAL_STUDIO_STATE.audioSyncOn),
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

function loadPersistedStudioText(): StudioOverlayText {
  let serializedText: string | null;
  try {
    serializedText = window.localStorage.getItem(STUDIO_TEXT_STORAGE_KEY);
  } catch (error) {
    console.error('Unable to read saved studio title text.', error);
    return INITIAL_STUDIO_TEXT;
  }
  if (!serializedText) return INITIAL_STUDIO_TEXT;

  let savedText: unknown;
  try {
    savedText = JSON.parse(serializedText);
  } catch (error) {
    console.error('Saved studio title text is not valid JSON.', error);
    return INITIAL_STUDIO_TEXT;
  }
  if (!isRecord(savedText)) {
    console.warn('Saved studio title text has an invalid shape; using defaults.');
    return INITIAL_STUDIO_TEXT;
  }

  const eyebrow = savedText.eyebrow;
  const heading = savedText.heading;
  const isValidEyebrow = typeof eyebrow === 'string' && eyebrow.length <= 48;
  const isValidHeading = typeof heading === 'string' && heading.length <= 80;
  if (!isValidEyebrow || !isValidHeading) {
    console.warn('Some saved studio title text was invalid and has been reset.');
  }
  return {
    eyebrow: isValidEyebrow ? eyebrow : INITIAL_STUDIO_TEXT.eyebrow,
    heading: isValidHeading ? heading : INITIAL_STUDIO_TEXT.heading,
  };
}

export default function App() {
  const [studioState, setStudioState] = useState<LuxuryStudioState>(loadPersistedStudioState);
  const [fps, setFps] = useState<number | null>(null);
  const [studioText, setStudioText] = useState<StudioOverlayText>(loadPersistedStudioText);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [titleVisible, setTitleVisible] = useState(true);
  const [audioAnalyzer, setAudioAnalyzer] = useState<AudioAnalyzer | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioAnalysis, setAudioAnalysis] = useState<AudioAnalysisFrame | null>(null);

  const handleAudioPlaybackChange = useCallback((playing: boolean) => {
    setAudioPlaying(playing);
  }, []);
  const handleAudioAnalysis = useCallback((analysis: AudioAnalysisFrame) => {
    setAudioAnalysis({ ...analysis });
  }, []);

  const handleReset = useCallback(() => {
    setStudioState(INITIAL_STUDIO_STATE);
  }, []);

  useEffect(() => {
    const analyzer = new AudioAnalyzer();
    setAudioAnalyzer(analyzer);
    return () => {
      analyzer.dispose();
    };
  }, []);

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
    const saveText = () => {
      window.clearTimeout(timeoutId);
      try {
        window.localStorage.setItem(STUDIO_TEXT_STORAGE_KEY, JSON.stringify(studioText));
      } catch (error) {
        console.error('Unable to save studio title text locally.', error);
      }
    };
    const timeoutId = window.setTimeout(saveText, 150);
    window.addEventListener('pagehide', saveText);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('pagehide', saveText);
    };
  }, [studioText]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 font-sans select-none">
      <div
        className={`studio-workspace absolute inset-0 flex items-center justify-center ${
          controlsVisible ? 'studio-workspace--panel-open' : ''
        }`}
      >
        {/* 16:9 stage scales into the space reserved beside the floating controls. */}
        <div className="relative w-full max-w-[177.78vh] max-h-[56.25vw] aspect-video overflow-hidden bg-[#f8f9fb] shadow-2xl">
          <StudioCanvas
            studioState={studioState}
            onFpsUpdate={setFps}
            audioAnalyzer={audioAnalyzer}
            audioPlaying={audioPlaying}
            onAudioAnalysis={handleAudioAnalysis}
          />

          {titleVisible && (
            <div className="pointer-events-none absolute left-8 top-6 z-10 flex flex-col">
              {studioText.eyebrow && (
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-amber-600/90">
                  {studioText.eyebrow}
                </span>
              )}
              {studioText.heading && (
                <h1 className="mt-0.5 font-serif text-xl font-normal tracking-wide text-slate-800 sm:text-2xl">
                  {studioText.heading}
                </h1>
              )}
            </div>
          )}

          <div className="absolute right-6 top-5 z-30 flex gap-2">
            <button
              type="button"
              onClick={() => setControlsVisible((visible) => !visible)}
              aria-expanded={controlsVisible}
              aria-controls="lighting-console"
              title={controlsVisible ? 'Ẩn bảng điều khiển' : 'Hiện bảng điều khiển'}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300/80 bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur transition-colors hover:bg-white"
            >
              {controlsVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{controlsVisible ? 'Ẩn điều khiển' : 'Hiện điều khiển'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTitleVisible((visible) => !visible)}
              aria-pressed={!titleVisible}
              title={titleVisible ? 'Ẩn tiêu đề' : 'Hiện tiêu đề'}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300/80 bg-white/85 px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur transition-colors hover:bg-white"
            >
              {titleVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{titleVisible ? 'Ẩn chữ' : 'Hiện chữ'}</span>
            </button>
          </div>
        </div>
      </div>

      <LightingConsole
        visible={controlsVisible}
        state={studioState}
        onChange={setStudioState}
        onReset={handleReset}
        titleText={studioText}
        onTitleTextChange={setStudioText}
        fps={fps}
        audioAnalyzer={audioAnalyzer}
        audioAnalysis={audioAnalysis}
        onAudioAnalysis={handleAudioAnalysis}
        onAudioPlaybackChange={handleAudioPlaybackChange}
        onRequestClose={() => setControlsVisible(false)}
      />
    </div>
  );
}
