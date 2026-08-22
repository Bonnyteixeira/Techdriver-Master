#!/usr/bin/env node
// Gera os 10 toques da Central de Som de Notificação (BR-SOUND-*) por síntese
// pura (sem dependências, sem asset de terceiros) — grava WAV PCM 16-bit/
// 44.1kHz mono manualmente. Substitui a leva anterior de sons (fraca demais,
// achado real do motorista testando em produção): ataque imediato, picos
// perto do full-scale e maior densidade harmônica (mais RMS a mesmo pico) em
// vez de tons puros suaves. Roda com `node scripts/generate-notification-sounds.js`
// a partir de mobile/ — grava em assets/sounds/ (require() no JS/preview) e
// em android/app/src/main/res/raw/ (canal nativo Android, ver
// usePushNotifications.ts — prebuild não roda aqui, o recurso precisa estar
// commitado à mão).
const fs = require('fs');
const path = require('path');

const SR = 44100;

// ── DSP básico ────────────────────────────────────────────────────────────
function silence(durSec) {
  return new Float64Array(Math.max(0, Math.round(durSec * SR)));
}

// wave: 'sine' | 'square'. harmonics: [{mult, amp}] somados sobre a
// fundamental (dá corpo/brilho sem precisar de um sintetizador de verdade).
function tone(freqHz, durSec, opts = {}) {
  const {
    wave = 'sine', attack = 0.006, release = 0.08, amp = 1, harmonics = [],
  } = opts;
  const n = Math.max(1, Math.round(durSec * SR));
  const buf = new Float64Array(n);
  const attackN = Math.max(1, Math.round(attack * SR));
  const releaseN = Math.max(1, Math.round(release * SR));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = wave === 'square' ? Math.sign(Math.sin(2 * Math.PI * freqHz * t)) : Math.sin(2 * Math.PI * freqHz * t);
    for (const h of harmonics) s += h.amp * Math.sin(2 * Math.PI * freqHz * h.mult * t);
    let env = 1;
    if (i < attackN) env = i / attackN;
    else if (i > n - releaseN) env = Math.max(0, (n - i) / releaseN);
    buf[i] = s * amp * env;
  }
  return buf;
}

// Varredura linear de frequência (glide) — usado no "chirp" do Smart Alert.
function chirp(f0, f1, durSec, opts = {}) {
  const { attack = 0.004, release = 0.03, amp = 1 } = opts;
  const n = Math.max(1, Math.round(durSec * SR));
  const buf = new Float64Array(n);
  const attackN = Math.max(1, Math.round(attack * SR));
  const releaseN = Math.max(1, Math.round(release * SR));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = f0 + (f1 - f0) * t;
    phase += (2 * Math.PI * f) / SR;
    let env = 1;
    if (i < attackN) env = i / attackN;
    else if (i > n - releaseN) env = Math.max(0, (n - i) / releaseN);
    buf[i] = Math.sin(phase) * amp * env;
  }
  return buf;
}

function concat(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Float64Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function mix(a, b) {
  const n = Math.max(a.length, b.length);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (a[i] || 0) + (b[i] || 0);
  return out;
}

function padTo(buf, targetSec) {
  const targetN = Math.round(targetSec * SR);
  if (buf.length >= targetN) return buf;
  const out = new Float64Array(targetN);
  out.set(buf, 0);
  return out;
}

function normalize(buf, peak = 0.95) {
  let max = 0;
  for (let i = 0; i < buf.length; i++) max = Math.max(max, Math.abs(buf[i]));
  if (max === 0) return buf;
  const g = peak / max;
  const out = new Float64Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] * g;
  return out;
}

function encodeWavPCM16(samples, sampleRate = SR) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  let off = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s < 0 ? s * 32768 : s * 32767), off);
    off += 2;
  }
  return buf;
}

