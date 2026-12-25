import { AudioAnalysisFrame } from '../types';
import { BeatTempoTracker } from './BeatTempoTracker';
import { SpectralAnalyzer } from './SpectralAnalyzer';

const ACCEPTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus', '.weba'];
const ACCEPTED_VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.m4v',
  '.mkv',
  '.webm',
  '.avi',
  '.3gp',
  '.ts',
  '.mts',
  '.m2ts',
  '.hevc',
];

/** Analysis pump cadence (ms). Runs independently from requestAnimationFrame. */
const PUMP_INTERVAL_MS = 16;
/**
 * If the pump is paused by the browser (e.g. timer throttling in a hidden tab)
 * for longer than this, DSP state is reseeded instead of interpreting the gap
 * as a huge spectral flux transient (prevents fake / accumulated beats).
 */
const PUMP_GAP_RESET_MS = 450;

const SOURCE_LABELS: Record<AudioSourceKind, string> = {
  tracks: 'Tracks Player',
  display: 'Tab / Hệ thống',
  input: 'Thiết bị đầu vào',
  mic: 'Microphone',
};

const VIRTUAL_INPUT_PATTERN =
  /(virtual|cable|vb-audio|voicemeeter|blackhole|soundflower|loopback|stereo\s*mix|wave\s*out|dummy|null|aggregate)/i;

const MEDIA_EVENTS = [
  'play',
  'playing',
  'pause',
  'ended',
  'error',
  'emptied',
  'loadedmetadata',
  'canplay',
] as const;

export type AudioListenerPreference = 'auto' | 'tracks' | 'display' | 'input' | 'mic';
export type AudioSourceKind = 'tracks' | 'display' | 'input' | 'mic';
export type AudioListenerStatus = 'listening' | 'waiting' | 'disconnected' | 'error';

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
  isVirtual: boolean;
}

/**
 * Immutable-ish snapshot consumed by React (useSyncExternalStore). A new
 * object is created only when listener state changes, never per frame.
 */
export interface AudioListenerSnapshot {
  preference: AudioListenerPreference;
  status: AudioListenerStatus;
  activeSource: AudioSourceKind | null;
  sourceLabel: string;
  message: string;
  /** Non-fatal notice shown while another source is still active. */
  notice: string | null;
  error: string | null;
  trackPlaying: boolean;
  trackName: string;
  externalKind: AudioSourceKind | null;
  externalLabel: string | null;
  inputDevices: AudioInputDeviceInfo[];
  selectedInputDeviceId: string;
  isListening: boolean;
  canCaptureDisplay: boolean;
  canCaptureInput: boolean;
}

export interface LoadedMediaResult {
  convertedFromVideo: boolean;
  fileName: string;
  downloadUrl: string | null;
}

function getFileExtension(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.');
  return dotIndex >= 0 ? fileName.slice(dotIndex).toLowerCase() : '';
}

function isVideoFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (ACCEPTED_VIDEO_EXTENSIONS.includes(ext)) return true;
  return file.type.toLowerCase().startsWith('video/');
}

function isAudioFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (ACCEPTED_AUDIO_EXTENSIONS.includes(ext)) return true;
  return file.type.toLowerCase().startsWith('audio/');
}

