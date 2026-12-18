import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createVFXSystem } from "./vfx.js";

// =========================================================
// 1. CONFIGURACIÓN DEL ESCENARIO DEL PATIO Y 10 LUCHADORES
// =========================================================
const STAGE_FILES = {
  bg: "assets/stage/patio_bg.jpeg",
  floor: "assets/stage/patio_floor.jpeg"
};

const CHARACTERS = [
  { id: 1,  name: "Luis",     nick: "El Geógrafo",  portrait: "assets/portraits/foto1.png",  color: 0x4f6d3a, accent: 0x70e000, maxHp: 195, speed: 4.5, power: 1.08, specialName: "CABEZAZO METEORO",   specialType: "meteor" },
  { id: 2,  name: "Sergio",   nick: "El Africano",  portrait: "assets/portraits/foto2.png",  color: 0x00b4d8, accent: 0xff9f1c, maxHp: 185, speed: 4.9, power: 1.00, specialName: "ARPÓN DE PESCA",     specialType: "harpoon" },
  { id: 3,  name: "Álvaro",   nick: "El Casado",    portrait: "assets/portraits/foto3.png",  color: 0xe9ecef, accent: 0xffd166, maxHp: 185, speed: 4.6, power: 1.00, specialName: "ANILLO DE BODAS",    specialType: "ring" },
  { id: 4,  name: "Chino",    nick: "El Asiático",  portrait: "assets/portraits/foto4.png",  color: 0x9b2226, accent: 0xe63946, maxHp: 210, speed: 4.3, power: 1.12, specialName: "ARIETE SAMURÁI",     specialType: "ram" },
  { id: 5,  name: "Dani",     nick: "El Prisas",    portrait: "assets/portraits/foto5.png",  color: 0x2ec4b6, accent: 0xffffff, maxHp: 175, speed: 5.7, power: 0.96, specialName: "HUIR RÁPIDO",        specialType: "escape" },
  { id: 6,  name: "Lucas",    nick: "El Amasador",  portrait: "assets/portraits/foto6.png",  color: 0xf8f9fa, accent: 0xe09f3e, maxHp: 215, speed: 4.2, power: 1.15, specialName: "BARRA DE PAN",       specialType: "baguette" },
  { id: 7,  name: "Javier",   nick: "El Sereno",    portrait: "assets/portraits/foto7.png",  color: 0x3a5a98, accent: 0x90e0ef, maxHp: 195, speed: 4.4, power: 1.05, specialName: "GRITO DEVASTADOR",   specialType: "scream" },
  { id: 8,  name: "El Diego", nick: "El Dibujos",   portrait: "assets/portraits/foto8.png",  color: 0x2b4570, accent: 0xff595e, maxHp: 175, speed: 5.0, power: 0.98, specialName: "LLUVIA DE DIBUJOS",  specialType: "drawings" },
  { id: 9,  name: "El Diego", nick: "El Rápido",    portrait: "assets/portraits/foto9.png",  color: 0x8d5524, accent: 0xc9ada7, maxHp: 185, speed: 4.7, power: 0.97, specialName: "ABURRIR AL RIVAL",   specialType: "bore" },
  { id: 10, name: "Jorge",    nick: "El Progre",    portrait: "assets/portraits/foto10.png", color: 0x3d5a80, accent: 0xffca3a, maxHp: 185, speed: 4.9, power: 1.00, specialName: "LLUVIA DE PLÁTANOS", specialType: "bananas" }
];

const AI_LEVELS = {
  easy:   { reaction: 18, blockChance: 0.14, maxBlocks: 1, cdMin: 0.85, cdMax: 1.35, spChance: 0.015, aggr: 0.40 },
  normal: { reaction: 11, blockChance: 0.26, maxBlocks: 2, cdMin: 0.48, cdMax: 0.85, spChance: 0.032, aggr: 0.58 },
  hard:   { reaction: 5,  blockChance: 0.44, maxBlocks: 3, cdMin: 0.24, cdMax: 0.50, spChance: 0.06,  aggr: 0.78 }
};

const TARGET_HEIGHT = 1.85;
// Duraciones jugables (s): el clip de Mixamo (sin frames muertos) se acelera para caber en ellas
const MOVE_TIMES = { punch1: 0.28, punch2: 0.32, punch3: 0.44, kick: 0.50, launcher: 0.54, hit: 0.36 };
// Fracción inicial del clip que se salta (preparación muerta de Mixamo)
const MOVE_START = { punch: 0.14, kick: 0.18, launcher: 0.18 };
// Ventana activa del golpe (fracción transcurrida del ataque): extremidad extendida
const ACTIVE_WINDOW = [0.25, 0.70];
const ARENA_LIMIT = 5.4;
const GRAVITY = -28;

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

// Sincronizar altura real en Chrome móvil y escritorio
const viewportEl = document.getElementById("viewport");
let renderer = null, camera = null;

function syncViewport() {
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.documentElement.style.setProperty("--app-h", `${h}px`);
  if (renderer && camera && viewportEl.clientWidth > 0 && viewportEl.clientHeight > 0) {
    camera.aspect = viewportEl.clientWidth / viewportEl.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(viewportEl.clientWidth, viewportEl.clientHeight);
  }
}
syncViewport();
window.addEventListener("resize", syncViewport);
window.addEventListener("orientationchange", syncViewport);
if (window.visualViewport) window.visualViewport.addEventListener("resize", syncViewport);

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)?.call(document.documentElement);
  } else {
    document.exitFullscreen?.();
  }
}
document.getElementById("btn-fs-select").addEventListener("click", toggleFullscreen);
document.getElementById("btn-fs-fight").addEventListener("click", toggleFullscreen);
document.getElementById("btn-pad-toggle").addEventListener("click", () => {
  document.getElementById("touch-controls").classList.toggle("force-show");
});

