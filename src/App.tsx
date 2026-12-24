import React, { useState, useCallback } from 'react';
import { StudioCanvas } from './components/StudioCanvas';
import { LightingConsole } from './components/LightingConsole';
import { LuxuryStudioState, CameraPreset } from './types';

const INITIAL_STUDIO_STATE: LuxuryStudioState = {
  keyLightOn: true,
  rimLightOn: true,
  backdropLightOn: true,
  lanternLightOn: true,
  shadowsEnabled: true,
  vibe: 'warm',
  level: 'bright',
};

export default function App() {
  const [studioState, setStudioState] = useState<LuxuryStudioState>(INITIAL_STUDIO_STATE);
  const [activeCameraPreset, setActiveCameraPreset] = useState<CameraPreset>('hero');
  const [fps, setFps] = useState<number>(60);

  const handleReset = useCallback(() => {
    setStudioState(INITIAL_STUDIO_STATE);
    setActiveCameraPreset('hero');
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none flex items-center justify-center font-sans">
      {/* 16:9 Widescreen Luxury Studio Canvas Wrapper */}
      <div className="relative w-full h-full max-w-[177.78vh] max-h-[56.25vw] aspect-video bg-[#e8ecf0] shadow-2xl overflow-hidden">
        <StudioCanvas
          studioState={studioState}
          activeCameraPreset={activeCameraPreset}
          onFpsUpdate={setFps}
        />

        {/* Minimalist Top Title (No text or people in 3D scene) */}
        <div className="absolute top-6 left-8 z-10 pointer-events-none flex flex-col">
          <span className="text-[10px] font-bold tracking-[0.3em] uppercase text-amber-600/90 font-mono">
            Luxury 3D Studio Stage
          </span>
          <h1 className="font-serif text-xl sm:text-2xl text-slate-800 tracking-wide font-normal mt-0.5">
            Greek Ionic Columns & Marble Floor
          </h1>
        </div>

        {/* Floating Bottom Light Console & Camera Bar */}
        <LightingConsole
          state={studioState}
          onChange={setStudioState}
          activeCameraPreset={activeCameraPreset}
          onCameraPresetChange={setActiveCameraPreset}
          onReset={handleReset}
          fps={fps}
        />
      </div>
    </div>
  );
}
