import { AudioAnalysisFrame } from '../types';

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
const BPM_MIN_INTERVAL_MS = 300;
const BPM_MAX_INTERVAL_MS = 1500;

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

export class AudioAnalyzer {
  public readonly mediaElement: HTMLAudioElement;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private frequencyData: Uint8Array<ArrayBuffer> | null = null;
  private waveformData: Uint8Array<ArrayBuffer> | null = null;
  private objectUrl: string | null = null;
  private trackName = '';
  private sensitivity = 1;
  private smoothing = 0.58;
  private readonly energyHistory = new Float32Array(90);
  private readonly energyHistoryTimes = new Float64Array(90);
  private energyHistoryCursor = 0;
  private energyHistoryCount = 0;
  private readonly beatIntervals = new Float64Array(8);
  private readonly sortedBeatIntervals = new Float64Array(8);
  private beatIntervalCursor = 0;
  private beatIntervalCount = 0;
  private lastBeatAt = 0;
  private lastBpmBeatAt = 0;
  private smoothedEnergy = 0;
  private slowEnergy = 0;
  private phaseHoldUntil = 0;
  private readonly recentBeatTimes = new Float64Array(12);
  private recentBeatCursor = 0;
  private readonly frame: AudioAnalysisFrame = {
    rms: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    beat: false,
    beatStrength: 0,
    beatCount: 0,
    bpm: null,
    energy: 0,
    phase: 'intro',
  };

  constructor() {
    this.mediaElement = new Audio();
    this.mediaElement.preload = 'metadata';
  }

  public get currentTrackName() {
    return this.trackName;
  }

  public get hasTrack() {
    return this.objectUrl !== null;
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
    this.resetAnalysis();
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

    this.ensureAudioGraph();
    if (this.audioContext?.state === 'suspended') {
      await this.audioContext.resume();
    }
    await this.mediaElement.play();
  }

  public pause() {
    this.mediaElement.pause();
  }

  public stop() {
    this.mediaElement.pause();
    this.mediaElement.currentTime = 0;
    this.resetAnalysis();
  }

  public seekTo(seconds: number) {
    if (!Number.isFinite(seconds) || !Number.isFinite(this.mediaElement.duration)) return;
    this.mediaElement.currentTime = Math.max(
      0,
      Math.min(seconds, this.mediaElement.duration)
    );
  }

  public setSensitivity(value: number) {
    this.sensitivity = Math.max(0.5, Math.min(value, 2.5));
  }

  public setSmoothing(value: number) {
    this.smoothing = Math.max(0, Math.min(value / 100, 1)) * 0.9;
    if (this.analyser) this.analyser.smoothingTimeConstant = this.smoothing;
  }

  public sample(nowMs: number): AudioAnalysisFrame {
    const frame = this.frame;
    frame.beat = false;
    frame.beatStrength = 0;

    if (!this.analyser || !this.frequencyData || !this.waveformData || this.mediaElement.paused) {
      this.resetLiveLevels();
      return frame;
    }

    this.analyser.getByteFrequencyData(this.frequencyData);
    this.analyser.getByteTimeDomainData(this.waveformData);
    frame.rms = this.calculateRms();
    frame.bass = this.averageBand(20, 250);
    frame.mid = this.averageBand(250, 4000);
    frame.treble = this.averageBand(4000, 16000);
    this.detectBeat(nowMs, frame.bass);
    this.updateMusicalPhase(nowMs);
    return frame;
  }

  public dispose() {
    this.mediaElement.pause();
    this.mediaElement.removeAttribute('src');
    this.mediaElement.load();
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.mediaSource?.disconnect();
    this.analyser?.disconnect();
    const context = this.audioContext;
    this.audioContext = null;
    if (context && context.state !== 'closed') {
      void context.close().catch((error: unknown) => {
        console.error('Unable to close the studio AudioContext.', error);
      });
    }
  }

  private ensureAudioGraph() {
    if (this.audioContext && this.analyser && this.mediaSource) return;
    if (typeof window.AudioContext !== 'function') {
      throw new Error('Trình duyệt này không hỗ trợ Web Audio API.');
    }

    const context = new window.AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = this.smoothing;
    const mediaSource = context.createMediaElementSource(this.mediaElement);
    mediaSource.connect(analyser);
    analyser.connect(context.destination);

    this.audioContext = context;
    this.analyser = analyser;
    this.mediaSource = mediaSource;
    this.frequencyData = new Uint8Array(analyser.frequencyBinCount);
    this.waveformData = new Uint8Array(analyser.fftSize);
  }

  private calculateRms() {
    const waveformData = this.waveformData!;
    let sumSquares = 0;
    for (let index = 0; index < waveformData.length; index++) {
      const sample = (waveformData[index] - 128) / 128;
      sumSquares += sample * sample;
    }
    return Math.min(1, Math.sqrt(sumSquares / waveformData.length));
  }