// =========================================================
// 2. AUDIO MANAGER HÍBRIDO (BGM + SFX + CADENA MEGAFONÍA UFC)
// =========================================================
const AudioManager = (() => {
  let ctx = null, noiseBuf = null, paInput = null;
  let muted = false, unlocked = false;
  let mode = "menu", bgmTimer = null, bgmStep = 0;
  let activeVoiceNode = null, voiceToken = 0;

  const realBgm = {};
  const sfxBufs = {};
  const voiceBufs = {};

  const SFX_LIST = [
    "punch", "kick", "heavy", "block", "super_flash", "ko", "crowd",
    "special_1", "special_2", "special_3", "special_4", "special_5",
    "special_6", "special_7", "special_8", "special_9", "special_10"
  ];

  function createReverbImpulse(audioCtx, seconds = 1.15, decay = 3.2) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  function makeWarmSaturationCurve(amount = 14) {
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      // Cadena de megafonía UFC (pasa-altos -> presencia 3kHz -> saturación cálida -> compresor -> eco estadio + reverb)
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 180;
      const eq = ctx.createBiquadFilter(); eq.type = "peaking"; eq.frequency.value = 3000; eq.Q.value = 1.1; eq.gain.value = 8;
      const sat = ctx.createWaveShaper(); sat.curve = makeWarmSaturationCurve(12); sat.oversample = "2x";
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.14;

      const dry = ctx.createGain(); dry.gain.value = 0.95;
      const delay = ctx.createDelay(0.4); delay.delayTime.value = 0.095;
      const fb = ctx.createGain(); fb.gain.value = 0.22;
      const delayMix = ctx.createGain(); delayMix.gain.value = 0.24;

      const conv = ctx.createConvolver(); conv.buffer = createReverbImpulse(ctx, 1.0, 3.0);
      const revMix = ctx.createGain(); revMix.gain.value = 0.18;

      hp.connect(eq); eq.connect(sat); sat.connect(comp);
      comp.connect(dry); dry.connect(ctx.destination);
      comp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(delayMix); delayMix.connect(ctx.destination);
      comp.connect(conv); conv.connect(revMix); revMix.connect(ctx.destination);
      paInput = hp;
    }
    if (ctx.state === "suspended") ctx.resume();
  }

  function preloadAudio() {
    ["bgm_menu", "bgm_fight"].forEach((k) => {
      const a = new Audio(`assets/audio/${k}.mp3`);
      a.loop = true; a.volume = 0.34;
      a.addEventListener("canplaythrough", () => {
        realBgm[k] = a;
        if (unlocked && !muted && ((k === "bgm_menu" && mode === "menu") || (k === "bgm_fight" && mode === "fight"))) {
          stopSynth(); a.play().catch(() => {});
        }
      }, { once: true });
    });

    SFX_LIST.forEach((name) => {
      fetch(`assets/audio/${name}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((ab) => { ensure(); return ctx.decodeAudioData(ab); })
        .then((buf) => { sfxBufs[name] = buf; })
        .catch(() => {});
    });
  }

  async function loadVoiceBuffer(key) {
    if (voiceBufs[key] !== undefined) return voiceBufs[key];
    try {
      const r = await fetch(`assets/audio/voices/${key}.mp3`);
      if (!r.ok) { voiceBufs[key] = null; return null; }
      ensure();
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      voiceBufs[key] = buf;
      return buf;
    } catch (_) {
      voiceBufs[key] = null;
      return null;
    }
  }

  function duckBGM(ducked) {
    const vol = ducked ? 0.11 : 0.34;
    Object.values(realBgm).forEach((a) => { a.volume = vol; });
  }

  const stopSynth = () => { if (bgmTimer) { clearTimeout(bgmTimer); bgmTimer = null; } };
  const stopReal = () => Object.values(realBgm).forEach((a) => a.pause());

  function tickSynth() {
    if (muted || realBgm[mode === "fight" ? "bgm_fight" : "bgm_menu"]) return;
    ensure();
    const now = ctx.currentTime;
    const lowHp = match && match.phase === "fight" && (match.p1.hp < match.p1.maxHp * 0.3 || match.p2.hp < match.p2.maxHp * 0.3);
    const stepMs = mode === "fight" ? (lowHp ? 195 : 215) : 265;
    const s = bgmStep % 16;

    const bassFight = [82.4, 82.4, 98, 82.4, 110, 82.4, 123.5, 110, 82.4, 82.4, 146.8, 130.8, 110, 98, 92.5, 82.4][s];
    const bassMenu  = [110, 0, 110, 130.8, 146.8, 0, 130.8, 98, 110, 0, 110, 164.8, 146.8, 130.8, 110, 98][s];
    const leadFight = [329.6, 0, 392, 0, 440, 392, 329.6, 293.7, 329.6, 0, 493.9, 440, 392, 0, 329.6, 0][s];

    if (s % 4 === 0 || (mode === "fight" && s === 10)) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(125, now); o.frequency.exponentialRampToValueAtTime(36, now + 0.11);
      g.gain.setValueAtTime(0.18, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.13);
    }
    if (s === 4 || s === 12) {
      const n = ctx.createBufferSource(); n.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1200;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      n.connect(f); f.connect(g); g.connect(ctx.destination); n.start(now); n.stop(now + 0.09);
    }
    const bf = mode === "fight" ? bassFight : bassMenu;
    if (bf > 0) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth"; o.frequency.value = bf; f.type = "lowpass"; f.frequency.value = 400;
      g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      o.connect(f); f.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.18);
    }
    if (mode === "fight" && leadFight > 0) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; o.frequency.value = leadFight;
      g.gain.setValueAtTime(0.035, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.16);
    }
    bgmStep++;
    bgmTimer = setTimeout(tickSynth, stepMs);
  }

  function setBGM(m) {
    mode = m; stopSynth(); stopReal();
    if (!unlocked || muted || !m) return;
    const k = m === "fight" ? "bgm_fight" : "bgm_menu";
    if (realBgm[k]) { realBgm[k].currentTime = 0; realBgm[k].play().catch(() => {}); }
    else { bgmStep = 0; tickSynth(); }
  }

  function playRingBell(strikes = 1) {
    if (muted) return;
    ensure();
    for (let k = 0; k < strikes; k++) {
      const t = ctx.currentTime + k * 0.22;
      [840, 1695, 2510, 3420].forEach((freq, idx) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(freq, t);
        const amp = 0.22 / (idx + 1);
        g.gain.setValueAtTime(amp, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + (1.3 - idx * 0.2));
        o.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + 1.35);
      });
    }
  }

  function playSubDrop() {
    if (muted) return;
    ensure();
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(34, t + 0.45);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.5);
  }

  function playCrowdIfReal() {
    if (muted || !sfxBufs.crowd) return;
    ensure();
    const src = ctx.createBufferSource(); src.buffer = sfxBufs.crowd;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.3);
    g.gain.linearRampToValueAtTime(0.001, t + Math.min(2.6, sfxBufs.crowd.duration));
    src.connect(g); g.connect(ctx.destination);
    src.start(t);
  }

  function playSFX(name) {
    if (muted) return;
    ensure();
    if (sfxBufs[name]) {
      const src = ctx.createBufferSource(); src.buffer = sfxBufs[name];
      const g = ctx.createGain(); g.gain.value = 0.85;
      src.connect(g); g.connect(ctx.destination); src.start();
      return;
    }
    const now = ctx.currentTime;
    const sweep = (f1, f2, dur, type = "sawtooth", vol = 0.25) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f1, now); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
      g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + dur + 0.02);
    };
    const noise = (freq, q, dur, vol = 0.22) => {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(now); s.stop(now + dur + 0.02);
    };
    if (name === "punch") { sweep(190, 52, 0.1, "triangle", 0.28); noise(900, 1.2, 0.08, 0.2); }
    else if (name === "kick") { sweep(150, 38, 0.16, "sawtooth", 0.3); noise(620, 1.0, 0.12, 0.24); }
    else if (name === "heavy") { sweep(125, 28, 0.24, "sawtooth", 0.36); noise(420, 0.8, 0.19, 0.3); }
    else if (name === "block") { sweep(860, 420, 0.08, "square", 0.16); noise(2200, 3.0, 0.06, 0.16); }
    else if (name === "super_flash") { sweep(160, 1300, 0.34, "sawtooth", 0.26); sweep(95, 34, 0.45, "sine", 0.32); }
    else if (name === "ko") { sweep(140, 24, 0.82, "sawtooth", 0.38); noise(320, 0.7, 0.6, 0.32); }
    else { sweep(240, 70, 0.28, "sawtooth", 0.28); noise(1100, 1.1, 0.22, 0.22); }
  }

  function stopVoice() {
    voiceToken++;
    if (activeVoiceNode) {
      try { activeVoiceNode.stop(); } catch (_) {}
      activeVoiceNode = null;
    }
    try { window.speechSynthesis?.cancel(); } catch (_) {}
    duckBGM(false);
  }

  async function speakVoice(key, fallbackText = "") {
    if (muted) return;
    ensure();
    const myToken = ++voiceToken;
    // Con red lenta se usa la voz de respaldo en vez de dejar la presentación colgada
    const buf = await Promise.race([
      loadVoiceBuffer(key),
      new Promise((resolve) => setTimeout(() => resolve(null), 2500))
    ]);
    if (myToken !== voiceToken) return;

    duckBGM(true);
    if (buf) {
      return new Promise((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.value = 1.15;
        src.connect(gain);
        gain.connect(paInput);
        activeVoiceNode = src;
        const done = () => {
          if (activeVoiceNode === src) activeVoiceNode = null;
          duckBGM(false);
          resolve();
        };
        src.onended = done;
        src.start();
        setTimeout(done, (buf.duration + 0.35) * 1000);
      });
    }

    // Respaldo SpeechSynthesis si falta el MP3
    if (fallbackText && "speechSynthesis" in window) {
      return new Promise((resolve) => {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(fallbackText);
          u.lang = "es-ES"; u.rate = 1.2; u.pitch = 0.72; u.volume = 0.9;
          const finish = () => { duckBGM(false); resolve(); };
          u.onend = finish; u.onerror = finish;
          window.speechSynthesis.speak(u);
          setTimeout(finish, 2600);
        } catch (_) {
          duckBGM(false); resolve();
        }
      });
    }
    duckBGM(false);
  }

  async function speakSequence(items) {
    const startToken = voiceToken;
    for (const [key, fallback] of items) {
      if (muted) break;
      await speakVoice(key, fallback);
      if (voiceToken !== startToken + 1 && !match) break;
    }
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true; ensure(); preloadAudio(); setBGM(mode);
  }

  function toggleMute() {
    muted = !muted;
    document.querySelectorAll("#btn-mute-select, #btn-mute-fight").forEach((b) => (b.textContent = muted ? "🔇" : "🔊"));
    if (muted) { stopSynth(); stopReal(); stopVoice(); }
    else setBGM(mode);
  }

  return { unlock, setBGM, toggleMute, playSFX, playRingBell, playSubDrop, playCrowdIfReal, speakVoice, speakSequence, stopVoice };
})();

window.addEventListener("pointerdown", () => AudioManager.unlock(), { once: true });
window.addEventListener("keydown", () => AudioManager.unlock(), { once: true });
document.getElementById("btn-mute-select").addEventListener("click", () => AudioManager.toggleMute());
document.getElementById("btn-mute-fight").addEventListener("click", () => AudioManager.toggleMute());

// =========================================================
// 3. ESCENA 3D DEL PATIO AL ATARDECER + ILUMINACIÓN + SPOTLIGHT
// =========================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1f2d4f);
scene.fog = new THREE.FogExp2(0x3a3248, 0.013);

camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
const IS_TOUCH = window.matchMedia("(pointer: coarse)").matches;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
viewportEl.appendChild(renderer.domElement);
syncViewport();

// Iluminación solar cálida de atardecer coherente con el patio
const hemiLight = new THREE.HemisphereLight(0xffe1b5, 0x2b3d2f, 0.95);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffcf87, 2.75);
keyLight.position.set(9, 7.5, 5.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(IS_TOUCH ? 1024 : 2048, IS_TOUCH ? 1024 : 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 32;
keyLight.shadow.camera.left = -9;
keyLight.shadow.camera.right = 9;
keyLight.shadow.camera.top = 7;
keyLight.shadow.camera.bottom = -5;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

// Contraluz muy sutil para separar siluetas sin teñir de neón
const rimWarm = new THREE.PointLight(0xffb76b, 4, 20); rimWarm.position.set(-6, 3.8, -3.5); scene.add(rimWarm);
const rimCool = new THREE.PointLight(0x7ca7d9, 3.5, 20); rimCool.position.set(6, 3.8, -3.5); scene.add(rimCool);

// Foco vertical dramático para la presentación UFC
const presSpot = new THREE.SpotLight(0xfff2cc, 0, 18, Math.PI / 7, 0.5, 1.2);
presSpot.position.set(0, 7.5, 2.5);
scene.add(presSpot);
scene.add(presSpot.target);

// Construcción del escenario del patio 3D
const texLoader = new THREE.TextureLoader();

function buildPatioStage() {
  // 1) Cúpula de cielo de atardecer (evita cualquier fondo negro en giros 360°)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x162447) },
      midColor: { value: new THREE.Color(0x524b6b) },
      horizonColor: { value: new THREE.Color(0xe69553) }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
        col = mix(col, topColor, smoothstep(0.22, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(48, 24, 16), skyMat));

  // 2) Suelo real de la pista verde (recibe las sombras de los luchadores)
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.04
  });
  texLoader.load(
    STAGE_FILES.floor,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      floorMat.map = tex;
      floorMat.needsUpdate = true;
    },
    undefined,
    () => { floorMat.color.setHex(0x3a5a44); } // Respaldo verde pista
  );
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 22), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -1.5);
  floor.receiveShadow = true;
  scene.add(floor);

  // 2b) Faldón de pista bajo el ciclorama: mismo tono medio que patio_floor, para que
  //     el fundido inferior de la fachada se mezcle con verde (y no con el cielo).
  const apronMat = new THREE.MeshBasicMaterial({ color: 0x3a5a44 });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.015, 0);
  scene.add(apron);
  const floorImg = new Image();
  floorImg.onload = () => {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const g = c.getContext("2d"); g.drawImage(floorImg, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let r = 0, gr = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    apronMat.color.setRGB(r / n / 255, gr / n / 255, b / n / 255, THREE.SRGBColorSpace);
    apronMat.color.multiplyScalar(0.82); // Igualar el sombreado del suelo iluminado
  };
  floorImg.src = STAGE_FILES.floor;

  // 3) Ciclorama curvo del patio: solo fachada, canastas y cielo (sin la pista de la foto)
  // alphaMap procedural: el 6% inferior se funde suavemente con el suelo 3D
  const fadeCanvas = document.createElement("canvas");
  fadeCanvas.width = 4; fadeCanvas.height = 256;
  const fg = fadeCanvas.getContext("2d");
  const fade = fg.createLinearGradient(0, 256, 0, 0); // abajo (uv.y=0) -> arriba (uv.y=1)
  fade.addColorStop(0, "#000");
  fade.addColorStop(0.02, "#333");
  fade.addColorStop(0.06, "#fff");
  fade.addColorStop(1, "#fff");
  fg.fillStyle = fade;
  fg.fillRect(0, 0, 4, 256);
  const fadeTex = new THREE.CanvasTexture(fadeCanvas);

  const bgMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.BackSide,
    alphaMap: fadeTex,
    transparent: true,
    depthWrite: false
  });
  texLoader.load(
    STAGE_FILES.bg,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.repeat.x = -1; // Corrige espejo interior para respetar fachada izquierda/derecha
      tex.offset.x = 1;
      // Recorte vertical: descarta el 42% inferior de la foto (pista verde duplicada)
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.y = 0.58;
      tex.offset.y = 0.42;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      bgMat.map = tex;
      bgMat.needsUpdate = true;
    },
    undefined,
    () => { bgMat.color.setHex(0x283652); }
  );
  // Arco de ~215° centrado exactamente en -Z (detrás de los luchadores)
  const arc = Math.PI * 1.22;
  const startAngle = Math.PI - arc / 2;
  const cyclorama = new THREE.Mesh(
    new THREE.CylinderGeometry(14.5, 14.5, 10.5, 48, 1, true, startAngle, arc),
    bgMat
  );
  // Base de los pilares a ras del suelo real (y ≈ 0)
  cyclorama.position.set(0, 5.15, 1.2);
  cyclorama.renderOrder = -1;
  scene.add(cyclorama);
}
buildPatioStage();

// =========================================================
// 4. CARGADOR MIXAMO (RETARGETING COMPARTIDO) + FALLBACK 3D
// =========================================================
const fbxLoader = new FBXLoader();
const gltfLoader = new GLTFLoader();
const sharedClips = {};
const CLIP_NAMES = ["walk", "punch", "kick", "block", "hit", "ko"];
let sharedClipsPromise = null;

// Descarga con progreso. Si no llega ningún dato en 20 s se corta y se reintenta una vez,
// para que la pantalla de carga nunca se quede esperando indefinidamente.
async function fetchBuffer(url, onProgress = () => {}, attempts = 2) {
  for (let i = 1; ; i++) {
    const ctrl = new AbortController();
    let timer = 0;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => ctrl.abort(), 20000); };
    try {
      alive();
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const total = Number(res.headers.get("content-length")) || 0;
      const reader = res.body.getReader();
      const chunks = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        alive();
        chunks.push(value);
        size += value.length;
        if (total) onProgress(Math.min(1, size / total));
      }
      onProgress(1);
      const out = new Uint8Array(size);
      let off = 0;
      chunks.forEach((c) => { out.set(c, off); off += c.length; });
      return out.buffer;
    } catch (err) {
      if (i >= attempts) throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

// Ambos luchadores esperan a la MISMA promesa (antes el segundo seguía sin animaciones)
function loadSharedAnimations() {
  if (!sharedClipsPromise) {
    sharedClipsPromise = Promise.all(CLIP_NAMES.filter((n) => !sharedClips[n]).map(async (name) => {
      try {
        const fbx = fbxLoader.parse(await fetchBuffer(`assets/animations/${name}.fbx`), "");
        if (fbx.animations[0]) sharedClips[name] = fbx.animations[0];
      } catch (err) { console.warn("Animación no cargada:", name, err); }
    })).then(() => {
      if (CLIP_NAMES.some((n) => !sharedClips[n])) sharedClipsPromise = null; // Reintentar en el próximo combate
    });
  }
  return sharedClipsPromise;
}

// Espera (máx. 5 s) a que se decodifiquen las texturas para no ver modelos en blanco
async function waitForTextures(model) {
  const maps = [];
  model.traverse((o) => {
    if (o.isMesh) [].concat(o.material).forEach((m) => { if (m && m.map) maps.push(m.map); });
  });
  const limit = performance.now() + 5000;
  while (maps.some((t) => !t.image) && performance.now() < limit) await new Promise((r) => setTimeout(r, 50));
}

function retargetClipForModel(sourceClip, modelRoot, keepHipsPos = false) {
  const boneMap = {};
  modelRoot.traverse((obj) => {
    if (obj.isBone) {
      const clean = obj.name.replace(/^mixamorig\d*:?/i, "").toLowerCase();
      boneMap[clean] = obj.name;
    }
  });
  const tracks = [];
  for (const track of sourceClip.tracks) {
    const dot = track.name.lastIndexOf(".");
    if (dot < 0) continue;
    const rawBone = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    if (prop === "scale") continue;

    const clean = rawBone.replace(/^mixamorig\d*:?/i, "").toLowerCase();
    const targetBone = boneMap[clean];
    if (!targetBone) continue;
    if (prop === "position" && !(keepHipsPos && clean === "hips")) continue;

    const cloned = track.clone();
    cloned.name = `${targetBone}.${prop}`;
    tracks.push(cloned);
  }
  return new THREE.AnimationClip(sourceClip.name, sourceClip.duration, tracks);
}

function normalizeModel(object) {
  object.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      if (c.material) {
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        });
      }
    }
  });
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = size.y > 0.001 ? TARGET_HEIGHT / size.y : 1;
  object.scale.setScalar(scale);

  const box2 = new THREE.Box3().setFromObject(object);
  const center = new THREE.Vector3();
  box2.getCenter(center);
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= box2.min.y;
}

function buildFallbackRig(color, accent) {
  const root = new THREE.Group();
  const bodyM = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.12 });
  const skinM = new THREE.MeshStandardMaterial({ color: 0xe8be9e, roughness: 0.55 });
  const accM  = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.3, metalness: 0.35 });
  const legM  = new THREE.MeshStandardMaterial({ color: 0x1d2233, roughness: 0.65 });

  const mk = (g, m, y) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.position.y = y;
    return mesh;
  };
  const torso = mk(new THREE.CapsuleGeometry(0.24, 0.46, 6, 12), bodyM, 1.15);
  const head = mk(new THREE.SphereGeometry(0.19, 16, 16), skinM, 1.68);
  const band = mk(new THREE.TorusGeometry(0.185, 0.032, 8, 20), accM, 1.72);
  band.rotation.x = Math.PI / 2;

  const armR = new THREE.Group(); armR.position.set(0.32, 1.38, 0);
  armR.add(mk(new THREE.CapsuleGeometry(0.08, 0.45, 4, 8), bodyM, -0.22), mk(new THREE.SphereGeometry(0.11, 10, 10), accM, -0.5));
  const armL = new THREE.Group(); armL.position.set(-0.32, 1.38, 0);
  armL.add(mk(new THREE.CapsuleGeometry(0.08, 0.45, 4, 8), bodyM, -0.22), mk(new THREE.SphereGeometry(0.11, 10, 10), accM, -0.5));

  const legR = new THREE.Group(); legR.position.set(0.15, 0.78, 0);
  legR.add(mk(new THREE.CapsuleGeometry(0.1, 0.58, 4, 8), legM, -0.36));
  const legL = new THREE.Group(); legL.position.set(-0.15, 0.78, 0);
  legL.add(mk(new THREE.CapsuleGeometry(0.1, 0.58, 4, 8), legM, -0.36));

  root.add(torso, head, band, armR, armL, legR, legL);
  return { root, parts: { torso, head, armR, armL, legR, legL } };
}

// =========================================================
// 5. EFECTOS 3D (vfx.js) Y TEXTO FLOTANTE 3D->2D
// =========================================================
const vfx = createVFXSystem(scene, renderer, ARENA_LIMIT);
const floatingLayer = document.getElementById("floating-layer");
let floatingTexts = [];

function clearSceneFX() {
  vfx.clear();
  floatingTexts.forEach((f) => f.el.remove());
  floatingTexts = [];
}

function spawnFloating3D(x, y, text, color = "#ffb703") {
  const el = document.createElement("div");
  el.className = "float-txt";
  el.textContent = text;
  el.style.color = color;
  floatingLayer.appendChild(el);
  floatingTexts.push({ pos: new THREE.Vector3(x, y, 0.3), el, life: 0.9, maxLife: 0.9 });
}

function triggerHitFlash() {
  const fl = document.getElementById("hit-flash");
  fl.classList.add("flash");
  setTimeout(() => fl.classList.remove("flash"), 85);
}

// =========================================================
// 6. CLASE LUCHADOR 3D (COMBOS, JUGGLE, 10 SUPERS Y AURAS)
// =========================================================
class Fighter3D {
  constructor(charData, startX, facing, isCPU) {
    this.data = charData;
    this.isCPU = isCPU;
    this.group = new THREE.Group();
    this.group.position.set(startX, 0, 0);
    scene.add(this.group);

    this.facing = facing;
    this.maxHp = charData.maxHp;
    this.hp = this.maxHp;
    this.sp = 35;
    this.roundsWon = 0;

    this.mixer = null;
    this.actions = {};
    this.currentAction = null;
    this.dummyParts = null;

    // Aura visual para estados (bloqueo, aturdido, meteoro)
    this.auraMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.05, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 })
    );
    this.auraMesh.rotation.x = Math.PI / 2;
    this.auraMesh.position.y = 1.1;
    this.auraMesh.visible = false;
    this.group.add(this.auraMesh);
    this.flashMats = [];   // Materiales del modelo para el pulso emisivo de impacto
    this.flashTimer = 0;
    this.spineBone = null; // Torsión de torso en el cruzado
    this.lastTwist = 0;

    this.resetForRound(startX, facing);
  }

  async loadModel(onProgress) {
    const fbxPath = `assets/models/p${this.data.id}.fbx`;
    const glbPath = `assets/models/p${this.data.id}.glb`;

    try {
      const [buffer] = await Promise.all([fetchBuffer(fbxPath, onProgress), loadSharedAnimations()]);
      const model = fbxLoader.parse(buffer, "");
      await waitForTextures(model);
      normalizeModel(model);
      this.group.add(model);
      this.mixer = new THREE.AnimationMixer(model);
      this.collectRig(model);

      if (model.animations[0]) {
        this.actions.idle = this.mixer.clipAction(retargetClipForModel(model.animations[0], model, false));
      }
      Object.entries(sharedClips).forEach(([name, clip]) => {
        this.actions[name] = this.mixer.clipAction(retargetClipForModel(clip, model, name === "ko"));
      });
      this.fadeTo("idle", 0);
      return;
    } catch (err) { console.warn("FBX no cargado:", fbxPath, err); }

    try {
      const gltf = await gltfLoader.parseAsync(await fetchBuffer(glbPath, onProgress, 1), "assets/models/");
      const model = gltf.scene;
      normalizeModel(model);
      this.group.add(model);
      this.mixer = new THREE.AnimationMixer(model);
      this.collectRig(model);
      const find = (ks) => gltf.animations.find((c) => ks.some((k) => c.name.toLowerCase().includes(k)));
      const map = {
        idle: find(["idle", "stance"]), walk: find(["walk", "run"]),
        punch: find(["punch", "jab", "box"]), kick: find(["kick"]),
        block: find(["block", "guard"]), hit: find(["hit", "react"]), ko: find(["ko", "death", "fall"])
      };
      Object.entries(map).forEach(([k, clip]) => { if (clip) this.actions[k] = this.mixer.clipAction(clip); });
      this.fadeTo("idle", 0);
      return;
    } catch (_) {}

    const rig = buildFallbackRig(this.data.color, this.data.accent);
    this.group.add(rig.root);
    this.dummyParts = rig.parts;
  }

  // targetDuration > 0: comprime el clip completo de Mixamo dentro de esa ventana jugable
  fadeTo(name, dur = 0.13, targetDuration = 0, startFrac = 0) {
    if (!this.mixer) return;
    const next = this.actions[name] || this.actions.idle;
    if (!next) return;
    const restart = next === this.currentAction;
    if (restart && !targetDuration) return;
    const oneShot = ["punch", "kick", "hit", "ko"].includes(name);
    const clip = next.getClip();
    next.reset();
    next.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
    // Mantener la última pose del golpe en vez de volver a la T-pose si el clip acaba antes
    next.clampWhenFinished = oneShot;
    if (targetDuration > 0 && clip.duration > 0) {
      if (startFrac > 0) {
        // Ataque: saltar la preparación muerta y meter subida + extensión + golpe en targetDuration
        next.time = clip.duration * startFrac;
        next.timeScale = Math.max(1.6, (clip.duration * 0.84) / targetDuration);
      } else {
        next.timeScale = Math.max(1.5, clip.duration / targetDuration);
      }
    } else {
      next.timeScale = name === "walk" ? 1.35 : 1;
    }
    if (restart) {
      // Golpe encadenado del combo: relanzar el mismo clip sin crossfade
      next.setEffectiveWeight(1);
      next.play();
      return;
    }
    // Entrada casi instantánea en ataques para no comerse el inicio del golpe
    const fade = ["punch", "kick"].includes(name) && targetDuration ? 0.05 : dur;
    next.fadeIn(fade).play();
    if (this.currentAction) this.currentAction.fadeOut(fade);
    this.currentAction = next;
  }

  // Inicia un ataque con duración jugable y sincroniza la animación con ella
  beginTimedMove(state, clipName, duration) {
    this.state = state;
    this.stateTimer = duration;
    this.attackDuration = duration;
    this.fadeTo(clipName, 0.05, duration, MOVE_START[state] || 0);
  }

  resetForRound(x, facing) {
    this.group.position.set(x, 0, 0);
    this.group.rotation.set(0, facing === 1 ? Math.PI / 2 : -Math.PI / 2, 0);
    this.facing = facing;
    this.vx = 0; this.vy = 0;
    this.hp = this.maxHp;
    this.state = "idle"; // idle, walk, jump, crouch, block, punch, kick, launcher, special, hit, launched, stunned, ko
    this.stateTimer = 0;
    this.attackDuration = 0;
    this.punchStep = 0;
    this.comboWindow = 0;
    this.invuln = 0;
    this.activeSpecial = null;
    this.attackHasHit = false;
    this.comboTaken = 0;
    this.comboDmgTaken = 0;
    this.animTime = 0;
    this.auraMesh.visible = false;
    this.setHitFlash(false);
    // Variables IA equilibrada
    this.aiCooldown = 0.7;
    this.aiMode = "approach";
    this.aiModeTimer = 0.8;
    this.aiBlocks = 0;
    this.aiBlockTimer = 0;
    this.aiSawAttack = false;
    this.fadeTo("idle", 0.1);
  }

  // Libera mallas y texturas de la GPU: en móvil se acumulaban en cada combate
  dispose() {
    scene.remove(this.group);
    if (this.mixer) this.mixer.stopAllAction();
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.skeleton) o.skeleton.dispose();
      if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
  }

  // Guarda materiales con emisivo (para el pulso de impacto) y el hueso del torso
  collectRig(model) {
    const seen = new Set();
    model.traverse((o) => {
      if (o.isMesh) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
          if (m && m.emissive && !seen.has(m)) {
            seen.add(m);
            this.flashMats.push({ mat: m, base: m.emissive.clone(), baseIntensity: m.emissiveIntensity ?? 1 });
          }
        });
      }
      if (o.isBone && !this.spineBone) {
        const n = o.name.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (n.endsWith("spine1") || n.endsWith("spine2")) this.spineBone = o;
      }
    });
  }

  // Pulso emisivo blanco breve al recibir un especial (se restaura el emisivo original)
  setHitFlash(on) {
    this.flashTimer = on ? 0.08 : 0;
    this.flashMats.forEach(({ mat, base, baseIntensity }) => {
      if (on) { mat.emissive.setRGB(1, 1, 1); mat.emissiveIntensity = 0.6; }
      else { mat.emissive.copy(base); mat.emissiveIntensity = baseIntensity; }
    });
  }

  startAttack(type, opponent) {
    if (["kick", "launcher", "special", "hit", "launched", "stunned", "ko"].includes(this.state)) return;

    if (type === "punch") {
      if (this.state === "punch") {
        if (this.stateTimer < 0.14 && this.punchStep < 3) {
          this.punchStep++;
          this.attackHasHit = false;
          this.vx = this.facing * (this.punchStep === 3 ? 4.8 : 1.7);
          this.beginTimedMove("punch", "punch", MOVE_TIMES[`punch${this.punchStep}`]);
        }
        return;
      }
      this.punchStep = this.comboWindow > 0 && this.punchStep < 3 ? this.punchStep + 1 : 1;
      this.attackHasHit = false;
      this.comboWindow = 0.56; // Ventana de combo: 0.22s tras el puñetazo
      this.vx = this.facing * (this.punchStep === 3 ? 4.8 : 1.5);
      this.beginTimedMove("punch", "punch", MOVE_TIMES[`punch${this.punchStep}`]);
      return;
    }

    if (this.state === "punch") return;
    if (type === "special" && (this.sp < 100 || match.pendingSpecial)) return;

    this.attackHasHit = false;
    this.punchStep = 0;
    if (type === "kick") {
      this.vx = this.facing * 2.9;
      this.beginTimedMove("kick", "kick", MOVE_TIMES.kick);
    } else if (type === "launcher") {
      this.vx = this.facing * 2.2;
      this.vy = 3.5;
      this.beginTimedMove("launcher", "kick", MOVE_TIMES.launcher);
    } else if (type === "special") {
      this.sp = 0;
      this.escapeTurned = false;
      this.state = "special";
      this.stateTimer = 0.72;
      this.vx = 0;
      this.facing = opponent.group.position.x >= this.group.position.x ? 1 : -1;
      triggerSuperFlash(this);
    }
  }

  launchSpecialEffect(opponent) {
    vfx.launchSpecial(this, opponent, match, AudioManager);
  }

  // label = null: sin texto (vfx.js ya dibuja los aros de aturdimiento con auraColor)
  applyStun(sec, label = null, auraColor = 0xffd166) {
    if (this.state === "ko") return;
    this.state = "stunned";
    this.stateTimer = sec;
    this.vx = 0;
    this.stunColor = auraColor;
    if (label) spawnFloating3D(this.group.position.x, 2.25, label, "#ffd166");
  }

  takeDamage(dmg, knockback, fromX, opts = {}) {
    if (this.state === "ko" || this.invuln > 0) return false;
    // Sin daño fuera del asalto ni durante el arranque cinematográfico del propio especial
    if (match.phase !== "fight" || match.pendingSpecial === this) return false;
    const { unblockable = false, launchY = 0, isSpecial = false } = opts;
    const blocking = this.state === "block" && !unblockable;
    const finalDmg = blocking ? Math.max(1, Math.round(dmg * 0.2)) : Math.round(dmg);

    this.hp = Math.max(0, this.hp - finalDmg);
    this.sp = Math.min(100, this.sp + 13);

    const dir = this.group.position.x >= fromX ? 1 : -1;
    this.vx = dir * (blocking ? knockback * 0.35 : knockback);

    vfx.spawnHitImpact((this.group.position.x + fromX) / 2, this.group.position.y + 1.25, 0.25, {
      isHeavy: finalDmg >= 14 || launchY > 0,
      isBlock: blocking,
      isSpecial
    });

    if (blocking) {
      AudioManager.playSFX("block");
      spawnFloating3D(this.group.position.x, 2.0, "BLOQUEO", "#90e0ef");
      return false;
    }

    // Combo Counter
    const inCombo = ["hit", "launched", "stunned"].includes(this.state) || this.group.position.y > 0.2;
    this.comboTaken = inCombo ? this.comboTaken + 1 : 1;
    this.comboDmgTaken = inCombo ? this.comboDmgTaken + finalDmg : finalDmg;
    updateComboHUD(this === match.p1 ? match.p2 : match.p1, this.comboTaken, this.comboDmgTaken);

    if (this.state === "block" && unblockable) {
      spawnFloating3D(this.group.position.x, 2.35, "GUARD BREAK", "#ff4d6d");
    }
    if (isSpecial) this.setHitFlash(true);

    this.activeSpecial = null;
    this.auraMesh.visible = false;

    if (launchY > 8) {
      this.state = "launched";
      this.vy = launchY;
      this.stateTimer = 0.75;
    } else if (this.group.position.y > 0.22) {
      // Juggle aéreo estilo Tekken
      this.state = "launched";
      this.vy = Math.max(this.vy, 6.4);
      this.stateTimer = 0.45;
    } else {
      this.state = "hit";
      this.stateTimer = MOVE_TIMES.hit;
      if (launchY > 0) this.vy = launchY;
    }

    this.fadeTo("hit", 0.05, MOVE_TIMES.hit);
    match.shake = isSpecial ? Math.min(0.36, 0.1 + finalDmg * 0.008) : finalDmg >= 14 ? 0.06 : 0.025;
    match.hitstop = isSpecial ? 0.14 : finalDmg >= 15 ? 0.075 : 0.04;
    if (isSpecial) {
      triggerHitFlash();
      match.impactSlowTimer = 0.34;
    }
    spawnFloating3D(this.group.position.x, this.group.position.y + 1.95, `-${finalDmg}`, "#ff4d6d");

    if (this.hp <= 0) {
      this.state = "ko";
      this.stateTimer = 999;
      this.vy = 6.0;
      this.vx = dir * 6.5;
      this.fadeTo("ko", 0.08);
      AudioManager.playSFX("ko");
      handleRoundEnd(this === match.p1 ? match.p2 : match.p1);
    }
    return true;
  }

  update(dt, opponent, ctrl) {
    this.animTime += dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.comboWindow > 0) this.comboWindow -= dt;
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.setHitFlash(false);
    }
    // Deshacer la torsión del frame anterior por si el clip no anima ese hueso
    if (this.spineBone && this.lastTwist) { this.spineBone.rotateY(-this.lastTwist); this.lastTwist = 0; }
    if (this.mixer) this.mixer.update(dt);
    if (this.auraMesh.visible) this.auraMesh.rotation.z += dt * 7;

    const attacking = ["punch", "kick", "launcher"].includes(this.state);
    const progress = attacking && this.attackDuration ? 1 - this.stateTimer / this.attackDuration : 0;
    // Cruzado (puño 2): torsión de torso para diferenciarlo del jab
    if (this.spineBone && this.state === "punch" && this.punchStep === 2) {
      this.lastTwist = Math.sin(Math.PI * THREE.MathUtils.clamp(progress, 0, 1)) * 0.38 * this.facing;
      this.spineBone.rotateY(this.lastTwist);
    }
    // Estelas en especiales veloces + rebote de Dani
    if (this.state === "special" && this.activeSpecial) {
      if (this.activeSpecial === "escape" && !this.escapeTurned && this.stateTimer < 0.32) {
        this.escapeTurned = true; // Un único giro, sin depender de los FPS
        this.vx = -this.vx;
        this.facing = -this.facing;
        this.attackHasHit = false;
      }
    }

    const canAct = ["idle", "walk", "crouch", "jump", "block"].includes(this.state);
    if (canAct) {
      this.facing = opponent.group.position.x >= this.group.position.x ? 1 : -1;
      if (this.comboTaken > 0) {
        this.comboTaken = 0;
        this.comboDmgTaken = 0;
        hideComboHUD(this === match.p1 ? match.p2 : match.p1);
      }
    }

    if (this.stateTimer > 0 && this.state !== "ko") {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0 && (this.state !== "launched" || this.group.position.y <= 0.02)) {
        this.state = "idle";
        this.activeSpecial = null;
        this.auraMesh.visible = false;
        this.fadeTo("idle", 0.14);
      }
    }

    if (match.phase === "fight") {
      if (this.state === "punch" && ctrl.punch) {
        this.startAttack("punch", opponent);
      } else if (canAct) {
        if (ctrl.special && this.sp >= 100) this.startAttack("special", opponent);
        else if (ctrl.down && ctrl.kick && this.group.position.y <= 0.02) this.startAttack("launcher", opponent);
        else if (ctrl.punch) this.startAttack("punch", opponent);
        else if (ctrl.kick) this.startAttack("kick", opponent);
        else if (ctrl.block && this.group.position.y <= 0.02) {
          this.state = "block"; this.vx = 0; this.fadeTo("block", 0.1);
        } else if (ctrl.down && this.group.position.y <= 0.02) {
          this.state = "crouch"; this.vx = 0; this.fadeTo("idle", 0.12);
        } else {
          if (ctrl.left) {
            this.vx = -this.data.speed;
            if (this.group.position.y <= 0.02) { this.state = "walk"; this.fadeTo("walk", 0.12); }
          } else if (ctrl.right) {
            this.vx = this.data.speed;
            if (this.group.position.y <= 0.02) { this.state = "walk"; this.fadeTo("walk", 0.12); }
          } else {
            this.vx *= Math.pow(0.001, dt);
            if (this.group.position.y <= 0.02) { this.state = "idle"; this.fadeTo("idle", 0.14); }
          }
          if (ctrl.up && this.group.position.y <= 0.02) {
            this.vy = 10.8; this.state = "jump";
          }
        }
      } else if (!["meteor", "ram", "escape"].includes(this.activeSpecial)) {
        this.vx *= Math.pow(0.03, dt);
      }
    } else {
      this.vx *= Math.pow(0.01, dt);
      // Fin de asalto: no quedarse andando o bloqueando en el sitio
      if (["walk", "crouch", "block"].includes(this.state)) { this.state = "idle"; this.fadeTo("idle", 0.14); }
    }

    this.group.position.x += this.vx * dt;
    this.group.position.y += this.vy * dt;

    if (this.group.position.y > 0) {
      this.vy += GRAVITY * dt;
    } else {
      this.group.position.y = 0;
      this.vy = 0;
      if (["jump", "launched"].includes(this.state)) {
        // Sin limpiar el temporizador, la caída cortaba el siguiente movimiento
        this.state = "idle";
        this.stateTimer = 0;
        this.fadeTo("idle", 0.14);
      }
    }

    // Rebote en esquina con golpes fuertes (estilo Tekken Wall Bounce)
    if (Math.abs(this.group.position.x) > ARENA_LIMIT) {
      if (["hit", "launched"].includes(this.state) && Math.abs(this.vx) > 6.5) {
        this.vx = -this.vx * 0.55;
        this.vy = Math.max(this.vy, 5.2);
        match.shake = 0.08;
        vfx.spawnHitImpact(this.group.position.x, this.group.position.y + 1.2, 0.2, { isHeavy: true });
        spawnFloating3D(this.group.position.x, 2.1, "WALL BOUNCE", "#90e0ef");
      }
      this.group.position.x = THREE.MathUtils.clamp(this.group.position.x, -ARENA_LIMIT, ARENA_LIMIT);
    }

    // Separación de cuerpos
    const phaseThrough = this.activeSpecial === "escape" || opponent.activeSpecial === "escape";
    const dx = this.group.position.x - opponent.group.position.x;
    if (!phaseThrough && Math.abs(dx) < 0.88 && Math.abs(this.group.position.y - opponent.group.position.y) < 1.25) {
      const push = (0.88 - Math.abs(dx)) / 2;
      const s = dx >= 0 ? 1 : -1;
      this.group.position.x += s * push;
      opponent.group.position.x -= s * push;
    }

    const targetRotY = this.facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, targetRotY, Math.min(1, dt * 16));

    if (this.dummyParts) this.animateFallback();
  }

  animateFallback() {
    const p = this.dummyParts, t = this.animTime;
    p.armR.rotation.set(0, 0, 0); p.armL.rotation.set(0, 0, 0);
    p.legR.rotation.set(0, 0, 0); p.legL.rotation.set(0, 0, 0);
    this.group.rotation.z = 0;

    if (this.state === "idle") {
      p.armR.rotation.x = -0.9 + Math.sin(t * 4) * 0.1;
      p.armL.rotation.x = -1.1 - Math.sin(t * 4) * 0.1;
    } else if (this.state === "walk") {
      const sw = Math.sin(t * 10) * 0.65;
      p.legR.rotation.x = sw; p.legL.rotation.x = -sw;
      p.armR.rotation.x = -0.8 - sw * 0.5; p.armL.rotation.x = -0.8 + sw * 0.5;
    } else if (this.state === "punch") {
      p.armR.rotation.x = this.punchStep === 2 ? -0.6 : -1.65;
      p.armL.rotation.x = this.punchStep === 2 ? -1.65 : -0.6;
    } else if (this.state === "kick" || this.state === "launcher") {
      p.legR.rotation.x = this.state === "launcher" ? -1.85 : -1.45;
      p.armR.rotation.x = -0.6;
    } else if (this.state === "block") {
      p.armR.rotation.x = -1.3; p.armR.rotation.z = 0.5;
      p.armL.rotation.x = -1.3; p.armL.rotation.z = -0.5;
    } else if (this.state === "stunned") {
      this.group.rotation.z = Math.sin(t * 8) * 0.16;
    } else if (this.state === "hit" || this.state === "launched") {
      this.group.rotation.z = -this.facing * (this.state === "launched" ? 0.5 : 0.25);
    } else if (this.state === "ko") {
      this.group.rotation.z = -this.facing * (Math.PI / 2);
    }
  }
}

// =========================================================
// 7. MENÚ DE SELECCIÓN ESTILO TEKKEN (VISTA PREVIA EN GRANDE)
// =========================================================
let selectedP1 = null, selectedP2 = null, difficulty = "normal";
let match = null, timers = [];

const schedule = (fn, ms) => {
  const id = setTimeout(() => { timers = timers.filter((t) => t !== id); fn(); }, ms);
  timers.push(id);
};
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

document.querySelectorAll(".diff-btn").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".diff-btn").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    difficulty = b.dataset.diff;
  });
});

function fillShowcase(slot, char, locked) {
  const panel = document.getElementById(`vs-${slot}-panel`);
  const img = document.getElementById(`vs-${slot}-img`);
  const fb = document.getElementById(`vs-${slot}-fallback`);
  panel.classList.toggle("locked", Boolean(locked));

  if (!char) {
    img.classList.add("hidden"); fb.classList.remove("hidden");
    fb.textContent = slot === "p1" ? "J1" : "CPU";
    fb.style.background = "rgba(255,255,255,0.08)";
    document.getElementById(`vs-${slot}-name`).textContent = slot === "p1" ? "ELIGE LUCHADOR" : "ELIGE RIVAL";
    document.getElementById(`vs-${slot}-nick`).textContent = slot === "p1" ? "Pasa o toca una tarjeta" : "Esperando elección";
    document.getElementById(`vs-${slot}-spec`).textContent = "";
    document.getElementById(`vs-${slot}-hp`).style.width = "0%";
    document.getElementById(`vs-${slot}-spd`).style.width = "0%";
    document.getElementById(`vs-${slot}-pwr`).style.width = "0%";
    return;
  }

  const hex = `#${char.color.toString(16).padStart(6, "0")}`;
  fb.textContent = char.name[0];
  fb.style.background = hex;

  img.onload = () => { img.classList.remove("hidden"); fb.classList.add("hidden"); };
  img.onerror = () => { img.classList.add("hidden"); fb.classList.remove("hidden"); };
  img.src = char.portrait;

  document.getElementById(`vs-${slot}-name`).textContent = char.name;
  document.getElementById(`vs-${slot}-nick`).textContent = `"${char.nick}"`;
  document.getElementById(`vs-${slot}-spec`).textContent = `★ ${char.specialName}`;
  document.getElementById(`vs-${slot}-hp`).style.width = `${Math.round(((char.maxHp - 150) / 70) * 100)}%`;
  document.getElementById(`vs-${slot}-spd`).style.width = `${Math.round(((char.speed - 3.8) / 2.1) * 100)}%`;
  document.getElementById(`vs-${slot}-pwr`).style.width = `${Math.round(((char.power - 0.85) / 0.35) * 100)}%`;
}

// Permite tocar el panel grande de J1 o CPU para cambiarlo rápidamente
document.getElementById("vs-p1-panel").addEventListener("click", () => {
  if (selectedP1) { selectedP1 = null; updateSelectUI(); }
});
document.getElementById("vs-p2-panel").addEventListener("click", () => {
  if (selectedP2) { selectedP2 = null; updateSelectUI(); }
});

const rosterGrid = document.getElementById("roster-grid");
const btnStart = document.getElementById("btn-start");

function updateSelectUI() {
  fillShowcase("p1", selectedP1, Boolean(selectedP1));
  fillShowcase("p2", selectedP2, Boolean(selectedP2));
  document.getElementById("p1-label").textContent = selectedP1 ? `J1: ${selectedP1.name} (${selectedP1.nick})` : "J1: ---";
  document.getElementById("p2-label").textContent = selectedP2 ? `CPU: ${selectedP2.name} (${selectedP2.nick})` : "CPU: ---";
  document.getElementById("select-subtitle").textContent = !selectedP1
    ? "ELIGE A TU LUCHADOR (J1)"
    : !selectedP2 ? "AHORA ELIGE AL RIVAL (CPU)" : "¡TODO LISTO! PULSA «¡A LUCHAR 3D!»";
  btnStart.disabled = !(selectedP1 && selectedP2);
  renderRoster();
}

function renderRoster() {
  rosterGrid.innerHTML = "";
  CHARACTERS.forEach((c) => {
    const card = document.createElement("div");
    card.className = "char-card";
    if (selectedP1?.id === c.id) card.classList.add("selected-p1");
    if (selectedP2?.id === c.id) card.classList.add("selected-p2");

    const hex = `#${c.color.toString(16).padStart(6, "0")}`;
    const thumb = document.createElement("img");
    thumb.className = "char-thumb";
    thumb.src = c.portrait;
    thumb.alt = c.name;

    const emb = document.createElement("div");
    emb.className = "char-emblem hidden";
    emb.style.background = hex;
    emb.textContent = c.name[0];

    thumb.onerror = () => { thumb.classList.add("hidden"); emb.classList.remove("hidden"); };

    const nameEl = document.createElement("div");
    nameEl.className = "char-name";
    nameEl.textContent = c.name;

    const nickEl = document.createElement("div");
    nickEl.className = "char-nick";
    nickEl.textContent = `"${c.nick}"`;

    card.append(thumb, emb, nameEl, nickEl);

    card.addEventListener("mouseenter", () => {
      if (!selectedP1) fillShowcase("p1", c, false);
      else if (!selectedP2) fillShowcase("p2", c, false);
    });
    card.addEventListener("mouseleave", () => {
      fillShowcase("p1", selectedP1, Boolean(selectedP1));
      fillShowcase("p2", selectedP2, Boolean(selectedP2));
    });
    card.addEventListener("click", () => {
      if (!selectedP1) selectedP1 = c;
      else if (!selectedP2) selectedP2 = c;
      else { selectedP1 = c; selectedP2 = null; }
      updateSelectUI();
    });
    rosterGrid.appendChild(card);
  });
}
updateSelectUI();

document.getElementById("btn-random").addEventListener("click", () => {
  const i1 = Math.floor(Math.random() * CHARACTERS.length);
  let i2 = Math.floor(Math.random() * CHARACTERS.length);
  while (i2 === i1) i2 = Math.floor(Math.random() * CHARACTERS.length);
  selectedP1 = CHARACTERS[i1]; selectedP2 = CHARACTERS[i2];
  updateSelectUI();
});

// =========================================================
// 8. PARTIDA, PRESENTACIÓN UFC, SUPER FLASH Y RONDAS
// =========================================================
function updateComboHUD(attacker, hits, dmg) {
  if (hits < 2) return;
  const el = document.getElementById(attacker === match.p1 ? "combo-p1" : "combo-p2");
  el.querySelector(".combo-hits").textContent = `${hits} HITS!`;
  el.querySelector(".combo-dmg").textContent = `${dmg} DMG`;
  el.classList.remove("hidden");
}

function hideComboHUD(attacker) {
  const el = document.getElementById(attacker === match.p1 ? "combo-p1" : "combo-p2");
  el.classList.add("hidden");
}

function showAnnouncement(text, ms = 1200) {
  const el = document.getElementById("announcement");
  el.textContent = text;
  el.classList.add("show");
  schedule(() => el.classList.remove("show"), ms);
}

function triggerSuperFlash(fighter) {
  match.superFreeze = 0.85;
  match.slowMoTimer = 1.45;
  match.pendingSpecial = fighter;
  match.orbitAngle = 0;

  AudioManager.playSFX("super_flash");
  AudioManager.speakVoice(`super_${fighter.data.id}`, fighter.data.specialName);

  const banner = document.getElementById("super-banner");
  const portrait = document.getElementById("super-portrait");
  banner.classList.toggle("right-side", fighter === match.p2);
  portrait.onload = () => portrait.classList.remove("hidden");
  portrait.onerror = () => portrait.classList.add("hidden");
  portrait.src = fighter.data.portrait;
  document.getElementById("super-char").textContent = `${fighter.data.name.toUpperCase()} · "${fighter.data.nick.toUpperCase()}"`;
  document.getElementById("super-move").textContent = fighter.data.specialName;
  banner.classList.remove("hidden");
  document.getElementById("vignette").classList.add("active");
}

function skipPresentation() {
  if (!match || match.phase !== "presentation") return;
  match.presAborted = true;
  AudioManager.stopVoice();
  finishPresentationAndStartRound();
}

document.getElementById("fight-screen").addEventListener("pointerdown", () => {
  if (match && match.phase === "presentation") skipPresentation();
});

async function runUFCPresentation() {
  const current = match; // Si empieza otra partida, esta presentación se abandona
  match.phase = "presentation";
  match.presAborted = false;
  const banner = document.getElementById("pres-banner");
  const skipHint = document.getElementById("pres-skip");
  skipHint.classList.remove("hidden");

  // 1) Presentación J1 (Esquina Azul)
  match.presFocus = match.p1;
  presSpot.intensity = 18;
  banner.classList.remove("hidden", "p2-theme");
  document.getElementById("pres-tag").textContent = "EN LA ESQUINA AZUL";
  document.getElementById("pres-name").textContent = match.p1.data.name.toUpperCase();
  document.getElementById("pres-nick").textContent = `"${match.p1.data.nick.toUpperCase()}"`;
  AudioManager.playSubDrop();
  AudioManager.playCrowdIfReal();

  await AudioManager.speakVoice("intro_p1", "¡En la esquina azul!");
  if (match !== current || current.presAborted) return;
  await AudioManager.speakVoice(`fighter_${match.p1.data.id}`, `${match.p1.data.name}, ${match.p1.data.nick}`);
  if (match !== current || current.presAborted) return;

  // 2) Presentación J2 (sin repetir "esquina")
  match.presFocus = match.p2;
  banner.classList.add("p2-theme");
  document.getElementById("pres-tag").textContent = "Y FRENTE A ÉL";
  document.getElementById("pres-name").textContent = match.p2.data.name.toUpperCase();
  document.getElementById("pres-nick").textContent = `"${match.p2.data.nick.toUpperCase()}"`;
  AudioManager.playSubDrop();

  await AudioManager.speakVoice("intro_p2", "¡Y frente a él!");
  if (match !== current || current.presAborted) return;
  await AudioManager.speakVoice(`fighter_${match.p2.data.id}`, `${match.p2.data.name}, ${match.p2.data.nick}`);
  if (match !== current || current.presAborted) return;

  finishPresentationAndStartRound();
}

function finishPresentationAndStartRound() {
  if (!match) return;
  match.presFocus = null;
  presSpot.intensity = 0;
  document.getElementById("pres-banner").classList.add("hidden");
  document.getElementById("pres-skip").classList.add("hidden");
  startRound();
}

let loadToken = 0; // Invalida cargas en curso al salir o empezar otra partida

async function startMatch(c1, c2) {
  const token = ++loadToken;
  clearTimers();
  clearSceneFX();
  AudioManager.stopVoice();
  if (match) { match.p1.dispose(); match.p2.dispose(); match = null; }

  document.getElementById("select-screen").classList.remove("active");
  document.getElementById("fight-screen").classList.add("active");
  document.getElementById("gameover-overlay").classList.add("hidden");
  const loading = document.getElementById("loading-overlay");
  const progress = [0, 0];
  const showProgress = (i) => (v) => {
    progress[i] = v;
    if (token !== loadToken) return;
    const pct = Math.round(((progress[0] + progress[1]) / 2) * 100);
    loading.textContent = pct < 100 ? `Cargando luchadores... ${pct}%` : "Preparando el combate...";
  };
  showProgress(0)(0);
  loading.classList.remove("hidden");
  syncViewport();

  const p1 = new Fighter3D(c1, -2.1, 1, false);
  const p2 = new Fighter3D(c2, 2.1, -1, true);
  await Promise.all([p1.loadModel(showProgress(0)), p2.loadModel(showProgress(1))]);
  if (token !== loadToken) { p1.dispose(); p2.dispose(); return; }
  loading.classList.add("hidden");

  match = {
    p1, p2, p1History: [], round: 1, timer: 99, timerAcc: 0, phase: "presentation",
    presFocus: null, presAborted: false,
    superFreeze: 0, slowMoTimer: 0, impactSlowTimer: 0, hitstop: 0,
    pendingSpecial: null, orbitAngle: 0, shake: 0, lastR1: -1, lastR2: -1
  };
  document.getElementById("hud-p1-name").textContent = c1.name;
  document.getElementById("hud-p1-nick").textContent = `"${c1.nick}"`;
  document.getElementById("hud-p2-name").textContent = c2.name;
  document.getElementById("hud-p2-nick").textContent = `"${c2.nick}"`;

  AudioManager.setBGM("fight");
  runUFCPresentation();
}

function startRound() {
  clearSceneFX();
  match.p1.resetForRound(-2.1, 1);
  match.p2.resetForRound(2.1, -1);
  match.p1History = [];
  match.timer = 99; match.timerAcc = 0; match.phase = "intro";
  match.superFreeze = 0; match.slowMoTimer = 0; match.impactSlowTimer = 0; match.hitstop = 0;
  match.pendingSpecial = null;
  input.punch = false; input.kick = false; input.special = false;

  document.getElementById("super-banner").classList.add("hidden");
  document.getElementById("vignette").classList.remove("active");
  hideComboHUD(match.p1); hideComboHUD(match.p2);

  showAnnouncement(match.round === 3 ? "ROUND FINAL" : `ROUND ${match.round}`, 1000);
  const voiceKey = match.round === 1 ? "fight_start" : match.round === 2 ? "round_2" : "round_final";

  schedule(() => {
    if (!match) return;
    AudioManager.playRingBell(2);
    AudioManager.speakVoice(voiceKey, match.round === 3 ? "¡Asalto final, a luchar!" : "¡A luchar!");
    showAnnouncement("¡FIGHT!", 850);
    match.phase = "fight";
  }, 1050);
}

function handleRoundEnd(winner) {
  if (!match || match.phase !== "fight") return;
  match.phase = "roundEnd";
  winner.roundsWon++;
  AudioManager.playRingBell(3);
  AudioManager.playCrowdIfReal();
  AudioManager.speakVoice("ko", "¡Se acabó! ¡Nocaút brutal!");
  showAnnouncement("¡K.O.!", 1850);

  schedule(() => {
    if (!match) return;
    if (winner.roundsWon >= 2) {
      match.phase = "matchEnd";
      document.getElementById("winner-text").textContent = `¡GANADOR: ${winner.data.name.toUpperCase()}!`;
      document.getElementById("winner-sub").textContent = `"${winner.data.nick}" reina en el patio`;
      document.getElementById("gameover-overlay").classList.remove("hidden");
      AudioManager.speakVoice(`winner_${winner.data.id}`, `¡Y el ganador es ${winner.data.name}, ${winner.data.nick}!`);
    } else {
      match.round++;
      startRound();
    }
  }, 2150);
}

function exitToMenu() {
  loadToken++;
  document.getElementById("loading-overlay").classList.add("hidden");
  clearTimers(); clearSceneFX(); AudioManager.stopVoice();
  presSpot.intensity = 0;
  if (match) { match.p1.dispose(); match.p2.dispose(); match = null; }
  document.getElementById("pres-banner").classList.add("hidden");
  document.getElementById("pres-skip").classList.add("hidden");
  document.getElementById("super-banner").classList.add("hidden");
  document.getElementById("vignette").classList.remove("active");
  document.getElementById("gameover-overlay").classList.add("hidden");
  document.getElementById("fight-screen").classList.remove("active");
  document.getElementById("select-screen").classList.add("active");
  AudioManager.setBGM("menu");
}

btnStart.addEventListener("click", () => startMatch(selectedP1, selectedP2));
document.getElementById("btn-rematch").addEventListener("click", () => startMatch(selectedP1, selectedP2));
document.getElementById("btn-back").addEventListener("click", exitToMenu);
document.getElementById("btn-exit").addEventListener("click", exitToMenu);

// =========================================================
// 9. IA HUMANA EQUILIBRADA Y DETECCIÓN DE GOLPES
// =========================================================
function getCPUControls(dt) {
  const c = { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false };
  const cfg = AI_LEVELS[difficulty] || AI_LEVELS.normal;
  const cpu = match.p2, pl = match.p1;

  match.p1History.push({ x: pl.group.position.x, state: pl.state });
  if (match.p1History.length > 30) match.p1History.shift();
  const delayed = match.p1History[Math.max(0, match.p1History.length - 1 - cfg.reaction)] || { x: pl.group.position.x, state: pl.state };

  const dist = Math.abs(cpu.group.position.x - delayed.x);
  cpu.aiCooldown -= dt;
  cpu.aiModeTimer -= dt;
  if (cpu.aiModeTimer <= 0) {
    const r = Math.random();
    cpu.aiMode = r < cfg.aggr ? "approach" : r < 0.82 ? "space" : "retreat";
    cpu.aiModeTimer = 0.55 + Math.random() * 0.7;
  }

  // Mantener la guardia un momento (antes duraba un solo fotograma y se veía un temblor)
  if (cpu.aiBlockTimer > 0) { cpu.aiBlockTimer -= dt; c.block = true; return c; }

  // Una única decisión de bloqueo por ataque visto, igual a cualquier tasa de FPS
  const plAttacking = ["punch", "kick", "launcher"].includes(delayed.state);
  const newAttack = plAttacking && !cpu.aiSawAttack && dist < 1.95;
  cpu.aiSawAttack = plAttacking;
  if (newAttack) {
    if (cpu.aiBlocks < cfg.maxBlocks && Math.random() < cfg.blockChance) {
      cpu.aiBlocks++;
      cpu.aiBlockTimer = 0.35;
      c.block = true;
      return c;
    }
    cpu.aiBlocks = 0;
  }

  if (cpu.sp >= 100 && cpu.aiCooldown <= 0 && Math.random() < cfg.spChance) {
    c.special = true; cpu.aiCooldown = cfg.cdMax + 0.35; return c;
  }

  if (cpu.aiMode === "retreat" && dist < 3.0) {
    if (delayed.x < cpu.group.position.x) c.right = true; else c.left = true;
    return c;
  }

  if (dist > 1.65) {
    if (cpu.aiMode === "approach") {
      if (delayed.x < cpu.group.position.x) c.left = true; else c.right = true;
      if (Math.random() < 0.008) c.up = true;
    }
  } else if (cpu.aiCooldown <= 0) {
    const roll = Math.random();
    if (roll < 0.52) c.punch = true;
    else if (roll < 0.84) c.kick = true;
    else if (roll < 0.93 && difficulty === "hard") { c.down = true; c.kick = true; }
    else { c.block = true; cpu.aiBlockTimer = 0.25; }
    cpu.aiCooldown = cfg.cdMin + Math.random() * (cfg.cdMax - cfg.cdMin);
  }
  return c;
}

function checkMelee(attacker, defender) {
  if (attacker.attackHasHit) return;
  // Especiales cuerpo a cuerpo (el meteoro de Luis es ahora un proyectil de vfx.js)
  const isSp = attacker.state === "special" && ["ram", "escape"].includes(attacker.activeSpecial);
  if (!["punch", "kick", "launcher"].includes(attacker.state) && !isSp) return;
  if (!isSp) {
    const total = attacker.attackDuration || 0.4;
    const progress = 1 - attacker.stateTimer / total;
    if (progress < ACTIVE_WINDOW[0] || progress > ACTIVE_WINDOW[1]) return;
  }

  const dx = defender.group.position.x - attacker.group.position.x;
  const range = isSp ? 1.55 : attacker.state === "kick" ? 2.0 : 1.6;
  const inFront = isSp || Math.sign(dx) === attacker.facing;

  if (inFront && Math.abs(dx) < range && Math.abs(defender.group.position.y - attacker.group.position.y) < 1.35) {
    attacker.attackHasHit = true;
    if (!isSp) attacker.sp = Math.min(100, attacker.sp + 22);

    let dmg = 8, kb = 4.5, launchY = 0, sfx = "punch";
    if (isSp) {
      dmg = attacker.activeSpecial === "escape" ? 15 : 28;
      kb = 10.5; launchY = 5.5; sfx = "heavy";
      if (attacker.activeSpecial === "ram") vfx.spawnKatanaSlashes(defender.group.position.x, defender.group.position.y + 1.25);
    } else if (attacker.state === "launcher") {
      dmg = 12; kb = 3.2; launchY = 12.2; sfx = "heavy";
    } else if (attacker.state === "kick") {
      dmg = 15; kb = 7.5; sfx = "kick";
    } else {
      dmg = attacker.punchStep === 3 ? 16 : attacker.punchStep === 2 ? 11 : 8;
      kb = attacker.punchStep === 3 ? 10.5 : 4.2;
      launchY = attacker.punchStep === 3 ? 4.2 : 0;
      sfx = attacker.punchStep === 3 ? "heavy" : "punch";
    }

    AudioManager.playSFX(sfx);
    defender.takeDamage(dmg * attacker.data.power, kb, attacker.group.position.x, {
      unblockable: attacker.activeSpecial === "ram",
      launchY,
      isSpecial: isSp
    });
  }
}

// =========================================================
// 10. BUCLE PRINCIPAL 3D (CÁMARA DINÁMICA, SLOW-MO Y HITSTOP)
// =========================================================
const input = { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false };
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.05);
  if (!match) return;

  // Presentación UFC: cámara hace zoom y sigue el foco del luchador anunciado
  if (match.phase === "presentation") {
    match.p1.update(rawDt, match.p2, {});
    match.p2.update(rawDt, match.p1, {});
    const target = match.presFocus || match.p1;
    const tx = target.group.position.x;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, tx, rawDt * 5);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.58, rawDt * 5);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, 3.25, rawDt * 5);
    camera.lookAt(tx, 1.22, 0);

    presSpot.position.set(tx, 7.5, 2.2);
    presSpot.target.position.set(tx, 0.8, 0);
    presSpot.target.updateMatrixWorld();
    renderer.render(scene, camera);
    return;
  }

  // Super Flash cinematográfico: órbita 3D sobre el atacante
  if (match.superFreeze > 0) {
    match.superFreeze -= rawDt;
    match.orbitAngle += rawDt * 2.1;
    const f = match.pendingSpecial;
    const fx = f.group.position.x;
    camera.position.set(fx + Math.sin(match.orbitAngle) * 3.1, 1.72, Math.cos(match.orbitAngle) * 3.1);
    camera.lookAt(fx, 1.25, 0);
    if (match.superFreeze <= 0) {
      document.getElementById("super-banner").classList.add("hidden");
      f.launchSpecialEffect(f === match.p1 ? match.p2 : match.p1);
      match.pendingSpecial = null;
    }
    renderer.render(scene, camera);
    return;
  }

  // Hitstop (congelación breve al impactar)
  if (match.hitstop > 0) {
    match.hitstop -= rawDt;
    if (match.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * match.shake;
      camera.position.y += (Math.random() - 0.5) * match.shake;
    }
    renderer.render(scene, camera);
    return;
  }

  // Cámara lenta cinematográfica en especiales e impactos
  let timeScale = 1.0;
  if (match.impactSlowTimer > 0) {
    match.impactSlowTimer -= rawDt;
    timeScale = 0.22;
  } else if (match.slowMoTimer > 0) {
    match.slowMoTimer -= rawDt;
    timeScale = 0.36;
    if (match.slowMoTimer <= 0) document.getElementById("vignette").classList.remove("active");
  }
  const dt = rawDt * timeScale;

  if (match.phase === "fight") {
    match.timerAcc += dt;
    if (match.timerAcc >= 1) {
      match.timerAcc = 0;
      match.timer = Math.max(0, match.timer - 1);
      if (match.timer === 0) handleRoundEnd(match.p1.hp >= match.p2.hp ? match.p1 : match.p2);
    }
  }

  const cpuCtrl = match.phase === "fight" ? getCPUControls(dt) : {};
  match.p1.update(dt, match.p2, input);
  match.p2.update(dt, match.p1, cpuCtrl);
  input.punch = false; input.kick = false; input.special = false;

  if (match.phase === "fight") {
    checkMelee(match.p1, match.p2);
    checkMelee(match.p2, match.p1);
  }

  // Proyectiles, trampas, partículas, ondas y luces de impacto (vfx.js)
  vfx.update(dt, rawDt, match, AudioManager, spawnFloating3D);

  // Cámara dinámica estilo Tekken
  const midX = (match.p1.group.position.x + match.p2.group.position.x) / 2;
  const dist = Math.abs(match.p1.group.position.x - match.p2.group.position.x);
  const zoomBias = match.slowMoTimer > 0 ? -0.9 : 0;
  const targetZ = THREE.MathUtils.clamp(4.4 + dist * 0.72 + zoomBias, 4.1, 9.0);

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, midX, rawDt * 6);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, rawDt * 5);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.95, rawDt * 5);
  if (match.shake > 0) {
    camera.position.x += (Math.random() - 0.5) * match.shake;
    camera.position.y += (Math.random() - 0.5) * match.shake;
    match.shake *= 0.84;
    if (match.shake < 0.01) match.shake = 0;
  }
  camera.lookAt(midX, 1.12, 0);

  // Proyectar textos flotantes 3D -> 2D sobre la pantalla
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const f = floatingTexts[i];
    f.life -= rawDt;
    f.pos.y += rawDt * 0.9;
    const proj = f.pos.clone().project(camera);
    f.el.style.left = `${(proj.x * 0.5 + 0.5) * 100}%`;
    f.el.style.top = `${(-proj.y * 0.5 + 0.5) * 100}%`;
    f.el.style.opacity = String(Math.max(0, f.life / f.maxLife));
    if (f.life <= 0) { f.el.remove(); floatingTexts.splice(i, 1); }
  }

  // HUD
  const p1Pct = `${(match.p1.hp / match.p1.maxHp) * 100}%`;
  const p2Pct = `${(match.p2.hp / match.p2.maxHp) * 100}%`;
  document.getElementById("hud-p1-hp").style.width = p1Pct;
  document.getElementById("hud-p1-hp-delay").style.width = p1Pct;
  document.getElementById("hud-p2-hp").style.width = p2Pct;
  document.getElementById("hud-p2-hp-delay").style.width = p2Pct;
  document.getElementById("hud-p1-sp").style.width = `${match.p1.sp}%`;
  document.getElementById("hud-p2-sp").style.width = `${match.p2.sp}%`;
  document.getElementById("hud-timer").textContent = String(match.timer).padStart(2, "0");

  const spBtn = document.getElementById("btn-super");
  const spVal = Math.floor(match.p1.sp);
  spBtn.classList.toggle("ready", spVal >= 100);
  spBtn.textContent = spVal >= 100 ? "★ ¡SUPER LISTO! ★" : `SUPER (${spVal}%)`;

  if (match.lastR1 !== match.p1.roundsWon) {
    match.lastR1 = match.p1.roundsWon;
    document.getElementById("hud-p1-rounds").innerHTML = [0, 1].map((i) => `<span class="round-dot ${i < match.p1.roundsWon ? "won" : ""}"></span>`).join("");
  }
  if (match.lastR2 !== match.p2.roundsWon) {
    match.lastR2 = match.p2.roundsWon;
    document.getElementById("hud-p2-rounds").innerHTML = [0, 1].map((i) => `<span class="round-dot ${i < match.p2.roundsWon ? "won" : ""}"></span>`).join("");
  }

  renderer.render(scene, camera);
}
animate();

