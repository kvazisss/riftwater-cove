import * as THREE from 'three';
import { PixelArtEnhancer } from './PixelArtEnhancer.js';

export function canvasToPixelTexture(canvas, repeatX = 1, repeatY = 1, applyTexelInset = true) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  } else if (applyTexelInset && canvas.width >= 8 && canvas.height >= 8) {
    // 0.5px UV texel inset prevents edge bleeding / adjacent sprite halos under WebGL sampling
    const dx = 0.5 / canvas.width;
    const dy = 0.5 / canvas.height;
    texture.offset.set(dx, dy);
    texture.repeat.set((canvas.width - 1) / canvas.width, (canvas.height - 1) / canvas.height);
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * Unifies ANY sprite to the EXACT virtual pixel grid (36 px/unit matching our 960x540 HD pixel-art buffer!)
 * AND applies a cohesive Riftwater Cove color-grade & unified deep coastal-slate outline (#1c262d)
 * so EVERY sprite (Sheet 1/2/3 + Extra PNGs + Pier + Underwater Props) looks drawn by ONE single artist!
 */
export function quantizeSpriteToPPU(spr, heightWorld, ppu = 36) {
  if (!spr || !spr.canvas || !heightWorld) return spr;
  const targetH = Math.max(8, Math.round(heightWorld * ppu));
  const cacheKey = `_uh${targetH}`;
  if (spr[cacheKey]) return spr[cacheKey];

  const useNativeSize = spr.height <= targetH * 1.12;
  const outH = useNativeSize ? spr.height : targetH;
  const outW = useNativeSize
    ? spr.width
    : Math.max(8, Math.round(targetH * (spr.width / Math.max(1, spr.height))));

  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(spr.canvas, 0, 0, spr.width, spr.height, 0, 0, outW, outH);

  // Unified binary alpha + cohesive Riftwater Cove outline & color-temperature harmonization!
  const img = ctx.getImageData(0, 0, outW, outH);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 120) {
      d[i + 3] = 0;
      continue;
    }
    d[i + 3] = 255;

    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];
    const lum = (r * 299 + g * 587 + b * 114) / 1000;

    // 1. Lift harsh pitch-black outlines into unified deep coastal slate-umber (#1c262d)
    if (lum < 48) {
      const t = 1 - lum / 48;
      r = Math.round(r * (1 - t * 0.55) + 28 * (t * 0.55));
      g = Math.round(g * (1 - t * 0.55) + 38 * (t * 0.55));
      b = Math.round(b * (1 - t * 0.55) + 45 * (t * 0.55));
    } else {
      // 2. Harmonize contrast & saturation into ONE cohesive warm-sunlit / cool-shadow coastal gamut
      const avg = (r + g + b) / 3;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      if (sat > 0.58) {
        const pull = (sat - 0.58) * 0.28;
        r = Math.round(r + (avg - r) * pull);
        g = Math.round(g + (avg - g) * pull);
        b = Math.round(b + (avg - b) * pull);
      }
      // Subtle coastal atmosphere unity (cool-teal shadow bias + gentle warm highlight cohesion)
      if (lum < 125) {
        b = Math.min(255, b + 5);
        g = Math.min(255, g + 2);
      } else if (lum > 180) {
        r = Math.min(255, r + 3);
        g = Math.min(255, g + 2);
      }
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);

  const qSpr = {
    canvas: c,
    texture: canvasToPixelTexture(c, 1, 1, true),
    width: outW,
    height: outH,
    dataUrl: spr.dataUrl,
  };
  spr[cacheKey] = qSpr;
  return qSpr;
}

