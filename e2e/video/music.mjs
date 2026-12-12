// Background music for the supercut, synthesised here from sine, saw and
// noise: no samples, no loops of anyone else's, nothing to license.
//
//   node video/music.mjs <style> <bars> <out.wav>
//
// Styles: deep, minimal, lofi. 4/4 at 120 BPM, the film's tempo, so every cut
// falls on a bar. The first two bars and the last two (the end card) are
// quieter: an intro and an outro that fades.

import { writeFileSync } from 'node:fs';

const RATE = 44100;
const BPM = 120;
const BEAT = 60 / BPM;
const BAR = 4 * BEAT;

const midi = n => 440 * 2 ** ((n - 69) / 12);

// A deterministic random, so the same call makes the same file.
function rng(seed) {
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// --- Instruments: each adds into L and R at a time in seconds ---

function kick(out, t, gain = 1) {
    const n = Math.floor(0.45 * RATE), i0 = Math.floor(t * RATE);
    let ph = 0;
    for (let i = 0; i < n && i0 + i < out.L.length; i++) {
        const s = i / RATE;
        const f = 45 + 95 * Math.exp(-s * 28);
        ph += 2 * Math.PI * f / RATE;
        const v = Math.sin(ph) * Math.exp(-s * 7) * gain * 0.9;
        out.L[i0 + i] += v; out.R[i0 + i] += v;
    }
}

function noiseHit(out, t, { decay, gain, hp = 0.9, pan = 0, len = 0.25, rand }) {
    const n = Math.floor(len * RATE), i0 = Math.floor(t * RATE);
    let prev = 0, y = 0;
    for (let i = 0; i < n && i0 + i < out.L.length; i++) {
        const x = rand() * 2 - 1;
        y = hp * (y + x - prev); prev = x; // one-pole high-pass
        const v = y * Math.exp(-(i / RATE) * decay) * gain;
        out.L[i0 + i] += v * (1 - pan) ; out.R[i0 + i] += v * (1 + pan);
    }
}

// A low-passed saw voice (bass, pad), with attack and release.
function sawVoice(out, t, dur, freq, { gain, cutoff, attack = 0.01, release = 0.1, detune = 0, pan = 0 }) {
    const n = Math.floor((dur + release) * RATE), i0 = Math.floor(t * RATE);
    const a = 1 - Math.exp(-2 * Math.PI * cutoff / RATE);
    const fs = [freq * (1 - detune), freq * (1 + detune)];
    const ph = [0.13, 0.61]; // fixed, so the same call makes the same file
    let y1 = 0, y2 = 0;
    for (let i = 0; i < n && i0 + i < out.L.length; i++) {
        const s = i / RATE;
        let x = 0;
        for (let k = 0; k < fs.length; k++) { ph[k] = (ph[k] + fs[k] / RATE) % 1; x += 2 * ph[k] - 1; }
        x /= fs.length;
        y1 += a * (x - y1); y2 += a * (y1 - y2); // two poles
        const env = Math.min(1, s / attack) * (s > dur ? Math.exp(-(s - dur) / (release / 4)) : 1);
        const v = y2 * env * gain;
        out.L[i0 + i] += v * (1 - pan); out.R[i0 + i] += v * (1 + pan);
    }
}

// An electric-piano-like tone: a few sine partials, a soft bell at the start.
function keys(out, t, dur, freq, { gain, pan = 0, trem = 0 }) {
    const n = Math.floor((dur + 0.4) * RATE), i0 = Math.floor(t * RATE);
    for (let i = 0; i < n && i0 + i < out.L.length; i++) {
        const s = i / RATE;
        const w = 2 * Math.PI * freq * s;
        let x = Math.sin(w) + 0.35 * Math.sin(2 * w) * Math.exp(-s * 3) + 0.12 * Math.sin(7 * w) * Math.exp(-s * 18);
        const env = Math.min(1, s / 0.004) * Math.exp(-s * 1.1) * (s > dur ? Math.exp(-(s - dur) * 12) : 1);
        x *= env * gain * (1 - trem * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * s)));
        out.L[i0 + i] += x * (1 - pan); out.R[i0 + i] += x * (1 + pan);
    }
}

// A short pluck: a sine with a fast decay and a touch of its octave.
function pluck(out, t, freq, { gain, pan = 0, decay = 9 }) {
    const n = Math.floor(0.6 * RATE), i0 = Math.floor(t * RATE);
    for (let i = 0; i < n && i0 + i < out.L.length; i++) {
        const s = i / RATE, w = 2 * Math.PI * freq * s;
        const x = (Math.sin(w) + 0.3 * Math.sin(2 * w + 0.5)) * Math.exp(-s * decay) * Math.min(1, s / 0.002) * gain;
        out.L[i0 + i] += x * (1 - pan); out.R[i0 + i] += x * (1 + pan);
    }
}

// --- Effects ---