  private averageBand(minHz: number, maxHz: number) {
    const frequencyData = this.frequencyData!;
    const binWidth = this.audioContext!.sampleRate / this.analyser!.fftSize;
    const firstBin = Math.max(1, Math.floor(minHz / binWidth));
    const lastBin = Math.min(frequencyData.length, Math.ceil(maxHz / binWidth));
    let total = 0;
    for (let index = firstBin; index < lastBin; index++) {
      total += frequencyData[index];
    }
    const binCount = lastBin - firstBin;
    return binCount > 0 ? total / (binCount * 255) : 0;
  }

  private detectBeat(nowMs: number, bassEnergy: number) {
    let averageEnergy = 0;
    let recentSampleCount = 0;
    for (let index = 0; index < this.energyHistoryCount; index++) {
      if (nowMs - this.energyHistoryTimes[index] <= 1600) {
        averageEnergy += this.energyHistory[index];
        recentSampleCount++;
      }
    }
    if (recentSampleCount > 0) {
      averageEnergy /= recentSampleCount;
    }

    const relativeThreshold = Math.max(0.85, 1.12 - (this.sensitivity - 1) * 0.18);
    const threshold = Math.max(0.012 / this.sensitivity, averageEnergy * relativeThreshold);
    if (
      bassEnergy > threshold &&
      this.frame.rms > 0.02 &&
      nowMs - this.lastBeatAt >= 260
    ) {
      this.frame.beat = true;
      this.frame.beatStrength = Math.max(
        0,
        Math.min(1, (bassEnergy - threshold) / Math.max(threshold, 0.01))
      );
      this.frame.beatCount++;
      this.recentBeatTimes[this.recentBeatCursor] = nowMs;
      this.recentBeatCursor = (this.recentBeatCursor + 1) % this.recentBeatTimes.length;

      if (this.lastBpmBeatAt > 0) {
        const interval = nowMs - this.lastBpmBeatAt;
        if (interval >= BPM_MIN_INTERVAL_MS && interval <= BPM_MAX_INTERVAL_MS) {
          this.beatIntervals[this.beatIntervalCursor] = interval;
          this.beatIntervalCursor = (this.beatIntervalCursor + 1) % this.beatIntervals.length;
          this.beatIntervalCount = Math.min(
            this.beatIntervalCount + 1,
            this.beatIntervals.length
          );
          for (let index = 0; index < this.beatIntervalCount; index++) {
            const intervalValue = this.beatIntervals[index];
            let insertionIndex = index;
            while (
              insertionIndex > 0 &&
              this.sortedBeatIntervals[insertionIndex - 1] > intervalValue
            ) {
              this.sortedBeatIntervals[insertionIndex] =
                this.sortedBeatIntervals[insertionIndex - 1];
              insertionIndex--;
            }
            this.sortedBeatIntervals[insertionIndex] = intervalValue;
          }
          const middle = Math.floor(this.beatIntervalCount / 2);
          const median =
            this.beatIntervalCount % 2 === 0
              ? (this.sortedBeatIntervals[middle - 1] + this.sortedBeatIntervals[middle]) / 2
              : this.sortedBeatIntervals[middle];
          const estimate = 60000 / median;
          this.frame.bpm = Math.round(estimate);
          this.lastBpmBeatAt = nowMs;
        } else if (interval > BPM_MAX_INTERVAL_MS) {
          this.lastBpmBeatAt = nowMs;
        }
      } else {
        this.lastBpmBeatAt = nowMs;
      }
      this.lastBeatAt = nowMs;
    }

    this.energyHistory[this.energyHistoryCursor] = bassEnergy;
    this.energyHistoryTimes[this.energyHistoryCursor] = nowMs;
    this.energyHistoryCursor = (this.energyHistoryCursor + 1) % this.energyHistory.length;
    this.energyHistoryCount = Math.min(
      this.energyHistoryCount + 1,
      this.energyHistory.length
    );
  }

  private resetAnalysis() {
    this.energyHistory.fill(0);
    this.energyHistoryTimes.fill(0);
    this.beatIntervals.fill(0);
    this.sortedBeatIntervals.fill(0);
    this.energyHistoryCursor = 0;
    this.energyHistoryCount = 0;
    this.beatIntervalCursor = 0;
    this.beatIntervalCount = 0;
    this.lastBeatAt = 0;
    this.lastBpmBeatAt = 0;
    this.smoothedEnergy = 0;
    this.slowEnergy = 0;
    this.phaseHoldUntil = 0;
    this.recentBeatTimes.fill(0);
    this.recentBeatCursor = 0;
    this.frame.beatCount = 0;
    this.frame.bpm = null;
    this.frame.energy = 0;
    this.frame.phase = 'intro';
    this.resetLiveLevels();
  }

  private updateMusicalPhase(nowMs: number) {
    const rawEnergy = Math.min(
      1,
      (this.frame.rms * 0.45 + this.frame.bass * 0.35 + this.frame.mid * 0.2) *
        Math.max(0.8, this.sensitivity) *
        1.9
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
    this.frame.rms = 0;
    this.frame.bass = 0;
    this.frame.mid = 0;
    this.frame.treble = 0;
    this.frame.beat = false;
    this.frame.beatStrength = 0;
    this.frame.energy *= 0.85;
    if (this.frame.energy < 0.02) {
      this.frame.energy = 0;
      this.frame.phase = 'intro';
    }
  }
}
