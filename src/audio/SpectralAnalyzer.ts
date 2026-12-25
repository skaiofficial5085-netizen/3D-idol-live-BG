/**
 * Spectral / time-domain feature extraction for the studio audio engine.
 *
 * Consumes raw data from an AnalyserNode (`getFloatFrequencyData` in dB and
 * `getFloatTimeDomainData` in -1..1) and produces normalised features used by
 * the lighting engine. All buffers are pre-allocated so `process()` performs
 * no per-frame allocations.
 */

export interface SpectralFeatures {
  rms: number;
  rmsEnvelope: number;
  peak: number;
  peakHold: number;
  peakTransient: number;
  bass: number;
  mid: number;
  treble: number;
  spectralCentroid: number;
  spectralCentroidHz: number;
  spectralFlux: number;
  fluxRaw: number;
  fluxLow: number;
  fluxMid: number;
  fluxHigh: number;
  spectralRolloff: number;
  spectralRolloffHz: number;
  zeroCrossingRate: number;
}

const DB_MIN = -100;
const DB_MAX = -30;
const DB_RANGE = DB_MAX - DB_MIN;
const LOG_MAG_SCALE = 120;

const BASS_MIN_HZ = 20;
const BASS_MAX_HZ = 250;
const MID_MAX_HZ = 4000;
const TREBLE_MAX_HZ = 16000;

const CENTROID_MIN_HZ = 60;
const CENTROID_MAX_HZ = 8000;
const CENTROID_LOG_RANGE = Math.log(CENTROID_MAX_HZ / CENTROID_MIN_HZ);

const ROLLOFF_MIN_HZ = 120;
const ROLLOFF_MAX_HZ = 12000;
const ROLLOFF_LOG_RANGE = Math.log(ROLLOFF_MAX_HZ / ROLLOFF_MIN_HZ);

