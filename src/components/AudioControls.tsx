import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  Download,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Upload,
} from 'lucide-react';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import {
  AUDIO_BAND_OPTIONS,
  AUDIO_LIGHT_IDS,
  AUDIO_LIGHT_META,
  AUDIO_PHASE_META,
  AUDIO_PRESET_META,
  DEFAULT_AUDIO_PRESETS,
  createDefaultAudioProfile,
} from '../audio/audioPresets';
import {
  AudioAnalysisFrame,
  AudioAtmosphereConfig,
  AudioBandSource,
  AudioLightChannelConfig,
  AudioLightId,
  AudioPresetId,
  LuxuryStudioState,
} from '../types';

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

const BAND_BADGE_MAP: Record<AudioBandSource, string> = {
  bass: 'B',
  mid: 'M',
  treble: 'T',
  rms: 'R',
  beat: 'Beat',
};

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
  if (mediaError.code === MediaError.MEDIA_ERR_DECODE) {
    return 'Trình duyệt không giải mã được định dạng âm thanh.';
  }
  return 'Định dạng âm thanh này không được trình duyệt hỗ trợ.';
}

function formatDegrees(radians: number) {
  const deg = Math.round((radians * 180) / Math.PI);
  return deg > 0 ? `+${deg}°` : `${deg}°`;
}

