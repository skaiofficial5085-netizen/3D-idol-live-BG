import fs from 'node:fs';
import { SpectralAnalyzer } from './src/audio/SpectralAnalyzer';
import { BeatTempoTracker } from './src/audio/BeatTempoTracker';

const FFT = 2048;

function readWav(path: string): { sampleRate: number; samples: Float32Array } {
  const buf = fs.readFileSync(path);
  let offset = 12;
  let fmt: { channels: number; sampleRate: number; bits: number; format: number } | null = null;
  let data: Buffer | null = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ') {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      data = buf.subarray(body, body + size);
    }
    offset = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('bad wav ' + path);
  const bytesPer = fmt.bits / 8;
  const frames = Math.floor(data.length / (bytesPer * fmt.channels));
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < fmt.channels; c++) {
      const p = (i * fmt.channels + c) * bytesPer;
      sum += fmt.bits === 16 ? data.readInt16LE(p) / 32768 : 0;
    }
    samples[i] = sum / fmt.channels;
  }
  return { sampleRate: fmt.sampleRate, samples };
}

function resample(samples: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return samples;
  const ratio = from / to;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const frac = x - i0;
    const a = samples[i0] ?? 0;
    const b = samples[i0 + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

// Iterative radix-2 FFT
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

const blackman = new Float64Array(FFT);
for (let i = 0; i < FFT; i++) {
  blackman[i] = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / FFT) + 0.08 * Math.cos((4 * Math.PI * i) / FFT);
}

interface FrameRow {
  t: number;
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  fluxLow: number;
  fluxMid: number;
  fluxHigh: number;
  fluxRaw: number;
  env: number;
  peak: number;
  onset: boolean;
  beat: boolean;
  beatConfidence: number;
  beatCount: number;
  bpm: number | null;
  bpmConfidence: number;
  onsetStrength: number;
}

function run(path: string, fps = 60, startSec = 0, durationSec = 36) {
  const raw = readWav(path);
  const sr = 48000;
  const samples = resample(raw.samples, raw.sampleRate, sr);
  const spec = new SpectralAnalyzer(FFT);
  spec.setSmoothing(0.58);
  const tracker = new BeatTempoTracker();
  tracker.setSensitivity(1);

  const freq = new Float32Array(FFT / 2);
  const time = new Float32Array(FFT);
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  const hop = sr / fps;
  const startSample = Math.floor(startSec * sr);
  const endSample = Math.min(samples.length, Math.floor((startSec + durationSec) * sr));
  const rows: FrameRow[] = [];
  let frameIdx = 0;
  for (let s = startSample + FFT; s < endSample; s += hop) {
    const pos = Math.floor(s);
    for (let i = 0; i < FFT; i++) {
      const v = samples[pos - FFT + i] ?? 0;
      time[i] = v;
      re[i] = v * blackman[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k < FFT / 2; k++) {
      const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]) / FFT;
      freq[k] = mag > 0 ? 20 * Math.log10(mag) : -160;
    }
    const dt = 1 / fps;
    const f = spec.process(freq, time, sr, dt);
    const env = Math.min(1.5, f.fluxLow * 0.78 + f.fluxRaw * 0.42);
    const nowMs = (frameIdx * 1000) / fps;
    const b = tracker.process({
      nowMs,
      dtMs: 1000 / fps,
      onsetEnv: env,
      fluxLow: f.fluxLow,
      fluxFull: f.fluxRaw,
      bass: f.bass,
      rms: f.rms,
      peak: f.peak,
    });
    rows.push({
      t: nowMs,
      rms: f.rms,
      bass: f.bass,
      mid: f.mid,
      treble: f.treble,
      fluxLow: f.fluxLow,
      fluxMid: f.fluxMid,
      fluxHigh: f.fluxHigh,
      fluxRaw: f.fluxRaw,
      env,
      peak: f.peak,
      onset: b.onset,
      beat: b.beat,
      beatConfidence: b.beatConfidence,
      beatCount: b.beatCount,
      bpm: b.bpm,
      bpmConfidence: b.bpmConfidence,
      onsetStrength: b.onsetStrength,
    });
    frameIdx++;
  }
  return rows;
}

