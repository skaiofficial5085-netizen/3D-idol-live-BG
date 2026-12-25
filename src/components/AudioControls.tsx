import React, {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  AudioLines,
  ChevronDown,
  Download,
  Loader2,
  Mic,
  MonitorUp,
  Music,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import type {
  AudioListenerPreference,
  AudioListenerStatus,
} from '../audio/AudioAnalyzer';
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

const SOURCE_OPTIONS: {
  id: AudioListenerPreference;
  label: string;
  hint: string;
}[] = [
  {
    id: 'auto',
    label: 'Tự động',
    hint: 'Ưu tiên Tracks Player → Tab/Hệ thống → Thiết bị đã kết nối',
  },
  { id: 'tracks', label: 'Tracks Player', hint: 'Chỉ nghe nhạc phát từ Tracks Player' },
  {
    id: 'display',
    label: 'Tab / Hệ thống',
    hint: 'Chia sẻ âm thanh của tab, cửa sổ hoặc toàn hệ thống (nếu trình duyệt hỗ trợ)',
  },
  {
    id: 'input',
    label: 'Thiết bị đầu vào',
    hint: 'Virtual Audio Input hoặc microphone vật lý (chỉ yêu cầu quyền khi bấm kết nối)',
  },
];

const LISTENER_STATUS_META: Record<
  AudioListenerStatus,
  { label: string; dot: string; badge: string }
> = {
  listening: {
    label: 'Đang nghe',
    dot: 'bg-emerald-500',
    badge:
      'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  },
  waiting: {
    label: 'Đang chờ',
    dot: 'bg-amber-500',
    badge:
      'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  },
  disconnected: {
    label: 'Đã ngắt',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
  },
  error: {
    label: 'Đã ngắt',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
  },
};

interface AudioSliderProps {
  label: string;
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  output: string;
  onChange: (value: number) => void;
}

const AudioSlider: React.FC<AudioSliderProps> = ({
  label,
  ariaLabel,
  value,
  min,
  max,
  step,
  output,
  onChange,
}) => (
  <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
    <span className="flex justify-between gap-1">
      <span>{label}</span>
      <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {output}
      </output>
    </span>
    <input
      type="range"
      aria-label={ariaLabel}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className="studio-range w-full"
    />
  </label>
);

const BAND_BADGE_MAP: Record<AudioBandSource, string> = {
  bass: 'B',
  mid: 'M',
  treble: 'T',
  rms: 'RMS',
  beat: 'Beat',
  peak: 'Pk',
  flux: 'Fx',
  centroid: 'Cen',
  rolloff: 'Rol',
  zcr: 'ZCR',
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

function formatHz(value: number | undefined) {
  if (!value || !Number.isFinite(value) || value <= 0) return '--';
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : `${Math.round(value)}`;
}

function toPercent(value: number | undefined | null) {
  return Math.round(Math.min(1, Math.max(0, value ?? 0)) * 100);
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
  const [connectingSource, setConnectingSource] = useState(false);

  const listener = useSyncExternalStore(
    analyzer.subscribeListener,
    analyzer.getListenerSnapshot,
    analyzer.getListenerSnapshot
  );

  const audioProfile = state.audioProfile;
  const selectedMeta = AUDIO_LIGHT_META[selectedLight];
  const selectedChannel = audioProfile.channels[selectedLight];
  const phaseInfo = AUDIO_PHASE_META[analysis?.phase ?? 'intro'];
  const listenerStatus = LISTENER_STATUS_META[listener.status];
  const isInputPreference =
    listener.preference === 'input' || listener.preference === 'mic';
  const isExternalActive = listener.externalKind !== null;
  const sourceHint =
    SOURCE_OPTIONS.find((option) => option.id === listener.preference)?.hint ?? '';
  const audioLevelPct = toPercent(
    Math.max(analysis?.rmsEnvelope ?? 0, analysis?.rms ?? 0)
  );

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

  // External capture is only ever requested from this explicit click handler
  // (never on load, source dropdown change or source fallback).
  const handleConnectExternal = useCallback(async () => {
    if (connectingSource) return;
    setConnectingSource(true);
    try {
      await analyzer.connectExternalSource();
    } finally {
      setConnectingSource(false);
    }
  }, [analyzer, connectingSource]);

  const handleStopExternal = useCallback(() => {
    analyzer.stopExternal();
  }, [analyzer]);

  const handleSourcePreferenceChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      analyzer.setPreference(event.target.value as AudioListenerPreference);
    },
    [analyzer]
  );

  const handleInputDeviceChange = useCallback(
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      analyzer.setInputDevice(event.target.value);
    },
    [analyzer]
  );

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

        {/* AUDIO LISTENER — Always-On multi-source audio engine */}
        <div className="space-y-2 rounded-xl border border-slate-900/8 bg-white/65 px-3 py-2.5 dark:border-white/10 dark:bg-slate-900/55">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <AudioLines className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" />
              Audio Listener
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${listenerStatus.badge}`}
              role="status"
              aria-live="polite"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${listenerStatus.dot} ${
                  listener.status === 'listening' ? 'animate-pulse' : ''
                }`}
              />
              {listenerStatus.label}
            </span>
          </div>

          {/* Always-on lighting sync status (no manual off switch) */}
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-900/8 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-100">
            <span>Đồng bộ ánh sáng</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
              <Power className="h-3 w-3" />
              LUÔN BẬT
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label
              className="flex min-w-0 flex-col gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400"
              title={sourceHint}
            >
              <span>Nguồn nghe</span>
              <select
                aria-label="Chọn nguồn âm thanh"
                value={listener.preference === 'mic' ? 'input' : listener.preference}
                onChange={handleSourcePreferenceChange}
                className="w-full cursor-pointer rounded-lg border border-slate-900/10 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-800 outline-none transition-colors focus:border-amber-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
              >
                {SOURCE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            {isInputPreference ? (
              <label className="flex min-w-0 flex-col gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span>Thiết bị vào</span>
                <select
                  aria-label="Chọn thiết bị đầu vào"
                  value={listener.selectedInputDeviceId}
                  onChange={handleInputDeviceChange}
                  className="w-full cursor-pointer rounded-lg border border-slate-900/10 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-800 outline-none transition-colors focus:border-amber-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Mặc định (hệ thống)</option>
                  {listener.inputDevices.map((device, index) => (
                    <option key={`${device.deviceId || 'device'}-${index}`} value={device.deviceId}>
                      {device.label}
                      {device.isVirtual ? ' · Virtual' : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="flex min-w-0 flex-col gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                <span>Nguồn đang dùng</span>
                <span
                  className="truncate rounded-lg border border-slate-900/8 bg-white/70 px-2 py-1.5 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-slate-800/70 dark:text-slate-200"
                  title={listener.sourceLabel || listener.message}
                >
                  {listener.sourceLabel || '—'}
                </span>
              </div>
            )}
          </div>

          <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
            {listener.message}
          </p>

          {/* Live audio level meter */}
          <div className="space-y-1" title="Mức âm lượng đầu vào (RMS)">
            <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1">
                <Volume2 className="h-3 w-3" />
                Mức âm thanh
              </span>
              <span className="font-mono tabular-nums">{audioLevelPct}%</span>
            </div>
            <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-sky-500 via-amber-400 to-rose-500 transition-[width] duration-100"
                style={{ width: `${audioLevelPct}%` }}
              />
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleConnectExternal}
              disabled={listener.preference === 'tracks' || connectingSource}
              title={
                listener.preference === 'tracks'
                  ? 'Tracks Player tự kết nối khi phát nhạc'
                  : sourceHint
              }
              className="col-span-2 flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-all duration-150 hover:bg-slate-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {connectingSource ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isInputPreference ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MonitorUp className="h-3.5 w-3.5" />
              )}
              <span>
                {connectingSource ? 'Đang kết nối…' : 'Kết nối nguồn âm thanh'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleConnectExternal}
              disabled={listener.preference === 'tracks' || connectingSource}
              title="Mở lại bảng chọn nguồn âm thanh bên ngoài"
              className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-slate-900/10 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition-all duration-150 hover:bg-slate-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className="h-3 w-3 shrink-0" />
              <span>Thay đổi nguồn</span>
            </button>

            <button
              type="button"
              onClick={handleStopExternal}
              disabled={!isExternalActive}
              title="Dừng và thu hồi quyền nguồn âm thanh bên ngoài"
              className="flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-rose-500/25 bg-white px-2 py-1.5 text-center text-[10px] font-semibold leading-tight text-rose-700 transition-all duration-150 hover:bg-rose-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-400/25 dark:bg-slate-900/70 dark:text-rose-300 dark:hover:bg-rose-500/10"
            >
              <Square className="h-3 w-3 shrink-0" />
              <span>Dừng nghe âm thanh bên ngoài</span>
            </button>
          </div>

          {listener.error && (
            <p
              role="alert"
              className="text-[11px] font-medium leading-relaxed text-rose-600 dark:text-rose-400"
            >
              {listener.error}
            </p>
          )}
          {listener.notice && listener.notice !== listener.error && (
            <p className="text-[10px] font-medium leading-relaxed text-amber-700 dark:text-amber-300">
              {listener.notice}
            </p>
          )}

          <p className="flex gap-1.5 border-t border-slate-900/8 pt-1.5 text-[10px] leading-relaxed text-slate-500 dark:border-white/10 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              Phân tích cục bộ trong trình duyệt: không ghi âm, không lưu file, không gửi
              dữ liệu lên máy chủ. Tab/Hệ thống hoặc thiết bị vào chỉ được yêu cầu khi bạn
              bấm nút; dừng ngay bằng “Dừng nghe âm thanh bên ngoài” hoặc thu hồi quyền
              trong cài đặt trình duyệt.
            </span>
          </p>
        </div>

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

        {/* Compact live telemetry */}
        <div className="space-y-1.5 rounded-xl border border-slate-900/8 bg-white/65 px-3 py-2 dark:border-white/10 dark:bg-slate-900/55">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="font-bold text-slate-800 dark:text-slate-100" title={phaseInfo.desc}>
              {phaseInfo.label}
            </span>
            <span className="flex items-center gap-2.5">
              <span title="BPM ổn định (chỉ hiển thị khi đủ tin cậy)">
                BPM{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {analysis?.bpm ?? '--'}
                </strong>
                {analysis?.bpm !== null && analysis?.bpm !== undefined && (
                  <em className="ml-0.5 font-mono text-[9px] not-italic text-sky-700 dark:text-sky-300">
                    {toPercent(analysis.bpmConfidence)}%
                  </em>
                )}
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
            className="space-y-0.5"
            title={`Pha nhịp trong ô nhịp hiện tại: ${toPercent(analysis?.beatPhase)}% · Tin cậy beat ${toPercent(analysis?.beatConfidence)}%`}
          >
            <div className="flex justify-between text-[9px] font-medium text-slate-500 dark:text-slate-400">
              <span>
                Pha nhịp{' '}
                {analysis?.bpm === null && status.isPlaying ? '· đang khóa nhịp…' : ''}
              </span>
              <span className="font-mono tabular-nums">
                {toPercent(analysis?.beatPhase)}% · Beat tin cậy{' '}
                {toPercent(analysis?.beatConfidence)}%
              </span>
            </div>
            <span className="block h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <span
                className="block h-full rounded-full bg-amber-500 transition-[width] duration-100 dark:bg-amber-400"
                style={{ width: `${toPercent(analysis?.beatPhase)}%` }}
              />
            </span>
          </div>

          <div
            className="grid grid-cols-3 gap-x-2 gap-y-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400"
            aria-label="Mức các dải tần và đặc trưng phổ"
          >
            {[
              { label: 'RMS', value: analysis?.rmsEnvelope ?? analysis?.rms ?? 0, color: 'bg-emerald-500 dark:bg-emerald-400' },
              { label: 'Peak', value: analysis?.peakHold ?? analysis?.peak ?? 0, color: 'bg-rose-500 dark:bg-rose-400' },
              { label: 'Flux', value: analysis?.spectralFlux ?? 0, color: 'bg-violet-500 dark:bg-violet-400' },
              { label: 'Bass', value: analysis?.bass ?? 0, color: 'bg-sky-600 dark:bg-sky-400' },
              { label: 'Mid', value: analysis?.mid ?? 0, color: 'bg-sky-600 dark:bg-sky-400' },
              { label: 'Treble', value: analysis?.treble ?? 0, color: 'bg-sky-600 dark:bg-sky-400' },
            ].map((band) => {
              const pct = toPercent(band.value);
              return (
                <span key={band.label} title={`${band.label}: ${pct}%`}>
                  <span className="mb-0.5 flex justify-between tabular-nums">
                    <span>{band.label}</span>
                    <span>{pct}%</span>
                  </span>
                  <span className="block h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <span
                      className={`block h-full rounded-full transition-[width] duration-100 ${band.color}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </span>
              );
            })}
          </div>

          <div
            className="flex items-center justify-between gap-2 border-t border-slate-900/8 pt-1.5 text-[9px] font-medium text-slate-500 dark:border-white/10 dark:text-slate-400"
            title="Đặc trưng phổ bổ trợ: tâm phổ, rolloff, zero-crossing rate"
          >
            <span>
              Tone{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-100">
                {formatHz(analysis?.spectralCentroidHz)}
              </strong>
              Hz
            </span>
            <span>
              Rolloff{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-100">
                {formatHz(analysis?.spectralRolloffHz)}
              </strong>
              Hz
            </span>
            <span>
              ZCR{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-100">
                {toPercent(analysis?.zeroCrossingRate)}%
              </strong>
            </span>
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

            {/* Audio response shaping (advanced; hidden until opened) */}
            <div className="space-y-1.5">
              <span className="block px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Phản hồi âm thanh
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <AudioSlider
                  label="Cường độ (Sensitivity)"
                  ariaLabel="Cường độ phản ứng theo nhạc"
                  value={state.audioSensitivity}
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  output={`${state.audioSensitivity.toFixed(1)}x`}
                  onChange={(audioSensitivity) =>
                    onChange((previous) => ({ ...previous, audioSensitivity }))
                  }
                />
                <AudioSlider
                  label="Độ mượt (Smoothing)"
                  ariaLabel="Độ mượt chuyển đèn"
                  value={state.audioSmoothing}
                  min={0}
                  max={100}
                  step={1}
                  output={`${state.audioSmoothing}%`}
                  onChange={(audioSmoothing) =>
                    onChange((previous) => ({ ...previous, audioSmoothing }))
                  }
                />
                <AudioSlider
                  label="Bass Response"
                  ariaLabel="Độ phản hồi dải Bass"
                  value={audioProfile.atmosphere.bassResponse}
                  min={0}
                  max={2}
                  step={0.05}
                  output={`${audioProfile.atmosphere.bassResponse.toFixed(2)}x`}
                  onChange={(value) => updateAtmosphere('bassResponse', value)}
                />
                <AudioSlider
                  label="Mid Response"
                  ariaLabel="Độ phản hồi dải Mid"
                  value={audioProfile.atmosphere.midResponse}
                  min={0}
                  max={2}
                  step={0.05}
                  output={`${audioProfile.atmosphere.midResponse.toFixed(2)}x`}
                  onChange={(value) => updateAtmosphere('midResponse', value)}
                />
                <AudioSlider
                  label="Treble Response"
                  ariaLabel="Độ phản hồi dải Treble"
                  value={audioProfile.atmosphere.trebleResponse}
                  min={0}
                  max={2}
                  step={0.05}
                  output={`${audioProfile.atmosphere.trebleResponse.toFixed(2)}x`}
                  onChange={(value) => updateAtmosphere('trebleResponse', value)}
                />
                <AudioSlider
                  label="Beat Strength"
                  ariaLabel="Cường độ nhấn Beat"
                  value={audioProfile.atmosphere.beatStrength}
                  min={0}
                  max={2}
                  step={0.05}
                  output={`${audioProfile.atmosphere.beatStrength.toFixed(2)}x`}
                  onChange={(value) => updateAtmosphere('beatStrength', value)}
                />
                <AudioSlider
                  label="Attack (Bật nhanh)"
                  ariaLabel="Tốc độ bật (Attack)"
                  value={audioProfile.atmosphere.attackSpeed}
                  min={1}
                  max={30}
                  step={1}
                  output={audioProfile.atmosphere.attackSpeed.toFixed(0)}
                  onChange={(value) => updateAtmosphere('attackSpeed', value)}
                />
                <AudioSlider
                  label="Release (Ngân)"
                  ariaLabel="Độ ngân (Release)"
                  value={audioProfile.atmosphere.releaseSpeed}
                  min={1}
                  max={20}
                  step={0.5}
                  output={audioProfile.atmosphere.releaseSpeed.toFixed(1)}
                  onChange={(value) => updateAtmosphere('releaseSpeed', value)}
                />
              </div>
            </div>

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
                <span>Nhấn Peak</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.peakAccent * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Nhấn Peak (short accent)"
                min={0}
                max={1}
                step={0.02}
                value={audioProfile.atmosphere.peakAccent}
                onChange={(e) => updateAtmosphere('peakAccent', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Nhiệt màu (Centroid)</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.centroidColor * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Dịch nhiệt màu theo Spectral Centroid"
                min={0}
                max={1}
                step={0.02}
                value={audioProfile.atmosphere.centroidColor}
                onChange={(e) => updateAtmosphere('centroidColor', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Kết cấu viền (Rolloff)</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.rolloffTexture * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Điều chỉnh kết cấu viền theo Spectral Rolloff"
                min={0}
                max={1}
                step={0.02}
                value={audioProfile.atmosphere.rolloffTexture}
                onChange={(e) => updateAtmosphere('rolloffTexture', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Lấp lánh (ZCR)</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.zcrSparkle * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Độ lấp lánh theo Zero-Crossing Rate"
                min={0}
                max={1}
                step={0.02}
                value={audioProfile.atmosphere.zcrSparkle}
                onChange={(e) => updateAtmosphere('zcrSparkle', Number(e.target.value))}
                className="studio-range w-full"
              />
            </label>

            <label className="flex flex-col gap-1 rounded-xl border border-slate-900/8 bg-white/60 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-200">
              <span className="flex justify-between gap-1">
                <span>Nháy RGB phông</span>
                <output className="font-mono text-[10px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(audioProfile.atmosphere.backdropRgbBlink * 100)}%
                </output>
              </span>
              <input
                type="range"
                aria-label="Nháy RGB nhẹ cho đèn hắt phông"
                min={0}
                max={1}
                step={0.02}
                value={audioProfile.atmosphere.backdropRgbBlink}
                onChange={(e) => updateAtmosphere('backdropRgbBlink', Number(e.target.value))}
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
                      <span className="block truncate text-center text-[9px] font-bold sm:text-[10px]">
                        {option.label}
                      </span>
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