function formatSignedPercent(value: number) {
  const pct = Math.round(value * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

function getBlurGlowLabel(supportsShadowBlur: boolean, supportsGlow: boolean) {
  if (supportsShadowBlur && supportsGlow) return 'Blur & Glow';
  if (supportsShadowBlur) return 'Blur bóng VSM';
  if (supportsGlow) return 'Glow & Loang sáng';
  return 'Độ mềm & Loang sáng';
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
  const [convertingVideo, setConvertingVideo] = useState(false);
  const [convertedInfo, setConvertedInfo] = useState<{
    fileName: string;
    downloadUrl: string | null;
  } | null>(null);
  const [selectedLight, setSelectedLight] = useState<AudioLightId>('key');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const audioProfile = state.audioProfile;
  const selectedMeta = AUDIO_LIGHT_META[selectedLight];
  const selectedChannel = audioProfile.channels[selectedLight];
  const phaseInfo = AUDIO_PHASE_META[analysis?.phase ?? 'intro'];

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

  const applyPreset = (presetId: Exclude<AudioPresetId, 'custom'>) => {
    onChange((previous) => ({
      ...previous,
      audioProfile: createDefaultAudioProfile(presetId),
    }));
  };

  const updateAtmosphere = <K extends keyof AudioAtmosphereConfig>(
    key: K,
    value: AudioAtmosphereConfig[K]
  ) => {
    onChange((previous) => ({
      ...previous,
      audioProfile: {
        ...previous.audioProfile,
        preset: 'custom',
        atmosphere: {
          ...previous.audioProfile.atmosphere,
          [key]: value,
        },
      },
    }));
  };

  const updateSelectedChannel = (patch: Partial<AudioLightChannelConfig>) => {
    onChange((previous) => {
      const current = previous.audioProfile.channels[selectedLight];
      const next: AudioLightChannelConfig = { ...current, ...patch };
      if (patch.minLevel !== undefined && next.maxLevel < patch.minLevel) {
        next.maxLevel = patch.minLevel;
      } else if (patch.maxLevel !== undefined && next.minLevel > patch.maxLevel) {
        next.minLevel = patch.maxLevel;
      }
      return {
        ...previous,
        audioProfile: {
          ...previous.audioProfile,
          preset: 'custom',
          channels: {
            ...previous.audioProfile.channels,
            [selectedLight]: next,
          },
        },
      };
    });
  };

  const resetSelectedChannel = () => {
    onChange((previous) => ({
      ...previous,
      audioProfile: {
        ...previous.audioProfile,
        preset: 'custom',
        channels: {
          ...previous.audioProfile.channels,
          [selectedLight]: { ...DEFAULT_AUDIO_PRESETS.luxuryBright.channels[selectedLight] },
        },
      },
    }));
  };

  const loadTrack = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    setConvertingVideo(true);
    setConvertedInfo(null);
    setStatus((previous) => ({ ...previous, error: null }));

    try {
      const result = await analyzer.loadMediaFile(file);
      setStatus({ currentTime: 0, duration: 0, isPlaying: false, error: null });
      onAnalysisUpdate(analyzer.sample(performance.now()));
      onPlaybackChange(false);
      if (result.convertedFromVideo) {
        setConvertedInfo({
          fileName: result.fileName,
          downloadUrl: result.downloadUrl,
        });
      }
    } catch (error) {
      setStatus((previous) => ({
        ...previous,
        error: error instanceof Error ? error.message : 'Không thể mở file âm thanh hoặc video.',
      }));
    } finally {
      setConvertingVideo(false);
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

  const selectedLevel = Math.round((analysis?.channelLevels?.[selectedLight] ?? 0) * 100);

  return (
    <section aria-label="Tự động theo nhạc" className="space-y-2.5">
      <div className="flex items-center justify-between px-0.5">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Đồng Bộ Theo Nhạc & Video
        </h3>
        {audioProfile.preset === 'custom' && (
          <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
            Tự chỉnh
          </span>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-slate-900/8 bg-white/75 p-3 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
        {/* Track selection & playback */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300">
              {convertingVideo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Music className="h-3.5 w-3.5" />
              )}
            </span>
            <div className="min-w-0">
              <span className="block truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                {convertingVideo
                  ? 'Đang tách âm thanh từ video...'
                  : analyzer.currentTrackName || 'Chưa chọn nhạc hoặc video'}
              </span>
              {convertedInfo && !convertingVideo && (
                <span className="block truncate text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                  Đã tự chuyển video sang âm thanh (.wav)
                </span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {convertedInfo?.downloadUrl && !convertingVideo && (
              <a
                href={convertedInfo.downloadUrl}
                download={convertedInfo.fileName}
                title="Tải xuống file âm thanh đã tách (.wav)"
                aria-label="Tải xuống file âm thanh"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-900/10 bg-white text-slate-700 shadow-xs transition-all duration-150 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            )}
            <label
              title={
                analyzer.currentTrackName ||
                'Chọn file nhạc hoặc video (MP3, WAV, MP4, MOV, HEVC...)'
              }
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-all duration-150 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 ${
                convertingVideo
                  ? 'cursor-wait opacity-60'
                  : 'cursor-pointer hover:bg-slate-50 active:scale-[0.98] dark:hover:bg-slate-700'
              }`}
            >
              <Upload className="h-3 w-3" />
              <span>Chọn file</span>
              <input
                type="file"
                disabled={convertingVideo}
                accept=".mp3,.wav,.ogg,.m4a,.aac,.flac,.opus,.weba,.mp4,.mov,.m4v,.mkv,.webm,.avi,.3gp,.ts,.mts,.m2ts,.hevc,audio/*,video/*"
                aria-label="Chọn file âm thanh hoặc video"
                onChange={loadTrack}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={play}
            disabled={convertingVideo || !analyzer.hasTrack || status.isPlaying}
            className="flex cursor-pointer items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            <Play className="h-3 w-3" />
            <span>Phát</span>
          </button>
          <button
            type="button"
            onClick={() => analyzer.pause()}
            disabled={convertingVideo || !analyzer.hasTrack || !status.isPlaying}
            className="flex cursor-pointer items-center gap-1 rounded-xl border border-slate-900/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all duration-150 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Pause className="h-3 w-3" />
            <span>Tạm dừng</span>
          </button>
          <button
            type="button"
            onClick={() => {
              analyzer.stop();
              updateStatus();
            }}
            disabled={convertingVideo || !analyzer.hasTrack}
            className="flex cursor-pointer items-center gap-1 rounded-xl border border-slate-900/10 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all duration-150 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Square className="h-3 w-3" />
            <span>Dừng</span>
          </button>
          <span className="ml-auto font-mono text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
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
          disabled={!status.duration || convertingVideo}
          onChange={(event) => analyzer.seekTo(Number(event.target.value))}
          className="studio-range w-full"
        />

        {/* Master sync toggle */}
        <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-900/8 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-100">
          <span>Đồng bộ ánh sáng theo nhạc</span>
          <input
            type="checkbox"
            aria-label="Bật tự động theo nhạc"
            checked={state.audioSyncOn}
            onChange={(event) =>
              onChange((previous) => ({ ...previous, audioSyncOn: event.target.checked }))
            }
            className="h-4 w-4 accent-slate-900 dark:accent-amber-500"
          />
        </label>

        {/* 3 clean beat lighting modes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Chế độ beat ánh sáng
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {AUDIO_PRESET_META.map((preset) => {
              const isActive = audioProfile.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.desc}
                  aria-pressed={isActive}
                  onClick={() => applyPreset(preset.id)}
                  className={`flex cursor-pointer flex-col items-start gap-1 rounded-xl border px-2.5 py-2 text-left transition-all duration-150 active:scale-[0.98] ${
                    isActive
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-amber-400/70 dark:bg-amber-500 dark:text-slate-950'
                      : 'border-slate-900/10 bg-white/75 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-[11px] font-bold leading-tight">{preset.label}</span>
                  <span
                    className={`line-clamp-2 text-[9px] leading-snug ${
                      isActive
                        ? 'text-slate-300 dark:text-slate-800'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {preset.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Essential 2 sliders: Strength & Smoothing */}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5 rounded-xl border border-slate-900/8 bg-white/65 px-2.5 py-2 text-xs text-slate-700 dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-200">
            <span className="flex justify-between gap-2">
              <span className="font-medium text-slate-600 dark:text-slate-300">Cường độ</span>
              <output className="font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {state.audioSensitivity.toFixed(1)}x
              </output>
            </span>
            <input
              type="range"
              aria-label="Cường độ phản ứng theo nhạc"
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
              className="studio-range w-full"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-slate-900/8 bg-white/65 px-2.5 py-2 text-xs text-slate-700 dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-200">
            <span className="flex justify-between gap-2">
              <span className="font-medium text-slate-600 dark:text-slate-300">Độ mượt</span>
              <output className="font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {state.audioSmoothing}%
              </output>
            </span>
            <input
              type="range"
              aria-label="Độ mượt chuyển đèn"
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
              className="studio-range w-full"
            />
          </label>
        </div>

        {/* Compact live telemetry */}
        <div className="space-y-1.5 rounded-xl border border-slate-900/8 bg-white/65 px-3 py-2 dark:border-white/10 dark:bg-slate-900/55">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="font-bold text-slate-800 dark:text-slate-100">{phaseInfo.label}</span>
            <span className="flex items-center gap-3">
              <span>
                BPM{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {analysis?.bpm ?? '--'}
                </strong>
              </span>
              <span>
                Beat{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {analysis?.beatCount ?? 0}
                </strong>
              </span>
            </span>
          </div>

          <div
            className="grid grid-cols-3 gap-2 text-[10px] font-medium text-slate-500 dark:text-slate-400"
            aria-label="Mức các dải tần"
          >
            {[
              { label: 'Bass', value: analysis?.bass ?? 0 },
              { label: 'Mid', value: analysis?.mid ?? 0 },
              { label: 'Treble', value: analysis?.treble ?? 0 },
            ].map((band) => (
              <span key={band.label} title={`${band.label}: ${Math.round(band.value * 100)}%`}>
                <span className="mb-0.5 flex justify-between tabular-nums">
                  <span>{band.label}</span>
                  <span>{Math.round(Math.min(1, band.value) * 100)}%</span>
                </span>
                <span className="block h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <span
                    className="block h-full rounded-full bg-sky-600 transition-[width] duration-100 dark:bg-sky-400"
                    style={{ width: `${Math.round(Math.min(1, band.value) * 100)}%` }}
                  />
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* Collapsible advanced controls */}
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-slate-900/10 bg-white/55 px-3 py-2 text-[11px] font-semibold text-slate-700 transition-all duration-150 hover:bg-white dark:border-white/10 dark:bg-slate-900/45 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>Tùy chỉnh nâng cao (9 đèn)</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-150 dark:text-slate-400 ${
              advancedOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {advancedOpen && (
          <div className="space-y-3 border-t border-slate-900/8 pt-2.5 dark:border-white/10">
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-900/8 bg-white/65 px-3 py-2 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span>Tự phân cảnh theo nhạc (Intro · Build · Drop)</span>
              <input
                type="checkbox"
                aria-label="Bật tự phân cảnh theo nhạc"
                checked={audioProfile.autoPhaseEnabled}
                onChange={(event) =>
                  onChange((previous) => ({
                    ...previous,
                    audioProfile: {
                      ...previous.audioProfile,
                      autoPhaseEnabled: event.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 accent-slate-900 dark:accent-amber-500"
              />
            </label>

            {/* Dynamic global atmosphere */}
            <div className="space-y-1.5">
              <span className="block px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Khí quyển động toàn cảnh
              </span>
              <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Tia sáng động</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.beamBoost * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Tia sáng động"
                min={0}
                max={2}
                step={0.05}
                value={audioProfile.atmosphere.beamBoost}
                onChange={(e) => updateAtmosphere('beamBoost', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Sương mù</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.fogBoost * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Sương mù động"
                min={0}
                max={2}
                step={0.05}
                value={audioProfile.atmosphere.fogBoost}
                onChange={(e) => updateAtmosphere('fogBoost', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Độ nảy Exposure</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {audioProfile.atmosphere.exposurePulse.toFixed(2)}
                </output>
              </span>
              <input
                type="range"
                aria-label="Độ nảy Exposure"
                min={0}
                max={0.35}
                step={0.01}
                value={audioProfile.atmosphere.exposurePulse}
                onChange={(e) => updateAtmosphere('exposurePulse', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Chống cháy</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.softLimiter * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Chống cháy sáng (Limiter)"
                min={0.5}
                max={1.5}
                step={0.02}
                value={audioProfile.atmosphere.softLimiter}
                onChange={(e) => updateAtmosphere('softLimiter', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Bật (Attack)</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {audioProfile.atmosphere.attackSpeed.toFixed(0)}
                </output>
              </span>
              <input
                type="range"
                aria-label="Tốc độ bật (Attack)"
                min={1}
                max={30}
                step={1}
                value={audioProfile.atmosphere.attackSpeed}
                onChange={(e) => updateAtmosphere('attackSpeed', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Ngân (Release)</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {audioProfile.atmosphere.releaseSpeed.toFixed(1)}
                </output>
              </span>
              <input
                type="range"
                aria-label="Độ ngân (Release)"
                min={1}
                max={20}
                step={0.5}
                value={audioProfile.atmosphere.releaseSpeed}
                onChange={(e) => updateAtmosphere('releaseSpeed', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>
          </div>
        </div>

        {/* 9 real light groups tile grid */}
        <div className="space-y-2 border-t border-slate-900/8 pt-2.5 dark:border-white/10">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              9 Đèn thực tế — Chọn để tinh chỉnh
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {AUDIO_LIGHT_IDS.map((lightId) => {
              const meta = AUDIO_LIGHT_META[lightId];
              const channel = audioProfile.channels[lightId];
              const isSelected = selectedLight === lightId;
              const livePct = Math.round(
                Math.min(1, Math.max(0, analysis?.channelLevels?.[lightId] ?? 0)) * 100
              );

              return (
                <button
                  key={lightId}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedLight(lightId)}
                  className={`flex cursor-pointer flex-col gap-1.5 rounded-xl border px-2 py-2 text-left transition-all duration-150 active:scale-[0.98] ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-amber-400/75 dark:bg-amber-500 dark:text-slate-950'
                      : channel.enabled
                        ? 'border-slate-900/10 bg-white/80 text-slate-800 hover:bg-white dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-100 dark:hover:bg-slate-800'
                        : 'border-slate-900/8 bg-white/35 text-slate-400 hover:bg-white/60 dark:border-white/5 dark:bg-slate-900/30 dark:text-slate-500 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="truncate text-[11px] font-bold leading-none">
                      {meta.shortLabel}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[9px] font-bold ${
                        isSelected
                          ? 'text-amber-300 dark:text-slate-900'
                          : channel.enabled
                            ? 'text-sky-700 dark:text-sky-400'
                            : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {channel.enabled ? BAND_BADGE_MAP[channel.band] : 'Tắt'}
                    </span>
                  </div>
                  <span
                    className={`block h-1 w-full overflow-hidden rounded-full ${
                      isSelected
                        ? 'bg-white/25 dark:bg-slate-950/25'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block h-full rounded-full transition-[width] duration-100 ${
                        isSelected
                          ? 'bg-amber-400 dark:bg-slate-950'
                          : channel.enabled
                            ? 'bg-sky-600 dark:bg-sky-400'
                            : 'bg-slate-400/40'
                      }`}
                      style={{ width: `${channel.enabled ? livePct : 0}%` }}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Per-light dynamic parameter editor */}
          <div className="space-y-2.5 rounded-xl border border-slate-900/10 bg-white/80 p-2.5 dark:border-white/10 dark:bg-slate-900/65">
            <div className="flex items-start justify-between gap-2 border-b border-slate-900/8 pb-2 dark:border-white/10">
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                    {selectedMeta.label}
                  </span>
                  <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {selectedChannel.enabled ? `${selectedLevel}%` : 'Tắt'}
                  </span>
                </div>
                <span className="block truncate text-[10px] text-slate-500 dark:text-slate-400">
                  {selectedMeta.subtitle}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={resetSelectedChannel}
                  title="Đặt lại đèn này về mặc định Sáng Êm Dịu"
                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-900/10 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 transition-all duration-150 hover:bg-slate-50 hover:text-slate-900 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>Đặt lại</span>
                </button>
                <label
                  title="Đồng bộ đèn này theo nhạc"
                  className="flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  <input
                    type="checkbox"
                    aria-label={`Đồng bộ ${selectedMeta.label}`}
                    checked={selectedChannel.enabled}
                    onChange={(e) => updateSelectedChannel({ enabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-slate-900 dark:accent-amber-500"
                  />
                </label>
              </div>
            </div>

            {/* Band selector */}
            <div className="space-y-1">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                Dải tần điều khiển
              </span>
              <div className="grid grid-cols-5 gap-1">
                {AUDIO_BAND_OPTIONS.map((option) => {
                  const active = selectedChannel.band === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      title={option.label}
                      onClick={() => updateSelectedChannel({ band: option.id })}
                      className={`cursor-pointer rounded-lg border px-1 py-1.5 text-[10px] font-bold transition-all duration-150 ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-amber-400/70 dark:bg-amber-500 dark:text-slate-950'
                          : 'border-slate-900/10 bg-white/70 text-slate-600 hover:bg-white dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {option.id === 'rms' ? 'RMS' : option.id === 'beat' ? 'Beat' : option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Per-light dynamic sliders */}
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                <span className="flex justify-between">
                  <span>Sàn sáng (Min)</span>
                  <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {Math.round(selectedChannel.minLevel * 100)}%
                  </output>
                </span>
                <input
                  type="range"
                  aria-label="Sàn sáng tối thiểu"
                  min={0}
                  max={1.5}
                  step={0.02}
                  value={selectedChannel.minLevel}
                  onChange={(e) => updateSelectedChannel({ minLevel: Number(e.target.value) })}
                  className="studio-range w-full"
                />
              </label>

              <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                <span className="flex justify-between">
                  <span>Đỉnh sáng (Max)</span>
                  <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {Math.round(selectedChannel.maxLevel * 100)}%
                  </output>
                </span>
                <input
                  type="range"
                  aria-label="Đỉnh sáng tối đa"
                  min={0}
                  max={2.5}
                  step={0.02}
                  value={selectedChannel.maxLevel}
                  onChange={(e) => updateSelectedChannel({ maxLevel: Number(e.target.value) })}
                  className="studio-range w-full"
                />
              </label>

              {selectedMeta.supportsAngle && (
                <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                  <span className="flex justify-between">
                    <span>Góc chiếu</span>
                    <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatDegrees(selectedChannel.angleSpread)}
                    </output>
                  </span>
                  <input
                    type="range"
                    aria-label="Độ mở góc chiếu"
                    min={-0.5}
                    max={0.5}
                    step={0.02}
                    value={selectedChannel.angleSpread}
                    onChange={(e) =>
                      updateSelectedChannel({ angleSpread: Number(e.target.value) })
                    }
                    className="studio-range w-full"
                  />
                </label>
              )}

              {selectedMeta.supportsPenumbra && (
                <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                  <span className="flex justify-between">
                    <span>Độ mềm</span>
                    <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatSignedPercent(selectedChannel.penumbraShift)}
                    </output>
                  </span>
                  <input
                    type="range"
                    aria-label="Độ mềm viền (Penumbra)"
                    min={-0.5}
                    max={0.5}
                    step={0.02}
                    value={selectedChannel.penumbraShift}
                    onChange={(e) =>
                      updateSelectedChannel({ penumbraShift: Number(e.target.value) })
                    }
                    className="studio-range w-full"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                <span className="flex justify-between">
                  <span>
                    {getBlurGlowLabel(selectedMeta.supportsShadowBlur, selectedMeta.supportsGlow)}
                  </span>
                  <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {Math.round(selectedChannel.blurGlow * 100)}%
                  </output>
                </span>
                <input
                  type="range"
                  aria-label="Blur bóng và loang sáng"
                  min={0}
                  max={2}
                  step={0.05}
                  value={selectedChannel.blurGlow}
                  onChange={(e) => updateSelectedChannel({ blurGlow: Number(e.target.value) })}
                  className="studio-range w-full"
                />
              </label>

              <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                <span className="flex justify-between">
                  <span>Màu sắc động</span>
                  <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {Math.round(selectedChannel.colorShift * 100)}%
                  </output>
                </span>
                <input
                  type="range"
                  aria-label="Màu sắc động"
                  min={0}
                  max={1}
                  step={0.02}
                  value={selectedChannel.colorShift}
                  onChange={(e) => updateSelectedChannel({ colorShift: Number(e.target.value) })}
                  className="studio-range w-full"
                />
              </label>

              <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                <span className="flex justify-between">
                  <span>Flash đỉnh beat</span>
                  <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {Math.round(selectedChannel.beatFlash * 100)}%
                  </output>
                </span>
                <input
                  type="range"
                  aria-label="Flash đỉnh beat"
                  min={0}
                  max={1}
                  step={0.02}
                  value={selectedChannel.beatFlash}
                  onChange={(e) => updateSelectedChannel({ beatFlash: Number(e.target.value) })}
                  className="studio-range w-full"
                />
              </label>

              {selectedMeta.supportsAimSweep && (
                <label className="flex flex-col gap-1 rounded-lg bg-slate-900/[0.03] px-2 py-1.5 text-[10px] text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                  <span className="flex justify-between">
                    <span>Quét góc mục tiêu</span>
                    <output className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {Math.round(selectedChannel.aimSweep * 100)}%
                    </output>
                  </span>
                  <input
                    type="range"
                    aria-label="Quét góc mục tiêu"
                    min={0}
                    max={1}
                    step={0.02}
                    value={selectedChannel.aimSweep}
                    onChange={(e) => updateSelectedChannel({ aimSweep: Number(e.target.value) })}
                    className="studio-range w-full"
                  />
                </label>
              )}
            </div>
          </div>
        </div>
          </div>
        )}

        {status.error && (
          <p
            role="alert"
            className="text-[11px] font-medium leading-relaxed text-rose-600 dark:text-rose-400"
          >
            {status.error}
          </p>
        )}
        <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
          Hỗ trợ nhạc (MP3, WAV, OGG, M4A) và video (MP4, MOV, HEVC, MKV, WebM — tự tách thành âm thanh .wav).
        </p>
      </div>
    </section>
  );
};