function audioBufferToWavBlob(audioBuffer: AudioBuffer): Blob {
  const sourceChannels = audioBuffer.numberOfChannels;
  const outputChannels = sourceChannels >= 2 ? 2 : 1;
  const length = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = outputChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, outputChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < sourceChannels; ch++) {
    channelData.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  if (outputChannels === 1) {
    const mono = channelData[0];
    for (let i = 0; i < length; i++) {
      const clamped = Math.max(-1, Math.min(1, mono[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  } else if (sourceChannels === 2) {
    const left = channelData[0];
    const right = channelData[1];
    for (let i = 0; i < length; i++) {
      const l = Math.max(-1, Math.min(1, left[i]));
      const r = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      offset += 4;
    }
  } else {
    const scale = 1 / Math.max(1, sourceChannels / 2);
    for (let i = 0; i < length; i++) {
      let leftSum = 0;
      let rightSum = 0;
      for (let ch = 0; ch < sourceChannels; ch++) {
        if (ch % 2 === 0) leftSum += channelData[ch][i];
        else rightSum += channelData[ch][i];
      }
      const l = Math.max(-1, Math.min(1, leftSum * scale));
      const r = Math.max(-1, Math.min(1, rightSum * scale));
      view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      offset += 4;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function describeCaptureError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    // Messages thrown by our own validation are already user-facing Vietnamese.
    const name = error.name || '';
    if (
      name !== 'NotAllowedError' &&
      name !== 'AbortError' &&
      name !== 'NotFoundError' &&
      name !== 'NotReadableError' &&
      name !== 'OverconstrainedError' &&
      name !== 'SecurityError' &&
      name !== 'TypeError'
    ) {
      return error.message;
    }
  }
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  switch (name) {
    case 'NotAllowedError':
    case 'AbortError':
      return 'Bạn đã hủy hoặc từ chối cấp quyền chia sẻ âm thanh ngoài.';
    case 'NotFoundError':
      return 'Không tìm thấy thiết bị âm thanh phù hợp.';
    case 'NotReadableError':
      return 'Không thể đọc thiết bị âm thanh (có thể đang được ứng dụng khác sử dụng).';
    case 'OverconstrainedError':
      return 'Thiết bị đầu vào đã chọn không khả dụng. Hãy chọn thiết bị khác.';
    case 'SecurityError':
      return 'Trình duyệt chặn truy cập âm thanh ngoài trong ngữ cảnh này (cần HTTPS hoặc localhost).';
    case 'TypeError':
      return 'Trình duyệt không hỗ trợ cách yêu cầu nguồn âm thanh này.';
    default:
      return fallback;
  }
}

/**
 * Studio audio engine: Tracks Player + authorized external listeners
 * (Tab/System audio, virtual audio input, microphone) sharing ONE AudioContext,
 * ONE AnalyserNode and ONE background analysis pump.
 *
 * - DSP analysis runs in a timer-driven pump, independent from WebGL/RAF, so
 *   hiding the tab or minimizing WebGL does not stop audio processing (subject
 *   to browser timer throttling, guarded against fake beats via gap reset).
 * - External sources are only acquired from explicit user actions (button
 *   click); the microphone/display capture is never auto-started.
 * - External streams are connected to the analyser only (silent zero-gain
 *   output), never to speakers, so no audio feedback/echo is created.
 * - No raw audio leaves the device and nothing is recorded.
 */
export class AudioAnalyzer {
  public readonly mediaElement: HTMLAudioElement;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private mediaAnalysisGain: GainNode | null = null;
  private silentOutputGain: GainNode | null = null;
  private externalNodeConnected = false;
  private frequencyDb: Float32Array<ArrayBuffer> | null = null;
  private timeDomain: Float32Array<ArrayBuffer> | null = null;
  private spectral: SpectralAnalyzer | null = null;
  private readonly beatTracker = new BeatTempoTracker();
  private objectUrl: string | null = null;
  private trackName = '';
  private sensitivity = 1;
  private smoothing = 58;
  private lastSampleMs = 0;
  private wasSilent = true;
  private lastSeenBeatCount = 0;
  private smoothedEnergy = 0;
  private slowEnergy = 0;
  private phaseHoldUntil = 0;
  private readonly recentBeatTimes = new Float64Array(12);
  private recentBeatCursor = 0;

  // Background analysis pump (independent from requestAnimationFrame)
  private pumpTimerId: number | null = null;
  private lastPumpMs = 0;
  private disposed = false;

  // Audio Listener / multi-source state
  private preference: AudioListenerPreference = 'auto';
  private effectiveSource: AudioSourceKind | null = null;
  private externalStream: MediaStream | null = null;
  private externalNode: MediaStreamAudioSourceNode | null = null;
  private externalKind: Exclude<AudioSourceKind, 'tracks'> | null = null;
  private externalLabel: string | null = null;
  private externalCleanup: (() => void) | null = null;
  private connecting = false;
  private lastError: string | null = null;
  private noticeMessage: string | null = null;
  private selectedInputDeviceId = '';
  private inputDevices: AudioInputDeviceInfo[] = [];
  private snapshotSubscribers = new Set<() => void>();
  private snapshot: AudioListenerSnapshot = {
    preference: 'auto',
    status: 'waiting',
    activeSource: null,
    sourceLabel: '',
    message: 'Đang chờ nguồn âm thanh',
    notice: null,
    error: null,
    trackPlaying: false,
    trackName: '',
    externalKind: null,
    externalLabel: null,
    inputDevices: [],
    selectedInputDeviceId: '',
    isListening: false,
    canCaptureDisplay: false,
    canCaptureInput: false,
  };

  private readonly frame: AudioAnalysisFrame = {
    rms: 0,
    rmsEnvelope: 0,
    peak: 0,
    peakHold: 0,
    peakTransient: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    spectralCentroid: 0,
    spectralCentroidHz: 0,
    spectralFlux: 0,
    spectralRolloff: 0,
    spectralRolloffHz: 0,
    zeroCrossingRate: 0,
    onset: false,
    onsetStrength: 0,
    beat: false,
    beatStrength: 0,
    beatConfidence: 0,
    beatCount: 0,
    beatPhase: 0,
    beatIntervalMs: null,
    bpm: null,
    bpmConfidence: 0,
    energy: 0,
    phase: 'intro',
  };

  private readonly handleMediaEvent = () => {
    if (this.disposed) return;
    this.syncEffectiveSource();
    this.updateSnapshot();
  };

  private readonly handleDeviceChange = () => {
    void this.refreshInputDevices();
  };

  constructor() {
    this.mediaElement = new Audio();
    this.mediaElement.preload = 'metadata';
    this.mediaElement.crossOrigin = 'anonymous';
    for (const eventName of MEDIA_EVENTS) {
      this.mediaElement.addEventListener(eventName, this.handleMediaEvent);
    }
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.addEventListener === 'function'
    ) {
      navigator.mediaDevices.addEventListener('devicechange', this.handleDeviceChange);
    }
    this.snapshot = this.buildSnapshot();
    void this.refreshInputDevices();
  }

  public get currentTrackName() {
    return this.trackName;
  }

  public get hasTrack() {
    return this.objectUrl !== null;
  }

  // ---------------------------------------------------------------------------
  // Listener snapshot (for React useSyncExternalStore)
  // ---------------------------------------------------------------------------

  public subscribeListener = (listener: () => void): (() => void) => {
    this.snapshotSubscribers.add(listener);
    return () => {
      this.snapshotSubscribers.delete(listener);
    };
  };

  public getListenerSnapshot = (): AudioListenerSnapshot => this.snapshot;

  private buildSnapshot(): AudioListenerSnapshot {
    const canCaptureDisplay =
      typeof navigator !== 'undefined' &&
      !!navigator.mediaDevices &&
      typeof navigator.mediaDevices.getDisplayMedia === 'function';
    const canCaptureInput =
      typeof navigator !== 'undefined' &&
      !!navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function';
    const trackPlaying = this.isTrackPlaying();
    const effective = this.effectiveSource;
    const error = this.lastError;
    const notice = this.noticeMessage;
    let status: AudioListenerStatus = 'waiting';
    let sourceLabel = '';
    let message = '';
    if (effective !== null) {
      status = 'listening';
      sourceLabel = this.getSourceLabel(effective);
      message = `Đang nghe ${sourceLabel}`;
    } else if (error) {
      status = 'error';
      message = error;
    } else if (notice) {
      status = 'disconnected';
      message = notice;
    } else {
      status = 'waiting';
      message = this.getWaitingMessage(canCaptureDisplay);
    }
    return {
      preference: this.preference,
      status,
      activeSource: effective,
      sourceLabel,
      message,
      notice: effective !== null ? error ?? notice : notice,
      error,
      trackPlaying,
      trackName: this.trackName,
      externalKind: this.externalKind,
      externalLabel: this.externalLabel,
      inputDevices: this.inputDevices,
      selectedInputDeviceId: this.selectedInputDeviceId,
      isListening: effective !== null,
      canCaptureDisplay,
      canCaptureInput,
    };
  }

  private getSourceLabel(source: AudioSourceKind): string {
    if (source === 'tracks') {
      return this.trackName ? `Tracks Player · ${this.trackName}` : 'Tracks Player';
    }
    const kindLabel = SOURCE_LABELS[source];
    return this.externalLabel ? `${kindLabel} · ${this.externalLabel}` : kindLabel;
  }

  private getWaitingMessage(canCaptureDisplay: boolean): string {
    switch (this.preference) {
      case 'tracks':
        return this.hasTrack
          ? 'Đang chờ phát nhạc trong Tracks Player'
          : 'Chưa chọn nhạc trong Tracks Player';
      case 'display':
        return canCaptureDisplay
          ? 'Chưa kết nối âm thanh Tab / Hệ thống'
          : 'Trình duyệt không hỗ trợ chia sẻ âm thanh Tab / Hệ thống';
      case 'input': {
        const device = this.inputDevices.find(
          (item) => item.deviceId === this.selectedInputDeviceId
        );
        return device
          ? `Chưa kết nối ${device.label}`
          : 'Chưa kết nối thiết bị đầu vào';
      }
      case 'mic':
        return 'Chưa kết nối Microphone';
      case 'auto':
      default:
        return this.hasTrack
          ? 'Đang chờ phát nhạc trong Tracks Player hoặc kết nối nguồn ngoài'
          : 'Đang chờ nguồn âm thanh (Tracks, Tab/Hệ thống, thiết bị vào hoặc mic)';
    }
  }

  private snapshotsEqual(a: AudioListenerSnapshot, b: AudioListenerSnapshot): boolean {
    return (
      a.preference === b.preference &&
      a.status === b.status &&
      a.activeSource === b.activeSource &&
      a.sourceLabel === b.sourceLabel &&
      a.message === b.message &&
      a.notice === b.notice &&
      a.error === b.error &&
      a.trackPlaying === b.trackPlaying &&
      a.trackName === b.trackName &&
      a.externalKind === b.externalKind &&
      a.externalLabel === b.externalLabel &&
      a.inputDevices === b.inputDevices &&
      a.selectedInputDeviceId === b.selectedInputDeviceId &&
      a.isListening === b.isListening &&
      a.canCaptureDisplay === b.canCaptureDisplay &&
      a.canCaptureInput === b.canCaptureInput
    );
  }

  private updateSnapshot() {
    if (this.disposed) return;
    const next = this.buildSnapshot();
    if (this.snapshotsEqual(next, this.snapshot)) return;
    this.snapshot = next;
    for (const subscriber of Array.from(this.snapshotSubscribers)) {
      subscriber();
    }
  }

  // ---------------------------------------------------------------------------
  // Tracks Player (internal source)
  // ---------------------------------------------------------------------------

  private isTrackPlaying(): boolean {
    return (
      this.hasTrack &&
      !this.mediaElement.paused &&
      !this.mediaElement.ended &&
      this.mediaElement.error === null
    );
  }

  public loadFile(file: File) {
    if (!isAudioFile(file) && !isVideoFile(file)) {
      throw new Error('Chỉ hỗ trợ file âm thanh (MP3, WAV, OGG, M4A) hoặc video (MP4, MOV, HEVC, MKV, WebM).');
    }
    this.setMediaSource(file, file.name);
  }

  public async loadMediaFile(file: File): Promise<LoadedMediaResult> {
    if (isAudioFile(file) && !isVideoFile(file)) {
      this.setMediaSource(file, file.name);
      return {
        convertedFromVideo: false,
        fileName: file.name,
        downloadUrl: null,
      };
    }

    if (!isVideoFile(file)) {
      throw new Error(
        'Định dạng không được hỗ trợ. Hãy chọn file âm thanh (MP3, WAV, OGG, M4A) hoặc video (MP4, MOV, HEVC, MKV, WebM).'
      );
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'studio-audio';
    const convertedName = `${baseName}.wav`;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const AudioCtx = window.AudioContext;
      if (typeof AudioCtx !== 'function') {
        throw new Error('Trình duyệt không hỗ trợ tách âm thanh Web Audio.');
      }

      const decodeContext = new AudioCtx();
      let audioBuffer: AudioBuffer;
      try {
        audioBuffer = await decodeContext.decodeAudioData(arrayBuffer);
      } finally {
        if (decodeContext.state !== 'closed') {
          await decodeContext.close().catch(() => undefined);
        }
      }

      if (!audioBuffer || audioBuffer.length === 0 || audioBuffer.numberOfChannels === 0) {
        throw new Error('File video này không có rãnh âm thanh.');
      }

      const wavBlob = audioBufferToWavBlob(audioBuffer);
      const wavFile = new File([wavBlob], convertedName, { type: 'audio/wav' });
      this.setMediaSource(wavFile, convertedName);

      return {
        convertedFromVideo: true,
        fileName: convertedName,
        downloadUrl: this.objectUrl,
      };
    } catch (decodeError) {
      // Fallback: check whether the browser's audio element can play the container directly
      const canLoadDirectly = await this.tryDirectContainerLoad(file, file.name);
      if (canLoadDirectly) {
        return {
          convertedFromVideo: true,
          fileName: file.name,
          downloadUrl: null,
        };
      }

      const ext = getFileExtension(file.name).toUpperCase().replace('.', '') || 'VIDEO';
      if (decodeError instanceof Error && decodeError.message.includes('rãnh âm thanh')) {
        throw decodeError;
      }
      throw new Error(
        `Không thể tách âm thanh từ file ${ext}. Hãy đảm bảo video có rãnh âm thanh (AAC/MP3/Opus/PCM) hoặc dùng MP4/MOV/WEBM tiêu chuẩn.`
      );
    }
  }

  private setMediaSource(blob: Blob, displayName: string) {
    this.mediaElement.pause();
    this.mediaElement.removeAttribute('src');
    this.mediaElement.load();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);

    this.objectUrl = URL.createObjectURL(blob);
    this.trackName = displayName;
    this.mediaElement.src = this.objectUrl;
    this.mediaElement.load();
    this.resetAnalysis(true);
    this.syncEffectiveSource();
    this.updateSnapshot();
  }

  private tryDirectContainerLoad(file: File, displayName: string): Promise<boolean> {
    return new Promise((resolve) => {
      const testUrl = URL.createObjectURL(file);
      const probe = new Audio();
      probe.preload = 'metadata';

      let settled = false;
      const cleanup = () => {
        probe.removeEventListener('loadedmetadata', onLoaded);
        probe.removeEventListener('error', onError);
        window.clearTimeout(timer);
        probe.removeAttribute('src');
        probe.load();
        URL.revokeObjectURL(testUrl);
      };

      const onLoaded = () => {
        if (settled) return;
        settled = true;
        const valid = Number.isFinite(probe.duration) && probe.duration > 0;
        cleanup();
        if (valid) {
          this.setMediaSource(file, displayName);
        }
        resolve(valid);
      };

      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(false);
      };

      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(false);
      }, 2500);

      probe.addEventListener('loadedmetadata', onLoaded);
      probe.addEventListener('error', onError);
      probe.src = testUrl;
      probe.load();
    });
  }

  public async play() {
    if (!this.hasTrack) {
      throw new Error('Chọn file nhạc hoặc video trước khi phát.');
    }

    const context = this.ensureAudioGraph();
    if (context.state === 'suspended') {
      await context.resume();
    }
    await this.mediaElement.play();
    this.syncEffectiveSource();
    this.updateSnapshot();
  }

  public pause() {
    this.mediaElement.pause();
    this.syncEffectiveSource();
    this.updateSnapshot();
  }

  public stop() {
    this.mediaElement.pause();
    this.mediaElement.currentTime = 0;
    this.syncEffectiveSource();
    this.resetAnalysis(true);
    this.updateSnapshot();
  }

  public seekTo(seconds: number) {
    if (!Number.isFinite(seconds) || !Number.isFinite(this.mediaElement.duration)) return;
    this.mediaElement.currentTime = Math.max(
      0,
      Math.min(seconds, this.mediaElement.duration)
    );
    // Seeking invalidates beat phase, tempo history and envelopes.
    this.resetAnalysis(true);
  }

  public setSensitivity(value: number) {
    this.sensitivity = Math.max(0.5, Math.min(value, 2.5));
    this.beatTracker.setSensitivity(this.sensitivity);
  }

  public setSmoothing(value: number) {
    const next = Math.max(0, Math.min(value, 100));
    if (next === this.smoothing && this.spectral) return;
    this.smoothing = next;
    // The analysis graph always reads the raw spectrum so spectral flux stays
    // accurate; smoothing is applied to feature envelopes instead.
    if (this.analyser) this.analyser.smoothingTimeConstant = 0;
    this.spectral?.setSmoothing(this.smoothing / 100);
  }

  // ---------------------------------------------------------------------------
  // External source management (Tab/System, virtual input, microphone)
  // ---------------------------------------------------------------------------

  public setPreference(preference: AudioListenerPreference) {
    if (this.preference === preference) return;
    this.preference = preference;
    this.lastError = null;
    this.noticeMessage = null;
    // Switching to auto/tracks (or a different external kind) releases any
    // capture that no longer matches the selected source. Never auto-acquires.
    if (preference === 'auto' || preference === 'tracks') {
      this.stopExternalInternal();
    } else if (this.externalKind && this.externalKind !== preference) {
      this.stopExternalInternal();
    }
    this.syncEffectiveSource();
    this.updateSnapshot();
  }

  public setInputDevice(deviceId: string) {
    if (this.selectedInputDeviceId === deviceId) return;
    this.selectedInputDeviceId = deviceId;
    this.lastError = null;
    this.updateSnapshot();
    const activeKind = this.externalKind;
    if (
      this.externalStream &&
      activeKind &&
      activeKind === this.preference &&
      (activeKind === 'input' || activeKind === 'mic')
    ) {
      // Explicit device change while already listening: re-acquire on the new device.
      void this.connectExternalSource();
    }
  }

  public async refreshInputDevices(): Promise<void> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    let devices: MediaDeviceInfo[];
    try {
      devices = await navigator.mediaDevices.enumerateDevices();
    } catch {
      return;
    }
    if (this.disposed) return;
    const inputs: AudioInputDeviceInfo[] = [];
    let inputIndex = 0;
    for (const device of devices) {
      if (device.kind !== 'audioinput') continue;
      inputIndex++;
      const label = device.label?.trim() || `Thiết bị đầu vào ${inputIndex}`;
      inputs.push({
        deviceId: device.deviceId,
        label,
        isVirtual: VIRTUAL_INPUT_PATTERN.test(label),
      });
    }
    const changed =
      inputs.length !== this.inputDevices.length ||
      inputs.some((device, index) => {
        const previous = this.inputDevices[index];
        return (
          !previous ||
          previous.deviceId !== device.deviceId ||
          previous.label !== device.label ||
          previous.isVirtual !== device.isVirtual
        );
      });
    if (changed) {
      this.inputDevices = inputs;
      if (
        this.selectedInputDeviceId &&
        !inputs.some((device) => device.deviceId === this.selectedInputDeviceId)
      ) {
        this.selectedInputDeviceId = '';
      }
      this.updateSnapshot();
    }
  }

  /**
   * Must be triggered from an explicit user gesture (click / tap).
   * Requests display/tab audio, input-device audio or microphone audio
   * depending on the current source preference.
   */
  public async connectExternalSource(): Promise<void> {
    if (this.connecting || this.disposed) return;
    const preference = this.preference;
    if (preference === 'tracks') {
      this.lastError =
        'Tracks Player tự kết nối khi phát nhạc. Hãy chọn Tab/Hệ thống, Thiết bị đầu vào hoặc Microphone để kết nối nguồn ngoài.';
      this.updateSnapshot();
      return;
    }
    const kind: Exclude<AudioSourceKind, 'tracks'> = preference === 'auto' ? 'display' : preference;
    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (kind === 'display') {
      if (!mediaDevices || typeof mediaDevices.getDisplayMedia !== 'function') {
        this.lastError = 'Trình duyệt không hỗ trợ chia sẻ âm thanh Tab / Hệ thống.';
        this.updateSnapshot();
        return;
      }
    } else if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      this.lastError = 'Trình duyệt không hỗ trợ thu âm thanh từ thiết bị đầu vào.';
      this.updateSnapshot();
      return;
    }

    this.connecting = true;
    this.lastError = null;
    this.updateSnapshot();
    let stream: MediaStream | null = null;
    let installed = false;
    try {
      // Create/resume the single shared AudioContext while still inside the
      // user gesture, then request the capture (also requires the gesture).
      const context = this.ensureAudioGraph();
      if (context.state === 'suspended') {
        void context.resume().catch(() => undefined);
      }
      if (kind === 'display') {
        stream = await mediaDevices!.getDisplayMedia({
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      } else {
        const audio: MediaTrackConstraints = {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        };
        if (this.selectedInputDeviceId) {
          audio.deviceId = { exact: this.selectedInputDeviceId };
        }
        stream = await mediaDevices!.getUserMedia({ audio, video: false });
      }

      const audioTracks = stream.getAudioTracks();
      // We only need audio: release any screen/tab video track immediately.
      for (const videoTrack of stream.getVideoTracks()) {
        videoTrack.stop();
      }
      if (audioTracks.length === 0) {
        for (const track of stream.getTracks()) track.stop();
        throw new Error(
          kind === 'display'
            ? 'Nguồn chia sẻ không có âm thanh. Hãy chọn tab/cửa sổ có âm thanh và bật tùy chọn chia sẻ âm thanh (nếu trình duyệt hỗ trợ).'
            : 'Thiết bị không cung cấp rãnh âm thanh.'
        );
      }
      const audioOnlyStream = new MediaStream(audioTracks);

      // Preference may have changed while the permission dialog was open.
      const currentPreference = this.preference;
      if (currentPreference !== 'auto' && currentPreference !== kind) {
        for (const track of audioOnlyStream.getTracks()) track.stop();
        return;
      }

      this.installExternalStream(kind, audioOnlyStream);
      installed = true;
      this.lastError = null;
      this.noticeMessage = null;
      this.syncEffectiveSource(true);
      void this.refreshInputDevices();
    } catch (error) {
      if (stream && !installed) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Track already stopped.
          }
        }
      }
      this.lastError = describeCaptureError(
        error,
        kind === 'display'
          ? 'Không thể nhận âm thanh từ tab/hệ thống.'
          : 'Không thể kết nối thiết bị âm thanh.'
      );
    } finally {
      this.connecting = false;
      this.updateSnapshot();
    }
  }

  /** Stops and releases the currently captured external source (private stream). */
  public stopExternal() {
    if (!this.externalStream && !this.externalKind) return;
    const label = this.externalLabel || SOURCE_LABELS[this.externalKind ?? 'display'];
    this.stopExternalInternal();
    this.lastError = null;
    this.noticeMessage = `Đã dừng nghe ${label}.`;
    this.syncEffectiveSource();
    this.updateSnapshot();
  }

  private installExternalStream(
    kind: Exclude<AudioSourceKind, 'tracks'>,
    stream: MediaStream
  ) {
    const context = this.ensureAudioGraph();
    const analyser = this.analyser;
    if (!analyser) {
      for (const track of stream.getTracks()) track.stop();
      throw new Error('Không thể khởi tạo bộ phân tích âm thanh.');
    }
    const node = context.createMediaStreamSource(stream);

    // Replace any previously captured external stream. The new node is routed
    // to the shared analyser only if it becomes the effective source (see
    // applyEffectiveRouting), so two live sources are never mixed together.
    this.stopExternalInternal();

    this.externalStream = stream;
    this.externalNode = node;
    this.externalNodeConnected = false;
    this.externalKind = kind;
    const firstTrack = stream.getAudioTracks()[0] ?? null;
    const labelFromTrack = firstTrack?.label?.trim() || '';
    if (kind === 'display') {
      this.externalLabel = labelFromTrack || SOURCE_LABELS.display;
    } else {
      const selectedLabel = this.inputDevices.find(
        (device) => device.deviceId === this.selectedInputDeviceId
      )?.label;
      this.externalLabel =
        labelFromTrack || selectedLabel || (kind === 'input' ? SOURCE_LABELS.input : 'Microphone');
    }

    const onEnded = () => {
      this.handleExternalSourceLost(stream);
    };
    const tracks = stream.getAudioTracks();
    for (const track of tracks) {
      track.addEventListener('ended', onEnded);
    }
    stream.addEventListener('inactive', onEnded);
    this.externalCleanup = () => {
      for (const track of tracks) {
        track.removeEventListener('ended', onEnded);
      }
      stream.removeEventListener('inactive', onEnded);
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Track already stopped.
        }
      }
    };
  }

  private stopExternalInternal() {
    const cleanup = this.externalCleanup;
    const node = this.externalNode;
    this.externalCleanup = null;
    this.externalNode = null;
    this.externalStream = null;
    this.externalKind = null;
    this.externalLabel = null;
    try {
      node?.disconnect();
    } catch {
      // Already disconnected.
    }
    this.externalNodeConnected = false;
    cleanup?.();
  }

  private handleExternalSourceLost(stream: MediaStream) {
    if (this.externalStream !== stream) return;
    const label =
      this.externalLabel || SOURCE_LABELS[this.externalKind ?? 'display'];
    this.stopExternalInternal();
    this.lastError = null;
    this.noticeMessage = `Nguồn ${label} đã ngắt kết nối.`;
    // Fall back only to an already-authorized source (e.g. internal Tracks);
    // never auto-reconnect or switch to the microphone.
    this.syncEffectiveSource();
    this.updateSnapshot();
  }

  private isExternalLive(): boolean {
    if (!this.externalStream) return false;
    const tracks = this.externalStream.getAudioTracks();
    return tracks.some((track) => track.readyState === 'live');
  }

  private resolveEffectiveSource(): AudioSourceKind | null {
    const tracksActive = this.isTrackPlaying();
    const externalKind = this.isExternalLive() ? this.externalKind : null;
    switch (this.preference) {
      case 'tracks':
        return tracksActive ? 'tracks' : null;
      case 'display':
      case 'input':
      case 'mic':
        if (externalKind === this.preference) return this.preference;
        return tracksActive ? 'tracks' : null;
      case 'auto':
      default:
        // Source priority: Internal Tracks > Tab/System > Virtual Input > Mic
        if (tracksActive) return 'tracks';
        if (externalKind === 'display') return 'display';
        if (externalKind === 'input') return 'input';
        if (externalKind === 'mic') return 'mic';
        return null;
    }
  }

  private isEffectiveSourceLive(): boolean {
    if (this.effectiveSource === 'tracks') return this.isTrackPlaying();
    if (this.effectiveSource === null) return false;
    return this.isExternalLive();
  }

  private syncEffectiveSource(forceReset = false) {
    // Safety net: if an external capture died without its event being observed.
    if (this.externalStream && !this.isExternalLive()) {
      this.handleExternalSourceLost(this.externalStream);
      return;
    }
    const next = this.resolveEffectiveSource();
    const previous = this.effectiveSource;
    if (next !== previous || forceReset) {
      this.effectiveSource = next;
      if (next === null) {
        this.stopPump();
        this.resetAnalysis(true);
      } else {
        // Preserve the monotonic beat counter when switching between two live
        // sources so the lighting engine never mistakes an old beat for new.
        this.resetAnalysis(previous === null);
        this.startPump();
      }
      this.updateSnapshot();
    }
    this.applyEffectiveRouting();
  }

  /**
   * Routes ONLY the effective source into the single shared AnalyserNode.
   * Ineffective live sources (e.g. Tracks playing while Tab/System is
   * explicitly selected, or an external stream kept alive while Tracks takes
   * priority in Auto) stay connected to their own output but are muted on the
   * analysis path, so the DSP never analyses a mix of two sources.
   */
  private applyEffectiveRouting() {
    if (this.mediaAnalysisGain) {
      this.mediaAnalysisGain.gain.value = this.effectiveSource === 'tracks' ? 1 : 0;
    }
    const node = this.externalNode;
    const analyser = this.analyser;
    if (!node || !analyser) return;
    const shouldConnect =
      this.externalStream !== null &&
      this.externalKind !== null &&
      this.effectiveSource === this.externalKind;
    if (shouldConnect && !this.externalNodeConnected) {
      node.connect(analyser);
      this.externalNodeConnected = true;
    } else if (!shouldConnect && this.externalNodeConnected) {
      try {
        node.disconnect();
      } catch {
        // Already disconnected.
      }
      this.externalNodeConnected = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Audio graph (single AudioContext / AnalyserNode / MediaElementSource)
  // ---------------------------------------------------------------------------

  private ensureAudioGraph(): AudioContext {
    if (this.audioContext && this.analyser && this.mediaSource) return this.audioContext;
    if (typeof window.AudioContext !== 'function') {
      throw new Error('Trình duyệt này không hỗ trợ Web Audio API.');
    }

    const context = new window.AudioContext();
    const analyser = context.createAnalyser();
    // 2048-point FFT gives ~21.5Hz bin resolution at 44.1kHz: enough to separate kick
    // fundamentals from mid content while keeping per-frame DSP cost tiny.
    analyser.fftSize = 2048;
    analyser.minDecibels = -100;
    analyser.maxDecibels = -30;
    // Keep the raw spectrum so spectral flux / onset detection is not smeared.
    analyser.smoothingTimeConstant = 0;

    const mediaSource = context.createMediaElementSource(this.mediaElement);
    // Audible Tracks Player output goes straight to the speakers. Its analysis
    // tap passes an independent gain that is muted whenever another source is
    // the effective one, so overlapping sources never mix in the analyser.
    const mediaAnalysisGain = context.createGain();
    mediaAnalysisGain.gain.value = 0;
    // Silent pull path keeps the analysis graph rendering without routing
    // captured external audio back to the speakers (no feedback / echo).
    const silentGain = context.createGain();
    silentGain.gain.value = 0;

    mediaSource.connect(context.destination);
    mediaSource.connect(mediaAnalysisGain);
    mediaAnalysisGain.connect(analyser);
    analyser.connect(silentGain);
    silentGain.connect(context.destination);

    this.audioContext = context;
    this.analyser = analyser;
    this.mediaSource = mediaSource;
    this.mediaAnalysisGain = mediaAnalysisGain;
    this.silentOutputGain = silentGain;
    this.frequencyDb = new Float32Array(analyser.frequencyBinCount);
    this.timeDomain = new Float32Array(analyser.fftSize);
    this.spectral = new SpectralAnalyzer(analyser.fftSize);
    this.spectral.setSmoothing(this.smoothing / 100);
    this.beatTracker.setSensitivity(this.sensitivity);
    this.beatTracker.reset(true);
    this.lastSeenBeatCount = 0;
    this.lastSampleMs = 0;
    this.wasSilent = true;
    return context;
  }

  // ---------------------------------------------------------------------------
  // DSP + independent background pump
  // ---------------------------------------------------------------------------

  /**
   * Returns the latest analyzed frame (shared, pre-allocated) produced by the
   * independent audio pump. Calling this from the render loop does NOT run DSP
   * and cannot double-process the same audio source.
   */
  public sample(_nowMs: number): AudioAnalysisFrame {
    return this.frame;
  }

  private startPump() {
    if (this.pumpTimerId !== null || this.disposed) return;
    if (this.effectiveSource === null) return;
    this.lastPumpMs = 0;
    this.tickPump();
    if (this.pumpTimerId !== null || this.disposed || this.effectiveSource === null) return;
    this.pumpTimerId = window.setInterval(() => {
      this.tickPump();
    }, PUMP_INTERVAL_MS);
  }

  private stopPump() {
    if (this.pumpTimerId !== null) {
      window.clearInterval(this.pumpTimerId);
      this.pumpTimerId = null;
    }
    this.lastPumpMs = 0;
  }

  private tickPump() {
    if (this.disposed || this.effectiveSource === null) {
      this.stopPump();
      return;
    }
    if (!this.isEffectiveSourceLive()) {
      if (this.effectiveSource !== 'tracks' && this.externalKind !== null) {
        if (this.externalStream) this.handleExternalSourceLost(this.externalStream);
      } else {
        this.syncEffectiveSource();
      }
      return;
    }
    const nowMs = performance.now();
    if (this.lastPumpMs > 0 && nowMs - this.lastPumpMs > PUMP_GAP_RESET_MS) {
      // Timer throttling / background gap: reseed DSP state without emitting
      // any beat or spectral-flux transient, so no stale beats can accumulate.
      this.spectral?.reset();
      this.beatTracker.reset(false);
      this.lastSeenBeatCount = this.beatTracker.output.beatCount;
      this.lastSampleMs = 0;
      this.wasSilent = true;
      this.smoothedEnergy = 0;
      this.slowEnergy = 0;
      this.recentBeatTimes.fill(0);
      this.recentBeatCursor = 0;
    }
    this.processAudioFrame(nowMs);
    this.lastPumpMs = nowMs;
  }

  private processAudioFrame(nowMs: number): void {
    const frame = this.frame;
    frame.beat = false;
    frame.beatStrength = 0;
    frame.onset = false;
    frame.onsetStrength = 0;

    const analyser = this.analyser;
    const frequencyDb = this.frequencyDb;
    const timeDomain = this.timeDomain;
    const spectral = this.spectral;
    const sampleRate = this.audioContext?.sampleRate;
    const sourceAlive =
      this.effectiveSource !== null &&
      (this.effectiveSource === 'tracks' ? this.isTrackPlaying() : this.isExternalLive());

    const silent =
      !analyser ||
      !frequencyDb ||
      !timeDomain ||
      !spectral ||
      !sampleRate ||
      !sourceAlive;

    if (silent) {
      if (!this.wasSilent) {
        this.wasSilent = true;
        this.beatTracker.reset(false);
        this.lastSeenBeatCount = this.beatTracker.output.beatCount;
        this.spectral?.reset();
        this.slowEnergy = 0;
        this.phaseHoldUntil = 0;
        this.recentBeatTimes.fill(0);
        this.recentBeatCursor = 0;
      }
      this.resetLiveLevels();
      return;
    }

    this.wasSilent = false;
    const dtMs =
      this.lastSampleMs > 0
        ? Math.min(Math.max(nowMs - this.lastSampleMs, 4), 100)
        : 16.67;
    this.lastSampleMs = nowMs;

    analyser.getFloatFrequencyData(frequencyDb);
    analyser.getFloatTimeDomainData(timeDomain);

    const features = spectral.process(
      frequencyDb,
      timeDomain,
      sampleRate,
      dtMs / 1000
    );

    // Onset novelty: weighted towards low-frequency (kick) flux so bass hits
    // drive beat detection while broadband attacks still contribute.
    const onsetEnv = Math.min(
      1.5,
      features.fluxLow * 0.78 + features.fluxRaw * 0.42
    );
    const beat = this.beatTracker.process({
      nowMs,
      dtMs,
      onsetEnv,
      fluxLow: features.fluxLow,
      fluxFull: features.fluxRaw,
      bass: features.bass,
      rms: features.rms,
      peak: features.peak,
    });

    frame.rms = features.rms;
    frame.rmsEnvelope = features.rmsEnvelope;
    frame.peak = features.peak;
    frame.peakHold = features.peakHold;
    frame.peakTransient = features.peakTransient;
    frame.bass = features.bass;
    frame.mid = features.mid;
    frame.treble = features.treble;
    frame.spectralCentroid = features.spectralCentroid;
    frame.spectralCentroidHz = features.spectralCentroidHz;
    frame.spectralFlux = features.spectralFlux;
    frame.spectralRolloff = features.spectralRolloff;
    frame.spectralRolloffHz = features.spectralRolloffHz;
    frame.zeroCrossingRate = features.zeroCrossingRate;
    frame.onset = beat.onset;
    frame.onsetStrength = beat.onsetStrength;
    frame.beat = beat.beat;
    frame.beatStrength = beat.beatStrength;
    frame.beatConfidence = beat.beatConfidence;
    frame.beatCount = beat.beatCount;
    frame.beatPhase = beat.beatPhase;
    frame.beatIntervalMs = beat.beatIntervalMs;
    frame.bpm = beat.bpm;
    frame.bpmConfidence = beat.bpmConfidence;

    if (beat.beat && beat.beatCount !== this.lastSeenBeatCount) {
      this.lastSeenBeatCount = beat.beatCount;
      this.recentBeatTimes[this.recentBeatCursor] = nowMs;
      this.recentBeatCursor = (this.recentBeatCursor + 1) % this.recentBeatTimes.length;
    }

    this.updateMusicalPhase(nowMs);
  }

  public dispose() {
    this.disposed = true;
    this.stopPump();
    this.stopExternalInternal();
    for (const eventName of MEDIA_EVENTS) {
      this.mediaElement.removeEventListener(eventName, this.handleMediaEvent);
    }
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.removeEventListener === 'function'
    ) {
      navigator.mediaDevices.removeEventListener('devicechange', this.handleDeviceChange);
    }
    this.mediaElement.pause();
    this.mediaElement.removeAttribute('src');
    this.mediaElement.load();
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.mediaSource?.disconnect();
    this.mediaAnalysisGain?.disconnect();
    this.analyser?.disconnect();
    this.silentOutputGain?.disconnect();
    this.mediaSource = null;
    this.mediaAnalysisGain = null;
    this.analyser = null;
    this.silentOutputGain = null;
    this.externalNodeConnected = false;
    this.spectral = null;
    const context = this.audioContext;
    this.audioContext = null;
    if (context && context.state !== 'closed') {
      void context.close().catch((error: unknown) => {
        console.error('Unable to close the studio AudioContext.', error);
      });
    }
    this.snapshotSubscribers.clear();
  }

  private resetAnalysis(resetBeatCount: boolean) {
    this.spectral?.reset();
    this.beatTracker.reset(resetBeatCount);
    this.lastSeenBeatCount = this.beatTracker.output.beatCount;
    this.lastSampleMs = 0;
    this.wasSilent = true;
    this.smoothedEnergy = 0;
    this.slowEnergy = 0;
    this.phaseHoldUntil = 0;
    this.recentBeatTimes.fill(0);
    this.recentBeatCursor = 0;
    const frame = this.frame;
    frame.beatCount = this.beatTracker.output.beatCount;
    frame.beat = false;
    frame.beatStrength = 0;
    frame.onset = false;
    frame.onsetStrength = 0;
    frame.energy = 0;
    frame.phase = 'intro';
    this.resetLiveLevels();
  }

  private updateMusicalPhase(nowMs: number) {
    const sens = Math.max(0.8, this.sensitivity);
    const rawEnergy = Math.min(
      1,
      (this.frame.rmsEnvelope * 0.5 + this.frame.bass * 0.32 + this.frame.mid * 0.18) *
        sens *
        2.0
    );
    this.smoothedEnergy += (rawEnergy - this.smoothedEnergy) * 0.14;
    this.slowEnergy += (this.smoothedEnergy - this.slowEnergy) * 0.025;
    this.frame.energy = this.smoothedEnergy;

    let beatsInWindow = 0;
    for (let i = 0; i < this.recentBeatTimes.length; i++) {
      const t = this.recentBeatTimes[i];
      if (t > 0 && nowMs - t <= 3800) beatsInWindow++;
    }

    const slope = this.smoothedEnergy - this.slowEnergy;
    let nextPhase = this.frame.phase;

    if (this.smoothedEnergy < 0.26 && beatsInWindow <= 2) {
      nextPhase = 'intro';
    } else if (this.smoothedEnergy >= 0.64 && beatsInWindow >= 4) {
      nextPhase = 'drop';
    } else if (slope > 0.055 && this.smoothedEnergy >= 0.3) {
      nextPhase = 'build';
    } else {
      nextPhase = 'groove';
    }

    if (nextPhase !== this.frame.phase && nowMs >= this.phaseHoldUntil) {
      this.frame.phase = nextPhase;
      this.phaseHoldUntil = nowMs + (nextPhase === 'drop' ? 1400 : 900);
    }
  }

  private resetLiveLevels() {
    const frame = this.frame;
    frame.rms = 0;
    frame.rmsEnvelope = 0;
    frame.peak = 0;
    frame.peakHold = 0;
    frame.peakTransient = 0;
    frame.bass = 0;
    frame.mid = 0;
    frame.treble = 0;
    frame.spectralCentroid = 0;
    frame.spectralCentroidHz = 0;
    frame.spectralFlux = 0;
    frame.spectralRolloff = 0;
    frame.spectralRolloffHz = 0;
    frame.zeroCrossingRate = 0;
    frame.onset = false;
    frame.onsetStrength = 0;
    frame.beat = false;
    frame.beatStrength = 0;
    frame.beatConfidence = 0;
    frame.beatCount = this.beatTracker.output.beatCount;
    frame.beatPhase = 0;
    frame.beatIntervalMs = null;
    frame.bpm = null;
    frame.bpmConfidence = 0;
    frame.energy *= 0.85;
    if (frame.energy < 0.02) {
      frame.energy = 0;
      frame.phase = 'intro';
    }
  }
}
