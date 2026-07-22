import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GRID } from './game.js';

const HALF = (GRID - 1) / 2;
const SEG_Y = 0.45;

function cellToWorld(cell, y, out) {
  return out.set(cell.x - HALF, y, cell.y - HALF);
}

function createStarGeometry() {
  const shape = new THREE.Shape();
  const spikes = 5;
  const outerR = 0.42;
  const innerR = 0.18;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
}

function createHeartGeometry() {
  // Classic heart: dip at top-centre, two bézier lobes, meeting at a bottom point.
  const shape = new THREE.Shape();
  const s = 0.34; // overall scale
  shape.moveTo(0, 0.25 * s);
  shape.bezierCurveTo(0, 0.6 * s, -0.6 * s, 0.9 * s, -0.6 * s, 0.3 * s);
  shape.bezierCurveTo(-0.6 * s, -0.1 * s, -0.2 * s, -0.35 * s, 0, -0.7 * s);
  shape.bezierCurveTo(0.2 * s, -0.35 * s, 0.6 * s, -0.1 * s, 0.6 * s, 0.3 * s);
  shape.bezierCurveTo(0.6 * s, 0.9 * s, 0, 0.6 * s, 0, 0.25 * s);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
}

export function createSceneView(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04060f);
  scene.fog = new THREE.Fog(0x04060f, 26, 64);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const camBase = new THREE.Vector3(0, 14, 16.5);
  camera.position.copy(camBase);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0x3350aa, 0x090a14, 0.75));
  const key = new THREE.DirectionalLight(0xbfd6ff, 0.08);
  key.position.set(6, 14, 6);
  scene.add(key);

  // Glassy board slab, top surface at y = 0
  const boardSize = GRID + 1.4;
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(boardSize, 0.8, boardSize),
    new THREE.MeshPhysicalMaterial({
      color: 0x0a0f22,
      roughness: 0.35,
      metalness: 0.05,
      clearcoat: 0.25,
      clearcoatRoughness: 0.45,
      envMapIntensity: 0.05,
    })
  );
  board.position.y = -0.4;
  scene.add(board);

  // Faint neon grid lines on the board surface
  const gridPts = [];
  const min = -HALF - 0.5;
  const max = HALF + 0.5;
  for (let i = 0; i <= GRID; i++) {
    const p = min + i;
    gridPts.push(min, 0.012, p, max, 0.012, p);
    gridPts.push(p, 0.012, min, p, 0.012, max);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
  scene.add(
    new THREE.LineSegments(
      gridGeo,
      new THREE.LineBasicMaterial({ color: 0x1d7dff, transparent: true, opacity: 0.16 })
    )
  );

  // Translucent neon wall rim marking the death boundary
  const wallH = 0.55;
  const wallT = 0.22;
  const wallLen = GRID + 1 + 2 * wallT;
  const wallOff = HALF + 0.5 + wallT / 2;
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x081226,
    emissive: 0x1257ff,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.5,
    roughness: 0.3,
  });
  for (const [w, d, x, z] of [
    [wallLen, wallT, 0, -wallOff],
    [wallLen, wallT, 0, wallOff],
    [wallT, wallLen, -wallOff, 0],
    [wallT, wallLen, wallOff, 0],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
    wall.position.set(x, wallH / 2, z);
    scene.add(wall);
  }

  // Obstacle pillars — appear from level 3 (game.walls). Pooled; emissive
  // hue copies the wall rim each frame so they read as part of the boundary.
  const WALL_POOL = 8;
  const wallGeo2 = new RoundedBoxGeometry(0.86, 1.0, 0.86, 4, 0.18);
  const wallMeshes = [];
  for (let i = 0; i < WALL_POOL; i++) {
    const mesh = new THREE.Mesh(
      wallGeo2,
      new THREE.MeshStandardMaterial({
        color: 0x0a1230,
        roughness: 0.3,
        metalness: 0.2,
        transparent: true,
        opacity: 0.92,
        emissive: 0x1257ff,
        emissiveIntensity: 0.5,
      })
    );
    mesh.visible = false;
    scene.add(mesh);
    wallMeshes.push(mesh);
  }

  // Snake segments — rounded emissive blocks, pooled to match snake length
  const segGeo = new RoundedBoxGeometry(0.88, 0.82, 0.88, 4, 0.3);
  const snakeGroup = new THREE.Group();
  scene.add(snakeGroup);
  const segMeshes = [];

  function ensureSegments(n) {
    while (segMeshes.length < n) {
      const mesh = new THREE.Mesh(
        segGeo,
        new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 })
      );
      segMeshes.push(mesh);
      snakeGroup.add(mesh);
    }
    while (segMeshes.length > n) {
      const mesh = segMeshes.pop();
      snakeGroup.remove(mesh);
      mesh.material.dispose();
    }
  }

  // Coin — spins and bobs; point light gives it sparkle. Color follows
  // the coin's value type (green 1 / red 2 / gold 3).
  const COIN_COLORS = {
    green: { color: 0x58ff7d, emissive: 0x18e04a, light: 0x52ff80 },
    red: { color: 0xff5c66, emissive: 0xff1a30, light: 0xff5560 },
    gold: { color: 0xffc94d, emissive: 0xff9a00, light: 0xffb340 },
    purple: { color: 0xc27bff, emissive: 0x8a2bff, light: 0xb266ff },
    blue: { color: 0x4da3ff, emissive: 0x1257ff, light: 0x4da3ff },
  };
  const coinGroup = new THREE.Group();
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.14, 40),
    new THREE.MeshStandardMaterial({
      color: 0xffc94d,
      metalness: 1,
      roughness: 0.22,
      emissive: 0xff9a00,
      emissiveIntensity: 0.4,
    })
  );
  coin.rotation.x = Math.PI / 2; // stand on edge; group spin shows it off
  coinGroup.add(coin);
  const coinLight = new THREE.PointLight(0xffb340, 2, 4, 2);
  coinLight.position.y = 0.8;
  coinGroup.add(coinLight);
  scene.add(coinGroup);

  // Gold star bonus — appears once per level-up; distinct 5-point shape + brighter glow
  const STAR_COLOR = { color: 0xfff2b0, emissive: 0xffd23d, light: 0xffe27a };
  const starGeo = createStarGeometry();
  const starGroup = new THREE.Group();
  const star = new THREE.Mesh(
    starGeo,
    new THREE.MeshStandardMaterial({
      color: STAR_COLOR.color,
      metalness: 1,
      roughness: 0.15,
      emissive: STAR_COLOR.emissive,
      emissiveIntensity: 0.9,
    })
  );
  starGroup.add(star);
  const starLight = new THREE.PointLight(STAR_COLOR.light, 3.5, 5, 2);
  starLight.position.y = 0.9;
  starGroup.add(starLight);
  starGroup.visible = false;
  scene.add(starGroup);

  // Speed-round pickup pool (no per-coin lights; emissive + bloom). Each slot
  // carries both shapes: a purple cylinder for normal rounds and a blue heart
  // for round 3; sync() shows one per the active round type. Sized for the
  // 20-heart round.
  const bonusMat = new THREE.MeshStandardMaterial({
    color: 0xc27bff,
    metalness: 1,
    roughness: 0.25,
    emissive: 0x8a2bff,
    emissiveIntensity: 0.7,
  });
  const bonusHeartMat = new THREE.MeshStandardMaterial({
    color: COIN_COLORS.blue.color,
    metalness: 1,
    roughness: 0.25,
    emissive: COIN_COLORS.blue.emissive,
    emissiveIntensity: 0.8,
  });
  const bonusGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.12, 32);
  const bonusHeartGeo = createHeartGeometry();
  const bonusCoins = [];
  for (let i = 0; i < 20; i++) {
    const grp = new THREE.Group();
    const cyl = new THREE.Mesh(bonusGeo, bonusMat);
    cyl.rotation.x = Math.PI / 2;
    const heart = new THREE.Mesh(bonusHeartGeo, bonusHeartMat);
    grp.add(cyl);
    grp.add(heart);
    grp.visible = false;
    scene.add(grp);
    bonusCoins.push({ grp, cyl, heart });
  }

  // Pickup FX: additive point-sprite bursts plus a color ripple that travels
  // head-to-tail. Both advance on clamped dt so throttled frames stay stable.
  const MAX_PARTICLES = 480;
  const particleGeo = new THREE.BufferGeometry();
  const particlePos = new Float32Array(MAX_PARTICLES * 3);
  const particleCol = new Float32Array(MAX_PARTICLES * 3);
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
  particleGeo.setAttribute('color', new THREE.BufferAttribute(particleCol, 3));
  particleGeo.setDrawRange(0, 0);
  const particleSys = new THREE.Points(
    particleGeo,
    new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  particleSys.frustumCulled = false;
  scene.add(particleSys);
  const particles = [];
  const ripples = []; // { age, color } — wave position = age * RIPPLE_SPEED
  const RIPPLE_SPEED = 22; // segments per second

  const burstPos = new THREE.Vector3();
  function coinBurst(eaten) {
    if (!eaten) return;
    const cc = COIN_COLORS[eaten.name] || COIN_COLORS.gold;
    const col = new THREE.Color(cc.color);
    cellToWorld(eaten, 0.55, burstPos);
    // Bigger bursts as the combo climbs
    const count = 26 + (eaten.multiplier ? (eaten.multiplier - 1) * 14 : 0);
    for (let i = 0; i < count && particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 2.2;
      particles.push({
        x: burstPos.x,
        y: burstPos.y,
        z: burstPos.z,
        vx: Math.cos(a) * speed,
        vy: 1.5 + Math.random() * 2.5,
        vz: Math.sin(a) * speed,
        life: 0,
        ttl: 0.5 + Math.random() * 0.35,
        gravity: 6,
        r: col.r,
        g: col.g,
        b: col.b,
      });
    }
    ripples.push({ age: 0, color: col });
    if (ripples.length > 4) ripples.shift();
  }

  const CONFETTI_COLORS = [0xffc94d, 0xff5c66, 0x58ff7d, 0x4da3ff, 0xc27bff, 0xffffff].map(
    (hex) => new THREE.Color(hex)
  );
  function starBurst(cell) {
    cellToWorld(cell, 0.7, burstPos);
    for (let i = 0; i < 70 && particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3;
      const col = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      particles.push({
        x: burstPos.x,
        y: burstPos.y,
        z: burstPos.z,
        vx: Math.cos(a) * speed,
        vy: 2.5 + Math.random() * 3,
        vz: Math.sin(a) * speed,
        life: 0,
        ttl: 0.9 + Math.random() * 0.6,
        gravity: 2.2,
        r: col.r,
        g: col.g,
        b: col.b,
      });
    }
  }

  // Game-over blast: a hot burst at every snake segment as it explodes.
  const EXPLODE_COLORS = [0xff2244, 0xff7a3d, 0xffd23d, 0xffffff].map(
    (hex) => new THREE.Color(hex)
  );
  function snakeExplode(cells) {
    if (!cells || !cells.length) return;
    const per = Math.max(3, Math.floor((MAX_PARTICLES * 0.9) / cells.length));
    for (const cell of cells) {
      cellToWorld(cell, SEG_Y, burstPos);
      for (let i = 0; i < per && particles.length < MAX_PARTICLES; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 3;
        const col = EXPLODE_COLORS[Math.floor(Math.random() * EXPLODE_COLORS.length)];
        particles.push({
          x: burstPos.x,
          y: burstPos.y,
          z: burstPos.z,
          vx: Math.cos(a) * speed,
          vy: 2 + Math.random() * 3,
          vz: Math.sin(a) * speed,
          life: 0,
          ttl: 0.6 + Math.random() * 0.5,
          gravity: 5,
          r: col.r,
          g: col.g,
          b: col.b,
        });
      }
    }
  }

  const tmpColor = new THREE.Color();
  const tmpPrev = new THREE.Vector3();
  const tmpCur = new THREE.Vector3();
  let deathAt = null;
  let lastTime = null;

  function sync(game, alpha, time) {
    const dt = lastTime === null ? 0 : Math.min(Math.max(time - lastTime, 0), 0.05);
    lastTime = time;
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt;
      if (ripples[i].age * RIPPLE_SPEED > game.snake.length + 4) ripples.splice(i, 1);
    }
    const dying = game.state === 'gameover';
    if (dying && deathAt === null) deathAt = time;
    if (!dying) deathAt = null;

    ensureSegments(game.snake.length);
    for (let i = 0; i < game.snake.length; i++) {
      const mesh = segMeshes[i];
      const prev = game.prevSnake[i] || game.snake[i];
      cellToWorld(prev, SEG_Y, tmpPrev);
      cellToWorld(game.snake[i], SEG_Y, tmpCur);
      mesh.position.lerpVectors(tmpPrev, tmpCur, alpha);
      mesh.scale.setScalar(
        i === 0 ? 1.08 : 1 - Math.min(i / Math.max(game.snake.length, 12), 1) * 0.18
      );

      const mat = mesh.material;
      if (dying) {
        const k = Math.max(0, 1 - (time - deathAt) * 1.6);
        mat.color.setHex(0x3a0a12);
        mat.emissive.setHex(0xff2244);
        mat.emissiveIntensity = 0.6 + 2.2 * k * (0.6 + 0.4 * Math.sin(time * 30));
      } else {
        const t = game.snake.length > 1 ? i / (game.snake.length - 1) : 0;
        tmpColor.setHSL(0.5 - t * 0.06, 0.95, 0.55 - t * 0.16);
        let intensity = i === 0 ? 0.85 : 0.45 - t * 0.25;
        for (const rp of ripples) {
          const d = i - rp.age * RIPPLE_SPEED;
          const k = Math.exp(-(d * d) / 4.5);
          if (k > 0.01) {
            tmpColor.lerp(rp.color, Math.min(k, 0.85));
            intensity += 1.3 * k;
          }
        }
        mat.color.copy(tmpColor);
        mat.emissive.copy(tmpColor);
        mat.emissiveIntensity = intensity;
      }
    }

    // Wall hue shifts each level so levels feel distinct
    wallMat.emissive.setHSL((0.62 + (game.level - 1) * 0.11) % 1, 0.9, 0.5);

    const wallsList = game.walls || [];
    for (let i = 0; i < wallMeshes.length; i++) {
      const mesh = wallMeshes[i];
      if (i < wallsList.length) {
        mesh.visible = true;
        cellToWorld(wallsList[i], 0.5, mesh.position);
        mesh.material.emissive.copy(wallMat.emissive);
        mesh.material.emissiveIntensity = 0.45 + 0.15 * Math.sin(time * 2.5 + i * 1.3);
      } else {
        mesh.visible = false;
      }
    }

    if (game.coin) {
      coinGroup.visible = true;
      const cc = COIN_COLORS[game.coin.name] || COIN_COLORS.gold;
      coin.material.color.setHex(cc.color);
      coin.material.emissive.setHex(cc.emissive);
      coinLight.color.setHex(cc.light);
      cellToWorld(game.coin, 0, coinGroup.position);
      coinGroup.position.y = 0.55 + Math.sin(time * 3.1) * 0.08;
      coinGroup.rotation.y = time * 2.6;
    } else {
      coinGroup.visible = false;
    }

    if (game.star) {
      starGroup.visible = true;
      cellToWorld(game.star, 0, starGroup.position);
      starGroup.position.y = 0.65 + Math.sin(time * 4) * 0.1;
      starGroup.rotation.y = time * 4.2;
      starGroup.rotation.z = Math.sin(time * 2) * 0.15;
    } else {
      starGroup.visible = false;
    }

    const isHeart = game.bonus && game.bonus.type === 'heart';
    const bonusList = game.bonus && game.state === 'running' ? game.bonus.coins : [];
    for (let i = 0; i < bonusCoins.length; i++) {
      const { grp, cyl, heart } = bonusCoins[i];
      if (i < bonusList.length) {
        grp.visible = true;
        cyl.visible = !isHeart;
        heart.visible = isHeart;
        cellToWorld(bonusList[i], 0, grp.position);
        grp.position.y = 0.55 + Math.sin(time * 3.1 + i * 1.7) * 0.08;
        grp.rotation.y = time * 3 + i;
      } else {
        grp.visible = false;
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.ttl) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= p.gravity * dt;
    }
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const fade = 1 - p.life / p.ttl; // additive blending: fade to black
      particlePos[i * 3] = p.x;
      particlePos[i * 3 + 1] = p.y;
      particlePos[i * 3 + 2] = p.z;
      particleCol[i * 3] = p.r * fade;
      particleCol[i * 3 + 1] = p.g * fade;
      particleCol[i * 3 + 2] = p.b * fade;
    }
    particleGeo.attributes.position.needsUpdate = true;
    particleGeo.attributes.color.needsUpdate = true;
    particleGeo.setDrawRange(0, particles.length);

    // Gentle idle camera drift; shake briefly on death
    let cx = camBase.x + Math.sin(time * 0.21) * 0.7;
    let cy = camBase.y + Math.sin(time * 0.17) * 0.3;
    if (dying) {
      const k = Math.max(0, 1 - (time - deathAt) * 2.2);
      cx += (Math.random() - 0.5) * 0.5 * k;
      cy += (Math.random() - 0.5) * 0.5 * k;
    }
    camera.position.set(cx, cy, camBase.z);
    camera.lookAt(0, 0, 0);
  }

  function resize(w, h) {
    const aspect = w / h;
    camera.aspect = aspect;
    // Widen the view on narrow portrait screens (phones) so the board fits
    camera.fov = aspect >= 0.9 ? 42 : Math.min(42 + (0.9 - aspect) * 40, 66);
    camera.updateProjectionMatrix();
  }

  return { scene, camera, sync, resize, coinBurst, starBurst, snakeExplode };
}
