import { AudioAnalysisFrame } from '../types';

const ACCEPTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'];
const BPM_MIN_INTERVAL_MS = 300;
const BPM_MAX_INTERVAL_MS = 1500;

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
  private readonly frame: AudioAnalysisFrame = {
    rms: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    beat: false,
    beatStrength: 0,
    beatCount: 0,
    bpm: null,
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
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ACCEPTED_AUDIO_EXTENSIONS.includes(extension)) {
      throw new Error('Chỉ hỗ trợ file MP3, WAV, OGG hoặc M4A.');
    }

    this.mediaElement.pause();
    this.mediaElement.removeAttribute('src');
    this.mediaElement.load();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);

    this.objectUrl = URL.createObjectURL(file);
    this.trackName = file.name;
    this.mediaElement.src = this.objectUrl;
    this.mediaElement.load();
    this.resetAnalysis();
  }

  public async play() {
    if (!this.hasTrack) {
      throw new Error('Chọn file nhạc trước khi phát.');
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
    this.frame.beatCount = 0;
    this.frame.bpm = null;
    this.resetLiveLevels();
  }

  private resetLiveLevels() {
    this.frame.rms = 0;
    this.frame.bass = 0;
    this.frame.mid = 0;
    this.frame.treble = 0;
    this.frame.beat = false;
    this.frame.beatStrength = 0;
  }
}
