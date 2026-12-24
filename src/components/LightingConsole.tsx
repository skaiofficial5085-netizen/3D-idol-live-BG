import React from 'react';
import { Sun, Camera, Layers, RotateCcw, Check, Power } from 'lucide-react';
import { LuxuryStudioState, CameraPreset } from '../types';

interface LightingConsoleProps {
  state: LuxuryStudioState;
  onChange: (updater: (prev: LuxuryStudioState) => LuxuryStudioState) => void;
  activeCameraPreset: CameraPreset;
  onCameraPresetChange: (preset: CameraPreset) => void;
  onReset: () => void;
  fps: number;
}

export const LightingConsole: React.FC<LightingConsoleProps> = ({
  state,
  onChange,
  activeCameraPreset,
  onCameraPresetChange,
  onReset,
  fps,
}) => {
  const toggleLight = (key: keyof LuxuryStudioState) => {
    onChange((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-3xl bg-slate-900/90 backdrop-blur-xl border border-slate-700/60 rounded-2xl shadow-2xl p-3.5 text-slate-200 select-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Physical Light Switches */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mr-1 flex items-center gap-1">
            <Sun className="w-3.5 h-3.5" />
            Đèn:
          </span>

          <button
            onClick={() => toggleLight('keyLightOn')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              state.keyLightOn
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>Đèn Chính</span>
          </button>

          <button
            onClick={() => toggleLight('rimLightOn')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              state.rimLightOn
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>Đèn Viền</span>
          </button>

          <button
            onClick={() => toggleLight('backdropLightOn')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              state.backdropLightOn
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>Hắt Phông</span>
          </button>

          <button
            onClick={() => toggleLight('lanternLightOn')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              state.lanternLightOn
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Power className="w-3 h-3" />
            <span>Nến Lồng Đèn</span>
          </button>
        </div>

        {/* Camera Angles & FPS */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
            {(
              [
                { id: 'hero', label: 'Chính' },
                { id: 'column', label: 'Cột' },
                { id: 'mantel', label: 'Lò Sưởi' },
                { id: 'wide', label: 'Toàn Cảnh' },
              ] as { id: CameraPreset; label: string }[]
            ).map((cam) => (
              <button
                key={cam.id}
                onClick={() => onCameraPresetChange(cam.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeCameraPreset === cam.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/50 px-2 py-1 rounded-lg">
            {fps} FPS
          </span>

          <button
            onClick={onReset}
            title="Đặt lại mặc định"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
