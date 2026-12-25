/**
 * Onset-based, frequency-aware beat tracking and stable BPM estimation.
 *
 * Goals:
 * - Adaptive onset threshold (mean + k * std over a sliding window).
 * - Noise / energy rejection so quiet hiss never triggers a beat.
 * - Confidence scoring for every beat; low-confidence candidates are rejected.
 * - Stable BPM with temporal smoothing, outlier rejection and a hysteresis
 *   window before switching tempo, so BPM never jumps around.
 * - `bpm` is exposed as `null` whenever tempo confidence is low.
 * - Continuous beat phase (0..1) used for phase-locked lighting sweeps.
 */

export interface BeatTrackerInput {
  nowMs: number;
  dtMs: number;
  /** Combined onset novelty (low-band flux weighted + broadband flux). */
  onsetEnv: number;
  fluxLow: number;
  fluxFull: number;
  bass: number;
  rms: number;
  peak: number;
}

export interface BeatTrackerOutput {
  onset: boolean;
  onsetStrength: number;
  beat: boolean;
  beatStrength: number;
  beatConfidence: number;
  beatCount: number;
  beatPhase: number;
  beatIntervalMs: number | null;
  bpm: number | null;
  bpmConfidence: number;
}

const HISTORY_CAPACITY = 128;
const HISTORY_WINDOW_MS = 1000;
const INTERVAL_CAPACITY = 24;
const MAX_GAP_MS = 4500;
const BPM_MIN = 68;
const BPM_MAX = 180;
const ONSET_REFRACTORY_MS = 68;

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(value: number, edge0: number, edge1: number): number {
  const t = clamp01((value - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export class BeatTempoTracker {
  private sensitivity = 1;

  // Adaptive onset threshold history
  private readonly envHistory = new Float32Array(HISTORY_CAPACITY);
  private readonly envTimes = new Float64Array(HISTORY_CAPACITY);
  private historyCursor = 0;
  private historyCount = 0;

  // Rhythm tracking state
  private readonly intervals = new Float64Array(INTERVAL_CAPACITY);
  private readonly intervalWeights = new Float64Array(INTERVAL_CAPACITY);
  private readonly sortedIntervals = new Float64Array(INTERVAL_CAPACITY);
  private readonly sortedWeights = new Float64Array(INTERVAL_CAPACITY);
  private intervalCursor = 0;
  private intervalCount = 0;

  private prevEnv = 0;
  private lastOnsetMs = -1e9;
  private lastBeatMs = -1e9;
  private hasBeat = false;
  private lastRawIntervalMs = 0;
  private beatCount = 0;
  private bassSlow = 0.2;

  private bpmEstimate: number | null = null;
  private bpmConfidenceBase = 0;
  private pendingBpm: number | null = null;
  private pendingCount = 0;
  private eventConfidence = 0;

  public readonly output: BeatTrackerOutput = {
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
  };

  public setSensitivity(value: number) {
    this.sensitivity = clamp(value, 0.5, 2.5);
  }

  public reset(resetBeatCount = false) {
    this.envHistory.fill(0);
    this.envTimes.fill(0);
    this.historyCursor = 0;
    this.historyCount = 0;

    this.intervals.fill(0);
    this.intervalWeights.fill(0);
    this.intervalCursor = 0;
    this.intervalCount = 0;

    this.prevEnv = 0;
    this.lastOnsetMs = -1e9;
    this.lastBeatMs = -1e9;
    this.hasBeat = false;
    this.lastRawIntervalMs = 0;
    this.bassSlow = 0.2;

    this.bpmEstimate = null;
    this.bpmConfidenceBase = 0;
    this.pendingBpm = null;
    this.pendingCount = 0;
    this.eventConfidence = 0;
    if (resetBeatCount) this.beatCount = 0;

    const out = this.output;
    out.onset = false;
    out.onsetStrength = 0;
    out.beat = false;
    out.beatStrength = 0;
    out.beatConfidence = 0;
    out.beatCount = this.beatCount;
    out.beatPhase = 0;
    out.beatIntervalMs = null;
    out.bpm = null;
    out.bpmConfidence = 0;
  }

  public process(input: BeatTrackerInput): BeatTrackerOutput {
    const now = input.nowMs;
    const dt = clamp(input.dtMs, 4, 100) / 1000;
    const sens = this.sensitivity;
    const out = this.output;

    out.onset = false;
    out.onsetStrength = 0;
    out.beat = false;
    out.beatStrength = 0;

    // Clear stale tempo after a long musical gap (no fake BPM kept on screen)
    if (this.hasBeat && now - this.lastBeatMs > MAX_GAP_MS) {
      this.clearTempoState();
    }

    // ---------------------------------------------------------------
    // 1. Adaptive threshold from recent onset novelty (excluding now)
    // ---------------------------------------------------------------
    let sum = 0;
    let sumSquares = 0;
    let sampleCount = 0;
    for (let i = 0; i < this.historyCount; i++) {
      const age = now - this.envTimes[i];
      if (age > 0 && age <= HISTORY_WINDOW_MS) {
        const v = this.envHistory[i];
        sum += v;
        sumSquares += v * v;
        sampleCount++;
      }
    }
    const mean = sampleCount > 5 ? sum / sampleCount : 0.04;
    const variance = sampleCount > 5 ? Math.max(0, sumSquares / sampleCount - mean * mean) : 0.0025;
    const std = Math.sqrt(variance);
    const k = clamp(1.05 - (sens - 1) * 0.3, 0.62, 1.45);
    const floor = Math.max(0.032, 0.105 - (sens - 1) * 0.035);
    const threshold = Math.max(floor, mean + k * std);

    const env = Math.max(0, input.onsetEnv);
    const envSens = env * sens;
    const energyGate =
      smoothstep(input.rms, 0.012, 0.055) * smoothstep(input.peak, 0.04, 0.17);

    const rising = env > this.prevEnv + 1e-5;
    const onsetCandidate =
      rising &&
      envSens > threshold &&
      env > 0.06 &&
      energyGate > 0.2 &&
      now - this.lastOnsetMs >= ONSET_REFRACTORY_MS;

    if (onsetCandidate) {
      const onsetStrength = clamp01((envSens - threshold) / Math.max(0.25, threshold));
      out.onset = true;
      out.onsetStrength = onsetStrength;
      this.lastOnsetMs = now;

      // -------------------------------------------------------------
      // 2. Frequency-aware beat confidence
      // -------------------------------------------------------------
      const minGap = this.getMinBeatGap();
      const gapOk = !this.hasBeat || now - this.lastBeatMs >= minGap;
      if (gapOk) {
        const excess = clamp((envSens - threshold) / Math.max(0.22, threshold), 0, 1.25);
        const lowPresence = clamp01((input.fluxLow - 0.08) / 0.5);
        const bassPresence = clamp01((input.bass - 0.1) / 0.4);
        const bassRatio = clamp01(
          (input.bass / Math.max(0.08, this.bassSlow) - 0.85) / 0.75
        );

        // Tempo phase alignment: rewards beats landing near the predicted grid.
        let align = 0.5;
        if (this.bpmEstimate !== null && this.bpmConfidenceBase > 0.35) {
          const interval = 60000 / this.bpmEstimate;
          const phase = (now - this.lastBeatMs) / interval;
          const fractional = phase - Math.floor(phase);
          const error = Math.min(fractional, 1 - fractional);
          align = 1 - clamp01(error / 0.3);
        }

        const freqGate =
          input.fluxLow > 0.09 || input.bass > 0.24 || input.fluxFull > 0.2;

        let confidence = 0;
        if (freqGate) {
          confidence =
            (0.4 * clamp01(excess) +
              0.26 * lowPresence +
              0.2 * Math.max(bassPresence, bassRatio) +
              0.14 * align) *
            clamp(energyGate * 1.15, 0, 1);
          if (clamp(excess, 0, 1) < 0.1) confidence *= 0.5;
        }

        const minConfidence = clamp(0.34 - (sens - 1) * 0.04, 0.22, 0.5);
        if (confidence >= minConfidence) {
          this.registerBeat(now, confidence, out);
        }
      }
    }

    // ---------------------------------------------------------------
    // 3. Per-frame confidence, BPM exposure, beat phase
    // ---------------------------------------------------------------
    const intervalMs = this.getNominalInterval();
    const sinceBeat = this.hasBeat ? Math.max(0, now - this.lastBeatMs) : Number.POSITIVE_INFINITY;
    const graceMs = Math.max(1200, (intervalMs ?? 500) * 2.4);
    const tempoDecay =
      sinceBeat <= graceMs ? 1 : Math.exp(-(sinceBeat - graceMs) / 1500);
    const tempoConfidence =
      this.bpmEstimate !== null ? clamp01(this.bpmConfidenceBase * tempoDecay) : 0;

    const eventWindow = Math.max(900, (intervalMs ?? 500) * 2.2);
    const eventRecent = this.hasBeat
      ? this.eventConfidence * clamp01(1 - sinceBeat / eventWindow)
      : 0;
    const beatConfidence = clamp01(Math.max(eventRecent, tempoConfidence * 0.8));

    const stableTempo = this.bpmEstimate !== null && tempoConfidence >= 0.5;

    out.beatConfidence = beatConfidence;
    out.beatCount = this.beatCount;
    out.bpmConfidence = tempoConfidence;
    out.bpm = stableTempo ? Math.round(this.bpmEstimate as number) : null;
    out.beatIntervalMs =
      stableTempo
        ? Math.round(60000 / (this.bpmEstimate as number))
        : this.lastRawIntervalMs > 0
          ? Math.round(this.lastRawIntervalMs)
          : null;

    if (!this.hasBeat) {
      out.beatPhase = 0;
    } else if (out.beat) {
      out.beatPhase = 0;
    } else {
      const phaseInterval =
        stableTempo
          ? 60000 / (this.bpmEstimate as number)
          : this.lastRawIntervalMs > 0
            ? this.lastRawIntervalMs
            : 500;
      const rawPhase = (now - this.lastBeatMs) / phaseInterval;
      out.beatPhase = stableTempo
        ? rawPhase - Math.floor(rawPhase)
        : clamp01(rawPhase);
    }

    // ---------------------------------------------------------------
    // 4. Push this frame into the adaptive threshold history
    // ---------------------------------------------------------------
    this.envHistory[this.historyCursor] = env;
    this.envTimes[this.historyCursor] = now;
    this.historyCursor = (this.historyCursor + 1) % HISTORY_CAPACITY;
    this.historyCount = Math.min(this.historyCount + 1, HISTORY_CAPACITY);
    this.prevEnv = env;
    this.bassSlow += (input.bass - this.bassSlow) * (1 - Math.exp(-dt / 0.8));

    return out;
  }

  private getMinBeatGap(): number {
    if (this.bpmEstimate !== null && this.bpmConfidenceBase > 0.45) {
      return clamp((60000 / this.bpmEstimate) * 0.5, 150, 430);
    }
    return 165;
  }

  private getNominalInterval(): number | null {
    if (this.bpmEstimate !== null && this.bpmConfidenceBase > 0.35) {
      return 60000 / this.bpmEstimate;
    }
    if (this.lastRawIntervalMs > 0) return this.lastRawIntervalMs;
    return null;
  }

  private registerBeat(now: number, confidence: number, out: BeatTrackerOutput) {
    const previousBeatMs = this.hasBeat ? this.lastBeatMs : 0;
    const rawInterval = this.hasBeat ? now - this.lastBeatMs : 0;

    this.hasBeat = true;
    this.lastBeatMs = now;
    this.beatCount++;
    this.eventConfidence = confidence;

    out.beat = true;
    out.beatConfidence = confidence;
    out.beatStrength = clamp01(0.35 + 0.65 * confidence);
    out.beatCount = this.beatCount;

    if (rawInterval >= 240 && rawInterval <= 1500) {
      this.lastRawIntervalMs = rawInterval;
      // Normalise the tempo octave into a musical 68-180 BPM range.
      let bpm = 60000 / rawInterval;
      while (bpm < BPM_MIN) bpm *= 2;
      while (bpm >= BPM_MAX) bpm /= 2;
      if (bpm >= BPM_MIN && bpm < BPM_MAX) {
        const normalisedInterval = 60000 / bpm;
        const weight = 0.35 + 0.65 * confidence;
        this.intervals[this.intervalCursor] = normalisedInterval;
        this.intervalWeights[this.intervalCursor] = weight;
        this.intervalCursor = (this.intervalCursor + 1) % INTERVAL_CAPACITY;
        this.intervalCount = Math.min(this.intervalCount + 1, INTERVAL_CAPACITY);
        this.recomputeTempo();
      }
    } else if (rawInterval > 1500) {
      // Long gap (breakdown) — previous history is no longer relevant.
      this.lastRawIntervalMs = 0;
    }
    void previousBeatMs;
  }

  private recomputeTempo() {
    const n = this.intervalCount;
    if (n === 0) return;

    for (let i = 0; i < n; i++) {
      this.sortedIntervals[i] = this.intervals[i];
      this.sortedWeights[i] = this.intervalWeights[i];
    }
    // Insertion sort (n <= 24) by interval, keeping weights paired.
    for (let i = 1; i < n; i++) {
      const keyInterval = this.sortedIntervals[i];
      const keyWeight = this.sortedWeights[i];
      let j = i - 1;
      while (j >= 0 && this.sortedIntervals[j] > keyInterval) {
        this.sortedIntervals[j + 1] = this.sortedIntervals[j];
        this.sortedWeights[j + 1] = this.sortedWeights[j];
        j--;
      }
      this.sortedIntervals[j + 1] = keyInterval;
      this.sortedWeights[j + 1] = keyWeight;
    }

    const mid = Math.floor(n / 2);
    const median =
      n % 2 === 0
        ? (this.sortedIntervals[mid - 1] + this.sortedIntervals[mid]) / 2
        : this.sortedIntervals[mid];
    if (!(median > 0)) return;

    let totalWeight = 0;
    let madSum = 0;
    let agree = 0;
    let coreWeightSum = 0;
    let coreIntervalSum = 0;
    for (let i = 0; i < n; i++) {
      const interval = this.sortedIntervals[i];
      const weight = this.sortedWeights[i];
      totalWeight += weight;
      madSum += Math.abs(interval - median) * weight;
      if (Math.abs(interval - median) / median <= 0.08) {
        agree++;
        coreWeightSum += weight;
        coreIntervalSum += interval * weight;
      }
    }
    if (totalWeight <= 0 || coreWeightSum <= 0) return;

    const mad = madSum / totalWeight;
    const spread = mad / median;
    const coreInterval = coreIntervalSum / coreWeightSum;
    const candBpm = 60000 / coreInterval;

    const consistency =
      clamp01(1 - spread * 7) * clamp01((agree - 1) / 4);

    if (this.bpmEstimate === null) {
      if (agree >= 3 && spread < 0.06) {
        this.bpmEstimate = candBpm;
        this.bpmConfidenceBase = clamp01(consistency * 0.75 + clamp01(agree / 8) * 0.25);
        this.pendingBpm = null;
        this.pendingCount = 0;
      } else {
        this.bpmConfidenceBase = clamp01(consistency * 0.45);
      }
      return;
    }

    const relDiff = Math.abs(candBpm - this.bpmEstimate) / this.bpmEstimate;
    if (relDiff <= 0.045) {
      // Consistent with the current tempo: smooth update, no jumps.
      this.bpmEstimate += (candBpm - this.bpmEstimate) * 0.22;
      this.pendingBpm = null;
      this.pendingCount = 0;
      this.bpmConfidenceBase = clamp01(
        consistency * 0.75 + clamp01(agree / 8) * 0.25
      );
      return;
    }

    // Tempo change candidate: require repeated, consistent evidence before
    // switching so BPM cannot flicker between two adjacent tempos.
    if (
      this.pendingBpm !== null &&
      Math.abs(candBpm - this.pendingBpm) / this.pendingBpm <= 0.04
    ) {
      this.pendingCount++;
      this.pendingBpm = this.pendingBpm * 0.65 + candBpm * 0.35;
    } else {
      this.pendingBpm = candBpm;
      this.pendingCount = 1;
    }

    if (this.pendingCount >= 4 && spread < 0.06 && agree >= 3) {
      this.bpmEstimate = candBpm;
      this.pendingBpm = null;
      this.pendingCount = 0;
      this.filterIntervalsAround(coreInterval);
      this.bpmConfidenceBase = clamp01(consistency * 0.75 + 0.15);
      return;
    }

    // While a tempo change is pending, confidence reflects the conflict.
    this.bpmConfidenceBase = clamp01(consistency * 0.35);
  }

  private filterIntervalsAround(coreIntervalMs: number) {
    let writeIndex = 0;
    for (let i = 0; i < this.intervalCount; i++) {
      const interval = this.intervals[i];
      if (Math.abs(interval - coreIntervalMs) / coreIntervalMs <= 0.08) {
        this.intervals[writeIndex] = interval;
        this.intervalWeights[writeIndex] = this.intervalWeights[i];
        writeIndex++;
      }
    }
    this.intervalCount = writeIndex;
    this.intervalCursor = writeIndex % INTERVAL_CAPACITY;
  }

  private clearTempoState() {
    this.intervals.fill(0);
    this.intervalWeights.fill(0);
    this.intervalCursor = 0;
    this.intervalCount = 0;
    this.bpmEstimate = null;
    this.bpmConfidenceBase = 0;
    this.pendingBpm = null;
    this.pendingCount = 0;
    this.hasBeat = false;
    this.lastRawIntervalMs = 0;
    this.eventConfidence = 0;
  }
}