const RMS_ATTACK_TAU = 0.03;
const RMS_RELEASE_TAU = 0.2;
const PEAK_HOLD_TAU = 0.36;
const PEAK_SLOW_TAU = 0.65;
const PEAK_TRANSIENT_TAU = 0.09;
const FLUX_ATTACK_TAU = 0.035;
const FLUX_RELEASE_TAU = 0.16;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(value: number, edge0: number, edge1: number): number {
  const t = clamp01((value - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function timeCoefficient(dtSeconds: number, tauSeconds: number): number {
  return 1 - Math.exp(-Math.max(0, dtSeconds) / Math.max(1e-4, tauSeconds));
}

export class SpectralAnalyzer {
  private readonly fftSize: number;
  private readonly binCount: number;
  private readonly prevLogMag: Float32Array;
  private readonly smoothMag: Float32Array;
  private initialized = false;

  private rmsEnvelope = 0;
  private peakHold = 0;
  private peakSlow = 0;
  private peakTransient = 0;
  private fluxSmoothed = 0;
  private smoothing = 0.45;

  public readonly features: SpectralFeatures = {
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
    fluxRaw: 0,
    fluxLow: 0,
    fluxMid: 0,
    fluxHigh: 0,
    spectralRolloff: 0,
    spectralRolloffHz: 0,
    zeroCrossingRate: 0,
  };

  constructor(fftSize: number) {
    this.fftSize = fftSize;
    this.binCount = fftSize >> 1;
    this.prevLogMag = new Float32Array(this.binCount);
    this.smoothMag = new Float32Array(this.binCount);
  }

  /** Normalised UI smoothing value (0..1): larger means rounder spectral shape. */
  public setSmoothing(value: number) {
    this.smoothing = clamp01(value);
  }

  public reset() {
    this.prevLogMag.fill(0);
    this.smoothMag.fill(0);
    this.initialized = false;
    this.rmsEnvelope = 0;
    this.peakHold = 0;
    this.peakSlow = 0;
    this.peakTransient = 0;
    this.fluxSmoothed = 0;
    const f = this.features;
    f.rms = 0;
    f.rmsEnvelope = 0;
    f.peak = 0;
    f.peakHold = 0;
    f.peakTransient = 0;
    f.bass = 0;
    f.mid = 0;
    f.treble = 0;
    f.spectralCentroid = 0;
    f.spectralCentroidHz = 0;
    f.spectralFlux = 0;
    f.fluxRaw = 0;
    f.fluxLow = 0;
    f.fluxMid = 0;
    f.fluxHigh = 0;
    f.spectralRolloff = 0;
    f.spectralRolloffHz = 0;
    f.zeroCrossingRate = 0;
  }

  /**
   * Process one analysis frame.
   * @param frequencyDb Output of AnalyserNode.getFloatFrequencyData (dBFS).
   * @param timeDomain Output of AnalyserNode.getFloatTimeDomainData (-1..1).
   * @param sampleRate AudioContext sample rate.
   * @param dtSeconds Time elapsed since the previous frame (clamped by caller).
   */
  public process(
    frequencyDb: Float32Array,
    timeDomain: Float32Array,
    sampleRate: number,
    dtSeconds: number
  ): SpectralFeatures {
    const f = this.features;
    const dt = Math.min(Math.max(dtSeconds, 0.001), 0.1);
    const binCount = Math.min(this.binCount, frequencyDb.length);
    const binWidth = sampleRate / this.fftSize;

    // ---------------------------------------------------------------
    // 1. Time-domain features: RMS, peak, zero-crossing rate
    // ---------------------------------------------------------------
    const sampleLength = timeDomain.length;
    let sumSquares = 0;
    let peak = 0;
    let crossings = 0;
    let prevPositive = timeDomain[0] >= 0;
    for (let i = 0; i < sampleLength; i++) {
      const sample = timeDomain[i];
      sumSquares += sample * sample;
      const abs = sample < 0 ? -sample : sample;
      if (abs > peak) peak = abs;
      if (i > 0) {
        const positive = sample >= 0;
        if (positive !== prevPositive) crossings++;
        prevPositive = positive;
      }
    }
    const rms = sampleLength > 0 ? Math.sqrt(sumSquares / sampleLength) : 0;
    const zeroCrossingRate =
      sampleLength > 1 ? clamp01((crossings / (sampleLength - 1)) * 2) : 0;

    // RMS envelope (fast attack / smooth release)
    const rmsCoeff = rms > this.rmsEnvelope ? timeCoefficient(dt, RMS_ATTACK_TAU) : timeCoefficient(dt, RMS_RELEASE_TAU);
    this.rmsEnvelope += (rms - this.rmsEnvelope) * rmsCoeff;

    // Peak hold + transient detector (only sharp rises above the slow average)
    if (peak > this.peakHold) this.peakHold = peak;
    else this.peakHold *= Math.exp(-dt / PEAK_HOLD_TAU);

    const peakRise = peak - Math.max(this.peakSlow, 0.12);
    const peakTransientTarget =
      clamp01(peakRise / 0.26) *
      smoothstep(peak, 0.3, 0.65) *
      smoothstep(rms, 0.025, 0.09);
    if (peakTransientTarget > this.peakTransient) {
      this.peakTransient = peakTransientTarget;
    } else {
      this.peakTransient *= Math.exp(-dt / PEAK_TRANSIENT_TAU);
    }
    const peakSlowCoeff = timeCoefficient(dt, PEAK_SLOW_TAU);
    this.peakSlow += (peak - this.peakSlow) * peakSlowCoeff;

    // ---------------------------------------------------------------
    // 2. Frequency-domain pass: bands, flux
    // ---------------------------------------------------------------
    let bassSum = 0;
    let bassCount = 0;
    let midSum = 0;
    let midCount = 0;
    let trebleSum = 0;
    let trebleCount = 0;

    let fluxAllSum = 0;
    let fluxAllCount = 0;
    let fluxLowSum = 0;
    let fluxLowCount = 0;
    let fluxMidSum = 0;
    let fluxMidCount = 0;
    let fluxHighSum = 0;
    let fluxHighCount = 0;

    if (!this.initialized) {
      for (let i = 1; i < binCount; i++) {
        const db = frequencyDb[i];
        const mag = db > -140 ? Math.pow(10, db / 20) : 0;
        this.prevLogMag[i] = Math.log1p(mag * LOG_MAG_SCALE);
        this.smoothMag[i] = mag;
      }
      this.initialized = true;
    }

    const shapeAlpha = 0.65 - this.smoothing * 0.35;

    for (let i = 1; i < binCount; i++) {
      const db = frequencyDb[i];
      const freq = i * binWidth;

      // Band energy on the same 0..1 dB scale used by AnalyserNode byte data
      const normalised = db <= DB_MIN ? 0 : db >= DB_MAX ? 1 : (db - DB_MIN) / DB_RANGE;
      if (freq >= BASS_MIN_HZ && freq < BASS_MAX_HZ) {
        bassSum += normalised;
        bassCount++;
      } else if (freq >= BASS_MAX_HZ && freq < MID_MAX_HZ) {
        midSum += normalised;
        midCount++;
      } else if (freq >= MID_MAX_HZ && freq < TREBLE_MAX_HZ) {
        trebleSum += normalised;
        trebleCount++;
      }

      // Linear magnitude (used for spectral shape and flux)
      const safeDb = db < -140 ? -140 : db;
      const mag = Math.pow(10, safeDb / 20);
      this.smoothMag[i] += (mag - this.smoothMag[i]) * shapeAlpha;

      // Positive spectral flux on log-compressed magnitudes
      const logMag = Math.log1p(mag * LOG_MAG_SCALE);
      const diff = logMag - this.prevLogMag[i];
      this.prevLogMag[i] = logMag;
      if (diff > 0) {
        fluxAllSum += diff;
        fluxAllCount++;
        if (freq < BASS_MAX_HZ) {
          fluxLowSum += diff;
          fluxLowCount++;
        } else if (freq < MID_MAX_HZ) {
          fluxMidSum += diff;
          fluxMidCount++;
        } else if (freq < TREBLE_MAX_HZ) {
          fluxHighSum += diff;
          fluxHighCount++;
        }
      }
    }

    // Include every bin in the broadband flux denominator so sparse high bands
    // do not over-amplify noise.
    const fluxRaw = clamp01(fluxAllSum / Math.max(1, binCount - 1) / 0.12);
    const fluxLow = fluxLowCount > 0 ? clamp01(fluxLowSum / fluxLowCount / 1.0) : 0;
    const fluxMid = fluxMidCount > 0 ? clamp01(fluxMidSum / fluxMidCount / 0.55) : 0;
    const fluxHigh = fluxHighCount > 0 ? clamp01(fluxHighSum / fluxHighCount / 0.35) : 0;

    const fluxCoeff =
      fluxRaw > this.fluxSmoothed
        ? timeCoefficient(dt, FLUX_ATTACK_TAU)
        : timeCoefficient(dt, FLUX_RELEASE_TAU);
    this.fluxSmoothed += (fluxRaw - this.fluxSmoothed) * fluxCoeff;

    // ---------------------------------------------------------------
    // 3. Spectral shape: centroid + 85% rolloff
    // ---------------------------------------------------------------
    let weightedFreq = 0;
    let magnitudeSum = 0;
    let energySum = 0;
    for (let i = 1; i < binCount; i++) {
      const freq = i * binWidth;
      const mag = this.smoothMag[i];
      if (mag <= 0) continue;
      if (freq >= CENTROID_MIN_HZ && freq <= CENTROID_MAX_HZ) {
        weightedFreq += freq * mag;
        magnitudeSum += mag;
      }
      if (freq >= BASS_MIN_HZ && freq <= TREBLE_MAX_HZ) {
        energySum += mag * mag;
      }
    }

    let centroidHz = 0;
    if (magnitudeSum > 1e-12) {
      centroidHz = weightedFreq / magnitudeSum;
    }
    const spectralCentroid =
      centroidHz > CENTROID_MIN_HZ
        ? clamp01(Math.log(centroidHz / CENTROID_MIN_HZ) / CENTROID_LOG_RANGE)
        : 0;

    let rolloffHz = 0;
    if (energySum > 1e-18) {
      const threshold = energySum * 0.85;
      let cumulative = 0;
      const maxIndex = Math.min(binCount - 1, Math.floor(TREBLE_MAX_HZ / binWidth));
      for (let i = 1; i <= maxIndex; i++) {
        const freq = i * binWidth;
        if (freq < BASS_MIN_HZ) continue;
        const mag = this.smoothMag[i];
        cumulative += mag * mag;
        if (cumulative >= threshold) {
          rolloffHz = freq;
          break;
        }
      }
      if (rolloffHz <= 0) rolloffHz = maxIndex * binWidth;
    }
    const spectralRolloff =
      rolloffHz > ROLLOFF_MIN_HZ
        ? clamp01(Math.log(rolloffHz / ROLLOFF_MIN_HZ) / ROLLOFF_LOG_RANGE)
        : 0;

    f.rms = rms;
    f.rmsEnvelope = this.rmsEnvelope;
    f.peak = peak;
    f.peakHold = this.peakHold;
    f.peakTransient = this.peakTransient;
    f.bass = bassCount > 0 ? bassSum / bassCount : 0;
    f.mid = midCount > 0 ? midSum / midCount : 0;
    f.treble = trebleCount > 0 ? trebleSum / trebleCount : 0;
    f.spectralCentroid = spectralCentroid;
    f.spectralCentroidHz = centroidHz;
    f.spectralFlux = this.fluxSmoothed;
    f.fluxRaw = fluxRaw;
    f.fluxLow = fluxLow;
    f.fluxMid = fluxMid;
    f.fluxHigh = fluxHigh;
    f.spectralRolloff = spectralRolloff;
    f.spectralRolloffHz = rolloffHz;
    f.zeroCrossingRate = zeroCrossingRate;
    return f;
  }
}
