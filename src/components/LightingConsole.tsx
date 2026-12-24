import React from 'react';
import { Sun, RotateCcw, Power } from 'lucide-react';
import { LuxuryStudioState, CameraPreset, LightingVibe, LightLevel } from '../types';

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

  const setVibe = (vibe: LightingVibe) => {
    onChange((prev) => ({ ...prev, vibe }));
  };

  const setLevel = (level: LightLevel) => {
    onChange((prev) => ({ ...prev, level }));
  };

  return (
    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-4xl bg-slate-900/85 backdrop-blur-xl border border-slate-700/60 rounded-2xl shadow-2xl p-3 text-slate-200 select-none">
      <div className="flex flex-col gap-2.5">
        {/* Top Row: Light Switches & Vibe / Level */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Light Switches */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mr-1 flex items-center gap-1">
              <Sun className="w-3.5 h-3.5" />
              Đèn:
            </span>

            <button
              onClick={() => toggleLight('keyLightOn')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.keyLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Chính</span>
            </button>

            <button
              onClick={() => toggleLight('rimLightOn')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.rimLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Viền</span>
            </button>

            <button
              onClick={() => toggleLight('backdropLightOn')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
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
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.lanternLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Nến</span>
            </button>
          </div>

          {/* Vibe buttons */}
          <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
            {(
              [
                { id: 'warm', label: 'Tông Ấm' },
                { id: 'cool', label: 'Tông Lạnh' },
                { id: 'sunset', label: 'Hoàng Hôn' },
              ] as { id: LightingVibe; label: string }[]
            ).map((v) => (
              <button
                key={v.id}
                onClick={() => setVibe(v.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  state.vibe === v.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Row: Levels, Camera Presets, FPS, Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-800">
          {/* Level buttons */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 font-medium">Cường độ:</span>
            <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
              {(
                [
                  { id: 'dark', label: 'Bóng Tối' },
                  { id: 'medium', label: 'Cân Bằng' },
                  { id: 'bright', label: 'Chiếu Sáng' },
                ] as { id: LightLevel; label: string }[]
              ).map((l) => (
                <button
                  key={l.id}
                  onClick={() => setLevel(l.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    state.level === l.id
                      ? 'bg-slate-700 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Presets & FPS */}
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
    </div>
  );
};