// ── Os 10 toques ─────────────────────────────────────────────────────────
// Cada builder devolve um Float64Array já no "conceito sonoro" da tela; o
// pipeline comum (normalize + padTo) roda depois, igual pra todos.
const SOUNDS = {
  // Campainha clássica de telefone: dois tons alternados em rajadas ("brrring").
  classic_ring: () => {
    const burst = () => concat([
      tone(950, 0.09, { wave: 'sine', harmonics: [{ mult: 2, amp: 0.25 }] }),
      tone(1400, 0.09, { wave: 'sine', harmonics: [{ mult: 2, amp: 0.25 }] }),
      tone(950, 0.09, { wave: 'sine', harmonics: [{ mult: 2, amp: 0.25 }] }),
      tone(1400, 0.09, { wave: 'sine', harmonics: [{ mult: 2, amp: 0.25 }] }),
    ]);
    return concat([burst(), silence(0.14), burst(), silence(0.14), burst()]);
  },

  // Pulsos digitais curtos, quadrada, bem gateados — "elétrico" e moderno.
  digital_ring: () => {
    const pulse = tone(1750, 0.075, { wave: 'square', attack: 0.002, release: 0.015, amp: 0.9 });
    const gap = silence(0.055);
    const parts = [];
    for (let i = 0; i < 9; i++) { parts.push(pulse); if (i < 8) parts.push(gap); }
    return concat(parts);
  },

  // Campainha digital moderna: ataque forte + harmônico de sino + segundo toque mais fraco.
  modern_bell: () => concat([
    tone(880, 0.55, { attack: 0.003, release: 0.5, harmonics: [{ mult: 2, amp: 0.45 }, { mult: 3, amp: 0.22 }] }),
    silence(0.22),
    tone(880, 0.4, { attack: 0.003, release: 0.35, amp: 0.7, harmonics: [{ mult: 2, amp: 0.4 }] }),
  ]),

  // Cristalino: dois tons agudos ascendentes, ataque/decay rápidos.
  crystal: () => concat([
    tone(3000, 0.14, { attack: 0.002, release: 0.1, harmonics: [{ mult: 2, amp: 0.3 }] }),
    silence(0.045),
    tone(3400, 0.16, { attack: 0.002, release: 0.14, harmonics: [{ mult: 2, amp: 0.3 }] }),
  ]),

  // Literal do prompt: PULSO / pausa / PULSO / pausa / PULSO.
  pulse_ring: () => {
    const pulso = tone(1200, 0.15, { wave: 'square', attack: 0.002, release: 0.02, amp: 0.85, harmonics: [{ mult: 2, amp: 0.2 }] });
    const pausa = silence(0.12);
    return concat([pulso, pausa, pulso, pausa, pulso]);
  },

  // Dois tons alternados (A/B/A) — identidade própria.
  dynamic_tone: () => concat([
    tone(720, 0.24, { attack: 0.004, release: 0.05 }),
    silence(0.03),
    tone(1150, 0.24, { attack: 0.004, release: 0.05 }),
    silence(0.03),
    tone(720, 0.24, { attack: 0.004, release: 0.05 }),
  ]),

  // Elegante: ataque mais suave, harmônicos quentes, decaimento mais longo.
  premium_bell: () => tone(620, 1.5, {
    attack: 0.02, release: 1.3, amp: 0.9,
    harmonics: [{ mult: 2, amp: 0.35 }, { mult: 3, amp: 0.15 }, { mult: 4, amp: 0.08 }],
  }),

  // Chirp digital curto (glide ascendente) — estética premium de smartphone.
  smart_alert: () => concat([
    chirp(950, 1900, 0.16, { attack: 0.003, release: 0.05 }),
    silence(0.07),
    chirp(1300, 2100, 0.11, { attack: 0.002, release: 0.04, amp: 0.85 }),
  ]),

  // Mistura: toque clássico curto + blip digital.
  classic_digital: () => concat([
    tone(1000, 0.09, { harmonics: [{ mult: 2, amp: 0.25 }] }),
    tone(1450, 0.09, { harmonics: [{ mult: 2, amp: 0.25 }] }),
    silence(0.09),
    tone(1800, 0.1, { wave: 'square', attack: 0.002, release: 0.02, amp: 0.85 }),
  ]),

  // O mais chamativo da galeria: pulsos rápidos, quadrada+harmônico no limite
  // do full-scale, gaps mínimos — maior RMS de toda a galeria a propósito
  // (é o padrão recomendado para Nova Corrida).
  priority_ring: () => {
    const pulso = mix(
      tone(1500, 0.16, { wave: 'square', attack: 0.001, release: 0.012, amp: 0.95 }),
      tone(3000, 0.16, { wave: 'sine', attack: 0.001, release: 0.012, amp: 0.35 }),
    );
    const gap = silence(0.075);
    return concat([pulso, gap, pulso, gap, pulso]);
  },
};

const LABELS = {
  classic_ring: 'Classic Ring',
  digital_ring: 'Digital Ring',
  modern_bell: 'Modern Bell',
  crystal: 'Crystal',
  pulse_ring: 'Pulse Ring',
  dynamic_tone: 'Dynamic Tone',
  premium_bell: 'Premium Bell',
  smart_alert: 'Smart Alert',
  classic_digital: 'Classic Digital',
  priority_ring: 'Priority Ring',
};

const MIN_DURATION_SEC = 1.8;

const ASSETS_DIR = path.join(__dirname, '..', 'assets', 'sounds');
const RAW_DIR = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'raw');

// Sons antigos (leva anterior, ids diferentes) — removidos pra não deixar
// lixo require()ável nem recurso Android órfão.
const OLD_IDS = ['sino-suave', 'marimba-alegre', 'ding-classico', 'duplo-toque', 'xilofone', 'sino-grave', 'alerta-suave', 'cascata', 'pulso', 'toque-rapido'];

function main() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  fs.mkdirSync(RAW_DIR, { recursive: true });

  for (const oldId of OLD_IDS) {
    const p = path.join(ASSETS_DIR, `${oldId}.wav`);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  for (const [id, build] of Object.entries(SOUNDS)) {
    const raw = padTo(normalize(build(), 0.95), MIN_DURATION_SEC);
    const wav = encodeWavPCM16(raw);
    const assetPath = path.join(ASSETS_DIR, `${id}.wav`);
    const rawPath = path.join(RAW_DIR, `${id}.wav`);
    fs.writeFileSync(assetPath, wav);
    fs.writeFileSync(rawPath, wav);
    const durSec = (raw.length / SR).toFixed(2);
    console.log(`OK: ${LABELS[id]} (${id}.wav) — ${durSec}s, ${(wav.length / 1024).toFixed(0)}KB`);
  }
  console.log(`\n${Object.keys(SOUNDS).length} sons gerados em:\n  ${ASSETS_DIR}\n  ${RAW_DIR}`);
}

main();