// =========================================================
// 11. CONTROLES TÁCTILES Y TECLADO
// =========================================================
document.querySelectorAll(".ctrl-btn").forEach((btn) => {
  const act = btn.dataset.act;
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault(); e.stopPropagation();
    btn.classList.add("pressed");
    input[act] = true;
  });
  const off = (e) => {
    e.preventDefault();
    btn.classList.remove("pressed");
    if (["left", "right", "up", "down", "block"].includes(act)) input[act] = false;
  };
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointercancel", off);
  btn.addEventListener("pointerleave", off);
});

const keyMap = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  KeyJ: "punch", KeyK: "kick", KeyL: "block", Space: "special", KeyU: "special"
};
window.addEventListener("keydown", (e) => {
  if (match && match.phase === "presentation" && (e.code === "Space" || e.code === "Enter")) {
    e.preventDefault(); skipPresentation(); return;
  }
  if (!e.repeat && keyMap[e.code]) {
    if (e.code === "Space") e.preventDefault();
    input[keyMap[e.code]] = true;
  }
});
window.addEventListener("keyup", (e) => {
  const a = keyMap[e.code];
  if (a && ["left", "right", "up", "down", "block"].includes(a)) input[a] = false;
});
// Al perder el foco no llega el "soltar": evita que el luchador siga andando solo
function releaseInputs() {
  Object.keys(input).forEach((k) => { input[k] = false; });
  document.querySelectorAll(".ctrl-btn.pressed").forEach((b) => b.classList.remove("pressed"));
}
window.addEventListener("blur", releaseInputs);
document.addEventListener("visibilitychange", releaseInputs);