// A dotted-eighth echo, ping-pong.
function echo(buf, { time = 0.75 * BEAT, feedback = 0.38, mix = 0.35 }) {
    const d = Math.floor(time * RATE);
    const L = Float32Array.from(buf.L), R = Float32Array.from(buf.R);
    for (let i = d; i < L.length; i++) {
        L[i] += R[i - d] * feedback; R[i] += L[i - d] * feedback;
    }
    for (let i = 0; i < L.length; i++) { buf.L[i] += (L[i] - buf.L[i]) * mix; buf.R[i] += (R[i] - buf.R[i]) * mix; }
}

// Schroeder reverb: four combs into two all-passes, a little different per side.
function reverb(buf, { mix = 0.25, size = 1 }) {
    const side = (x, spread) => {
        const combs = [1557, 1617, 1491, 1422].map(n => Math.floor((n + spread) * size));
        const out = new Float32Array(x.length);
        for (const n of combs) {
            const line = new Float32Array(n); let p = 0, lp = 0;
            for (let i = 0; i < x.length; i++) {
                const y = line[p];
                lp = y * 0.8 + lp * 0.2;
                line[p] = x[i] + lp * 0.84;
                out[i] += y / combs.length;
                p = (p + 1) % n;
            }
        }
        for (const n of [225, 556]) {
            const line = new Float32Array(n); let p = 0;
            for (let i = 0; i < out.length; i++) {
                const b = line[p], y = -out[i] + b;
                line[p] = out[i] + b * 0.5;
                out[i] = y; p = (p + 1) % n;
            }
        }
        return out;
    };
    const wl = side(buf.L, 0), wr = side(buf.R, 23);
    for (let i = 0; i < buf.L.length; i++) { buf.L[i] += wl[i] * mix; buf.R[i] += wr[i] * mix; }
}

// Ducks a bus under the kick: the pump of house music, gently.
function sidechain(buf, kicks, depth = 0.5) {
    for (const t of kicks) {
        const i0 = Math.floor(t * RATE), n = Math.floor(0.3 * RATE);
        for (let i = 0; i < n && i0 + i < buf.L.length; i++) {
            const g = 1 - depth * Math.exp(-(i / RATE) * 10);
            buf.L[i0 + i] *= g; buf.R[i0 + i] *= g;
        }
    }
}

function bus(len) { return { L: new Float32Array(len), R: new Float32Array(len) }; }
function addInto(dst, src, g = 1) { for (let i = 0; i < dst.L.length; i++) { dst.L[i] += src.L[i] * g; dst.R[i] += src.R[i] * g; } }

// --- Styles ---
// Each: chords (MIDI notes per bar, cycled), and what plays in a bar.
// `level(bar)` is 0 for the intro and outro, 1 in between.

