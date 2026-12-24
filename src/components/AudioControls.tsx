import React, { useCallback, useEffect, useState } from 'react';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import { AudioAnalysisFrame, LuxuryStudioState } from '../types';

interface AudioControlsProps {
  analyzer: AudioAnalyzer;
  state: LuxuryStudioState;
  onChange: (updater: (previous: LuxuryStudioState) => LuxuryStudioState) => void;
  analysis: AudioAnalysisFrame | null;
  onAnalysisUpdate: (analysis: AudioAnalysisFrame) => void;
  onPlaybackChange: (playing: boolean) => void;
}

interface PlayerStatus {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  error: string | null;
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function getPlaybackError(mediaError: MediaError | null) {
  if (!mediaError) return 'Không thể phát file âm thanh này trong trình duyệt.';
  if (mediaError.code === MediaError.MEDIA_ERR_ABORTED) return 'Phát âm thanh đã bị hủy.';
  if (mediaError.code === MediaError.MEDIA_ERR_NETWORK) return 'Không thể đọc dữ liệu file âm thanh.';
  if (mediaError.code === MediaError.MEDIA_ERR_DECODE) return 'Trình duyệt không giải mã được định dạng âm thanh.';
  return 'Định dạng âm thanh này không được trình duyệt hỗ trợ.';
}

export const AudioControls: React.FC<AudioControlsProps> = ({
  analyzer,
  state,
  onChange,
  analysis,
  onAnalysisUpdate,
  onPlaybackChange,
}) => {
  const [status, setStatus] = useState<PlayerStatus>({
    currentTime: 0,
    duration: 0,
    isPlaying: false,
    error: null,
  });

  const updateStatus = useCallback(() => {
    const audio = analyzer.mediaElement;
    const isPlaying = !audio.paused && !audio.ended;
    setStatus({
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      isPlaying,
      error: audio.error ? getPlaybackError(audio.error) : null,
    });
    onPlaybackChange(isPlaying);
  }, [analyzer, onPlaybackChange]);

  useEffect(() => {
    const audio = analyzer.mediaElement;
    const events = ['loadedmetadata', 'timeupdate', 'seeked', 'play', 'pause', 'ended', 'error'];
    events.forEach((eventName) => audio.addEventListener(eventName, updateStatus));
    updateStatus();
    return () => {
      events.forEach((eventName) => audio.removeEventListener(eventName, updateStatus));
    };
  }, [analyzer, onPlaybackChange, updateStatus]);

  useEffect(() => {
    analyzer.setSensitivity(state.audioSensitivity);
    analyzer.setSmoothing(state.audioSmoothing);
  }, [analyzer, state.audioSensitivity, state.audioSmoothing]);

  const loadTrack = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    try {
      analyzer.loadFile(file);
      setStatus({ currentTime: 0, duration: 0, isPlaying: false, error: null });
      onAnalysisUpdate(analyzer.sample(performance.now()));
      onPlaybackChange(false);
    } catch (error) {
      setStatus((previous) => ({
        ...previous,
        error: error instanceof Error ? error.message : 'Không thể mở file âm thanh.',
      }));
    }
  };

  const play = async () => {
    try {
      await analyzer.play();
      setStatus((previous) => ({ ...previous, error: null }));
    } catch (error) {
      setStatus((previous) => ({
        ...previous,
        error: error instanceof Error ? error.message : 'Không thể phát file âm thanh.',
      }));
    }
  };

