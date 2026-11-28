import * as THREE from 'three';
import { canvasToPixelTexture } from '../gfx/SpriteAtlasSlicer.js';

export class ParticleSystem {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.items = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.fireflyTex = this.makePixelDotTexture('#d8ff7a');
    this.rainTex = this.makeRainStreakTexture();
  }

  makePixelDotTexture(color) {
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 6;
    const ctx = c.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(1, 1, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 2, 2, 2);
    return canvasToPixelTexture(c);
  }

  makeRainStreakTexture() {
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 16;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(185, 228, 255, 0.85)';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(4 - Math.floor(i * 0.25), 2 + i, 1, 2);
    }
    return canvasToPixelTexture(c);
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  spawnSplashSequence(x, z, scale = 1.35, fps = 11) {
    const frames = this.catalog?.sheet3?.vfx?.waterSplashFrames;
    if (!frames || frames.length === 0) return;

    const geo = new THREE.PlaneGeometry(scale, scale * 0.78);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: frames[0].texture,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.16, z);
    mesh.renderOrder = 24;
    this.group.add(mesh);

    this.items.push({
      obj: mesh,
      mat,
      frames: frames.map((f) => f.texture),
      fps,
      age: 0,
      life: frames.length / fps,
      vx: 0, vy: 0, vz: 0,
      fadeEnd: true,
    });
  }

  spawnRipple(x, z, scale = 1.15, tintHex = '#ffffff') {
    const s2 = this.catalog?.sheet2?.autoFisher?.splashesAndRipples;
    const frames = s2 && s2.length >= 3 ? s2.slice(-3) : this.catalog?.sheet3?.vfx?.waterSplashFrames?.slice(-3);
    if (!frames || frames.length === 0) return;

    const geo = new THREE.PlaneGeometry(scale, scale * 0.72);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: frames[0].texture,
      color: new THREE.Color(tintHex),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.155, z);
    mesh.renderOrder = 23;
    this.group.add(mesh);

    this.items.push({
      obj: mesh,
      mat,
      frames: frames.map((f) => f.texture),
      fps: 5.5,
      age: 0,
      life: frames.length / 5.5,
      vx: 0, vy: 0, vz: 0,
      fadeEnd: true,
    });
  }

  spawnLootSparkles(x, y, z, count = 6, isHighTier = false) {
    const spFrames = this.catalog?.sheet3?.vfx?.sparkleFrames;
    if (!spFrames || spFrames.length === 0) return;

    const n = isHighTier ? count + 6 : count;
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const rad = 0.25 + Math.random() * (isHighTier ? 1.1 : 0.65);
      const mat = new THREE.SpriteMaterial({
        map: spFrames[i % spFrames.length].texture,
        transparent: true,
        opacity: 1.0,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      const sz = isHighTier ? 0.68 : 0.48;
      spr.scale.set(sz, sz, 1);
      spr.position.set(x + Math.cos(ang) * rad * 0.4, y + Math.random() * 0.4, z + Math.sin(ang) * rad * 0.3);
      spr.renderOrder = 460;
      this.group.add(spr);

      this.items.push({
        obj: spr,
        mat,
        frames: spFrames.map((f) => f.texture),
        fps: 9,
        age: Math.random() * 0.12,
        life: 0.75 + Math.random() * 0.35,
        vx: Math.cos(ang) * (0.9 + Math.random() * 0.9),
        vy: 0.9 + Math.random() * 1.1,
        vz: Math.sin(ang) * 0.5,
        fadeEnd: true,
      });
    }
  }

  // Night & Dusk Glowing Pixel Fireflies!
  spawnFirefly(x, y, z) {
    const mat = new THREE.SpriteMaterial({
      map: this.fireflyTex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(0.24, 0.24, 1);
    spr.position.set(x, y, z);
    spr.renderOrder = 455;
    this.group.add(spr);

    this.items.push({
      obj: spr,
      mat,
      frames: null,
      age: 0,
      life: 2.4 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.65,
      vy: 0.18 + Math.random() * 0.25,
      vz: (Math.random() - 0.5) * 0.65,
      pulseFirefly: true,
      fadeEnd: true,
    });
  }

  // Slanted Pixel Raindrop Streak!
  spawnRainStreak(camX, camZ) {
    const rx = camX + (Math.random() - 0.5) * 32;
    const rz = camZ + (Math.random() - 0.5) * 22;
    const mat = new THREE.SpriteMaterial({
      map: this.rainTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(0.18, 0.65, 1);
    spr.position.set(rx + 2.2, 7.5, rz);
    spr.renderOrder = 470;
    this.group.add(spr);

    this.items.push({
      obj: spr,
      mat,
      frames: null,
      age: 0,
      life: 0.42,
      vx: -4.8,
      vy: -17.5,
      vz: 0.5,
      fadeEnd: false,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age >= it.life) {
        this.group.remove(it.obj);
        if (it.obj.geometry) it.obj.geometry.dispose();
        it.mat.dispose();
        this.items.splice(i, 1);
        continue;
      }

      it.obj.position.x += it.vx * dt;
      it.obj.position.y += it.vy * dt;
      it.obj.position.z += it.vz * dt;

      if (it.frames && it.frames.length > 0) {
        const fIdx = Math.min(it.frames.length - 1, Math.floor(it.age * it.fps));
        if (it.mat.map !== it.frames[fIdx]) {
          it.mat.map = it.frames[fIdx];
          it.mat.needsUpdate = true;
        }
      }

      if (it.pulseFirefly) {
        it.mat.opacity = 0.35 + (Math.sin(it.age * 7.5) * 0.5 + 0.5) * 0.65;
      } else if (it.fadeEnd) {
        const t = it.age / it.life;
        if (t > 0.65) {
          it.mat.opacity = Math.max(0, 1 - (t - 0.65) / 0.35);
        }
      }
    }
  }
}
