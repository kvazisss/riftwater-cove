import * as THREE from 'three';

export function canvasToPixelTexture(canvas, repeatX = 1, repeatY = 1) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.needsUpdate = true;
  return texture;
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
  // Probes ./<id>.png -> ./<id>.jpg -> ./<id>.jpeg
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
   * Draws image to an offscreen canvas and runs a 4-directional BFS flood-fill
   * seeded from image borders and grid divider lines.
   * Never performs global color replacement, preserving interior dark outlines,
   * eyes, and pure-black silhouettes.
   */
  static cleanSheet(img, sheetIndex) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const { canvas, ctx } = makeOffscreen(w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Pre-mask Sheet 3 white text header strips before flood-fill
    if (sheetIndex === 3) {
      this.maskSheet3Headers(ctx, w, h);
    }

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Sample corner & representative slate-blue background anchors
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
    ];

    if (sheetIndex === 1) {
      // Sheet 1 has dark slate grid lines (~22,30,41) + slate-blue cell interior (~46,56,68)
      anchors.push(samplePx(w * 0.008, h * 0.015));
      anchors.push([46, 56, 68]);
      anchors.push([22, 30, 41]);
    } else if (sheetIndex === 3) {
      // Sheet 3 has navy outer background (~20,24,36), panel bg (~33,44,62), and cell steel-slate (~55,72,96)
      anchors.push([33, 44, 62]);
      anchors.push([56, 73, 96]);
      anchors.push([51, 63, 85]);
    }

    // Sheet 2 bottom-band has subtle dark teal fish shadows ~20 RGB units from background (26,48,56),
    // so keep Sheet 2's flood tolerance tight around its uniform background (~16.5) for y >= 0.63*h,
    // and standard <= 30 elsewhere!
    const maxDistDefaultSq = 30 * 30;
    const maxDistSheet2ShadowSq = 16.5 * 16.5;

    const matchesBackground = (x, y, r, g, b) => {
      // Never erase pure neutral black (e.g., Sheet 1 Band 4 [0] black shark R=1,G=1,B=1)
      if (r < 12 && g < 12 && b < 14) return false;
      // Background & slate grid lines on all 3 sheets are cool slate-blue/teal (B > R + 6 and B >= G - 3)
      if (b < r + 6) return false;

      if (sheetIndex === 2) {
        const tolSq = y >= h * 0.63 ? maxDistSheet2ShadowSq : 25 * 25;
        for (let i = 0; i < 4; i++) {
          const [ar, ag, ab] = anchors[i];
          if (rgbDistSq(r, g, b, ar, ag, ab) <= tolSq) return true;
        }
        return false;
      }

      const tolSq = sheetIndex === 3 ? 25 * 25 : maxDistDefaultSq;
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
      // Protect Top-Left 4x2 Tile Block in Sheet 2 so water tiles keep their pixel water!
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

    // 1. Seed all 4 outer image borders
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

    // 2. Seed horizontal & vertical grid divider lines so closed cells flood-fill from their borders
    if (sheetIndex === 1) {
      // Detect horizontal & vertical dark slate grid lines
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
      // Seed just inside each cell band top/bottom borders in Sheet 3
      const bandSeedYs = [0.09, 0.20, 0.31, 0.405, 0.56, 0.67, 0.79, 0.89, 0.99];
      for (const yf of bandSeedYs) {
        const sy = Math.round(h * yf);
        for (let x = 0; x < w; x += 3) {
          trySeed(x, sy);
        }
      }
    }

    // 3. Run 4-directional BFS Flood-Fill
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

  // Masks horizontal white section titles & sub-labels on Sheet 3
  static maskSheet3Headers(ctx, w, h) {
    const strips = [
      [0, 0.087],        // "Fisherman Player Animations..." + "WALK DOWN / WALK UP..."
      [0.313, 0.398],    // "Fishing Bar, Icons, and HUD" + sub-headers
      [0.571, 0.662],    // "Inventory, Bait & Tackle Sprites" + sub-headers
      [0.794, 0.886],    // "Interactive VFX & Water Particles" + sub-headers
    ];
    for (const [y0f, y1f] of strips) {
      const y0 = Math.floor(h * y0f);
      const y1 = Math.ceil(h * y1f);
      ctx.clearRect(0, y0, w, y1 - y0);
    }
    // Also mask tiny coin denomination numbers ("1  5  10  ..  ...  ...") under HUD coins on Band 2 right
    ctx.clearRect(Math.floor(w * 0.785), Math.floor(h * 0.518), Math.ceil(w * 0.21), Math.ceil(h * 0.052));
  }

  // Removes any leftover isolated tiny white glyph specks (< 10x14, R,G,B > 220) outside badge boxes
  static filterSheet3TinyGlyphs(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const visited = new Uint8Array(w * h);
    const stack = [];

    // Protect Exclamation Popups, Level Up ribbons, and Spacebar/E badge areas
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

  /**
   * Connected-Component Bounding-Box Detection with Island Merging (<= mergeGap px).
   * Discards noise (< 4x4), sorts left-to-right (or row-major), and trims transparent padding.
   */
  static extractSpritesFromRect(
    sourceCanvas,
    rx,
    ry,
    rw,
    rh,
    {
      mergeGap = 2,
      minWidth = 4,
      minHeight = 4,
      sortMode = 'x', // 'x' | 'grid'
      rowTolerance = 28,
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
        if (data[p * 4 + 3] <= 24) continue;

        visited[p] = 1;
        stack.length = 0;
        stack.push(p);
        let minX = x, maxX = x, minY = y, maxY = y;

        while (stack.length > 0) {
          const cur = stack.pop();
          const cx = cur % w;
          const cy = (cur - cx) / w;

          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx > 0) {
            const nb = cur - 1;
            if (!visited[nb] && data[nb * 4 + 3] > 24) { visited[nb] = 1; stack.push(nb); }
          }
          if (cx < w - 1) {
            const nb = cur + 1;
            if (!visited[nb] && data[nb * 4 + 3] > 24) { visited[nb] = 1; stack.push(nb); }
          }
          if (cy > 0) {
            const nb = cur - w;
            if (!visited[nb] && data[nb * 4 + 3] > 24) { visited[nb] = 1; stack.push(nb); }
          }
          if (cy < h - 1) {
            const nb = cur + w;
            if (!visited[nb] && data[nb * 4 + 3] > 24) { visited[nb] = 1; stack.push(nb); }
          }
        }

        boxes.push({ minX, minY, maxX, maxY });
      }
    }

    // Iteratively merge islands whose bounding boxes are separated by <= mergeGap pixels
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

    // Discard tiny noise specks (< 4x4)
    boxes = boxes.filter((b) => {
      const bw = b.maxX - b.minX + 1;
      const bh = b.maxY - b.minY + 1;
      return !(bw < minWidth && bh < minHeight) && bw >= 3 && bh >= 3;
    });

    // Sort extracted bounding boxes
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
      return {
        canvas,
        texture: canvasToPixelTexture(canvas),
        dataUrl: canvas.toDataURL(),
        x: x0 + b.minX,
        y: y0 + b.minY,
        width: sw,
        height: sh,
      };
    });
  }

  // Direct sub-rectangle crop (trimmed or untrimmed, ideal for tiles and unified structures)
  static cropRect(sourceCanvas, rx, ry, rw, rh, trim = true, repeatX = 1, repeatY = 1) {
    const x0 = Math.max(0, Math.round(rx));
    const y0 = Math.max(0, Math.round(ry));
    const w = Math.min(sourceCanvas.width - x0, Math.round(rw));
    const h = Math.min(sourceCanvas.height - y0, Math.round(rh));
    const { canvas, ctx } = makeOffscreen(w, h);
    ctx.drawImage(sourceCanvas, x0, y0, w, h, 0, 0, w, h);

    if (!trim) {
      return {
        canvas,
        texture: canvasToPixelTexture(canvas, repeatX, repeatY),
        dataUrl: canvas.toDataURL(),
        width: w,
        height: h,
      };
    }

    const d = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 24) {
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
    return {
      canvas: tc,
      texture: canvasToPixelTexture(tc, repeatX, repeatY),
      dataUrl: tc.toDataURL(),
      width: tw,
      height: th,
    };
  }
}