function summarize(name: string, rows: FrameRow[]) {
  const beats = rows.filter((r) => r.beat);
  const on = rows.filter((r) => r.onset);
  console.log(`\n=== ${name} === frames=${rows.length} onsets=${on.length} beats=${beats.length}`);
  let prev = 0;
  const gaps: number[] = [];
  for (const b of beats) {
    gaps.push(Math.round(b.t - prev));
    prev = b.t;
  }
  console.log('beat gaps(ms):', gaps.join(' '));
  console.log(
    'beats:',
    beats
      .map((b) => `${(b.t / 1000).toFixed(2)}s(c${b.beatConfidence.toFixed(2)} bpm ${b.bpm ?? '--'}@${b.bpmConfidence.toFixed(2)})`)
      .join(' | ')
  );
  const sortedEnv = rows.map((r) => r.env).sort((a, b) => a - b);
  const q = (p: number) => sortedEnv[Math.min(sortedEnv.length - 1, Math.floor(p * sortedEnv.length))].toFixed(3);
  console.log(`env p50=${q(0.5)} p75=${q(0.75)} p90=${q(0.9)} p95=${q(0.95)} p99=${q(0.99)} max=${q(1)}`);
  const sortedFl = rows.map((r) => r.fluxLow).sort((a, b) => a - b);
  const qf = (p: number) => sortedFl[Math.min(sortedFl.length - 1, Math.floor(p * sortedFl.length))].toFixed(3);
  console.log(`fluxLow p50=${qf(0.5)} p90=${qf(0.9)} p95=${qf(0.95)} p99=${qf(0.99)} max=${qf(1)}`);
  const sortedFr = rows.map((r) => r.fluxRaw).sort((a, b) => a - b);
  const qr = (p: number) => sortedFr[Math.min(sortedFr.length - 1, Math.floor(p * sortedFr.length))].toFixed(3);
  console.log(`fluxRaw p50=${qr(0.5)} p90=${qr(0.9)} p95=${qr(0.95)} p99=${qr(0.99)} max=${qr(1)}`);
}

