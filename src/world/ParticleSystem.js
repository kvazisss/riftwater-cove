import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.items = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  // Spawns the 6-frame Water Splash -> Expanding Concentric Rings sequence from Sheet 3 Band 4!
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
    mesh.position.set(x, 0.16, z); // Layer 2 (just above translucent water y=0.14)
    mesh.renderOrder = 24;
    this.group.add(mesh);

    this.items.push({
      type: 'frames',
      obj: mesh,
      mat,
      frames: frames.map((f) => f.texture),
      fps,
      age: 0,
      life: frames.length / fps,
      vx: 0,
      vy: 0,
      vz: 0,
      fadeEnd: true,
    });
  }

  // Spawns a water ripple / bubble ring from Sheet 2 Lower-Middle Band
  spawnRipple(x, z, scale = 1.15) {
    const s2 = this.catalog?.sheet2?.autoFisher?.splashesAndRipples;
    const frames = s2 && s2.length >= 3 ? s2.slice(-3) : this.catalog?.sheet3?.vfx?.waterSplashFrames?.slice(-3);
    if (!frames || frames.length === 0) return;

    const geo = new THREE.PlaneGeometry(scale, scale * 0.72);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: frames[0].texture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.155, z);
    mesh.renderOrder = 23;
    this.group.add(mesh);

    this.items.push({
      type: 'frames',
      obj: mesh,
      mat,
      frames: frames.map((f) => f.texture),
      fps: 5.5,
      age: 0,
      life: frames.length / 5.5,
      vx: 0,
      vy: 0,
      vz: 0,
      fadeEnd: true,
    });
  }

  // Spawns Golden Loot Sparkle frames from Sheet 3 Band 4 (Layer 5: y = 1.50+)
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
      spr.renderOrder = 420;
      this.group.add(spr);

      this.items.push({
        type: 'frames',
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

      if (it.fadeEnd) {
        const t = it.age / it.life;
        if (t > 0.65) {
          it.mat.opacity = Math.max(0, 1 - (t - 0.65) / 0.35);
        }
      }
    }
  }
}