const STYLES = {
    // Warm and steady: four on the floor, off-beat hats, a soft pad that
    // breathes with the kick, a bass on the off-beats. Am9 · Fmaj7 · Cmaj7 · Em7.
    deep: {
        chords: [[57, 60, 64, 67, 71], [53, 57, 60, 64], [48, 55, 59, 64], [52, 55, 59, 62]],
        play(b, t0, full, chord, r, x) {
            for (const n of chord.slice(1)) sawVoice(x.pad, t0, BAR - 0.1, midi(n), { gain: 0.05, cutoff: 900 + 500 * full, attack: 0.25, release: 0.6, detune: 0.004, pan: (n % 3 - 1) * 0.3 });
            for (let q = 0; q < 4; q++) {
                const t = t0 + q * BEAT;
                if (full) { kick(x.drums, t, 0.95); x.kicks.push(t); }
                noiseHit(x.drums, t + BEAT / 2, { decay: 38, gain: full ? 0.12 : 0.07, hp: 0.95, pan: 0.2, rand: r });
                if (full && (q === 1 || q === 3)) noiseHit(x.drums, t, { decay: 22, gain: 0.16, hp: 0.6, pan: -0.1, len: 0.3, rand: r });
                if (full) sawVoice(x.bass, t + BEAT / 2, BEAT * 0.4, midi(chord[0] - 12), { gain: 0.32, cutoff: 260, release: 0.05 });
            }
        },
        mix: { pad: 1, pump: 0.55, echo: 0.15, reverb: 0.22 },
    },
    // Sparse and cool: a dry kick, a rim on the off-beat, a pluck arpeggio in
    // sixteenths through a ping-pong echo, a held low note. Dm · Dm · Bb · C.
    minimal: {
        chords: [[50, 62, 65, 69, 72], [50, 62, 65, 69, 74], [46, 62, 65, 70, 74], [48, 64, 67, 72, 76]],
        play(b, t0, full, chord, r, x) {
            sawVoice(x.pad, t0, BAR - 0.05, midi(chord[0]), { gain: 0.09, cutoff: 300, attack: 0.4, release: 0.5 });
            const arp = [1, 2, 3, 4, 3, 2, 1, 3, 2, 4, 3, 1, 2, 3, 4, 2];
            for (let k = 0; k < 16; k++) {
                if (!full && k % 2) continue;
                if (r() < 0.12) continue; // a rest now and then, so it never ticks like a clock
                pluck(x.lead, t0 + k * BEAT / 4, midi(chord[arp[k]]), { gain: 0.11 * (k % 4 === 0 ? 1.2 : 0.8), pan: (k % 2 ? 0.35 : -0.35) });
            }
            for (let q = 0; q < 4; q++) {
                const t = t0 + q * BEAT;
                if (full) { kick(x.drums, t, 0.8); x.kicks.push(t); }
                noiseHit(x.drums, t + BEAT / 2, { decay: 60, gain: 0.1, hp: 0.97, pan: -0.25, len: 0.1, rand: r });
                if (full && q % 2) noiseHit(x.drums, t + BEAT * 0.75, { decay: 80, gain: 0.06, hp: 0.97, pan: 0.3, len: 0.08, rand: r });
            }
        },
        mix: { pad: 1, pump: 0.35, echo: 0.4, reverb: 0.18 },
    },
    // Relaxed: a half-time beat (the snare on 3) at the same tempo, electric
    // piano chords with a tremolo, a little vinyl dust. Fmaj9 · Em7 · Dm9 · Cmaj7.
    lofi: {
        chords: [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [38, 57, 60, 64, 65], [36, 55, 59, 62, 64]],
        play(b, t0, full, chord, r, x) {
            chord.slice(1).forEach((n, k) => keys(x.pad, t0 + k * 0.025, BAR * 0.9, midi(n), { gain: 0.07, pan: (k - 2) * 0.15, trem: 0.3 }));
            if (full) {
                for (const [beat, g] of [[0, 0.9], [1.75, 0.6], [2.5, 0.75]]) { kick(x.drums, t0 + beat * BEAT, g); x.kicks.push(t0 + beat * BEAT); }
                noiseHit(x.drums, t0 + 2 * BEAT, { decay: 14, gain: 0.2, hp: 0.5, len: 0.35, rand: r });
                sawVoice(x.bass, t0, BEAT * 1.6, midi(chord[0]), { gain: 0.3, cutoff: 200, release: 0.1 });
                sawVoice(x.bass, t0 + 2.5 * BEAT, BEAT * 1.2, midi(chord[0] + 7), { gain: 0.25, cutoff: 200, release: 0.1 });
            }
            for (let k = 0; k < 8; k++) {
                const swing = k % 2 ? BEAT * 0.08 : 0;
                noiseHit(x.drums, t0 + k * BEAT / 2 + swing, { decay: 45, gain: (k % 2 ? 0.05 : 0.08) * (full ? 1 : 0.6), hp: 0.96, pan: 0.15, len: 0.12, rand: r });
            }
            // dust: a few clicks per bar
            for (let k = 0; k < 6; k++) noiseHit(x.dust, t0 + r() * BAR, { decay: 400, gain: 0.05 * r(), hp: 0.99, pan: r() - 0.5, len: 0.01, rand: r });
        },
        mix: { pad: 1, pump: 0.25, echo: 0.1, reverb: 0.3 },
    },
};

function render(styleName, bars) {
    const style = STYLES[styleName];
    if (!style) throw new Error(`Unknown style ${styleName}; one of ${Object.keys(STYLES).join(', ')}`);
    const len = Math.floor((bars * BAR + 2) * RATE); // two seconds for the tails
    const x = { drums: bus(len), bass: bus(len), pad: bus(len), lead: bus(len), dust: bus(len), kicks: [] };
    const r = rng(7);
    for (let b = 0; b < bars; b++) {
        const full = b >= 2 && b < bars - 2 ? 1 : 0;
        style.play(b, b * BAR, full, style.chords[b % style.chords.length], r, x);
    }
    const music = bus(len);
    addInto(music, x.pad, style.mix.pad); addInto(music, x.lead);
    sidechain(music, x.kicks, style.mix.pump);
    echo(music, { mix: style.mix.echo });
    addInto(music, x.bass);
    reverb(music, { mix: style.mix.reverb });
    addInto(music, x.drums); addInto(music, x.dust);
    // The outro fades over the end card; the last tail fades to nothing.
    const fadeFrom = (bars - 2) * BAR, end = bars * BAR;
    let peak = 0;
    for (let i = 0; i < len; i++) {
        const s = i / RATE;
        const g = s < fadeFrom ? 1 : Math.max(0, 1 - (s - fadeFrom) / (end - fadeFrom + 1));
        music.L[i] = Math.tanh(music.L[i] * g * 1.2); music.R[i] = Math.tanh(music.R[i] * g * 1.2);
        peak = Math.max(peak, Math.abs(music.L[i]), Math.abs(music.R[i]));
    }
    const norm = 0.89 / (peak || 1); // −1 dBFS
    return { music, norm, len };
}

function wav({ music, norm, len }, file) {
    const buf = Buffer.alloc(44 + len * 4);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 4, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
    buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(len * 4, 40);
    for (let i = 0; i < len; i++) {
        buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, music.L[i] * norm)) * 32767), 44 + i * 4);
        buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, music.R[i] * norm)) * 32767), 46 + i * 4);
    }
    writeFileSync(file, buf);
}

const [style = 'deep', bars = '23', out = `video/out/music-${style}.wav`] = process.argv.slice(2);
wav(render(style, Number(bars)), out);
console.log(`  ${out}: ${style}, ${bars} bars at ${BPM} BPM`);
