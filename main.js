import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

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
// Duraciones jugables (s): el clip completo de Mixamo se acelera para caber en ellas
const MOVE_TIMES = { punch1: 0.34, punch2: 0.34, punch3: 0.48, kick: 0.54, launcher: 0.58, hit: 0.36 };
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
    const buf = await loadVoiceBuffer(key);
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
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
keyLight.shadow.mapSize.set(2048, 2048);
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
let sharedClipsLoaded = false;

async function loadSharedAnimationsOnce() {
  if (sharedClipsLoaded) return;
  sharedClipsLoaded = true;
  await Promise.all(
    ["walk", "punch", "kick", "block", "hit", "ko"].map(async (name) => {
      try {
        const fbx = await fbxLoader.loadAsync(`assets/animations/${name}.fbx`);
        if (fbx.animations[0]) sharedClips[name] = fbx.animations[0];
      } catch (_) {}
    })
  );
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
// 5. EFECTOS 3D, PROYECTILES, TRAMPAS Y TEXTO FLOTANTE 3D->2D
// =========================================================
const sparkGeo = new THREE.OctahedronGeometry(0.09, 0);
const floatingLayer = document.getElementById("floating-layer");
let sparks = [], projectiles = [], hazards = [], shockwaves = [], floatingTexts = [], fxParts = [];

// Luz dinámica compartida para fuego/auras (fija en la escena: evita recompilar shaders)
const fxLight = new THREE.PointLight(0xff7b29, 0, 11, 1.6);
fxLight.position.set(0, 1.2, 1);
scene.add(fxLight);

// ---------------------------------------------------------
// 5a. GENERADOR DE TEXTURAS ILUSTRADAS (CanvasTexture 512x512, fondo transparente)
// ---------------------------------------------------------
const portraitImgs = CHARACTERS.map((c) => { const im = new Image(); im.src = c.portrait; return im; });
const fxTexCache = {};
const FX_CANVAS_SIZE = { rope: [512, 64] };
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

function radialBlob(g, x, y, r, stops) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function metalGrad(g, y0, y1) {
  const m = g.createLinearGradient(0, y0, 0, y1);
  m.addColorStop(0, "#f4f8fb"); m.addColorStop(0.35, "#b7c3cf"); m.addColorStop(0.6, "#6c7a88"); m.addColorStop(1, "#2c343d");
  return m;
}
// Ajusta el tamaño de letra para que el texto quepa (CSS font: "peso tamaño familia")
function fitText(g, text, maxW, basePx, family, weight = "900") {
  let px = basePx;
  g.font = `${weight} ${px}px ${family}`;
  while (g.measureText(text).width > maxW && px > 20) { px -= 4; g.font = `${weight} ${px}px ${family}`; }
  return px;
}

// Retrato real convertido a boceto a lápiz (escala de grises + bordes Sobel)
function sketchFromPortrait(img, size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - s) / 2, sy = Math.max(0, (img.naturalHeight - s) * 0.25);
  g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
  let data;
  try { data = g.getImageData(0, 0, size, size); } catch (_) { return c; }
  const d = data.data, lum = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      let e = 0;
      if (x > 0 && y > 0 && x < size - 1 && y < size - 1) {
        const gx = -lum[i - size - 1] - 2 * lum[i - 1] - lum[i + size - 1] + lum[i - size + 1] + 2 * lum[i + 1] + lum[i + size + 1];
        const gy = -lum[i - size - 1] - 2 * lum[i - size] - lum[i - size + 1] + lum[i + size - 1] + 2 * lum[i + size] + lum[i + size + 1];
        e = Math.sqrt(gx * gx + gy * gy);
      }
      const tone = Math.min(255, Math.max(0, (lum[i] - 128) * 1.35 + 150));
      const v = Math.min(tone, 255 - Math.min(255, e * 1.1));
      // Borde suave circular tipo viñeta de boceto
      const dx = (x - size / 2) / (size / 2), dy = (y - size / 2) / (size / 2);
      const vig = Math.max(0, Math.min(1, (1.05 - Math.sqrt(dx * dx + dy * dy)) * 3.2));
      d[i * 4] = 46; d[i * 4 + 1] = 48; d[i * 4 + 2] = 62;
      d[i * 4 + 3] = (255 - v) * 0.92 * vig;
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

function drawPaintSplat(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  for (let i = 0; i < 9; i++) {
    const a = rnd(0, TAU), dd = rnd(r * 0.8, r * 1.9);
    g.beginPath(); g.arc(x + Math.cos(a) * dd, y + Math.sin(a) * dd, rnd(r * 0.12, r * 0.38), 0, TAU); g.fill();
  }
  // Goterón
  g.fillRect(x - r * 0.18, y, r * 0.36, r * rnd(1.2, 2.2));
  g.beginPath(); g.arc(x, y + r * 2.1, r * 0.26, 0, TAU); g.fill();
}

const FX_DRAW = {
  glow(g) {
    radialBlob(g, 256, 256, 256, [[0, "rgba(255,255,255,1)"], [0.22, "rgba(255,255,255,0.65)"], [0.55, "rgba(255,255,255,0.18)"], [1, "rgba(255,255,255,0)"]]);
  },
  fireCore(g) {
    g.globalCompositeOperation = "lighter";
    radialBlob(g, 256, 256, 250, [[0, "#ffffff"], [0.16, "#fffbe0"], [0.36, "rgba(255,214,90,0.95)"], [0.62, "rgba(255,120,30,0.5)"], [1, "rgba(255,60,0,0)"]]);
    for (let i = 0; i < 46; i++) {
      const a = rnd(0, TAU), d = rnd(30, 160);
      radialBlob(g, 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, rnd(24, 60), [[0, "rgba(255,230,140,0.5)"], [1, "rgba(255,120,20,0)"]]);
    }
  },
  fireCorona(g) {
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU + rnd(-0.08, 0.08), len = rnd(170, 250), w = rnd(0.12, 0.22);
      const gr = g.createRadialGradient(256, 256, 40, 256, 256, len);
      gr.addColorStop(0, "rgba(255,220,110,0.95)"); gr.addColorStop(0.5, "rgba(255,120,25,0.75)"); gr.addColorStop(1, "rgba(190,25,0,0)");
      g.fillStyle = gr;
      const bx1 = 256 + Math.cos(a - w) * 70, by1 = 256 + Math.sin(a - w) * 70;
      const bx2 = 256 + Math.cos(a + w) * 70, by2 = 256 + Math.sin(a + w) * 70;
      const tx = 256 + Math.cos(a + rnd(-0.1, 0.1)) * len, ty = 256 + Math.sin(a + rnd(-0.1, 0.1)) * len;
      const cx = 256 + Math.cos(a + 0.25) * len * 0.6, cy = 256 + Math.sin(a + 0.25) * len * 0.6;
      g.beginPath(); g.moveTo(bx1, by1); g.quadraticCurveTo(cx, cy, tx, ty); g.lineTo(bx2, by2); g.closePath(); g.fill();
    }
    radialBlob(g, 256, 256, 150, [[0, "rgba(255,200,80,0.6)"], [1, "rgba(255,90,0,0)"]]);
  },
  fireRing(g) {
    g.globalCompositeOperation = "lighter";
    for (let a = 0; a < TAU; a += 0.07) {
      const r = 195 + rnd(-14, 14);
      radialBlob(g, 256 + Math.cos(a) * r, 256 + Math.sin(a) * r, rnd(28, 52), [[0, "rgba(255,235,150,0.85)"], [0.45, "rgba(255,120,20,0.55)"], [1, "rgba(200,30,0,0)"]]);
    }
  },
  smoke(g) {
    for (let i = 0; i < 10; i++) {
      radialBlob(g, 256 + rnd(-90, 90), 256 + rnd(-90, 90), rnd(90, 150), [[0, "rgba(70,62,64,0.34)"], [1, "rgba(70,62,64,0)"]]);
    }
  },
  star(g) {
    g.globalCompositeOperation = "lighter";
    radialBlob(g, 256, 256, 120, [[0, "rgba(255,255,255,0.95)"], [1, "rgba(255,255,255,0)"]]);
    g.fillStyle = "#ffffff";
    const spike = (len, w, rot) => {
      g.save(); g.translate(256, 256); g.rotate(rot);
      g.beginPath(); g.moveTo(0, -len); g.lineTo(w, 0); g.lineTo(0, len); g.lineTo(-w, 0); g.closePath(); g.fill();
      g.restore();
    };
    spike(240, 16, 0); spike(240, 16, Math.PI / 2); spike(120, 9, Math.PI / 4); spike(120, 9, -Math.PI / 4);
  },
  harpoon(g) {
    g.save(); g.translate(0, 256);
    // Lazo de cuerda en la cola
    g.strokeStyle = "#d9b26f"; g.lineWidth = 7;
    g.beginPath(); g.ellipse(36, 0, 22, 15, 0, 0, TAU); g.stroke();
    // Astil metálico
    g.fillStyle = metalGrad(g, -9, 9); g.fillRect(56, -9, 306, 18);
    g.strokeStyle = "#1f262d"; g.lineWidth = 2; g.strokeRect(56, -9, 306, 18);
    // Empuñadura con vendas de cuero
    g.strokeStyle = "#7a4a24"; g.lineWidth = 6;
    for (let x = 76; x < 176; x += 12) { g.beginPath(); g.moveTo(x, -11); g.lineTo(x + 8, 11); g.stroke(); }
    // Collarín
    g.fillStyle = metalGrad(g, -17, 17); g.fillRect(356, -17, 24, 34);
    g.strokeStyle = "#1f262d"; g.strokeRect(356, -17, 24, 34);
    // Punta dentada con doble lengüeta
    g.fillStyle = metalGrad(g, -56, 56);
    g.beginPath();
    g.moveTo(378, -13); g.lineTo(432, -13); g.lineTo(404, -56); g.lineTo(462, -14);
    g.lineTo(508, 0);
    g.lineTo(462, 14); g.lineTo(404, 56); g.lineTo(432, 13); g.lineTo(378, 13); g.closePath();
    g.fill(); g.strokeStyle = "#202830"; g.lineWidth = 3; g.stroke();
    // Dientes de sierra del filo
    g.fillStyle = "#dfe7ee";
    for (let x = 440; x < 495; x += 11) {
      g.beginPath(); g.moveTo(x, -9); g.lineTo(x + 6, -16 + (x - 440) * 0.12); g.lineTo(x + 11, -7); g.fill();
    }
    // Brillo especular
    g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(386, -4); g.lineTo(500, -1); g.stroke();
    g.beginPath(); g.moveTo(70, -4); g.lineTo(350, -4); g.stroke();
    g.restore();
  },
  rope(g) {
    const gr = g.createLinearGradient(0, 16, 0, 48);
    gr.addColorStop(0, "#fbe3a6"); gr.addColorStop(0.5, "#d4a24c"); gr.addColorStop(1, "#7a5520");
    g.fillStyle = gr; g.fillRect(0, 18, 512, 28);
    g.strokeStyle = "rgba(90,58,18,0.7)"; g.lineWidth = 5;
    for (let x = -32; x < 540; x += 16) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x + 18, 46); g.stroke(); }
    g.strokeStyle = "rgba(255,250,220,0.6)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 23); g.lineTo(512, 23); g.stroke();
  },
  drop(g) {
    g.beginPath();
    g.moveTo(256, 60);
    g.bezierCurveTo(300, 170, 380, 250, 380, 330);
    g.arc(256, 330, 124, 0, Math.PI, false);
    g.bezierCurveTo(132, 250, 212, 170, 256, 60);
    const gr = g.createRadialGradient(220, 300, 10, 256, 320, 200);
    gr.addColorStop(0, "rgba(235,252,255,0.97)"); gr.addColorStop(0.5, "rgba(95,195,245,0.88)"); gr.addColorStop(1, "rgba(20,95,190,0.85)");
    g.fillStyle = gr; g.fill();
    g.strokeStyle = "rgba(10,60,130,0.6)"; g.lineWidth = 6; g.stroke();
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath(); g.ellipse(205, 300, 26, 48, 0.35, 0, TAU); g.fill();
  },
  ring(g) {
    radialBlob(g, 256, 290, 250, [[0, "rgba(255,220,120,0.35)"], [1, "rgba(255,200,80,0)"]]);
    const gg = g.createLinearGradient(80, 140, 430, 460);
    gg.addColorStop(0, "#fff6c8"); gg.addColorStop(0.25, "#ffd166"); gg.addColorStop(0.5, "#b8860b");
    gg.addColorStop(0.72, "#ffe08a"); gg.addColorStop(1, "#7a4f00");
    g.lineWidth = 46; g.strokeStyle = gg;
    g.beginPath(); g.ellipse(256, 310, 168, 140, 0, 0, TAU); g.stroke();
    g.lineWidth = 4; g.strokeStyle = "rgba(90,55,0,0.75)";
    g.beginPath(); g.ellipse(256, 310, 145, 117, 0, 0, TAU); g.stroke();
    g.beginPath(); g.ellipse(256, 310, 191, 163, 0, 0, TAU); g.stroke();
    g.lineWidth = 7; g.strokeStyle = "rgba(255,255,255,0.85)";
    g.beginPath(); g.ellipse(256, 310, 170, 142, 0, 3.5, 4.5); g.stroke();
    // Engaste
    g.fillStyle = "#e0b040";
    g.beginPath(); g.moveTo(206, 178); g.lineTo(306, 178); g.lineTo(286, 150); g.lineTo(226, 150); g.closePath(); g.fill();
    g.strokeStyle = "#7a4f00"; g.lineWidth = 3; g.stroke();
    // Diamante facetado
    g.save(); g.translate(256, 112);
    const facets = [
      [[-42, -52], [42, -52], [26, -12], [-26, -12], "#f4fcff"],
      [[-74, -12], [-42, -52], [-26, -12], "#9fdcf5"],
      [[74, -12], [42, -52], [26, -12], "#d7f3ff"],
      [[-26, -12], [26, -12], [0, -52], "#c3ecff"],
      [[-74, -12], [-37, -12], [0, 72], "#5fb7e5"],
      [[-37, -12], [0, -12], [0, 72], "#e8f9ff"],
      [[0, -12], [37, -12], [0, 72], "#8fd3f4"],
      [[37, -12], [74, -12], [0, 72], "#ffffff"]
    ];
    facets.forEach((f) => {
      const col = f[f.length - 1];
      g.beginPath();
      f.slice(0, -1).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath(); g.fillStyle = col; g.fill();
      g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 2; g.stroke();
    });
    g.restore();
    g.globalCompositeOperation = "lighter";
    [[196, 70, 40], [334, 92, 28], [300, 40, 20]].forEach(([x, y, r]) => {
      radialBlob(g, x, y, r, [[0, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]]);
      g.fillStyle = "#fff";
      g.fillRect(x - r, y - 2, r * 2, 4); g.fillRect(x - 2, y - r, 4, r * 2);
    });
  },
  heart(g) {
    radialBlob(g, 256, 270, 250, [[0, "rgba(255,210,90,0.4)"], [1, "rgba(255,200,80,0)"]]);
    g.beginPath();
    g.moveTo(256, 430);
    g.bezierCurveTo(50, 300, 86, 96, 256, 186);
    g.bezierCurveTo(426, 96, 462, 300, 256, 430);
    const gr = g.createLinearGradient(120, 120, 400, 420);
    gr.addColorStop(0, "#fff3b0"); gr.addColorStop(0.45, "#ffc300"); gr.addColorStop(1, "#b07800");
    g.fillStyle = gr; g.fill();
    g.strokeStyle = "#7a5200"; g.lineWidth = 12; g.stroke();
    g.fillStyle = "rgba(255,255,255,0.7)";
    g.beginPath(); g.ellipse(180, 220, 36, 22, -0.7, 0, TAU); g.fill();
  },
  ringEmoji(g) {
    radialBlob(g, 256, 256, 240, [[0, "rgba(255,230,150,0.45)"], [1, "rgba(255,200,80,0)"]]);
    g.font = "330px 'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("💍", 256, 276);
  },
  crescent(g) {
    const lg = g.createLinearGradient(30, 0, 490, 0);
    lg.addColorStop(0, "rgba(255,30,60,0)"); lg.addColorStop(0.5, "rgba(255,30,60,0.95)");
    lg.addColorStop(0.82, "#ff8fa3"); lg.addColorStop(1, "#ffffff");
    g.fillStyle = lg;
    g.beginPath(); g.arc(256, 256, 232, 0, TAU); g.fill();
    g.globalCompositeOperation = "destination-out";
    g.beginPath(); g.arc(200, 256, 218, 0, TAU); g.fill();
    g.globalCompositeOperation = "lighter";
    g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 7;
    g.beginPath(); g.arc(256, 256, 229, -1.05, 1.05); g.stroke();
  },
  aura(g) {
    g.globalCompositeOperation = "lighter";
    g.save(); g.translate(256, 300); g.scale(0.72, 1);
    radialBlob(g, 0, 0, 230, [[0, "rgba(255,255,255,0.75)"], [0.5, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]]);
    g.restore();
    for (let i = 0; i < 22; i++) {
      const x = 256 + rnd(-140, 140), base = 360 + rnd(-30, 40), top = base - rnd(200, 330);
      const gr = g.createLinearGradient(0, base, 0, top);
      gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x - 18, base); g.quadraticCurveTo(x + rnd(-40, 40), (base + top) / 2, x + rnd(-20, 20), top); g.lineTo(x + 18, base); g.closePath(); g.fill();
    }
  },
  speedline(g) {
    g.globalCompositeOperation = "lighter";
    [[256, 14, 1], [226, 6, 0.55], [288, 5, 0.5]].forEach(([y, h, a]) => {
      const gr = g.createLinearGradient(0, 0, 512, 0);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.7, `rgba(255,255,255,${a})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, y - h / 2, 512, h);
    });
  },
  medcross(g) {
    radialBlob(g, 256, 256, 250, [[0, "rgba(80,255,150,0.55)"], [1, "rgba(40,220,120,0)"]]);
    const cross = (hw, hl) => {
      g.beginPath();
      roundRectPath(g, 256 - hw, 256 - hl, hw * 2, hl * 2, 16); g.fill();
      roundRectPath(g, 256 - hl, 256 - hw, hl * 2, hw * 2, 16); g.fill();
    };
    g.fillStyle = "#ffffff"; cross(62, 172);
    const gr = g.createLinearGradient(0, 90, 0, 420);
    gr.addColorStop(0, "#7dffb0"); gr.addColorStop(0.5, "#21c96b"); gr.addColorStop(1, "#0b7a3e");
    g.fillStyle = gr; cross(46, 156);
    g.fillStyle = "rgba(255,255,255,0.45)";
    g.fillRect(222, 110, 20, 120);
  },
  baguette(g) {
    g.save(); g.translate(256, 256); g.scale(1, 0.5);
    radialBlob(g, 0, 0, 260, [[0, "rgba(255,210,130,0.45)"], [1, "rgba(255,190,100,0)"]]);
    g.restore();
    g.beginPath();
    g.moveTo(78, 194);
    g.bezierCurveTo(200, 180, 312, 180, 434, 194);
    g.quadraticCurveTo(502, 200, 502, 256);
    g.quadraticCurveTo(502, 312, 434, 318);
    g.bezierCurveTo(312, 332, 200, 332, 78, 318);
    g.quadraticCurveTo(10, 312, 10, 256);
    g.quadraticCurveTo(10, 200, 78, 194);
    const gr = g.createLinearGradient(0, 185, 0, 330);
    gr.addColorStop(0, "#f8c983"); gr.addColorStop(0.35, "#dc9433"); gr.addColorStop(0.72, "#a65e14"); gr.addColorStop(1, "#6e3a08");
    g.fillStyle = gr; g.fill();
    g.strokeStyle = "#5a2e05"; g.lineWidth = 5; g.stroke();
    // Cortes diagonales crujientes
    for (let i = 0; i < 6; i++) {
      const x = 92 + i * 66;
      g.save(); g.translate(x, 246); g.rotate(-0.5);
      g.beginPath(); g.ellipse(0, 0, 36, 11, 0, 0, TAU);
      const cg = g.createLinearGradient(0, -11, 0, 11);
      cg.addColorStop(0, "#fff0c9"); cg.addColorStop(1, "#e2ad5c");
      g.fillStyle = cg; g.fill();
      g.strokeStyle = "rgba(110,60,15,0.75)"; g.lineWidth = 3; g.stroke();
      g.restore();
    }
    // Brillo de pan recién hecho
    g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 8; g.lineCap = "round";
    g.beginPath(); g.moveTo(90, 208); g.bezierCurveTo(200, 196, 312, 196, 420, 208); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(rnd(40, 470), rnd(205, 310), rnd(1, 3), 0, TAU); g.fill(); }
  },
  flour(g) {
    for (let i = 0; i < 8; i++) {
      radialBlob(g, 256 + rnd(-80, 80), 256 + rnd(-80, 80), rnd(90, 150), [[0, "rgba(255,255,248,0.6)"], [1, "rgba(255,255,248,0)"]]);
    }
  },
  soundwave(g) {
    g.globalCompositeOperation = "lighter";
    [[226, 20, 1], [196, 12, 0.6], [168, 7, 0.35]].forEach(([r, lw, a]) => {
      g.strokeStyle = `rgba(200,245,255,${a})`; g.lineWidth = lw;
      g.beginPath();
      for (let t = 0; t <= TAU + 0.01; t += 0.04) {
        const rr = r + Math.sin(t * 14) * 5;
        const x = 256 + Math.cos(t) * rr, y = 256 + Math.sin(t) * rr;
        t ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    });
    radialBlob(g, 256, 256, 240, [[0.7, "rgba(150,230,255,0)"], [0.9, "rgba(150,230,255,0.25)"], [1, "rgba(150,230,255,0)"]]);
  },
  note(g, v) {
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "bold 360px 'Segoe UI Symbol','Arial Unicode MS',serif";
    g.lineWidth = 18; g.strokeStyle = "#023e8a"; g.lineJoin = "round";
    const ch = v === "2" ? "♫" : "♪";
    g.strokeText(ch, 256, 270);
    g.fillStyle = "#e0fbff"; g.fillText(ch, 256, 270);
  },
  aaah(g) {
    g.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU, r = i % 2 ? 175 + rnd(-10, 10) : 250 + rnd(-14, 6);
      const x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r * 0.78;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    const gr = g.createRadialGradient(256, 256, 20, 256, 256, 250);
    gr.addColorStop(0, "#fffbd1"); gr.addColorStop(0.6, "#ffe14d"); gr.addColorStop(1, "#ff9f1c");
    g.fillStyle = gr; g.fill();
    g.strokeStyle = "#111"; g.lineWidth = 10; g.lineJoin = "round"; g.stroke();
    g.save(); g.translate(256, 262); g.rotate(-0.12);
    g.textAlign = "center"; g.textBaseline = "middle";
    fitText(g, "¡AAAAAH!", 360, 110, "Impact, 'Arial Black', sans-serif");
    g.lineWidth = 16; g.strokeStyle = "#111"; g.strokeText("¡AAAAAH!", 0, 0);
    g.fillStyle = "#e63946"; g.fillText("¡AAAAAH!", 0, 0);
    g.restore();
  },
  sheet(g, v) {
    const n = Number(v) || 0;
    g.save(); g.translate(256, 256); g.rotate(rnd(-0.04, 0.04)); g.translate(-256, -256);
    g.shadowColor = "rgba(0,0,0,0.35)"; g.shadowBlur = 18; g.shadowOffsetY = 6;
    g.fillStyle = "#fffdf5"; roundRectPath(g, 58, 42, 396, 436, 14); g.fill();
    g.shadowColor = "transparent";
    g.strokeStyle = "rgba(80,140,220,0.35)"; g.lineWidth = 2;
    for (let y = 118; y < 470; y += 26) { g.beginPath(); g.moveTo(62, y); g.lineTo(450, y); g.stroke(); }
    g.strokeStyle = "rgba(230,57,70,0.55)";
    g.beginPath(); g.moveTo(108, 80); g.lineTo(108, 474); g.stroke();
    // Espiral del cuaderno
    for (let x = 84; x < 440; x += 30) {
      g.fillStyle = "#cfd4dc"; g.beginPath(); g.arc(x, 62, 6, 0, TAU); g.fill();
      g.strokeStyle = "#6c7486"; g.lineWidth = 5;
      g.beginPath(); g.ellipse(x + 3, 44, 8, 19, 0.15, Math.PI * 0.85, Math.PI * 2.15); g.stroke();
    }
    // Manchas de pintura
    const pal = ["#ff595e", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93", "#ff924c"];
    [[96, 150], [420, 130], [400, 430], [110, 420]].forEach(([x, y]) => {
      if (Math.random() < 0.8) drawPaintSplat(g, x + rnd(-12, 12), y + rnd(-12, 12), rnd(14, 24), pal[Math.floor(Math.random() * pal.length)]);
    });
    // Retrato en estilo boceto
    const img = portraitImgs[n];
    if (img && img.complete && img.naturalWidth) {
      g.drawImage(sketchFromPortrait(img), 134, 96, 256, 256);
    } else {
      g.strokeStyle = "rgba(50,52,66,0.8)"; g.lineWidth = 5;
      g.beginPath(); g.arc(262, 200, 62, 0, TAU); g.stroke();
      g.beginPath(); g.moveTo(170, 345); g.quadraticCurveTo(262, 250, 354, 345); g.stroke();
    }
    // Sombreado a lápiz alrededor
    g.strokeStyle = "rgba(50,52,66,0.18)"; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const x = rnd(140, 380), y = i % 2 ? rnd(330, 360) : rnd(96, 120);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18, y - 22); g.stroke();
    }
    g.font = "italic bold 36px 'Comic Sans MS', 'Segoe Print', cursive";
    g.textAlign = "center"; g.fillStyle = "#33415c";
    const ch = CHARACTERS[n];
    g.fillText(ch ? ch.name : "", 262, 404);
    g.font = "italic 24px 'Comic Sans MS', 'Segoe Print', cursive";
    g.fillText(ch ? `"${ch.nick}"` : "", 262, 438);
    g.restore();
  },
  paint(g) {
    g.fillStyle = "#ffffff";
    drawPaintSplat(g, 256, 230, 90, "#ffffff");
  },
  cloud(g) {
    const blobs = [[256, 270, 170], [150, 290, 110], [362, 290, 110], [200, 200, 115], [320, 200, 110], [256, 160, 95], [100, 330, 70], [410, 330, 70]];
    blobs.forEach(([x, y, r]) => radialBlob(g, x, y, r, [[0, "rgba(214,160,255,0.78)"], [0.6, "rgba(157,78,221,0.55)"], [1, "rgba(90,24,154,0)"]]));
    g.globalCompositeOperation = "lighter";
    [[200, 190, 60], [300, 170, 50]].forEach(([x, y, r]) => radialBlob(g, x, y, r, [[0, "rgba(255,220,255,0.35)"], [1, "rgba(255,220,255,0)"]]));
  },
  spiral(g) {
    g.save(); g.translate(256, 256);
    g.lineCap = "round";
    [["rgba(255,255,255,0.9)", 0], ["rgba(255,110,220,0.9)", Math.PI]].forEach(([col, off]) => {
      g.strokeStyle = col; g.lineWidth = 16;
      g.beginPath();
      for (let t = 0; t < Math.PI * 6; t += 0.05) {
        const r = t * 12, x = Math.cos(t + off) * r, y = Math.sin(t + off) * r;
        t ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    });
    g.restore();
    g.globalCompositeOperation = "destination-in";
    radialBlob(g, 256, 256, 250, [[0, "rgba(0,0,0,1)"], [0.75, "rgba(0,0,0,0.8)"], [1, "rgba(0,0,0,0)"]]);
  },
  bubble(g, v) {
    g.lineJoin = "round";
    if (v === "zzz") {
      g.fillStyle = "#ffffff"; g.strokeStyle = "#1b1b1b"; g.lineWidth = 9;
      const puffs = [[256, 200, 120], [150, 220, 80], [362, 220, 80], [200, 140, 80], [312, 140, 80], [256, 280, 90]];
      g.beginPath(); puffs.forEach(([x, y, r]) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }); g.stroke();
      g.beginPath(); puffs.forEach(([x, y, r]) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }); g.fill();
      [[160, 390, 26], [120, 440, 16], [96, 476, 10]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke(); });
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#5a189a";
      g.font = "900 120px 'Comic Sans MS','Arial Black',sans-serif"; g.fillText("Z", 170, 220);
      g.font = "900 78px 'Comic Sans MS','Arial Black',sans-serif"; g.fillText("z", 258, 190);
      g.font = "900 130px 'Comic Sans MS','Arial Black',sans-serif"; g.fillText("Z", 348, 210);
    } else {
      g.fillStyle = "#ffffff"; g.strokeStyle = "#1b1b1b"; g.lineWidth = 10;
      g.beginPath();
      g.ellipse(256, 210, 228, 150, 0, 0.55 * Math.PI, 0.45 * Math.PI + TAU - 0.0001);
      g.lineTo(130, 470);
      g.closePath(); g.fill(); g.stroke();
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#1b1b1b";
      fitText(g, "BLA BLA", 380, 96, "'Comic Sans MS','Arial Black',sans-serif");
      g.fillText("BLA BLA", 256, 165);
      fitText(g, "BLA...", 380, 96, "'Comic Sans MS','Arial Black',sans-serif");
      g.fillText("BLA...", 256, 262);
    }
  },
  banana(g) {
    g.save(); g.translate(256, 250); g.rotate(-0.18);
    g.beginPath();
    g.moveTo(-212, -62);
    g.quadraticCurveTo(0, 232, 212, -62);
    g.quadraticCurveTo(0, 68, -212, -62);
    g.closePath();
    const gr = g.createLinearGradient(0, -40, 0, 100);
    gr.addColorStop(0, "#fff7a8"); gr.addColorStop(0.4, "#ffd60a"); gr.addColorStop(0.8, "#e0a800"); gr.addColorStop(1, "#9c6b00");
    g.fillStyle = gr; g.fill();
    g.strokeStyle = "#6b4a00"; g.lineWidth = 6; g.lineJoin = "round"; g.stroke();
    // Arista y brillo
    g.strokeStyle = "rgba(150,100,0,0.5)"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(-198, -55); g.quadraticCurveTo(0, 175, 198, -55); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 8; g.lineCap = "round";
    g.beginPath(); g.moveTo(-150, -32); g.quadraticCurveTo(0, 98, 150, -32); g.stroke();
    // Motitas
    g.fillStyle = "rgba(110,70,10,0.55)";
    for (let i = 0; i < 14; i++) {
      const t = rnd(0.15, 0.85), x = -212 + 424 * t, y = -62 + (1 - (2 * t - 1) ** 2) * 115 + rnd(-6, 6);
      g.beginPath(); g.arc(x, y, rnd(2, 5), 0, TAU); g.fill();
    }
    // Punta y tallo oscuro
    g.fillStyle = "#3b2a10"; g.beginPath(); g.ellipse(-212, -62, 11, 8, 0.6, 0, TAU); g.fill();
    g.strokeStyle = "#5d4a1f"; g.lineWidth = 18; g.lineCap = "butt";
    g.beginPath(); g.moveTo(202, -56); g.lineTo(238, -100); g.stroke();
    g.fillStyle = "#2b2008"; g.fillRect(228, -116, 22, 18);
    g.restore();
  },
  peel(g) {
    const petal = (ang, len, w) => {
      g.save(); g.translate(256, 268); g.rotate(ang);
      g.beginPath();
      g.moveTo(-w / 2, 0);
      g.bezierCurveTo(-w * 1.05, len * 0.5, -w * 0.35, len, 0, len);
      g.bezierCurveTo(w * 0.35, len, w * 1.05, len * 0.5, w / 2, 0);
      g.closePath();
      const gr = g.createLinearGradient(0, 0, 0, len);
      gr.addColorStop(0, "#ffe14d"); gr.addColorStop(1, "#d99a00");
      g.fillStyle = gr; g.fill();
      g.strokeStyle = "#6b4a00"; g.lineWidth = 6; g.stroke();
      g.beginPath();
      g.moveTo(-w * 0.3, 10);
      g.bezierCurveTo(-w * 0.7, len * 0.5, -w * 0.2, len * 0.85, 0, len * 0.88);
      g.bezierCurveTo(w * 0.2, len * 0.85, w * 0.7, len * 0.5, w * 0.3, 10);
      g.closePath(); g.fillStyle = "#fff4c9"; g.fill();
      g.fillStyle = "#4a3410"; g.beginPath(); g.arc(0, len - 4, 7, 0, TAU); g.fill();
      g.restore();
    };
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath(); g.ellipse(256, 450, 200, 34, 0, 0, TAU); g.fill();
    petal(1.25, 200, 92);
    petal(-1.25, 200, 92);
    // Cuerpo central y tallo
    const bg = g.createLinearGradient(220, 0, 292, 0);
    bg.addColorStop(0, "#c98a00"); bg.addColorStop(0.5, "#ffd60a"); bg.addColorStop(1, "#c98a00");
    g.fillStyle = bg;
    g.beginPath(); g.ellipse(256, 210, 38, 82, 0, 0, TAU); g.fill();
    g.strokeStyle = "#6b4a00"; g.lineWidth = 6; g.stroke();
    g.fillStyle = "#3b2a10"; g.fillRect(246, 112, 20, 34);
    petal(0.12, 170, 96);
  }
};

function fxTex(key) {
  if (fxTexCache[key]) return fxTexCache[key];
  const [kind, variant] = key.split(":");
  const [w, h] = FX_CANVAS_SIZE[kind] || [512, 512];
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    FX_DRAW[kind](g, variant);
    tex.needsUpdate = true;
  };
  draw();
  if (kind === "sheet") {
    const im = portraitImgs[Number(variant)];
    if (im && !im.complete) im.addEventListener("load", draw, { once: true });
  }
  if (kind === "rope") tex.wrapS = THREE.RepeatWrapping;
  fxTexCache[key] = tex;
  return tex;
}

// Pre-genera y sube a GPU todas las texturas FX (sin tirones en el primer especial)
function prewarmFX() {
  const keys = ["glow", "fireCore", "fireCorona", "fireRing", "smoke", "star", "harpoon", "rope", "drop", "ring",
    "heart", "ringEmoji", "crescent", "aura", "speedline", "medcross", "baguette", "flour", "soundwave", "note:1",
    "note:2", "aaah", "paint", "cloud", "spiral", "bubble:bla", "bubble:zzz", "banana", "peel"];
  CHARACTERS.forEach((_, i) => keys.push(`sheet:${i}`));
  keys.forEach((k) => { const t = fxTex(k); if (renderer.initTexture) renderer.initTexture(t); });
}

// ---------------------------------------------------------
// 5b. SPRITES Y PARTÍCULAS FX
// ---------------------------------------------------------
function makeSprite(key, size = 1, o = {}) {
  const mat = new THREE.SpriteMaterial({
    map: fxTex(key),
    color: o.color ?? 0xffffff,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    opacity: o.opacity ?? 1,
    rotation: o.rot ?? 0,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(size * (o.aspect ?? 1) * (o.flip ? -1 : 1), size, 1);
  if (o.center) s.center.set(o.center[0], o.center[1]);
  return s;
}

// Partícula animada: vel [x,y,z], gravity, grow (escala final relativa), spin, drag, follow (luchador), orbit
function spawnFX(key, x, y, z, o = {}) {
  const s = makeSprite(key, o.size ?? 1, o);
  s.position.set(x, y, z);
  scene.add(s);
  const life = o.life ?? 0.6;
  fxParts.push({
    s, life, maxLife: life,
    vel: new THREE.Vector3(...(o.vel || [0, 0, 0])),
    gravity: o.gravity ?? 0, drag: o.drag ?? 0,
    size: o.size ?? 1, grow: o.grow ?? 0, spin: o.spin ?? 0,
    aspect: (o.aspect ?? 1) * (o.flip ? -1 : 1),
    baseOpacity: o.opacity ?? 1, fadeIn: o.fadeIn ?? 0,
    follow: o.follow || null, offset: o.follow ? new THREE.Vector3(x, y, z) : null,
    orbit: o.orbit || null
  });
  return s;
}

function disposeObj(o) {
  if (!o) return;
  if (o.parent) o.parent.remove(o);
  o.traverse((c) => {
    if (c.material) c.material.dispose();
    if (c.geometry && !c.isSprite && c.geometry !== sparkGeo) c.geometry.dispose();
  });
}

function updateFX(dt) {
  for (let i = fxParts.length - 1; i >= 0; i--) {
    const p = fxParts[i];
    p.life -= dt;
    if (p.life <= 0) { disposeObj(p.s); fxParts.splice(i, 1); continue; }
    const k = 1 - p.life / p.maxLife;
    if (p.orbit) {
      const o = p.orbit, t = o.target.group.position;
      o.angle += o.speed * dt;
      p.s.position.set(t.x + Math.cos(o.angle) * o.r, t.y + o.y + Math.sin(o.angle * 2) * 0.1, Math.sin(o.angle) * o.r * 0.7);
    } else if (p.follow) {
      const t = p.follow.group.position;
      p.offset.addScaledVector(p.vel, dt);
      p.s.position.set(t.x + p.offset.x, t.y + p.offset.y, p.offset.z);
    } else {
      p.vel.y += p.gravity * dt;
      if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.s.position.addScaledVector(p.vel, dt);
    }
    const sz = p.size * (1 + p.grow * k);
    p.s.scale.set(sz * p.aspect, sz, 1);
    p.s.material.rotation += p.spin * dt;
    let a = Math.min(1, (p.life / p.maxLife) * 1.8);
    if (p.fadeIn && k < p.fadeIn) a = Math.min(a, k / p.fadeIn);
    p.s.material.opacity = p.baseOpacity * a;
  }
  // La luz de fuego se apaga sola si nadie la alimenta
  fxLight.intensity = Math.max(0, fxLight.intensity - dt * 140);
}

function burstFX(key, x, y, z, count, o = {}) {
  for (let i = 0; i < count; i++) {
    const a = rnd(0, TAU), sp = rnd(o.speedMin ?? 2, o.speedMax ?? 6);
    spawnFX(key, x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), {
      ...o,
      size: (o.size ?? 0.3) * rnd(0.7, 1.3),
      life: (o.life ?? 0.5) * rnd(0.75, 1.25),
      rot: rnd(0, TAU),
      color: Array.isArray(o.color) ? o.color[Math.floor(Math.random() * o.color.length)] : o.color,
      vel: [Math.cos(a) * sp, Math.sin(a) * sp * (o.flatY ?? 1) + (o.lift ?? 0), rnd(-1, 1) * sp * 0.4]
    });
  }
}

function clearSceneFX() {
  sparks.forEach((o) => scene.remove(o.mesh));
  projectiles.forEach(removeProjectile);
  hazards.forEach((o) => disposeObj(o.mesh));
  shockwaves.forEach((o) => disposeObj(o.mesh));
  fxParts.forEach((p) => disposeObj(p.s));
  floatingTexts.forEach((f) => f.el.remove());
  sparks = []; projectiles = []; hazards = []; shockwaves = []; floatingTexts = []; fxParts = [];
  fxLight.intensity = 0;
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

function spawnSparks3D(x, y, z, color, count = 14) {
  const mat = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    sparks.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 8, 1.2 + Math.random() * 6, (Math.random() - 0.5) * 4.5),
      life: 0.35 + Math.random() * 0.25
    });
  }
}

function spawnShockwave3D(x, y, color, maxScale = 4.2) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.52, 32),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, 0);
  scene.add(mesh);
  shockwaves.push({ mesh, life: 0.45, maxLife: 0.45, maxScale });
}

// ---------------------------------------------------------
// 5c. VFX DE LOS 10 ESPECIALES
// ---------------------------------------------------------
// 1. Luis: onda expansiva de fuego al caer el meteoro
function spawnFireShockwave3D(x) {
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({ map: fxTex("fireRing"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.05, 0);
  scene.add(ring);
  shockwaves.push({ mesh: ring, life: 0.6, maxLife: 0.6, maxScale: 4.5 });
  spawnFX("glow", x, 0.8, 0.2, { additive: true, color: 0xff8a2a, size: 4.5, grow: 0.6, life: 0.45 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    spawnFX("fireCore", x, 0.35, 0, { additive: true, color: 0xffa040, size: rnd(0.8, 1.3), grow: 0.8, life: rnd(0.4, 0.6), vel: [Math.cos(a) * 7, rnd(1, 3), Math.sin(a) * 3], drag: 2.5 });
  }
  burstFX("smoke", x, 0.6, 0, 9, { size: 1.2, grow: 1.6, life: 1.1, speedMin: 1, speedMax: 3, lift: 1.2, opacity: 0.7 });
  burstFX("star", x, 0.5, 0.2, 16, { additive: true, color: [0xffe08a, 0xff9f1c], size: 0.3, life: 0.5, speedMin: 4, speedMax: 9, lift: 3, gravity: -14 });
  fxLight.color.setHex(0xff7b29);
  fxLight.position.set(x, 1.0, 1.2);
  fxLight.intensity = 70;
}

// 4. Chino: 3 cortes de katana en media luna + chispas metálicas
function spawnKatanaSlashes3D(x, y, dir = 1) {
  [[0.45, 5.4, 0], [-0.55, 6.2, 0.25], [2.1, 4.6, -0.2]].forEach(([rot, size, dy], i) => {
    spawnFX("crescent", x + dir * (i - 1) * 0.35, y + dy, 0.6, { additive: true, color: i === 1 ? 0xffd0d8 : 0xff4d6d, opacity: 0.8, size, rot, flip: dir < 0, grow: 0.35, life: 0.32 + i * 0.07, spin: -dir * 2.5 });
  });
  spawnFX("glow", x, y, 0.7, { additive: true, color: 0xff6b81, size: 2.0, grow: 0.4, life: 0.22, opacity: 0.7 });
  burstFX("star", x, y, 0.5, 26, { additive: true, color: [0xffffff, 0xffe08a, 0xff8fa3], size: 0.28, life: 0.45, speedMin: 5, speedMax: 11, gravity: -16 });
}

// 3. Álvaro: corazones dorados y anillos orbitando al rival comprometido
function spawnRingOrbit3D(target, duration) {
  for (let i = 0; i < 7; i++) {
    const key = i % 2 ? "ringEmoji" : "heart";
    spawnFX(key, target.group.position.x, 2, 0, {
      size: key === "heart" ? 0.42 : 0.5, life: duration, fadeIn: 0.12,
      orbit: { target, r: 0.85, speed: 3.4, angle: (i / 7) * TAU, y: 1.55 + (i % 3) * 0.28 }
    });
  }
  burstFX("star", target.group.position.x, 1.6, 0.3, 14, { additive: true, color: 0xffe08a, size: 0.3, life: 0.6, speedMin: 2, speedMax: 5 });
}

// 9. Diego (El Rápido): nube, espiral y bocadillos sobre el rival aturdido
function spawnBoreStatus3D(target, duration) {
  spawnFX("cloud", 0, 2.35, -0.1, { follow: target, size: 1.9, opacity: 0.6, life: duration, fadeIn: 0.1 });
  spawnFX("spiral", 0, 2.3, 0, { follow: target, size: 0.95, opacity: 0.85, spin: 5, life: duration, fadeIn: 0.1 });
  spawnFX("bubble:bla", -0.7, 2.7, 0.35, { follow: target, size: 1.25, life: duration, fadeIn: 0.15, vel: [0, 0.08, 0] });
  spawnFX("bubble:zzz", 0.75, 2.5, 0.35, { follow: target, size: 1.0, life: duration * 0.95, fadeIn: 0.3, vel: [0, 0.12, 0] });
}

function removeProjectile(p) {
  disposeObj(p.mesh);
  (p.extras || []).forEach(disposeObj);
}

function spawnProjectile3D(type, owner, x, y, vx, vy, damage, life) {
  const dir = Math.sign(vx) || owner.facing;
  const p = { type, owner, vx, vy, damage, life, gravity: type === "banana" ? -12.5 : 0, extras: [], t: 0, dir, update: null, onHit: null };
  let mesh;

  if (type === "harpoon") {
    // 2. Sergio: arpón metálico + cuerda tensada brillante + gotas de agua
    mesh = makeSprite("harpoon", 2.3, { flip: dir < 0 });
    const ropeTex = fxTex("rope");
    const rope = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.075), new THREE.MeshBasicMaterial({ map: ropeTex, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
    const ropeGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.34), new THREE.MeshBasicMaterial({ map: fxTex("glow"), color: 0x8fe3ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    scene.add(ropeGlow, rope);
    p.extras.push(rope, ropeGlow);
    const glint = makeSprite("star", 0.6, { additive: true, color: 0xcff6ff });
    glint.position.set(dir * 1.05, 0, 0.05);
    mesh.add(glint);
    burstFX("drop", x, y, 0.2, 14, { size: 0.16, life: 0.55, speedMin: 2, speedMax: 5, lift: 2, gravity: -14, color: [0xffffff, 0xbdeaff] });
    p.update = (pp, dt) => {
      const o = pp.owner.group.position;
      const hx = o.x + pp.dir * 0.45, hy = o.y + 1.3;
      const tx = pp.mesh.position.x - pp.dir * 1.08, ty = pp.mesh.position.y;
      const dx = tx - hx, dy = ty - hy, len = Math.max(0.01, Math.hypot(dx, dy));
      [rope, ropeGlow].forEach((m) => {
        m.position.set((hx + tx) / 2, (hy + ty) / 2, 0.02);
        m.scale.x = len;
        m.rotation.z = Math.atan2(dy, dx);
      });
      ropeTex.repeat.x = len * 3;
      ropeGlow.material.opacity = 0.4 + Math.sin(pp.t * 30) * 0.15;
      glint.material.rotation += dt * 8;
      if (Math.random() < dt * 30) {
        spawnFX("drop", pp.mesh.position.x - pp.dir * rnd(0.3, 1), pp.mesh.position.y + rnd(-0.1, 0.1), 0.1, { size: 0.13, life: 0.4, vel: [-pp.dir * rnd(0.5, 2), rnd(0.5, 2), 0], gravity: -12 });
      }
    };
    p.onHit = (pp) => {
      const { x: hx, y: hy } = pp.mesh.position;
      burstFX("drop", hx, hy, 0.3, 22, { size: 0.2, life: 0.6, speedMin: 3, speedMax: 7, lift: 2.5, gravity: -14, color: [0xffffff, 0xbdeaff, 0x8fd3ff] });
      spawnFX("glow", hx, hy, 0.4, { additive: true, color: 0x7fd8ff, size: 2.2, grow: 0.6, life: 0.3 });
    };
  } else if (type === "ring") {
    // 3. Álvaro: anillo de oro gigante con diamante girando y destellos
    mesh = new THREE.Group();
    const halo = makeSprite("glow", 2.8, { additive: true, color: 0xffc64a, opacity: 0.55 });
    const ring = makeSprite("ring", 1.7);
    mesh.add(halo, ring);
    p.update = (pp, dt) => {
      ring.scale.x = 1.7 * (0.3 + 0.7 * Math.abs(Math.cos(pp.t * 6)));
      halo.material.opacity = 0.45 + Math.sin(pp.t * 20) * 0.15;
      if (Math.random() < dt * 28) {
        spawnFX("star", pp.mesh.position.x + rnd(-0.8, 0.8), pp.mesh.position.y + rnd(-0.7, 0.9), 0.3, { additive: true, color: 0xfff1b8, size: rnd(0.2, 0.45), life: 0.35, spin: 4 });
      }
    };
  } else if (type === "baguette") {
    // 6. Lucas: baguette gigante girando + nube de harina
    mesh = new THREE.Group();
    const bread = makeSprite("baguette", 2.9);
    const warm = makeSprite("glow", 3.2, { additive: true, color: 0xffb870, opacity: 0.3, aspect: 1.6 });
    mesh.add(warm, bread);
    burstFX("flour", x, y, 0.2, 18, { size: 0.9, grow: 1.4, life: 1.1, speedMin: 0.5, speedMax: 2.6, lift: 0.4, opacity: 0.8, drag: 1.5 });
    p.update = (pp, dt) => {
      bread.material.rotation -= pp.dir * 11 * dt;
      warm.material.rotation = bread.material.rotation;
      if (Math.random() < dt * 14) {
        spawnFX("flour", pp.mesh.position.x + rnd(-0.8, 0.8), pp.mesh.position.y + rnd(-0.3, 0.3), 0.1, { size: 0.6, grow: 1.5, life: 0.8, vel: [rnd(-0.5, 0.5), rnd(0.2, 0.8), 0], opacity: 0.7 });
      }
    };
    p.onHit = (pp) => {
      burstFX("flour", pp.mesh.position.x, pp.mesh.position.y, 0.3, 30, { size: 1.0, grow: 1.8, life: 1.4, speedMin: 1, speedMax: 4.5, lift: 0.6, opacity: 0.85, drag: 1.8 });
      burstFX("star", pp.mesh.position.x, pp.mesh.position.y, 0.4, 10, { additive: true, color: 0xffe7b0, size: 0.3, life: 0.4, speedMin: 3, speedMax: 7 });
    };
  } else if (type === "scream") {
    // 7. Javier: onda sónica gigante que crece
    mesh = makeSprite("soundwave", 1.2, { additive: true, color: 0x9be7ff, opacity: 0.95 });
    p.update = (pp, dt) => {
      const s = 1.2 + pp.t * 6.5;
      pp.mesh.scale.set(s * 0.7, s, 1);
      pp.mesh.material.opacity = Math.max(0.15, 0.95 - pp.t * 0.8);
      if (Math.random() < dt * 6) {
        spawnFX(Math.random() < 0.5 ? "note:1" : "note:2", pp.mesh.position.x, pp.mesh.position.y + rnd(-0.6, 0.8), 0.3, { size: rnd(0.35, 0.55), life: 0.7, vel: [pp.dir * rnd(1, 3), rnd(0.5, 2), 0], spin: rnd(-3, 3), rot: rnd(-0.4, 0.4) });
      }
    };
  } else if (type === "drawing") {
    // 8. Diego (El Dibujos): lámina de cuaderno con retrato boceto + estela de pintura
    const n = Math.floor(Math.random() * CHARACTERS.length);
    mesh = makeSprite(`sheet:${n}`, 1.1);
    const phase = rnd(0, TAU);
    const pal = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93];
    p.update = (pp, dt) => {
      pp.mesh.material.rotation -= pp.dir * 4.5 * dt;
      pp.mesh.scale.x = 1.1 * (0.55 + 0.45 * Math.cos(pp.t * 5 + phase));
      if (Math.random() < dt * 22) {
        spawnFX("paint", pp.mesh.position.x - pp.dir * 0.3, pp.mesh.position.y + rnd(-0.25, 0.25), 0, { size: rnd(0.18, 0.32), life: 0.5, color: pal[Math.floor(Math.random() * pal.length)], vel: [-pp.dir * rnd(0.5, 1.5), rnd(-0.5, 0.5), 0], gravity: -4, rot: rnd(0, TAU) });
      }
    };
    p.onHit = (pp) => {
      burstFX("paint", pp.mesh.position.x, pp.mesh.position.y, 0.3, 10, { size: 0.3, life: 0.6, speedMin: 2, speedMax: 5, gravity: -8, color: pal });
    };
  } else if (type === "bore") {
    // 9. Diego (El Rápido): nube morada con espiral hipnótica
    mesh = new THREE.Group();
    const cloud = makeSprite("cloud", 2.5, { opacity: 0.85 });
    const spiral = makeSprite("spiral", 1.45, { opacity: 0.85 });
    spiral.position.z = 0.05;
    mesh.add(cloud, spiral);
    p.update = (pp, dt) => {
      spiral.material.rotation -= 6 * dt;
      const s = 2.5 * (1 + Math.sin(pp.t * 6) * 0.06);
      cloud.scale.set(s, s, 1);
      if (Math.random() < dt * 5) {
        spawnFX("bubble:zzz", pp.mesh.position.x + rnd(-0.5, 0.5), pp.mesh.position.y + 1.1, 0.3, { size: 0.55, life: 0.8, vel: [0, 0.9, 0], fadeIn: 0.2 });
      }
    };
  } else {
    // 10. Jorge: plátano ilustrado girando en arco
    mesh = makeSprite("banana", 1.0);
    p.update = (pp, dt) => { pp.mesh.material.rotation -= pp.dir * 12 * dt; };
    p.onHit = (pp) => {
      burstFX("star", pp.mesh.position.x, pp.mesh.position.y, 0.3, 10, { additive: true, color: 0xffe14d, size: 0.3, life: 0.4, speedMin: 2, speedMax: 6 });
    };
  }

  mesh.position.set(x, y, 0);
  scene.add(mesh);
  p.mesh = mesh;
  projectiles.push(p);
}

// 10. Jorge: cáscara de plátano abierta (3 pétalos) en el suelo
function spawnHazard3D(owner, x) {
  const mesh = makeSprite("peel", 0.85, { center: [0.5, 0.1] });
  mesh.position.set(x, 0.02, 0.15);
  scene.add(mesh);
  burstFX("star", x, 0.3, 0.2, 6, { additive: true, color: 0xffe14d, size: 0.22, life: 0.35, speedMin: 1, speedMax: 3, lift: 1.5 });
  hazards.push({ owner, mesh, life: 8 });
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
    this.specialFX = null; // Sprites/luz ligados al luchador durante su especial

    this.resetForRound(startX, facing);
  }

  async loadModel() {
    await loadSharedAnimationsOnce();
    const fbxPath = `assets/models/p${this.data.id}.fbx`;
    const glbPath = `assets/models/p${this.data.id}.glb`;

    try {
      const model = await fbxLoader.loadAsync(fbxPath);
      normalizeModel(model);
      this.group.add(model);
      this.mixer = new THREE.AnimationMixer(model);

      if (model.animations[0]) {
        this.actions.idle = this.mixer.clipAction(retargetClipForModel(model.animations[0], model, false));
      }
      Object.entries(sharedClips).forEach(([name, clip]) => {
        this.actions[name] = this.mixer.clipAction(retargetClipForModel(clip, model, name === "ko"));
      });
      this.fadeTo("idle", 0);
      return;
    } catch (_) {}

    try {
      const gltf = await gltfLoader.loadAsync(glbPath);
      const model = gltf.scene;
      normalizeModel(model);
      this.group.add(model);
      this.mixer = new THREE.AnimationMixer(model);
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
  fadeTo(name, dur = 0.13, targetDuration = 0) {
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
      next.timeScale = Math.max(1.5, clip.duration / targetDuration);
      // Saltar los frames muertos de preparación para que el golpe salga con pegada
      if (name === "punch" || name === "kick") next.time = clip.duration * 0.08;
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
    this.fadeTo(clipName, 0.05, duration);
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
    this.clearSpecialFX();
    // Variables IA equilibrada
    this.aiCooldown = 0.7;
    this.aiMode = "approach";
    this.aiModeTimer = 0.8;
    this.aiBlocks = 0;
    this.fadeTo("idle", 0.1);
  }

  dispose() {
    this.clearSpecialFX();
    scene.remove(this.group);
  }

  clearSpecialFX() {
    if (!this.specialFX) return;
    this.specialFX.objs.forEach(disposeObj);
    this.specialFX = null;
  }

  attachFX(type, objs) {
    this.clearSpecialFX();
    objs.forEach((o) => this.group.add(o));
    this.specialFX = { type, objs, t: 0 };
  }

  // Emisión por frame de los especiales cuerpo a cuerpo (meteoro, ariete, huida)
  updateSpecialFX(dt) {
    const fx = this.specialFX;
    if (!fx) return;
    if (this.state !== "special") { this.clearSpecialFX(); return; }
    fx.t += dt;
    const { x, y } = this.group.position;
    const f = this.facing;
    if (fx.type === "meteor") {
      const [corona, core] = fx.objs;
      corona.material.rotation += dt * 6;
      const pulse = 1 + Math.sin(fx.t * 28) * 0.12;
      corona.scale.set(2.8 * pulse, 2.8 * pulse, 1);
      core.scale.set(1.5 / pulse, 1.5 / pulse, 1);
      fxLight.color.setHex(0xff7b29);
      fxLight.position.set(x, y + 1.2, 1.2);
      fxLight.intensity = 30 + Math.random() * 10;
      for (let i = 0; i < 2; i++) {
        spawnFX("fireCore", x - f * rnd(0.3, 0.9), y + 1.15 + rnd(-0.35, 0.35), rnd(-0.2, 0.2), { additive: true, color: 0xffa050, size: rnd(0.6, 1.1), grow: -0.6, life: 0.35, vel: [-f * 2.5, rnd(0.3, 1.2), 0] });
      }
      if (Math.random() < 0.6) spawnFX("smoke", x - f * 0.9, y + 1.2, -0.1, { size: 0.8, grow: 1.6, life: 0.75, vel: [-f * 1.4, 1.1, 0], opacity: 0.6 });
      if (Math.random() < 0.8) spawnFX("star", x + rnd(-0.5, 0.5), y + 1.2 + rnd(-0.5, 0.5), 0.2, { additive: true, color: 0xffd07a, size: 0.2, life: 0.4, vel: [-f * rnd(2, 5), rnd(0, 4), rnd(-1, 1)], gravity: -10 });
    } else if (fx.type === "ram") {
      const [outer, inner] = fx.objs;
      const pulse = 1 + Math.sin(fx.t * 22) * 0.1;
      outer.scale.set(2.2 * pulse, 3.0 * pulse, 1);
      inner.scale.set(1.5 / pulse, 2.2 / pulse, 1);
      outer.material.opacity = 0.75 + Math.random() * 0.25;
      fxLight.color.setHex(0xff2040);
      fxLight.position.set(x, y + 1.1, 1.0);
      fxLight.intensity = 22 + Math.random() * 6;
      if (Math.random() < 0.9) spawnFX("star", x - f * rnd(0.2, 0.8), y + rnd(0.3, 1.9), 0.1, { additive: true, color: 0xff3355, size: rnd(0.15, 0.3), life: 0.35, vel: [-f * rnd(1, 3), rnd(0.5, 2.5), 0] });
      if (Math.random() < 0.5) spawnFX("speedline", x - f * 1.0, y + rnd(0.4, 1.7), 0.1, { additive: true, color: 0xff4d6d, size: 0.7, aspect: 4, flip: f < 0, life: 0.18, vel: [-f * 4, 0, 0] });
    } else if (fx.type === "escape") {
      const s = Math.sign(this.vx) || f;
      for (let i = 0; i < 2; i++) {
        spawnFX("speedline", x - s * rnd(0.4, 1.2), y + rnd(0.25, 1.85), rnd(-0.2, 0.3), { additive: true, color: 0x5ef2ff, size: 0.9, aspect: 4, flip: s < 0, life: 0.22, vel: [-s * 3, 0, 0] });
      }
      if (Math.random() < 0.18) spawnFX("medcross", x + rnd(-0.5, 0.5), y + rnd(0.6, 1.6), 0.3, { size: 0.35, life: 0.9, vel: [0, 1.4, 0], fadeIn: 0.15 });
    }
  }

  startAttack(type, opponent) {
    if (["kick", "launcher", "special", "hit", "launched", "stunned", "ko"].includes(this.state)) return;

    if (type === "punch") {
      if (this.state === "punch") {
        if (this.stateTimer < 0.14 && this.punchStep < 3) {
          this.punchStep++;
          this.attackHasHit = false;
          this.vx = this.facing * (this.punchStep === 3 ? 3.5 : 1.7);
          this.beginTimedMove("punch", "punch", MOVE_TIMES[`punch${this.punchStep}`]);
        }
        return;
      }
      this.punchStep = this.comboWindow > 0 && this.punchStep < 3 ? this.punchStep + 1 : 1;
      this.attackHasHit = false;
      this.comboWindow = 0.56; // Ventana de combo: 0.22s tras el puñetazo
      this.vx = this.facing * (this.punchStep === 3 ? 3.5 : 1.5);
      this.beginTimedMove("punch", "punch", MOVE_TIMES[`punch${this.punchStep}`]);
      return;
    }

    if (this.state === "punch") return;
    if (type === "special" && this.sp < 100) return;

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
      this.state = "special";
      this.stateTimer = 0.72;
      this.vx = 0;
      this.facing = opponent.group.position.x >= this.group.position.x ? 1 : -1;
      triggerSuperFlash(this);
    }
  }

  launchSpecialEffect() {
    const t = this.data.specialType;
    this.activeSpecial = t;
    const x = this.group.position.x;
    const f = this.facing;
    AudioManager.playSFX(`special_${this.data.id}`);

    if (t === "meteor") {
      this.stateTimer = 0.68; this.invuln = 0.4; this.vx = f * 13; this.vy = 4.8;
      // Bola de fuego multicapa: corona naranja aditiva + núcleo blanco-amarillo + luz cálida
      const corona = makeSprite("fireCorona", 2.8, { additive: true, color: 0xffa040 });
      const core = makeSprite("fireCore", 1.5, { additive: true });
      corona.position.set(0, 1.15, 0);
      core.position.set(0, 1.15, 0.15);
      this.attachFX("meteor", [corona, core]);
      burstFX("star", x, 1.2, 0.2, 18, { additive: true, color: [0xffe08a, 0xff9f1c], size: 0.3, life: 0.5, speedMin: 3, speedMax: 8, gravity: -10 });
    } else if (t === "ram") {
      this.stateTimer = 0.64; this.invuln = 0.35; this.vx = f * 12;
      // Aura carmesí intensa durante la carga
      const outer = makeSprite("aura", 2.6, { additive: true, color: 0xff1f3d });
      const inner = makeSprite("aura", 1.8, { additive: true, color: 0xffb3c0, opacity: 0.8 });
      outer.position.set(0, 1.0, -0.1);
      inner.position.set(0, 0.95, 0.1);
      this.attachFX("ram", [outer, inner]);
      burstFX("star", x + f * 0.6, 1.1, 0.2, 14, { additive: true, color: 0xff4d6d, size: 0.28, life: 0.4, speedMin: 3, speedMax: 7 });
    } else if (t === "escape") {
      this.stateTimer = 0.62; this.invuln = 0.75;
      this.hp = Math.min(this.maxHp, this.hp + 28);
      spawnFloating3D(x, 2.2, "+28 HP", "#2ec4b6");
      const aura = makeSprite("aura", 2.2, { additive: true, color: 0x2ef2c6, opacity: 0.7 });
      aura.position.set(0, 1.0, -0.1);
      this.attachFX("escape", [aura]);
      for (let i = 0; i < 8; i++) {
        spawnFX("medcross", x + rnd(-0.7, 0.7), rnd(0.5, 1.6), rnd(-0.2, 0.4), { size: rnd(0.3, 0.5), life: rnd(0.9, 1.3), vel: [0, rnd(1.2, 2), 0], fadeIn: 0.12 });
      }
      const dir = x < 0 ? 1 : -1;
      this.facing = dir; this.vx = dir * 16;
    } else if (t === "baguette") {
      this.stateTimer = 0.68; this.vx = f * 2.4;
      spawnProjectile3D("baguette", this, x + f * 1.1, 1.15, f * 3.8, 0, 28 * this.data.power, 0.42);
    } else if (t === "harpoon") {
      this.stateTimer = 0.56;
      spawnProjectile3D("harpoon", this, x + f * 0.85, 1.2, f * 11.5, 0, 20 * this.data.power, 0.95);
    } else if (t === "ring") {
      this.stateTimer = 0.56;
      spawnProjectile3D("ring", this, x + f * 0.85, 1.2, f * 8.2, 0, 18 * this.data.power, 1.25);
    } else if (t === "scream") {
      this.stateTimer = 0.66;
      match.shake = 0.25;
      // Cómic "¡AAAAAH!" + notas y aire deformado frente a Javier
      spawnFX("aaah", x + f * 1.3, 2.45, 0.5, { size: 1.6, grow: 0.45, life: 0.95, fadeIn: 0.08, rot: f * -0.08 });
      spawnFX("glow", x + f * 0.5, 1.6, 0.3, { additive: true, color: 0x9be7ff, size: 1.6, grow: 2, life: 0.4 });
      for (let i = 0; i < 9; i++) {
        spawnFX(i % 2 ? "note:1" : "note:2", x + f * 0.6, 1.6 + rnd(-0.3, 0.3), 0.3, { size: rnd(0.35, 0.6), life: rnd(0.7, 1.1), vel: [f * rnd(2, 5), rnd(-1, 2.5), rnd(-0.5, 0.5)], spin: rnd(-4, 4) });
      }
      [0, 1, 2, 3].forEach((i) => spawnProjectile3D("scream", this, x + f * (0.7 + i * 0.48), 1.35, f * (7.5 + i * 1.1), 0, 8 * this.data.power, 0.92));
    } else if (t === "drawings") {
      this.stateTimer = 0.56;
      [-2.2, -1.1, 0, 1.1, 2.2].forEach((vy) => spawnProjectile3D("drawing", this, x + f * 0.75, 1.25, f * 9.0, vy, 7.5 * this.data.power, 1.15));
    } else if (t === "bore") {
      this.stateTimer = 0.62;
      spawnProjectile3D("bore", this, x + f * 0.75, 1.25, f * 6.8, 0, 14 * this.data.power, 1.45);
    } else if (t === "bananas") {
      this.stateTimer = 0.56;
      [0, 1, 2].forEach((i) => spawnProjectile3D("banana", this, x + f * (0.7 + i * 0.28), 1.5, f * (7.2 + i * 1.6), 3.4 + i * 0.6, 10 * this.data.power, 1.35));
      [1.7, 3.2].forEach((off) => spawnHazard3D(this, THREE.MathUtils.clamp(x + f * off, -ARENA_LIMIT + 0.5, ARENA_LIMIT - 0.5)));
    }
  }

  applyStun(sec, label, auraColor = 0xffd166) {
    if (this.state === "ko") return;
    this.state = "stunned";
    this.stateTimer = sec;
    this.vx = 0;
    this.auraMesh.material.color.setHex(auraColor);
    this.auraMesh.visible = true;
    spawnFloating3D(this.group.position.x, 2.25, label, "#ffd166");
  }

  takeDamage(dmg, knockback, fromX, opts = {}) {
    if (this.state === "ko" || this.invuln > 0) return false;
    const { unblockable = false, launchY = 0, isSpecial = false } = opts;
    const blocking = this.state === "block" && !unblockable;
    const finalDmg = blocking ? Math.max(1, Math.round(dmg * 0.2)) : Math.round(dmg);

    this.hp = Math.max(0, this.hp - finalDmg);
    this.sp = Math.min(100, this.sp + 13);

    const dir = this.group.position.x >= fromX ? 1 : -1;
    this.vx = dir * (blocking ? knockback * 0.35 : knockback);

    if (isSpecial && !blocking) {
      // Impacto de especial: destellos ilustrados en vez de rombos primitivos
      const hx = (this.group.position.x + fromX) / 2, hy = this.group.position.y + 1.25;
      spawnFX("glow", hx, hy, 0.4, { additive: true, color: 0xffd6a0, size: 2.2, grow: 0.5, life: 0.25 });
      burstFX("star", hx, hy, 0.4, 16, { additive: true, color: [0xffffff, 0xffe08a, 0xff8fa3], size: 0.32, life: 0.45, speedMin: 3, speedMax: 8, gravity: -10 });
    } else {
      spawnSparks3D(
        (this.group.position.x + fromX) / 2,
        this.group.position.y + 1.25,
        0.25,
        blocking ? 0x90e0ef : 0xffb703,
        blocking ? 8 : 14
      );
    }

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
      spawnFloating3D(this.group.position.x, 2.35, "¡GUARDIA ROTA!", "#ff4d6d");
    }

    this.activeSpecial = null;
    this.auraMesh.visible = false;

    if (launchY > 8) {
      this.state = "launched";
      this.vy = launchY;
      this.stateTimer = 0.75;
      spawnFloating3D(this.group.position.x, 2.2, "¡AL AIRE!", "#ffb703");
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
    match.shake = Math.min(0.36, 0.1 + finalDmg * 0.008);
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
    if (this.mixer) this.mixer.update(dt);
    if (this.auraMesh.visible) this.auraMesh.rotation.z += dt * 7;
    this.updateSpecialFX(dt);

    // Estelas en especiales veloces + rebote de Dani
    if (this.state === "special" && this.activeSpecial) {
      if (this.activeSpecial === "escape" && this.stateTimer < 0.32 && this.stateTimer > 0.28) {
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
        this.clearSpecialFX();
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
    }

    this.group.position.x += this.vx * dt;
    this.group.position.y += this.vy * dt;

    if (this.group.position.y > 0) {
      this.vy += GRAVITY * dt;
    } else {
      if (this.vy < -5 && this.activeSpecial === "meteor") {
        match.shake = 0.28;
        spawnShockwave3D(this.group.position.x, 0.06, 0xff6b35, 5.2);
        spawnFireShockwave3D(this.group.position.x);
      }
      this.group.position.y = 0;
      this.vy = 0;
      if (["jump", "launched"].includes(this.state)) this.state = "idle";
    }

    // Rebote en esquina con golpes fuertes (estilo Tekken Wall Bounce)
    if (Math.abs(this.group.position.x) > ARENA_LIMIT) {
      if (["hit", "launched"].includes(this.state) && Math.abs(this.vx) > 6.5) {
        this.vx = -this.vx * 0.55;
        this.vy = Math.max(this.vy, 5.2);
        match.shake = 0.22;
        spawnSparks3D(this.group.position.x, 1.2, 0.2, 0xffffff, 14);
        spawnFloating3D(this.group.position.x, 2.1, "¡REBOTE!", "#90e0ef");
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
  if (!match || match.presAborted) return;
  await AudioManager.speakVoice(`fighter_${match.p1.data.id}`, `${match.p1.data.name}, ${match.p1.data.nick}`);
  if (!match || match.presAborted) return;

  // 2) Presentación J2 (sin repetir "esquina")
  match.presFocus = match.p2;
  banner.classList.add("p2-theme");
  document.getElementById("pres-tag").textContent = "Y FRENTE A ÉL";
  document.getElementById("pres-name").textContent = match.p2.data.name.toUpperCase();
  document.getElementById("pres-nick").textContent = `"${match.p2.data.nick.toUpperCase()}"`;
  AudioManager.playSubDrop();

  await AudioManager.speakVoice("intro_p2", "¡Y frente a él!");
  if (!match || match.presAborted) return;
  await AudioManager.speakVoice(`fighter_${match.p2.data.id}`, `${match.p2.data.name}, ${match.p2.data.nick}`);
  if (!match || match.presAborted) return;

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

async function startMatch(c1, c2) {
  clearTimers();
  clearSceneFX();
  AudioManager.stopVoice();
  if (match) { match.p1.dispose(); match.p2.dispose(); }

  document.getElementById("select-screen").classList.remove("active");
  document.getElementById("fight-screen").classList.add("active");
  document.getElementById("gameover-overlay").classList.add("hidden");
  document.getElementById("loading-overlay").classList.remove("hidden");
  syncViewport();

  prewarmFX();
  const p1 = new Fighter3D(c1, -2.1, 1, false);
  const p2 = new Fighter3D(c2, 2.1, -1, true);
  await Promise.all([p1.loadModel(), p2.loadModel()]);
  document.getElementById("loading-overlay").classList.add("hidden");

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

  const plAttacking = ["punch", "kick", "launcher"].includes(delayed.state);
  if (dist < 1.95 && plAttacking) {
    if (cpu.aiBlocks < cfg.maxBlocks && Math.random() < cfg.blockChance) {
      c.block = true; cpu.aiBlocks++; return c;
    }
  } else {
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
    else c.block = true;
    cpu.aiCooldown = cfg.cdMin + Math.random() * (cfg.cdMax - cfg.cdMin);
  }
  return c;
}

function checkMelee(attacker, defender) {
  if (attacker.attackHasHit) return;
  const isSp = attacker.state === "special" && ["meteor", "ram", "escape"].includes(attacker.activeSpecial);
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
      if (attacker.activeSpecial === "ram") spawnKatanaSlashes3D(defender.group.position.x, defender.group.position.y + 1.25, attacker.facing);
    } else if (attacker.state === "launcher") {
      dmg = 12; kb = 3.2; launchY = 12.2; sfx = "heavy";
    } else if (attacker.state === "kick") {
      dmg = 15; kb = 7.5; sfx = "kick";
    } else {
      dmg = attacker.punchStep === 3 ? 16 : attacker.punchStep === 2 ? 11 : 8;
      kb = attacker.punchStep === 3 ? 9.0 : 4.2;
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
      f.launchSpecialEffect();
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

  // Proyectiles 3D
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    if (p.gravity) p.vy += p.gravity * dt;
    p.t += dt;
    if (p.update) p.update(p, dt);
    p.life -= dt;

    const target = p.owner === match.p1 ? match.p2 : match.p1;
    const hit = Math.abs(p.mesh.position.x - target.group.position.x) < 0.95 &&
                Math.abs(p.mesh.position.y - (target.group.position.y + 1.05)) < 1.15;

    if (hit && target.state !== "ko") {
      const landed = target.takeDamage(p.damage, p.type === "scream" ? 11 : 7.5, p.mesh.position.x, { isSpecial: true });
      if (p.onHit) p.onHit(p, target, landed);
      if (landed && target.state !== "ko") {
        if (p.type === "harpoon") {
          target.group.position.x = p.owner.group.position.x + p.owner.facing * 1.15;
          target.applyStun(1.05, "¡VEN AQUÍ!", 0x90e0ef);
        } else if (p.type === "ring") {
          target.applyStun(1.65, "¡COMPROMETIDO!", 0xffd166);
          spawnRingOrbit3D(target, 1.65);
        } else if (p.type === "bore") {
          target.applyStun(2.2, "¡QUÉ SOPOR!", 0xc77dff);
          spawnBoreStatus3D(target, 2.2);
        }
      }
      removeProjectile(p);
      projectiles.splice(i, 1);
      continue;
    }
    if (p.life <= 0 || Math.abs(p.mesh.position.x) > ARENA_LIMIT + 2 || p.mesh.position.y < 0) {
      removeProjectile(p);
      projectiles.splice(i, 1);
    }
  }

  // Trampas (cáscaras de plátano)
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i]; h.life -= dt;
    const target = h.owner === match.p1 ? match.p2 : match.p1;
    if (match.phase === "fight" && Math.abs(target.group.position.x - h.mesh.position.x) < 0.7 && target.group.position.y < 0.25 && target.state !== "ko") {
      AudioManager.playSFX("special_10");
      target.takeDamage(14, 6.5, h.mesh.position.x, { unblockable: true, launchY: 9.5 });
      spawnFloating3D(target.group.position.x, 2.2, "¡RESBALÓN!", "#ffca3a");
      spawnFX("peel", h.mesh.position.x, 0.4, 0.3, { size: 0.85, life: 0.8, vel: [rnd(-2, 2), 6, 0], gravity: -16, spin: 9 });
      disposeObj(h.mesh); hazards.splice(i, 1); continue;
    }
    if (h.life <= 0) { disposeObj(h.mesh); hazards.splice(i, 1); }
  }

  // Chispas y ondas expansivas 3D
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.mesh.position.addScaledVector(s.vel, dt); s.vel.y -= 15 * dt; s.life -= dt;
    s.mesh.scale.setScalar(Math.max(0.01, s.life * 2.6));
    if (s.life <= 0) { scene.remove(s.mesh); sparks.splice(i, 1); }
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const w = shockwaves[i]; w.life -= rawDt;
    const p = 1 - w.life / w.maxLife;
    w.mesh.scale.setScalar(1 + p * w.maxScale);
    w.mesh.material.opacity = Math.max(0, 1 - p);
    if (w.life <= 0) { disposeObj(w.mesh); shockwaves.splice(i, 1); }
  }
  updateFX(dt);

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
