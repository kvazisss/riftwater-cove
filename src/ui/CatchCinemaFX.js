// Full-Screen 16-Bit Pixel-Art Rare Catch Cinema Engine
// Renders crisp 480x270 native pixel-art full-screen animations scaled cleanly across the viewport!
// 5 Distinct Themes: solar (Legendary/Celestial), chrono (Chrono/Ancient), eldritch (Mythic/Eldritch),
//                    paradox (Paradox Glitch), singularity (Singularity Supernova)

export class CatchCinemaFX {
  constructor() {
    this.overlay = document.getElementById('fullscreen-catch-cinema');
    this.canvas = document.getElementById('cinema-fx-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.elTopRibbon = document.getElementById('cinema-top-ribbon');
    this.elBottomRibbon = document.getElementById('cinema-bottom-ribbon');
    this.elCard = document.getElementById('cinema-center-card');
    this.elSprite = document.getElementById('cinema-fish-img');
    this.elTierTag = document.getElementById('cinema-tier-tag');
    this.elName = document.getElementById('cinema-fish-name');
    this.elStats = document.getElementById('cinema-fish-stats');

    this.active = false;
    this.timer = 0;
    this.duration = 3.4;
    this.theme = 'solar';
    this.accent = '#ffd166';
    this.particles = [];

    if (this.canvas) {
      this.canvas.width = 480;
      this.canvas.height = 270;
    }

    // Allow instant click/tap dismiss after brief 0.45s dramatic beat
    this.overlay?.addEventListener('mousedown', () => {
      if (this.active && this.timer > 0.45) this.hide();
    });
  }

  getThemeForRarity(rIdx) {
    if (rIdx >= 14) return { theme: 'singularity', accent: '#ffffff', sec: '#b86bff', bg: '#05030d', ribbon: '✦ SINGULARITY EVENT HORIZON ✦' };
    if (rIdx === 13) return { theme: 'paradox',     accent: '#ff47a3', sec: '#00f5ff', bg: '#11041a', ribbon: '◈ REALITY PARADOX DETECTED ◈' };
    if (rIdx === 12) return { theme: 'eldritch',    accent: '#b86bff', sec: '#3df2e6', bg: '#120621', ribbon: '✦ ELDRITCH ABYSSAL AWAKENING ✦' };
    if (rIdx === 11) return { theme: 'chrono',      accent: '#6ef0e8', sec: '#ffd166', bg: '#091a21', ribbon: '✦ CHRONO TIME FRACTURE ✦' };
    if (rIdx === 10) return { theme: 'solar',       accent: '#ffe57f', sec: '#ffffff', bg: '#211806', ribbon: '★ CELESTIAL RADIANCE ★' };
    if (rIdx >= 7)   return { theme: 'eldritch',    accent: '#ff5d73', sec: '#ffd166', bg: '#210711', ribbon: '★ MYTHIC LEVIATHAN HAUL! ★' };
    return                  { theme: 'solar',       accent: '#ffd166', sec: '#ff9f43', bg: '#1e1406', ribbon: '★ LEGENDARY CATCH! ★' };
  }

  trigger(item) {
    if (!this.overlay || !this.ctx || !item) return;
    const rIdx = item.rarityIndex || 0;
    if (rIdx < 6) return; // Full-screen cinema reserved for Legendary+ (Mythic, Ancient, Relic, Celestial..Singularity!)

    const cfg = this.getThemeForRarity(rIdx);
    this.theme = cfg.theme;
    this.accent = cfg.accent;
    this.secColor = cfg.sec;
    this.bgColor = cfg.bg;
    this.active = true;
    this.timer = 0;
    this.duration = rIdx >= 12 ? 4.0 : 3.4;

    if (this.elTopRibbon) this.elTopRibbon.textContent = cfg.ribbon;
    if (this.elBottomRibbon) this.elBottomRibbon.textContent = `${item.rarityName.toUpperCase()}  •  ${item.sizeShort}  •  CLICK OR SPACE TO CONTINUE`;
    if (this.elSprite) this.elSprite.src = item.sprite?.dataUrl || '';
    if (this.elTierTag) {
      const stars = '★'.repeat(Math.min(7, item.stars || 5));
      this.elTierTag.textContent = `${item.rarityName.toUpperCase()} ${stars}`;
    }
    if (this.elName) this.elName.textContent = item.name;
    if (this.elStats) {
      this.elStats.textContent = `${item.weightKg} KG  •  +${item.goldValue.toLocaleString()} G`;
    }

    this.overlay.style.setProperty('--cinema-accent', cfg.accent);
    this.overlay.style.setProperty('--cinema-sec', cfg.sec);
    this.overlay.className = `fullscreen-cinema theme-${cfg.theme}`;
    if (this.elCard) {
      this.elCard.classList.remove('cinema-pop');
      void this.elCard.offsetWidth;
      this.elCard.classList.add('cinema-pop');
    }

    // Seed crisp pixel-art burst particles across the 480x270 canvas
    this.particles = [];
    const count = rIdx >= 12 ? 85 : 56;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 45 + Math.random() * 190;
      this.particles.push({
        x: 240,
        y: 135,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: Math.random() > 0.65 ? 4 : 2,
        col: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? cfg.accent : cfg.sec,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  hide() {
    this.active = false;
    if (this.overlay) this.overlay.classList.add('hidden');
  }

  update(dt) {
    if (!this.active || !this.ctx) return;
    this.timer += dt;
    if (this.timer >= this.duration) {
      this.hide();
      return;
    }

    const ctx = this.ctx;
    const W = 480;
    const H = 270;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const t = this.timer;

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);

    // 1. Semi-opaque atmospheric retro backdrop with subtle scanlines
    ctx.fillStyle = this.bgColor;
    ctx.globalAlpha = Math.min(0.86, t * 4.5) * (t > this.duration - 0.35 ? Math.max(0, (this.duration - t) / 0.35) : 1);
    ctx.fillRect(0, 0, W, H);

    // 2. Theme-specific crisp full-screen 16-bit procedural pixel animation!
    if (this.theme === 'solar') {
      // Rotating 16-ray golden pixel sunburst across the entire viewport!
      const rays = 14;
      const rot = Math.floor(t * 14) * 0.06;
      for (let i = 0; i < rays; i++) {
        const a0 = rot + (i * Math.PI * 2) / rays;
        const a1 = a0 + (Math.PI / rays) * 0.72;
        ctx.fillStyle = i % 2 === 0 ? this.accent : this.secColor;
        ctx.globalAlpha = i % 2 === 0 ? 0.24 : 0.14;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * 320, cy + Math.sin(a0) * 320);
        ctx.lineTo(cx + Math.cos(a1) * 320, cy + Math.sin(a1) * 320);
        ctx.closePath();
        ctx.fill();
      }
      // Expanding golden pixel shockwave ring
      const ringR = Math.min(260, t * 340);
      ctx.globalAlpha = Math.max(0, 0.85 - t * 0.75);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.theme === 'chrono') {
      // Rotating concentric clockwork pixel rings + ticking hand rays!
      [64, 108, 156, 206].forEach((rad, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        const rot = Math.floor(t * 10) * 0.12 * dir;
        ctx.strokeStyle = idx % 2 === 0 ? this.accent : this.secColor;
        ctx.globalAlpha = 0.45 - idx * 0.06;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        // 12 clock ticks around each ring
        for (let k = 0; k < 12; k++) {
          const ang = rot + (k * Math.PI * 2) / 12;
          const x0 = Math.round(cx + Math.cos(ang) * (rad - 6));
          const y0 = Math.round(cy + Math.sin(ang) * (rad - 6));
          ctx.fillStyle = k % 3 === 0 ? '#ffffff' : this.secColor;
          ctx.fillRect(x0 - 1, y0 - 1, 3, 3);
        }
      });
    } else if (this.theme === 'eldritch') {
      // Pulsing abyssal vortex rings + blinking astral rune diamonds across the screen!
      for (let r = 0; r < 6; r++) {
        const rad = ((t * 95 + r * 46) % 270);
        ctx.strokeStyle = r % 2 === 0 ? this.accent : this.secColor;
        ctx.globalAlpha = Math.max(0, 0.55 - rad / 320);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rad * 1.25, rad * 0.82, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Corner arcane star glyphs
      ctx.globalAlpha = 0.72;
      for (let i = 0; i < 16; i++) {
        const ang = t * 0.6 + (i * Math.PI * 2) / 16;
        const rx = Math.round(cx + Math.cos(ang) * (135 + (i % 3) * 32));
        const ry = Math.round(cy + Math.sin(ang) * (88 + (i % 2) * 24));
        ctx.fillStyle = i % 2 === 0 ? this.secColor : this.accent;
        ctx.fillRect(rx - 3, ry - 1, 7, 2);
        ctx.fillRect(rx - 1, ry - 3, 2, 7);
      }
    } else if (this.theme === 'paradox') {
      // Full-screen retro RGB glitch scanlines + neon pixel tear bars!
      const stepSeed = Math.floor(t * 18);
      for (let s = 0; s < 18; s++) {
        const y = ((stepSeed * 37 + s * 41) % H);
        const w = 40 + ((s * 53 + stepSeed * 19) % 180);
        const x = ((s * 97 + stepSeed * 71) % (W - w));
        ctx.fillStyle = s % 3 === 0 ? '#00f5ff' : s % 3 === 1 ? '#ff47a3' : '#ffe57f';
        ctx.globalAlpha = 0.42;
        ctx.fillRect(x, y, w, s % 4 === 0 ? 4 : 2);
      }
      // Crisp neon wireframe diamond grid
      ctx.strokeStyle = '#00f5ff';
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 2;
      for (let d = 40; d <= 220; d += 45) {
        const pulse = d + ((Math.floor(t * 16) * 6) % 45);
        ctx.beginPath();
        ctx.moveTo(cx, cy - pulse * 0.6);
        ctx.lineTo(cx + pulse, cy);
        ctx.lineTo(cx, cy + pulse * 0.6);
        ctx.lineTo(cx - pulse, cy);
        ctx.closePath();
        ctx.stroke();
      }
    } else if (this.theme === 'singularity') {
      // Gravitational lensing collapse -> blazing white-gold & violet pixel supernova!
      const burstT = Math.min(1, t / 0.35);
      const ringR = burstT < 1 ? (1 - burstT) * 190 + 28 : Math.min(280, 28 + (t - 0.35) * 290);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating galactic spiral arms of pixel stars!
      ctx.globalAlpha = 0.78;
      for (let arm = 0; arm < 4; arm++) {
        for (let k = 1; k <= 18; k++) {
          const dist = k * 13;
          const ang = arm * (Math.PI / 2) + k * 0.24 - t * 2.1;
          const sx = Math.round(cx + Math.cos(ang) * dist * 1.35);
          const sy = Math.round(cy + Math.sin(ang) * dist * 0.75);
          ctx.fillStyle = k % 3 === 0 ? '#ffffff' : k % 2 === 0 ? '#ffd166' : '#b86bff';
          ctx.fillRect(sx, sy, k % 4 === 0 ? 4 : 2, k % 4 === 0 ? 4 : 2);
        }
      }
    }

    // 3. Crisp pixel burst particles radiating across the full screen!
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.975;
      p.vy *= 0.975;
      const blink = Math.sin(t * 14 + p.phase) > -0.35;
      if (!blink) continue;
      ctx.globalAlpha = Math.max(0, 1 - t / this.duration);
      ctx.fillStyle = p.col;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }

    // 4. Initial white 16-bit impact flash (first 0.16s)
    if (t < 0.16) {
      ctx.globalAlpha = (1 - t / 0.16) * 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalAlpha = 1;
  }
}