function makeOffscreen(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function rgbDistSq(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

export class SpriteAtlasSlicer {
  static async loadImageWithFallback(baseName) {
    const exts = ['png', 'jpg', 'jpeg'];
    for (const ext of exts) {
      const url = `./${baseName}.${ext}`;
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`Failed ${url}`));
          el.src = url;
        });
        if (img && img.naturalWidth > 0) return img;
      } catch {
        // Try next extension
      }
    }
    return null;
  }

  static async loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  /**
   * Cleans an entire sprite sheet via 4-directional BFS flood-fill from borders and grid lines,
   * preserving dark outlines and interior colors while removing the slate-blue sheet background.
   */
  static cleanSheet(img, sheetIndex) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const { canvas, ctx } = makeOffscreen(w, h);
    ctx.drawImage(img, 0, 0, w, h);

    if (sheetIndex === 3) {
      this.maskSheet3Headers(ctx, w, h);
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const samplePx = (sx, sy) => {
      const cx = Math.max(0, Math.min(w - 1, Math.round(sx)));
      const cy = Math.max(0, Math.min(h - 1, Math.round(sy)));
      const idx = (cy * w + cx) * 4;
      return [data[idx], data[idx + 1], data[idx + 2]];
    };

    const anchors = [
      samplePx(2, 2),
      samplePx(w - 3, 2),
      samplePx(2, h - 3),
      samplePx(w - 3, h - 3),
      samplePx(w * 0.5, 2),
      samplePx(2, h * 0.45),
      samplePx(w - 3, h * 0.45),
    ];

    if (sheetIndex === 1) {
      anchors.push(samplePx(w * 0.008, h * 0.015));
      anchors.push([46, 56, 68]);
      anchors.push([22, 30, 41]);
    } else if (sheetIndex === 3) {
      anchors.push([33, 44, 62]);
      anchors.push([56, 73, 96]);
      anchors.push([51, 63, 85]);
    }

    const maxDistSheet1Sq = 26 * 26;
    const maxDistSheet2UpperSq = 23 * 23;
    const maxDistSheet2ShadowSq = 16.5 * 16.5;
    const maxDistSheet3Sq = 25 * 25;

    const matchesBackground = (x, y, r, g, b) => {
      // Never erase dark pixel-art outlines or pure black silhouettes
      if (r < 18 && g < 24 && b < 32) return false;

      if (sheetIndex === 2) {
        const isShadowBand = y >= h * 0.63;
        // Protect green foliage (G >= B - 2), warm timber/earth (R >= B - 10), and dark outlines (g < 30)
        if (g < 30 || b < g + 3 || b < r + 11) return false;
        const tolSq = isShadowBand ? maxDistSheet2ShadowSq : maxDistSheet2UpperSq;
        for (let i = 0; i < 7; i++) {
          const [ar, ag, ab] = anchors[i];
          if (rgbDistSq(r, g, b, ar, ag, ab) <= tolSq) return true;
        }
        return false;
      }

      if (b < g + 4 || b < r + 9) return false;

      const tolSq = sheetIndex === 3 ? maxDistSheet3Sq : maxDistSheet1Sq;
      for (let i = 0; i < anchors.length; i++) {
        const [ar, ag, ab] = anchors[i];
        if (rgbDistSq(r, g, b, ar, ag, ab) <= tolSq) return true;
      }
      return false;
    };

    const total = w * h;
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const trySeed = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const p = y * w + x;
      if (visited[p]) return;
      const idx = p * 4;
      if (sheetIndex === 2 && x >= w * 0.011 && x <= w * 0.311 && y >= h * 0.017 && y <= h * 0.242) {
        return;
      }
      if (data[idx + 3] === 0) {
        visited[p] = 1;
        queue[qTail++] = p;
        return;
      }
      if (matchesBackground(x, y, data[idx], data[idx + 1], data[idx + 2])) {
        visited[p] = 1;
        data[idx + 3] = 0;
        queue[qTail++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x, 0);
      trySeed(x, 1);
      trySeed(x, h - 1);
      trySeed(x, h - 2);
    }
    for (let y = 0; y < h; y++) {
      trySeed(0, y);
      trySeed(1, y);
      trySeed(w - 1, y);
      trySeed(w - 2, y);
    }

    if (sheetIndex === 1) {
      for (let y = 0; y < h; y++) {
        let gridHits = 0;
        for (let x = 8; x < w; x += 24) {
          const i = (y * w + x) * 4;
          if (data[i] < 38 && data[i + 1] < 46 && data[i + 2] < 58 && data[i + 2] > data[i] + 6) gridHits++;
        }
        if (gridHits > w / 36) {
          for (let x = 0; x < w; x++) {
            trySeed(x, y);
            trySeed(x, y - 1);
            trySeed(x, y + 1);
          }
        }
      }
      for (let x = 0; x < w; x++) {
        let gridHits = 0;
        for (let y = 8; y < h; y += 24) {
          const i = (y * w + x) * 4;
          if (data[i] < 38 && data[i + 1] < 46 && data[i + 2] < 58 && data[i + 2] > data[i] + 6) gridHits++;
        }
        if (gridHits > h / 40) {
          for (let y = 0; y < h; y++) {
            trySeed(x, y);
            trySeed(x - 1, y);
            trySeed(x + 1, y);
          }
        }
      }
    } else if (sheetIndex === 3) {
      const bandSeedYs = [0.09, 0.20, 0.31, 0.405, 0.56, 0.67, 0.79, 0.89, 0.99];
      for (const yf of bandSeedYs) {
        const sy = Math.round(h * yf);
        for (let x = 0; x < w; x += 3) {
          trySeed(x, sy);
        }
      }
    }

    while (qHead < qTail) {
      const p = queue[qHead++];
      const x = p % w;
      const y = (p - x) / w;

      if (x > 0) trySeed(x - 1, y);
      if (x < w - 1) trySeed(x + 1, y);
      if (y > 0) trySeed(x, y - 1);
      if (y < h - 1) trySeed(x, y + 1);
    }

    ctx.putImageData(imgData, 0, 0);

    if (sheetIndex === 3) {
      this.filterSheet3TinyGlyphs(canvas);
    }

    return canvas;
  }

  /**
   * Deep Per-Sprite Artifact Cleaner:
   * 1. Removes ALL floating JPEG dust/ringing specks around sprites (disconnected islands < max(16px, 2.5% of main body))
   * 2. Prunes 1px JPEG slate-blue spurs/warts sticking out from outlines
   * 3. Seals any tiny enclosed interior pinholes (<= 24px) inside sprite silhouettes
   * 4. Neutralizes bluish JPEG chroma fringe on outer border pixels without ever darkening floating noise!
   */
  static purifyIndividualSprite(canvas, { keepMultiPart = false, preserveSoftGlow = false } = {}) {
    const w = canvas.width;
    const h = canvas.height;
    if (w < 4 || h < 4) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const total = w * h;

    // Step 1: 8-Connected Component Despeckling (Vaporizes all floating JPEG ringing specks!)
    const visited = new Uint8Array(total);
    const components = [];
    const stack = [];

    for (let p = 0; p < total; p++) {
      if (visited[p] || d[p * 4 + 3] <= 32) continue;
      visited[p] = 1;
      stack.length = 0;
      stack.push(p);
      const pixels = [];

      while (stack.length > 0) {
        const cur = stack.pop();
        pixels.push(cur);
        const cx = cur % w;
        const cy = (cur - cx) / w;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= w) continue;
            const nb = ny * w + nx;
            if (!visited[nb] && d[nb * 4 + 3] > 32) {
              visited[nb] = 1;
              stack.push(nb);
            }
          }
        }
      }
      components.push(pixels);
    }

    if (components.length > 1) {
      components.sort((a, b) => b.length - a.length);
      const maxArea = components[0].length;
      for (let cIdx = 1; cIdx < components.length; cIdx++) {
        const comp = components[cIdx];
        // When keepMultiPart is false, keep ONLY the single primary sprite silhouette (100% zero stray islands!)
        if (!keepMultiPart || comp.length < Math.max(8, Math.round(maxArea * 0.015))) {
          for (const pxIdx of comp) {
            d[pxIdx * 4 + 3] = 0;
          }
        }
      }
    }

    if (preserveSoftGlow) {
      ctx.putImageData(imgData, 0, 0);
      return;
    }

    // Step 2: Prune 1px Slate-Blue JPEG Warts/Barnacles protruding from sprite outlines (2 passes)
    for (let pass = 0; pass < 2; pass++) {
      const snap = new Uint8ClampedArray(d);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          if (snap[idx + 3] === 0) continue;

          let n4 = 0;
          if (x > 0 && snap[(y * w + (x - 1)) * 4 + 3] > 32) n4++;
          if (x < w - 1 && snap[(y * w + (x + 1)) * 4 + 3] > 32) n4++;
          if (y > 0 && snap[((y - 1) * w + x) * 4 + 3] > 32) n4++;
          if (y < h - 1 && snap[((y + 1) * w + x) * 4 + 3] > 32) n4++;

          const r = snap[idx], g = snap[idx + 1], b = snap[idx + 2];
          // Isolated tip (0 or 1 cardinal neighbor) OR slate-blue halo wart (<= 2 neighbors and strongly slate-blue)
          if (n4 === 0 || (n4 <= 1 && b >= g && b > r + 6) || (n4 <= 2 && b > g + 7 && b > r + 16 && r < 68 && b < 105)) {
            d[idx + 3] = 0;
          }
        }
      }
    }

    // Step 3: Seal tiny enclosed interior pinholes (<= 24px) that do not touch the sprite canvas border
    const visHole = new Uint8Array(total);
    for (let p = 0; p < total; p++) {
      if (visHole[p] || d[p * 4 + 3] > 32) continue;
      visHole[p] = 1;
      stack.length = 0;
      stack.push(p);
      const holePixels = [];
      let touchesBorder = false;
      let sumR = 0, sumG = 0, sumB = 0, borderNeighbors = 0;

      while (stack.length > 0) {
        const cur = stack.pop();
        holePixels.push(cur);
        const cx = cur % w;
        const cy = (cur - cx) / w;
        if (cx === 0 || cx === w - 1 || cy === 0 || cy === h - 1) touchesBorder = true;

        const nbs = [
          cx > 0 ? cur - 1 : -1,
          cx < w - 1 ? cur + 1 : -1,
          cy > 0 ? cur - w : -1,
          cy < h - 1 ? cur + w : -1,
        ];
        for (const nb of nbs) {
          if (nb < 0) continue;
          if (d[nb * 4 + 3] > 128) {
            sumR += d[nb * 4];
            sumG += d[nb * 4 + 1];
            sumB += d[nb * 4 + 2];
            borderNeighbors++;
          } else if (!visHole[nb]) {
            visHole[nb] = 1;
            stack.push(nb);
          }
        }
      }

      if (!touchesBorder && holePixels.length <= 24 && borderNeighbors > 0) {
        const fillR = Math.round(sumR / borderNeighbors);
        const fillG = Math.round(sumG / borderNeighbors);
        const fillB = Math.round(sumB / borderNeighbors);
        for (const hp of holePixels) {
          d[hp * 4] = fillR;
          d[hp * 4 + 1] = fillG;
          d[hp * 4 + 2] = fillB;
          d[hp * 4 + 3] = 255;
        }
      }
    }

    // Step 4: Neutralize any remaining blue JPEG chroma tint on clean outer outline pixels
    const finalSnap = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (finalSnap[idx + 3] === 0) continue;
        const isEdge =
          x === 0 || x === w - 1 || y === 0 || y === h - 1 ||
          finalSnap[(y * w + (x - 1)) * 4 + 3] === 0 ||
          finalSnap[(y * w + (x + 1)) * 4 + 3] === 0 ||
          finalSnap[((y - 1) * w + x) * 4 + 3] === 0 ||
          finalSnap[((y + 1) * w + x) * 4 + 3] === 0;
        if (!isEdge) continue;

        const r = finalSnap[idx], g = finalSnap[idx + 1], b = finalSnap[idx + 2];
        if (b > g + 6 && b > r + 14 && b < 105 && r < 65) {
          // Pull slate-blue outline back to a clean neutral dark charcoal pixel outline
          d[idx] = Math.min(28, r);
          d[idx + 1] = Math.min(32, Math.round(g * 0.72));
          d[idx + 2] = Math.min(32, Math.round(g * 0.72));
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  static maskSheet3Headers(ctx, w, h) {
    const strips = [
      [0, 0.087],
      [0.313, 0.398],
      [0.571, 0.662],
      [0.794, 0.886],
    ];
    for (const [y0f, y1f] of strips) {
      const y0 = Math.floor(h * y0f);
      const y1 = Math.ceil(h * y1f);
      ctx.clearRect(0, y0, w, y1 - y0);
    }
    ctx.clearRect(Math.floor(w * 0.785), Math.floor(h * 0.518), Math.ceil(w * 0.21), Math.ceil(h * 0.052));
  }

  static filterSheet3TinyGlyphs(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const visited = new Uint8Array(w * h);
    const stack = [];

    const isProtectedBadgeArea = (x, y) => {
      const xf = x / w;
      const yf = y / h;
      if (yf >= 0.39 && yf <= 0.57 && xf >= 0.40 && xf <= 0.77) return true;
      if (yf >= 0.88 && yf <= 0.99 && xf >= 0.80 && xf <= 0.90) return true;
      return false;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (visited[p]) continue;
        const idx = p * 4;
        if (data[idx + 3] < 25) continue;

        visited[p] = 1;
        stack.length = 0;
        stack.push(p);
        const pixels = [p];
        let minX = x, maxX = x, minY = y, maxY = y;
        let brightCount = 0;

        while (stack.length > 0) {
          const cur = stack.pop();
          const cx = cur % w;
          const cy = (cur - cx) / w;
          const ci = cur * 4;
          if (data[ci] > 215 && data[ci + 1] > 215 && data[ci + 2] > 215) brightCount++;

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const neighbors = [
            cx > 0 ? cur - 1 : -1,
            cx < w - 1 ? cur + 1 : -1,
            cy > 0 ? cur - w : -1,
            cy < h - 1 ? cur + w : -1,
          ];
          for (const nb of neighbors) {
            if (nb >= 0 && !visited[nb] && data[nb * 4 + 3] >= 25) {
              visited[nb] = 1;
              stack.push(nb);
              pixels.push(nb);
            }
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (
          bw < 10 &&
          bh < 14 &&
          brightCount / pixels.length > 0.55 &&
          !isProtectedBadgeArea(minX, minY)
        ) {
          for (const pxIdx of pixels) {
            data[pxIdx * 4 + 3] = 0;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  static extractSpritesFromRect(
    sourceCanvas,
    rx,
    ry,
    rw,
    rh,
    {
      mergeGap = 2,
      minWidth = 6,
      minHeight = 6,
      sortMode = 'x',
      rowTolerance = 28,
      keepMultiPart = false,
      preserveSoftGlow = false,
    } = {}
  ) {
    const x0 = Math.max(0, Math.round(rx));
    const y0 = Math.max(0, Math.round(ry));
    const w = Math.min(sourceCanvas.width - x0, Math.round(rw));
    const h = Math.min(sourceCanvas.height - y0, Math.round(rh));
    if (w <= 0 || h <= 0) return [];

    const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(x0, y0, w, h);
    const data = imgData.data;

    const visited = new Uint8Array(w * h);
    const stack = [];
    let boxes = [];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (visited[p]) continue;
        if (data[p * 4 + 3] <= 32) continue;

        visited[p] = 1;
        stack.length = 0;
        stack.push(p);
        let minX = x, maxX = x, minY = y, maxY = y;
        let pixelCount = 0;

        while (stack.length > 0) {
          const cur = stack.pop();
          pixelCount++;
          const cx = cur % w;
          const cy = (cur - cx) / w;

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx > 0) {
            const nb = cur - 1;
            if (!visited[nb] && data[nb * 4 + 3] > 32) { visited[nb] = 1; stack.push(nb); }
          }
          if (cx < w - 1) {
            const nb = cur + 1;
            if (!visited[nb] && data[nb * 4 + 3] > 32) { visited[nb] = 1; stack.push(nb); }
          }
          if (cy > 0) {
            const nb = cur - w;
            if (!visited[nb] && data[nb * 4 + 3] > 32) { visited[nb] = 1; stack.push(nb); }
          }
          if (cy < h - 1) {
            const nb = cur + w;
            if (!visited[nb] && data[nb * 4 + 3] > 32) { visited[nb] = 1; stack.push(nb); }
          }
        }

        // Ignore tiny JPEG background dust specks before island merging so dust never merges into real sprites!
        if (pixelCount >= (keepMultiPart ? 4 : 14)) {
          boxes.push({ minX, minY, maxX, maxY });
        }
      }
    }

    let merged = true;
    while (merged) {
      merged = false;
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const sepX = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX) - 1);
          const sepY = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY) - 1);
          if (sepX <= mergeGap && sepY <= mergeGap) {
            a.minX = Math.min(a.minX, b.minX);
            a.minY = Math.min(a.minY, b.minY);
            a.maxX = Math.max(a.maxX, b.maxX);
            a.maxY = Math.max(a.maxY, b.maxY);
            boxes.splice(j, 1);
            merged = true;
            break;
          }
        }
        if (merged) break;
      }
    }

    boxes = boxes.filter((b) => {
      const bw = b.maxX - b.minX + 1;
      const bh = b.maxY - b.minY + 1;
      return !(bw < minWidth && bh < minHeight) && bw >= 4 && bh >= 4;
    });

    if (sortMode === 'grid') {
      boxes.sort((a, b) => {
        const cyA = (a.minY + a.maxY) * 0.5;
        const cyB = (b.minY + b.maxY) * 0.5;
        if (Math.abs(cyA - cyB) > rowTolerance) return cyA - cyB;
        return a.minX - b.minX;
      });
    } else {
      boxes.sort((a, b) => a.minX - b.minX);
    }

    return boxes.map((b) => {
      const sw = b.maxX - b.minX + 1;
      const sh = b.maxY - b.minY + 1;
      const { canvas, ctx: sctx } = makeOffscreen(sw, sh);
      sctx.drawImage(sourceCanvas, x0 + b.minX, y0 + b.minY, sw, sh, 0, 0, sw, sh);
      this.purifyIndividualSprite(canvas, { keepMultiPart, preserveSoftGlow });
      const hdCanvas = PixelArtEnhancer.enhanceSprite(canvas, {
        upscale2x: false,
        thinOutlines: !preserveSoftGlow,
        defringeWhite: !preserveSoftGlow,
        preserveSoftGlow,
      });
      return {
        canvas: hdCanvas,
        texture: canvasToPixelTexture(hdCanvas),
        dataUrl: hdCanvas.toDataURL(),
        x: x0 + b.minX,
        y: y0 + b.minY,
        width: hdCanvas.width,
        height: hdCanvas.height,
      };
    });
  }

  static cropRect(
    sourceCanvas,
    rx,
    ry,
    rw,
    rh,
    trim = true,
    repeatX = 1,
    repeatY = 1,
    { purify = true, keepMultiPart = false, preserveSoftGlow = false, enhanceHD = true } = {}
  ) {
    const x0 = Math.max(0, Math.round(rx));
    const y0 = Math.max(0, Math.round(ry));
    const w = Math.min(sourceCanvas.width - x0, Math.round(rw));
    const h = Math.min(sourceCanvas.height - y0, Math.round(rh));
    const { canvas, ctx } = makeOffscreen(w, h);
    ctx.drawImage(sourceCanvas, x0, y0, w, h, 0, 0, w, h);

    if (!trim) {
      if (purify && repeatX === 1 && repeatY === 1) {
        this.purifyIndividualSprite(canvas, { keepMultiPart: true, preserveSoftGlow });
      }
      const outC =
        enhanceHD && purify && repeatX === 1 && repeatY === 1
          ? PixelArtEnhancer.enhanceSprite(canvas, {
              upscale2x: false,
              thinOutlines: !preserveSoftGlow,
              defringeWhite: !preserveSoftGlow,
              preserveSoftGlow,
            })
          : canvas;
      return {
        canvas: outC,
        texture: canvasToPixelTexture(outC, repeatX, repeatY),
        dataUrl: outC.toDataURL(),
        width: outC.width,
        height: outC.height,
      };
    }

    // Purify BEFORE trimming bounding box so stray floating JPEG specks don't bloat the bounding box!
    if (purify) {
      this.purifyIndividualSprite(canvas, { keepMultiPart, preserveSoftGlow });
    }

    const d = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 32) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX) {
      return {
        canvas,
        texture: canvasToPixelTexture(canvas, repeatX, repeatY),
        dataUrl: canvas.toDataURL(),
        width: w,
        height: h,
      };
    }
    const tw = maxX - minX + 1;
    const th = maxY - minY + 1;
    const { canvas: tc, ctx: tctx } = makeOffscreen(tw, th);
    tctx.drawImage(canvas, minX, minY, tw, th, 0, 0, tw, th);

    const outC =
      enhanceHD && purify
        ? PixelArtEnhancer.enhanceSprite(tc, {
            upscale2x: false,
            thinOutlines: !preserveSoftGlow,
            defringeWhite: !preserveSoftGlow,
            preserveSoftGlow,
          })
        : tc;

    return {
      canvas: outC,
      texture: canvasToPixelTexture(outC, repeatX, repeatY),
      dataUrl: outC.toDataURL(),
      width: outC.width,
      height: outC.height,
    };
  }
}