const mode = process.argv[2] ?? 'summary';
const file = process.argv[3] ?? 'test_ref_v2.wav';
const start = Number(process.argv[4] ?? 0);
const dur = Number(process.argv[5] ?? 36);
const rows = run(file, 60, start, dur);
if (mode === 'summary') {
  summarize(file, rows);
  // BPM printed over time
  let last = '';
  for (const r of rows.filter((_, i) => i % 60 === 0)) {
    const s = `${r.bpm ?? '--'}/${r.bpmConfidence.toFixed(2)}`;
    if (s !== last) {
      console.log(`t=${(r.t / 1000).toFixed(0)}s bpm=${s} beatCount=${r.beatCount}`);
      last = s;
    }
  }
} else if (mode === 'dump') {
  const step = Number(process.argv[6] ?? 6);
  for (let i = 0; i < rows.length; i += step) {
    const r = rows[i];
    console.log(
      `${(r.t / 1000).toFixed(2)} rms=${r.rms.toFixed(3)} bass=${r.bass.toFixed(2)} fl=${r.fluxLow.toFixed(3)} fr=${r.fluxRaw.toFixed(3)} env=${r.env.toFixed(3)} o=${r.onset ? 1 : 0} b=${r.beat ? 1 : 0} c=${r.beatConfidence.toFixed(2)} n=${r.beatCount} bpm=${r.bpm ?? '--'}`
    );
  }
} else if (mode === 'peaks') {
  // Compare candidate onset envelopes with simple adaptive peak-picking.
  const candidates: { name: string; fn: (r: FrameRow, prev: FrameRow | undefined) => number }[] = [
    { name: 'current', fn: (r) => r.env },
    { name: 'fluxRaw', fn: (r) => r.fluxRaw },
    { name: 'fluxMid', fn: (r) => r.fluxMid },
    { name: 'fluxHigh', fn: (r) => r.fluxHigh },
    { name: 'fluxLow', fn: (r) => r.fluxLow },
    { name: 'bassRise', fn: (r, p) => Math.max(0, r.bass - (p?.bass ?? 0)) },
    { name: 'rmsRise', fn: (r, p) => Math.max(0, r.rms - (p?.rms ?? 0)) * 4 },
  ];
  for (const cand of candidates) {
    const vals = rows.map((r, i) => cand.fn(r, rows[i - 1]));
    const sorted = [...vals].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length * 0.5)];
    const p75 = sorted[Math.floor(sorted.length * 0.75)];
    const peaks: number[] = [];
    const lookback = 40; // 0.66s
    for (let i = 2; i < vals.length - 2; i++) {
      const v = vals[i];
      let isMax = true;
      for (let k = i - 3; k <= i + 3; k++) {
        if (k !== i && vals[k] > v) {
          isMax = false;
          break;
        }
      }
      if (!isMax) continue;
      const win = vals.slice(Math.max(0, i - lookback), i);
      const wm = win.reduce((a, b) => a + b, 0) / Math.max(1, win.length);
      const wsd = Math.sqrt(win.reduce((a, b) => a + (b - wm) * (b - wm), 0) / Math.max(1, win.length));
      const thr = Math.max(med * 1.5, wm + 0.9 * wsd);
      if (v > thr && v > 0.02 && (peaks.length === 0 || rows[i].t - peaks[peaks.length - 1] > 140)) {
        peaks.push(rows[i].t);
      }
    }
    const gaps = peaks.slice(1).map((t, i) => Math.round(t - peaks[i]));
    const common: Record<string, number> = {};
    for (const g of gaps) {
      // histogram rounded to 20ms
      const key = String(Math.round(g / 20) * 20);
      common[key] = (common[key] ?? 0) + 1;
    }
    const top = Object.entries(common)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([k, c]) => `${k}ms x${c}`)
      .join(', ');
    console.log(
      `\n[${cand.name}] peaks=${peaks.length} med=${med.toFixed(3)} p75=${p75.toFixed(3)} gaps(top): ${top}`
    );
    console.log('  times:', peaks.slice(0, 48).map((t) => (t / 1000).toFixed(2)).join(' '));
  }
} else if (mode === 'acf') {
  // Uniform 16ms novelty grid for autocorrelation tempo estimation.
  const STEP = 16;
  const grid: number[] = [];
  let acc = 0;
  let count = 0;
  for (const r of rows) {
    const nov = 0.62 * r.fluxRaw + 0.22 * r.fluxLow + 0.16 * r.fluxHigh;
    acc += nov;
    count++;
    if (count >= 1) {
      // rows at 60fps -> ~16.67ms; push 1 value per row
      grid.push(acc / count);
      acc = 0;
      count = 0;
    }
  }
  const W = 250; // 4s window at 16ms
  const bpmRange = { min: 68, max: 180 };
  const lagMin = Math.floor(60000 / bpmRange.max / STEP);
  const lagMax = Math.ceil(60000 / bpmRange.min / STEP);
  const evalEvery = 30; // ~0.5s
  for (let end = W; end <= grid.length; end += evalEvery) {
    const win = grid.slice(end - W, end);
    const mean = win.reduce((a, b) => a + b, 0) / W;
    const x = win.map((v) => v - mean);
    let e0 = 0;
    for (let i = 0; i < W; i++) e0 += x[i] * x[i];
    if (e0 < 1e-9) continue;
    const acf = new Float64Array(lagMax * 4 + 1);
    for (let lag = 1; lag < acf.length && lag < W; lag++) {
      let s = 0;
      let e2 = 0;
      for (let i = 0; i + lag < W; i++) {
        s += x[i] * x[i + lag];
        e2 += x[i + lag] * x[i + lag];
      }
      acf[lag] = s / Math.sqrt(e0 * Math.max(e2, 1e-12));
    }
    let bestBpm = 0;
    let bestScore = -1;
    let secondBpm = 0;
    let secondScore = -1;
    for (let bpm = 68; bpm <= 180; bpm += 0.5) {
      const lagF = 60000 / bpm / STEP;
      const lag = Math.round(lagF);
      if (lag < lagMin || lag >= lagMax) continue;
      const prior = Math.exp(-0.5 * Math.pow(Math.log(bpm / 120) / 0.45, 2));
      const score = (acf[lag] + 0.5 * acf[lag * 2] + 0.25 * acf[lag * 3]) * prior;
      if (score > bestScore) {
        if (Math.abs(bpm - bestBpm) > 8) {
          secondScore = bestScore;
          secondBpm = bestBpm;
        }
        bestScore = score;
        bestBpm = bpm;
      } else if (score > secondScore && Math.abs(bpm - bestBpm) > 8) {
        secondScore = score;
        secondBpm = bpm;
      }
    }
    const lag = Math.round(60000 / bestBpm / STEP);
    console.log(
      `t=${((end * STEP) / 1000).toFixed(1)}s best=${bestBpm}bpm(score ${bestScore.toFixed(3)}, r1=${acf[lag].toFixed(3)}, r2=${acf[lag * 2]?.toFixed(3)}) second=${secondBpm}(${secondScore.toFixed(3)}) priorScore ratio=${(bestScore / Math.max(1e-3, secondScore)).toFixed(2)}`
    );
  }
} else if (mode === 'beatenv') {
  // print envelope as ASCII sparkline every frame for N seconds
  const secs = Number(process.argv[6] ?? 8);
  const cols = 120;
  const bars = ' .:-=+*#%@';
  const per = Math.floor((rows.length * (secs / dur)) / cols);
  for (let c = 0; c < cols; c++) {
    let mx = 0;
    let beat = '';
    for (let i = c * per; i < (c + 1) * per && i < rows.length; i++) {
      mx = Math.max(mx, rows[i].env);
      if (rows[i].beat) beat += '*';
    }
    const level = Math.min(bars.length - 1, Math.floor((mx / 0.7) * (bars.length - 1)));
    process.stdout.write(bars[level]);
    if (beat) process.stdout.write(beat.slice(0, 1));
    else if (mx > 0.09) process.stdout.write('+');
    else process.stdout.write(' ');
  }
  console.log('\n(scale 0..0.7; + env>0.09; * beat)');
}