  return (
    <details className="border-t border-slate-800 pt-2">
      <summary className="cursor-pointer text-xs font-semibold text-sky-200">
        Tự động theo nhạc
      </summary>
      <div className="mt-2 flex flex-col gap-2 rounded-xl border border-slate-700/70 bg-slate-950/40 p-2.5">
        <label
          title={analyzer.currentTrackName || 'Chọn file nhạc'}
          className="flex cursor-pointer items-center justify-center rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          <span className="max-w-full truncate">
            {analyzer.currentTrackName || 'Chọn file nhạc'}
          </span>
          <input
            type="file"
            accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
            aria-label="Chọn file âm thanh"
            onChange={loadTrack}
            className="sr-only"
          />
        </label>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={play}
            disabled={!analyzer.hasTrack || status.isPlaying}
            className="rounded-md bg-sky-500/20 px-2 py-1 text-xs text-sky-200 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Phát
          </button>
          <button
            type="button"
            onClick={() => analyzer.pause()}
            disabled={!analyzer.hasTrack || !status.isPlaying}
            className="rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Tạm dừng
          </button>
          <button
            type="button"
            onClick={() => {
              analyzer.stop();
              updateStatus();
            }}
            disabled={!analyzer.hasTrack}
            className="rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Dừng
          </button>
          <span className="ml-auto text-[10px] font-mono text-slate-400">
            {formatTime(status.currentTime)} / {formatTime(status.duration)}
          </span>
        </div>

        <input
          type="range"
          aria-label="Tiến trình âm thanh"
          min={0}
          max={Math.max(status.duration, 0.1)}
          step={0.1}
          value={Math.min(status.currentTime, Math.max(status.duration, 0.1))}
          disabled={!status.duration}
          onChange={(event) => analyzer.seekTo(Number(event.target.value))}
          className="w-full accent-sky-400 disabled:opacity-40"
        />

        <label className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/70 px-2 py-1.5 text-xs text-slate-200">
          <span>Đồng bộ ánh sáng</span>
          <input
            type="checkbox"
            aria-label="Bật tự động theo nhạc"
            checked={state.audioSyncOn}
            onChange={(event) =>
              onChange((previous) => ({ ...previous, audioSyncOn: event.target.checked }))
            }
            className="accent-sky-400"
          />
        </label>

        <label className="flex flex-col gap-1 text-[10px] text-slate-300">
          <span className="flex justify-between">
            <span>Độ nhạy Beat/Bass</span>
            <output>{state.audioSensitivity.toFixed(1)}x</output>
          </span>
          <input
            type="range"
            aria-label="Độ nhạy beat và bass"
            min={0.5}
            max={2.5}
            step={0.1}
            value={state.audioSensitivity}
            onChange={(event) =>
              onChange((previous) => ({
                ...previous,
                audioSensitivity: Number(event.target.value),
              }))
            }
            className="w-full accent-sky-400"
          />
        </label>

        <label className="flex flex-col gap-1 text-[10px] text-slate-300">
          <span className="flex justify-between">
            <span>Độ mượt</span>
            <output>{state.audioSmoothing}%</output>
          </span>
          <input
            type="range"
            aria-label="Độ mượt âm thanh"
            min={0}
            max={100}
            step={1}
            value={state.audioSmoothing}
            onChange={(event) =>
              onChange((previous) => ({
                ...previous,
                audioSmoothing: Number(event.target.value),
              }))
            }
            className="w-full accent-sky-400"
          />
        </label>

        <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-2 py-1.5 text-[10px] text-slate-300">
          <span>BPM <strong className="font-mono text-sky-200">{analysis?.bpm ?? '--'}</strong></span>
          <span>Beat <strong className="font-mono text-sky-200">{analysis?.beatCount ?? 0}</strong></span>
          <span className="flex items-center gap-1.5" aria-label="Mức âm lượng">
            VU
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-700">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-[width] duration-100"
                style={{ width: `${Math.round((analysis?.rms ?? 0) * 100)}%` }}
              />
            </span>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-[9px] text-slate-400" aria-label="Mức các dải tần">
          {[
            { label: 'Bass', value: analysis?.bass ?? 0 },
            { label: 'Mid', value: analysis?.mid ?? 0 },
            { label: 'Treble', value: analysis?.treble ?? 0 },
          ].map((band) => (
            <span key={band.label} title={`${band.label}: ${Math.round(band.value * 100)}%`}>
              <span className="mb-0.5 block">{band.label}</span>
              <span className="block h-1 overflow-hidden rounded-full bg-slate-700">
                <span
                  className="block h-full rounded-full bg-sky-400 transition-[width] duration-100"
                  style={{ width: `${Math.round(Math.min(1, band.value) * 100)}%` }}
                />
              </span>
            </span>
          ))}
        </div>

        {status.error && (
          <p role="alert" className="text-[10px] leading-relaxed text-rose-300">
            {status.error}
          </p>
        )}
        <p className="text-[9px] leading-relaxed text-slate-500">
          Khi bật, bass/mid/treble tự điều phối nhóm đèn và độ sáng; dừng nhạc sẽ fade về chỉnh tay.
          File chỉ phát trên thiết bị này; BPM là ước lượng theo bản nhạc.
        </p>
      </div>
    </details>
  );
};
