import * as THREE from "three";

// =========================================================
// MOTOR DE VFX Y ESPECIALES 3D (SIN CUADRADITOS NI VIÑETAS)
// =========================================================
export function createVFXSystem(scene, renderer, ARENA_LIMIT) {
  const texLoader = new THREE.TextureLoader();

  // --- 1. Texturas procedurales suaves (borde alfa 0 garantizado) ---
  function makeGlowTex() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const r = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.28, "rgba(255,235,190,0.85)");
    r.addColorStop(0.6, "rgba(255,140,40,0.28)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function makeStreakTex() {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 64;
    const g = c.getContext("2d");
    const r = g.createLinearGradient(0, 32, 256, 32);
    r.addColorStop(0, "rgba(255,255,255,0)");
    r.addColorStop(0.35, "rgba(255,230,170,0.85)");
    r.addColorStop(0.82, "rgba(255,255,255,1)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.beginPath();
    g.ellipse(128, 32, 122, 11, 0, 0, Math.PI * 2);
    g.fill();
    return new THREE.CanvasTexture(c);
  }

  function makeSmokeTex() {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const r = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    r.addColorStop(0, "rgba(255,255,255,0.68)");
    r.addColorStop(0.48, "rgba(245,245,245,0.34)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  const glowTex = makeGlowTex();
  const streakTex = makeStreakTex();
  const smokeTex = makeSmokeTex();

  // --- 2. Carga de los 7 PNG reales en assets/vfx/ ---
  const props = {};
  const propFiles = {
    baguette: "assets/vfx/baguette.png",
    banana: "assets/vfx/banana.png",
    banana_peel: "assets/vfx/banana_peel.png",
    drawing_paper: "assets/vfx/drawing_paper.png",
    ring: "assets/vfx/ring.png",
    harpoon: "assets/vfx/harpoon.png",
    luis_meteor: "assets/vfx/luis_meteor.png"
  };

  Object.entries(propFiles).forEach(([key, path]) => {
    const tex = texLoader.load(path);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    props[key] = tex;
  });

  // Listas activas
  let particles = [];
  let shockwaves = [];
  let lights = [];
  let projectiles = [];
  let hazards = [];
  let activeSwings = [];
  let stunRings = [];

  function clear() {
    particles.forEach((p) => scene.remove(p.mesh));
    shockwaves.forEach((w) => scene.remove(w.mesh));
    lights.forEach((l) => scene.remove(l.light));
    projectiles.forEach((p) => {
      scene.remove(p.mesh);
      if (p.rope) scene.remove(p.rope);
      if (p.light) scene.remove(p.light);
    });
    hazards.forEach((h) => scene.remove(h.mesh));
    activeSwings.forEach((s) => scene.remove(s.pivot));
    stunRings.forEach((r) => scene.remove(r.group));

    particles = [];
    shockwaves = [];
    lights = [];
    projectiles = [];
    hazards = [];
    activeSwings = [];
    stunRings = [];
  }

  // --- 3. Partículas suaves (chispas rasgadas, humo/harina/niebla, flashes) ---
  function spawnFlashLight(x, y, z, color, intensity = 10, life = 0.13) {
    const light = new THREE.PointLight(color, intensity, 8);
    light.position.set(x, y, z);
    scene.add(light);
    lights.push({ light, life, maxLife: life, maxIntensity: intensity });
  }

  function spawnStreakBurst(x, y, z, color, count = 14, speed = 9) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: streakTex,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x, y, z);
      const len = 0.32 + Math.random() * 0.45;
      sp.scale.set(len, 0.08 + Math.random() * 0.06, 1);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vx = Math.cos(ang) * spd;
      const vy = Math.sin(ang) * spd * 0.85 + 1.2;
      const vz = (Math.random() - 0.5) * 3.5;
      mat.rotation = Math.atan2(vy, vx);
      scene.add(sp);
      particles.push({ mesh: sp, vx, vy, vz, gravity: -12, drag: 0.92, grow: 0, life: 0.22 + Math.random() * 0.16, maxLife: 0.38, kind: "streak" });
    }
  }

  function spawnSmokeCloud(x, y, z, color, count = 12, scale = 0.85, spread = 2.6, life = 0.65) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTex,
        color,
        transparent: true,
        opacity: 0.68,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.4);
      const s = scale * (0.65 + Math.random() * 0.8);
      sp.scale.set(s, s, 1);
      scene.add(sp);
      particles.push({
        mesh: sp,
        vx: (Math.random() - 0.5) * spread,
        vy: 0.4 + Math.random() * (spread * 0.6),
        vz: (Math.random() - 0.5) * 1.4,
        gravity: 0.4,
        drag: 0.94,
        grow: 1.4,
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life * 1.2,
        kind: "smoke"
      });
    }
  }

  function spawnShockRing(x, y, z, color, maxScale = 2.6, life = 0.24, flat = false) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 32),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    mesh.position.set(x, y, z);
    if (flat) mesh.rotation.x = -Math.PI / 2;
    else mesh.rotation.y = (Math.random() - 0.5) * 0.4;
    scene.add(mesh);
    shockwaves.push({ mesh, life, maxLife: life, maxScale });
  }

  // Impacto contundente estilo Tekken (sin ningún cuadrado)
  function spawnHitImpact(x, y, z, opts = {}) {
    const { isHeavy = false, isBlock = false, isSpecial = false } = opts;
    const color = isBlock ? 0x72efdd : isSpecial ? 0xff4d6d : isHeavy ? 0xff9f1c : 0xffd166;

    // Flash radial central
    const core = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      color: isBlock ? 0x90e0ef : 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    core.position.set(x, y, z + 0.15);
    const baseS = isSpecial ? 2.4 : isHeavy ? 1.65 : 1.1;
    core.scale.set(baseS, baseS, 1);
    scene.add(core);
    particles.push({ mesh: core, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 1, grow: 2.2, life: 0.14, maxLife: 0.14, kind: "glow" });

    spawnFlashLight(x, y, z + 0.5, color, isSpecial ? 18 : isHeavy ? 12 : 7, isSpecial ? 0.2 : 0.11);
    spawnShockRing(x, y, z + 0.12, color, isSpecial ? 4.4 : isHeavy ? 2.8 : 1.8, isSpecial ? 0.3 : 0.2, false);
    spawnStreakBurst(x, y, z + 0.1, color, isSpecial ? 24 : isHeavy ? 16 : 10, isSpecial ? 13 : isHeavy ? 10 : 7.5);
    if (isHeavy || isSpecial) spawnSmokeCloud(x, 0.15, 0, 0xd8d2c5, 6, 0.65, 3.2, 0.45);
  }

  // Arco de estela luminosa al soltar golpe fuerte / patada / lanzador
  function spawnStrikeArc(x, y, facing, color = 0xffb703, upward = false) {
    const geo = new THREE.RingGeometry(0.65, 1.15, 24, 1, -0.7, 1.7);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + facing * 0.45, y, 0.25);
    if (facing === -1) mesh.scale.x = -1;
    if (upward) mesh.rotation.z = 0.85;
    scene.add(mesh);
    shockwaves.push({ mesh, life: 0.18, maxLife: 0.18, maxScale: 1.45 });
  }

  function spawnKatanaSlashes(x, y) {
    [0.72, -0.72, 0.08].forEach((ang, idx) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, idx === 2 ? 0.12 : 0.22),
        new THREE.MeshBasicMaterial({
          color: idx === 1 ? 0xff2a54 : 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      mesh.position.set(x, y + (idx - 1) * 0.18, 0.45);
      mesh.rotation.z = ang;
      scene.add(mesh);
      shockwaves.push({ mesh, life: 0.32, maxLife: 0.32, maxScale: 1.45 });
    });
    spawnStreakBurst(x, y, 0.3, 0xff2a54, 26, 14);
    spawnFlashLight(x, y, 0.6, 0xff2a54, 18, 0.22);
  }

  // Aros de sujeción agresivos en aturdimiento (sin corazones ni ZzZ)
  function spawnStunAura(target, duration, colorHex, darkSmoke = false) {
    const group = new THREE.Group();
    const rMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      blending: darkSmoke ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 10, 32), rMat);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.035, 10, 32), rMat);
    r1.rotation.x = Math.PI / 2.2;
    r2.rotation.x = -Math.PI / 2.6;
    group.add(r1, r2);
    scene.add(group);
    stunRings.push({ group, r1, r2, target, life: duration, darkSmoke, smokeTick: 0 });
  }

  // --- 4. Lanzamiento de los 10 ataques especiales con los 7 PNG reales ---
  function launchSpecial(fighter, opponent, match, AudioManager) {
    const t = fighter.data.specialType;
    const x = fighter.group.position.x;
    const f = fighter.facing;
    fighter.activeSpecial = t;
    AudioManager.playSFX(`special_${fighter.data.id}`);

    if (t === "meteor") {
      // 1. LUIS: Cabeza gigante en llamas volando como meteorito
      fighter.stateTimer = 0.72;
      fighter.vx = f * 4.5;
      fighter.vy = 3.2;
      const mat = new THREE.MeshBasicMaterial({
        map: props.luis_meteor,
        transparent: true,
        alphaTest: 0.03,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.32), mat);
      mesh.scale.x = f; // Mira hacia el rival y la cola de fuego queda detrás
      mesh.position.set(x + f * 0.9, 1.45, 0.25);
      scene.add(mesh);
      const fireLight = new THREE.PointLight(0xff6b2b, 14, 10);
      fireLight.position.copy(mesh.position);
      scene.add(fireLight);
      spawnFlashLight(x + f * 0.6, 1.4, 0.5, 0xff7b00, 16, 0.25);
      spawnStreakBurst(x + f * 0.6, 1.4, 0.2, 0xff8800, 20, 11);
      projectiles.push({
        type: "luis_meteor", owner: fighter, mesh, light: fireLight,
        vx: f * 12.2, vy: 0, damage: 29 * fighter.data.power, life: 1.15,
        radiusX: 1.15, radiusY: 1.15, unblockable: false
      });

    } else if (t === "harpoon") {
      // 2. SERGIO: Arpón metálico real con flecha de doble aleta + cuerda tensada
      fighter.stateTimer = 0.62;
      const mat = new THREE.MeshBasicMaterial({
        map: props.harpoon,
        transparent: true,
        alphaTest: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.72), mat);
      mesh.scale.x = f; // Punta de flecha siempre apuntando al rival
      mesh.position.set(x + f * 1.1, 1.22, 0.22);
      scene.add(mesh);
      const ropeGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 1.18, 0.2),
        new THREE.Vector3(x + f * 1.1, 1.22, 0.22)
      ]);
      const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0xe2e8f0 }));
      scene.add(rope);
      spawnStreakBurst(x + f * 0.7, 1.22, 0.25, 0x90e0ef, 14, 9);
      projectiles.push({
        type: "harpoon", owner: fighter, mesh, rope,
        vx: f * 13.5, vy: 0, damage: 22 * fighter.data.power, life: 0.95,
        radiusX: 1.1, radiusY: 0.95
      });

    } else if (t === "ring") {
      // 3. ÁLVARO: Anillo de oro real con diamante girando y destellando
      fighter.stateTimer = 0.58;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: props.ring,
        transparent: true,
        depthWrite: false
      }));
      sp.scale.set(1.25, 1.25, 1);
      sp.position.set(x + f * 0.9, 1.28, 0.22);
      scene.add(sp);
      const light = new THREE.PointLight(0xffd166, 10, 7);
      light.position.copy(sp.position);
      scene.add(light);
      projectiles.push({
        type: "ring", owner: fighter, mesh: sp, light,
        vx: f * 9.0, vy: 0, damage: 19 * fighter.data.power, life: 1.25,
        radiusX: 0.95, radiusY: 1.0, spin: 7.5
      });

    } else if (t === "ram") {
      // 4. CHINO: Ariete Samurái rompe-guardia
      fighter.stateTimer = 0.66;
      fighter.invuln = 0.36;
      fighter.vx = f * 13.5;
      spawnFlashLight(x, 1.2, 0.5, 0xe63946, 16, 0.25);
      spawnStreakBurst(x, 1.15, 0.2, 0xe63946, 22, 12);

    } else if (t === "escape") {
      // 5. DANI: Embestida supersónica ida y vuelta + recuperación
      fighter.stateTimer = 0.64;
      fighter.invuln = 0.75;
      fighter.hp = Math.min(fighter.maxHp, fighter.hp + 28);
      spawnStreakBurst(x, 1.2, 0.2, 0x2ec4b6, 22, 13);
      spawnShockRing(x, 1.15, 0.2, 0x2ec4b6, 3.0, 0.28, false);
      const dir = x < 0 ? 1 : -1;
      fighter.facing = dir;
      fighter.vx = dir * 16.5;

    } else if (t === "baguette") {
      // 6. LUCAS: Mandoble gigante visible de barra de pan real + nube de harina
      fighter.stateTimer = 0.80;
      fighter.vx = f * 3.0;
      const pivot = new THREE.Group();
      pivot.position.set(x + f * 0.35, 1.35, 0.32); // Delante en Z para verse siempre nítida
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.75, 0.88),
        new THREE.MeshBasicMaterial({
          map: props.baguette,
          transparent: true,
          alphaTest: 0.04,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      mesh.position.set(f * 1.28, 0, 0);
      mesh.scale.x = f;
      pivot.add(mesh);
      scene.add(pivot);
      activeSwings.push({
        owner: fighter,
        pivot,
        facing: f,
        t: 0,
        duration: 0.76,
        hasHit: false,
        damage: 29 * fighter.data.power
      });

    } else if (t === "scream") {
      // 7. JAVIER: 5 ondas expansivas de presión sónica agresivas (sin texto ni viñetas)
      fighter.stateTimer = 0.70;
      match.shake = 0.32;
      spawnSmokeCloud(x + f * 0.8, 0.25, 0.1, 0xcbd5e1, 10, 0.8, 4.5, 0.55);
      [0, 1, 2, 3, 4].forEach((i) => {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.68, 36),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.set(x + f * (0.75 + i * 0.42), 1.32, 0.15);
        scene.add(ring);
        projectiles.push({
          type: "scream", owner: fighter, mesh: ring,
          vx: f * (9.2 + i * 1.15), vy: 0, damage: 7.5 * fighter.data.power, life: 0.85,
          radiusX: 0.9, radiusY: 1.25, growRate: 2.3
        });
      });

    } else if (t === "drawings") {
      // 8. EL DIEGO (EL DIBUJOS): 5 hojas reales de cuaderno con boceto a tinta cortando el aire
      fighter.stateTimer = 0.58;
      [-2.1, -1.05, 0, 1.05, 2.1].forEach((vy, idx) => {
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.68, 0.92),
          new THREE.MeshBasicMaterial({
            map: props.drawing_paper,
            transparent: true,
            alphaTest: 0.05,
            side: THREE.DoubleSide
          })
        );
        mesh.position.set(x + f * 0.85, 1.32, 0.18 + (idx % 2) * 0.08);
        scene.add(mesh);
        projectiles.push({
          type: "drawing", owner: fighter, mesh,
          vx: f * (10.2 + (idx % 2) * 1.4), vy, damage: 7.5 * fighter.data.power, life: 1.15,
          radiusX: 0.72, radiusY: 0.85, flutter: idx
        });
      });
      spawnStreakBurst(x + f * 0.8, 1.3, 0.2, 0xe63946, 12, 8);

    } else if (t === "bore") {
      // 9. EL DIEGO (EL RÁPIDO): Masa agresiva de niebla sombría drenante (cero bocadillos)
      fighter.stateTimer = 0.64;
      const grp = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: smokeTex,
          color: k === 0 ? 0x240046 : k === 1 ? 0x5a189a : 0x9d4edd,
          transparent: true,
          opacity: 0.88,
          depthWrite: false
        }));
        const s = 1.65 - k * 0.28;
        sp.scale.set(s, s, 1);
        grp.add(sp);
      }
      grp.position.set(x + f * 0.9, 1.25, 0.22);
      scene.add(grp);
      projectiles.push({
        type: "bore", owner: fighter, mesh: grp,
        vx: f * 7.6, vy: 0, damage: 15 * fighter.data.power, life: 1.45,
        radiusX: 1.05, radiusY: 1.1, spin: 4.5
      });

    } else if (t === "bananas") {
      // 10. JORGE: 3 plátanos reales volando + 2 cáscaras reales en el suelo
      fighter.stateTimer = 0.58;
      [0, 1, 2].forEach((i) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: props.banana,
          transparent: true,
          depthWrite: false
        }));
        sp.scale.set(0.88, 0.88, 1);
        sp.position.set(x + f * (0.75 + i * 0.26), 1.55, 0.2);
        scene.add(sp);
        projectiles.push({
          type: "banana", owner: fighter, mesh: sp,
          vx: f * (7.6 + i * 1.65), vy: 3.6 + i * 0.55, gravity: -13.2,
          damage: 10.5 * fighter.data.power, life: 1.35,
          radiusX: 0.72, radiusY: 0.72, spin: 11
        });
      });

      [1.75, 3.25].forEach((off) => {
        const px = THREE.MathUtils.clamp(x + f * off, -ARENA_LIMIT + 0.55, ARENA_LIMIT - 0.55);
        const peel = new THREE.Sprite(new THREE.SpriteMaterial({
          map: props.banana_peel,
          transparent: true,
          opacity: 1,
          depthWrite: false
        }));
        peel.center.set(0.5, 0.16);
        peel.scale.set(0.95, 0.72, 1);
        peel.position.set(px, 0.02, 0.15);
        scene.add(peel);
        hazards.push({ owner: fighter, mesh: peel, life: 7.5 });
      });
    }
  }

  // --- 5. Actualización por frame ---
  function update(dt, rawDt, match, AudioManager, spawnFloating3D) {
    // Luces de impacto
    for (let i = lights.length - 1; i >= 0; i--) {
      const l = lights[i];
      l.life -= rawDt;
      l.light.intensity = Math.max(0, (l.life / l.maxLife) * l.maxIntensity);
      if (l.life <= 0) { scene.remove(l.light); lights.splice(i, 1); }
    }

    // Partículas suaves
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy += p.gravity * dt;
      p.vx *= p.drag; p.vy *= p.drag;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity = p.kind === "smoke" ? ratio * 0.65 : ratio;
      if (p.grow) p.mesh.scale.multiplyScalar(1 + p.grow * dt);
      if (p.kind === "streak") p.mesh.material.rotation = Math.atan2(p.vy, p.vx);
      if (p.life <= 0) { scene.remove(p.mesh); particles.splice(i, 1); }
    }

    // Ondas de choque y arcos de golpe
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const w = shockwaves[i];
      w.life -= rawDt;
      const prog = 1 - w.life / w.maxLife;
      w.mesh.scale.setScalar(1 + prog * w.maxScale);
      w.mesh.material.opacity = Math.max(0, 1 - prog);
      if (w.life <= 0) { scene.remove(w.mesh); shockwaves.splice(i, 1); }
    }

    // Mandoble de la barra de pan gigante de Lucas
    for (let i = activeSwings.length - 1; i >= 0; i--) {
      const s = activeSwings[i];
      s.t += dt;
      const p = Math.min(1, s.t / s.duration);
      const ox = s.owner.group.position.x;
      const oy = s.owner.group.position.y;
      s.pivot.position.set(ox + s.facing * 0.35, oy + 1.35, 0.32);

      // Giro agresivo de arriba (+75°) abajo (-25°)
      const ease = p < 0.25 ? p / 0.25 : 1 - Math.pow(1 - (p - 0.25) / 0.75, 2.2);
      const ang = p < 0.25
        ? THREE.MathUtils.lerp(0.6, 1.3, ease)
        : THREE.MathUtils.lerp(1.3, -0.45, ease);
      s.pivot.rotation.z = s.facing * ang;

      const target = s.owner === match.p1 ? match.p2 : match.p1;
      if (!s.hasHit && p >= 0.32 && p <= 0.78 && target.state !== "ko") {
        const dx = target.group.position.x - ox;
        if (Math.sign(dx) === s.facing && Math.abs(dx) < 3.05 && Math.abs(target.group.position.y - oy) < 1.8) {
          s.hasHit = true;
          AudioManager.playSFX("heavy");
          spawnHitImpact(target.group.position.x, target.group.position.y + 1.2, 0.25, { isSpecial: true });
          spawnShockRing(target.group.position.x, 0.08, 0, 0xffd166, 4.6, 0.35, true);
          spawnSmokeCloud(target.group.position.x, 0.9, 0.2, 0xffffff, 18, 1.0, 4.8, 0.8);
          target.takeDamage(s.damage, 11.5, ox, { isSpecial: true, launchY: 7.5 });
        }
      }

      if (p > 0.75) {
        s.pivot.children[0].material.opacity = Math.max(0, 1 - (p - 0.75) / 0.25);
      }
      if (s.t >= s.duration) {
        scene.remove(s.pivot);
        activeSwings.splice(i, 1);
      }
    }

    // Proyectiles reales
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
      if (p.light) p.light.position.copy(p.mesh.position);
      if (p.spin) {
        if (p.mesh.isSprite) p.mesh.material.rotation += p.spin * dt;
        else p.mesh.rotation.z += p.spin * dt;
      }
      if (p.growRate) p.mesh.scale.addScalar(dt * p.growRate);

      if (p.type === "luis_meteor" && Math.random() < 0.75) {
        spawnStreakBurst(p.mesh.position.x - Math.sign(p.vx) * 0.65, p.mesh.position.y + (Math.random() - 0.5) * 0.4, 0.2, 0xff7b00, 2, 5.5);
        spawnSmokeCloud(p.mesh.position.x - Math.sign(p.vx) * 0.85, p.mesh.position.y, 0.15, 0x3b2a22, 1, 0.55, 1.4, 0.35);
      }
      if (p.type === "drawing") {
        p.mesh.rotation.z += 7.5 * dt;
        p.mesh.rotation.y = Math.sin(p.life * 10 + p.flutter) * 0.65;
      }
      if (p.type === "bore" && Math.random() < 0.5) {
        spawnSmokeCloud(p.mesh.position.x, p.mesh.position.y, 0.18, 0x3c096c, 1, 0.75, 1.5, 0.4);
      }
      if (p.rope) {
        const pos = p.rope.geometry.attributes.position;
        pos.setXYZ(0, p.owner.group.position.x, p.owner.group.position.y + 1.18, 0.2);
        pos.setXYZ(1, p.mesh.position.x, p.mesh.position.y, 0.22);
        pos.needsUpdate = true;
      }
      p.life -= dt;

      const target = p.owner === match.p1 ? match.p2 : match.p1;
      const hit = Math.abs(p.mesh.position.x - target.group.position.x) < (p.radiusX || 0.95) &&
                  Math.abs(p.mesh.position.y - (target.group.position.y + 1.05)) < (p.radiusY || 1.1);

      if (hit && target.state !== "ko") {
        const landed = target.takeDamage(p.damage, p.type === "scream" ? 11.5 : 8.5, p.mesh.position.x, {
          isSpecial: true,
          launchY: p.type === "luis_meteor" ? 6.5 : 0
        });
        spawnHitImpact(target.group.position.x, target.group.position.y + 1.15, 0.25, { isSpecial: true });
        if (p.type === "luis_meteor") {
          spawnShockRing(target.group.position.x, 0.08, 0, 0xff6b2b, 5.4, 0.4, true);
          spawnSmokeCloud(target.group.position.x, 1.1, 0.2, 0xff8800, 12, 0.95, 5.2, 0.55);
        }
        if (landed && target.state !== "ko") {
          if (p.type === "harpoon") {
            target.group.position.x = p.owner.group.position.x + p.owner.facing * 1.18;
            target.applyStun(1.05, null, 0x38bdf8);
            spawnStunAura(target, 1.05, 0x38bdf8, false);
          } else if (p.type === "ring") {
            target.applyStun(1.65, null, 0xffd166);
            spawnStunAura(target, 1.65, 0xffd166, false);
          } else if (p.type === "bore") {
            target.applyStun(2.1, null, 0x7b2cbf);
            spawnStunAura(target, 2.1, 0x7b2cbf, true);
          }
        }
        scene.remove(p.mesh); if (p.rope) scene.remove(p.rope); if (p.light) scene.remove(p.light);
        projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0 || Math.abs(p.mesh.position.x) > ARENA_LIMIT + 2.2 || p.mesh.position.y < -0.1) {
        scene.remove(p.mesh); if (p.rope) scene.remove(p.rope); if (p.light) scene.remove(p.light);
        projectiles.splice(i, 1);
      }
    }

    // Trampas de cáscaras de plátano (desaparecen limpiamente con fade suave)
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.life -= dt;
      if (h.life < 0.8) h.mesh.material.opacity = Math.max(0, h.life / 0.8);
      const target = h.owner === match.p1 ? match.p2 : match.p1;
      if (match.phase === "fight" && Math.abs(target.group.position.x - h.mesh.position.x) < 0.72 && target.group.position.y < 0.25 && target.state !== "ko") {
        AudioManager.playSFX("special_10");
        spawnHitImpact(target.group.position.x, 0.4, 0.2, { isHeavy: true });
        target.takeDamage(15, 6.8, h.mesh.position.x, { unblockable: true, launchY: 10.2 });
        spawnFloating3D(target.group.position.x, 2.15, "GUARD BREAK", "#ff4d6d");
        scene.remove(h.mesh);
        hazards.splice(i, 1);
        continue;
      }
      if (h.life <= 0) { scene.remove(h.mesh); hazards.splice(i, 1); }
    }

    // Aros de aturdimiento agresivos
    for (let i = stunRings.length - 1; i >= 0; i--) {
      const r = stunRings[i];
      r.life -= dt;
      r.group.position.set(r.target.group.position.x, r.target.group.position.y + 1.05, 0);
      r.r1.rotation.z += dt * 7.5;
      r.r2.rotation.z -= dt * 6.0;
      if (r.darkSmoke) {
        r.smokeTick += dt;
        if (r.smokeTick > 0.14) {
          r.smokeTick = 0;
          spawnSmokeCloud(r.target.group.position.x, r.target.group.position.y + 1.0, 0.15, 0x3c096c, 2, 0.75, 1.4, 0.45);
        }
      }
      if (r.life <= 0 || r.target.state !== "stunned") {
        scene.remove(r.group);
        stunRings.splice(i, 1);
      }
    }
  }

  return { clear, spawnHitImpact, spawnStrikeArc, spawnKatanaSlashes, launchSpecial, update };
}
