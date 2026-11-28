/**
 * 32-Bit HD Pixel-Art Sprite Enhancer
 * Transforms raw JPEG-sliced sprites into crisp, artifact-free 32-bit studio pixel art:
 * 1. Strips white, grey, and slate-blue JPEG anti-aliasing halos along transparent boundaries.
 * 2. Thins fat 2-3px pitch-black JPEG outlines into sleek 1px chromatic dark outlines tinted by adjacent fill colors.
 * 3. Applies true EPX / Scale2x edge-preserving 2x pixel-art upscaling for sharp diagonals without blur.
 * 4. Applies subtle 32-bit sunlight warmth & vibrancy boost so sprites match hand-crafted HD pixel art.
 */

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function colorDistSq(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr + dg * dg + db * db;
}

/**
 * Checks whether a pixel is an exterior dark outline pixel (very low luminance).
 */
function isDarkOutline(r, g, b) {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const maxC = Math.max(r, g, b);
  return lum < 44 && maxC < 58;
}

/**
 * Checks whether an edge pixel is an unwanted JPEG white/grey/slate-blue halo fringe.
 */
function isUnwantedHalo(r, g, b, a) {
  if (a < 150) return true;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC - minC;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  // Slate-blue sheet background bleed
  if (b > g + 5 && b > r + 12 && r < 72 && b < 118) return true;
  // Pale whitish/greyish JPEG ringing halo along dark outlines
  if (lum > 175 && sat < 26) return true;
  return false;
}

export class PixelArtEnhancer {
  /**
   * Enhances a sprite canvas in-place or returns a crisp 2x 32-bit HD canvas.
   */
  static enhanceSprite(
    sourceCanvas,
    {
      upscale2x = true,
      thinOutlines = true,
      defringeWhite = true,
      preserveSoftGlow = false,
      vibrancy = 1.09,
    } = {}
  ) {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (sw < 4 || sh < 4) return sourceCanvas;

    const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const srcImg = srcCtx.getImageData(0, 0, sw, sh);
    const d = new Uint8ClampedArray(srcImg.data);

    // -------------------------------------------------------------------------
    // PASS 1: Strip Semi-Transparent & White/Slate JPEG Boundary Halos
    // -------------------------------------------------------------------------
    if (!preserveSoftGlow) {
      const snap1 = new Uint8ClampedArray(d);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const idx = (y * sw + x) * 4;
          const a = snap1[idx + 3];
          if (a === 0) continue;

          // Hard-quantize soft JPEG alpha edges so sprites never show ghostly fringes
          if (a < 145) {
            d[idx + 3] = 0;
            continue;
          }

          let touchesTrans = false;
          if (x === 0 || x === sw - 1 || y === 0 || y === sh - 1) {
            touchesTrans = true;
          } else {
            if (
              snap1[(y * sw + (x - 1)) * 4 + 3] < 145 ||
              snap1[(y * sw + (x + 1)) * 4 + 3] < 145 ||
              snap1[((y - 1) * sw + x) * 4 + 3] < 145 ||
              snap1[((y + 1) * sw + x) * 4 + 3] < 145
            ) {
              touchesTrans = true;
            }
          }

          if (touchesTrans) {
            const r = snap1[idx], g = snap1[idx + 1], b = snap1[idx + 2];
            if (defringeWhite && isUnwantedHalo(r, g, b, a)) {
              // Check if adjacent to a dark interior outline pixel -> if so, this white/pale pixel is pure JPEG ringing!
              let nearDark = false;
              let nearBright = false;
              for (let dy = -1; dy <= 1; dy++) {
                const ny = y + dy;
                if (ny < 0 || ny >= sh) continue;
                for (let dx = -1; dx <= 1; dx++) {
                  if (dx === 0 && dy === 0) continue;
                  const nx = x + dx;
                  if (nx < 0 || nx >= sw) continue;
                  const ni = (ny * sw + nx) * 4;
                  if (snap1[ni + 3] < 145) continue;
                  const nLum = 0.299 * snap1[ni] + 0.587 * snap1[ni + 1] + 0.114 * snap1[ni + 2];
                  if (nLum < 65) nearDark = true;
                  if (nLum > 190) nearBright = true;
                }
              }
              // Only strip white edge if it's bordering dark outline (not an intentionally white cloud/foam/skull!)
              if (nearDark && !nearBright) {
                d[idx + 3] = 0;
                continue;
              }
              // Always strip slate-blue ringing on edges
              if (b > g + 5 && b > r + 12 && r < 72 && b < 118) {
                d[idx + 3] = 0;
                continue;
              }
            }
            d[idx + 3] = 255;
          } else {
            d[idx + 3] = 255;
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // PASS 2: Smart Outline Thinning & Chromatic Harmonization
    // Converts fat 2-3px black outlines into crisp 1px colored studio pixel outlines!
    // -------------------------------------------------------------------------
    if (thinOutlines && !preserveSoftGlow) {
      const snap2 = new Uint8ClampedArray(d);
      // Compute distance-from-transparency (1 = outer boundary, 2 = second ring inward)
      const edgeRing = new Uint8Array(sw * sh);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const p = y * sw + x;
          if (snap2[p * 4 + 3] === 0) continue;
          const isRing1 =
            x === 0 || x === sw - 1 || y === 0 || y === sh - 1 ||
            snap2[(p - 1) * 4 + 3] === 0 ||
            snap2[(p + 1) * 4 + 3] === 0 ||
            snap2[(p - sw) * 4 + 3] === 0 ||
            snap2[(p + sw) * 4 + 3] === 0;
          if (isRing1) edgeRing[p] = 1;
        }
      }
      for (let y = 1; y < sh - 1; y++) {
        for (let x = 1; x < sw - 1; x++) {
          const p = y * sw + x;
          if (snap2[p * 4 + 3] === 0 || edgeRing[p] === 1) continue;
          if (
            edgeRing[p - 1] === 1 ||
            edgeRing[p + 1] === 1 ||
            edgeRing[p - sw] === 1 ||
            edgeRing[p + sw] === 1
          ) {
            edgeRing[p] = 2;
          }
        }
      }

      // Helper to sample average chromatic fill color from nearby non-dark interior pixels
      const sampleFillColor = (cx, cy, rad) => {
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let dy = -rad; dy <= rad; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= sh) continue;
          for (let dx = -rad; dx <= rad; dx++) {
            const nx = cx + dx;
            if (nx < 0 || nx >= sw) continue;
            const ni = (ny * sw + nx) * 4;
            if (snap2[ni + 3] < 200) continue;
            const nr = snap2[ni], ng = snap2[ni + 1], nb = snap2[ni + 2];
            if (!isDarkOutline(nr, ng, nb)) {
              sr += nr; sg += ng; sb += nb; cnt++;
            }
          }
        }
        return cnt > 0 ? [sr / cnt, sg / cnt, sb / cnt] : null;
      };

      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const p = y * sw + x;
          const ring = edgeRing[p];
          if (ring === 0) continue;
          const idx = p * 4;
          const r = snap2[idx], g = snap2[idx + 1], b = snap2[idx + 2];
          if (!isDarkOutline(r, g, b)) continue;

          if (ring === 2) {
            // Second ring of a fat black outline: replace with rich shaded fill color (thins 2-3px black outline -> crisp 1px!)
            const fill = sampleFillColor(x, y, 2);
            if (fill) {
              d[idx] = clampByte(fill[0] * 0.56);
              d[idx + 1] = clampByte(fill[1] * 0.56);
              d[idx + 2] = clampByte(fill[2] * 0.58);
            }
          } else if (ring === 1) {
            // Outermost 1px silhouette outline: harmonize from stark #000 into warm/cool chromatic dark ink!
            const fill = sampleFillColor(x, y, 3);
            if (fill) {
              d[idx] = clampByte(r * 0.42 + fill[0] * 0.24);
              d[idx + 1] = clampByte(g * 0.42 + fill[1] * 0.24);
              d[idx + 2] = clampByte(b * 0.42 + fill[2] * 0.25);
            }
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // PASS 3: Subtle 32-Bit Color Vibrancy & Top-Left Micro-Lighting Polish
    // -------------------------------------------------------------------------
    if (!preserveSoftGlow && vibrancy !== 1.0) {
      for (let y = 0; y < sh; y++) {
        const topLight = 1.0 + (0.5 - y / Math.max(1, sh)) * 0.055;
        for (let x = 0; x < sw; x++) {
          const idx = (y * sw + x) * 4;
          if (d[idx + 3] < 128) continue;
          const r = d[idx], g = d[idx + 1], b = d[idx + 2];
          const avg = (r + g + b) / 3;
          // Preserve very dark ink outlines while enriching midtones & sunlit colors
          if (avg < 36) continue;
          const nr = avg + (r - avg) * vibrancy;
          const ng = avg + (g - avg) * vibrancy;
          const nb = avg + (b - avg) * vibrancy;
          d[idx] = clampByte(nr * topLight);
          d[idx + 1] = clampByte(ng * topLight);
          d[idx + 2] = clampByte(nb * topLight);
        }
      }
    }

    // -------------------------------------------------------------------------
    // PASS 4: Crisp 2x EPX / Scale2x Edge-Preserving Upscale (True 32-Bit HD!)
    // Preserves crisp diagonal lines & shapes at 2x resolution without muddy blur!
    // -------------------------------------------------------------------------
    if (!upscale2x || sw > 260 || sh > 260) {
      const outC = document.createElement('canvas');
      outC.width = sw;
      outC.height = sh;
      const octx = outC.getContext('2d');
      octx.imageSmoothingEnabled = false;
      const outImg = octx.createImageData(sw, sh);
      outImg.data.set(d);
      octx.putImageData(outImg, 0, 0);
      return outC;
    }

    const dw = sw * 2;
    const dh = sh * 2;
    const outC = document.createElement('canvas');
    outC.width = dw;
    outC.height = dh;
    const octx = outC.getContext('2d');
    octx.imageSmoothingEnabled = false;
    const outImg = octx.createImageData(dw, dh);
    const out = outImg.data;

    const eqThresholdSq = 28 * 28;
    const pxAt = (x, y) => {
      const cx = x < 0 ? 0 : x >= sw ? sw - 1 : x;
      const cy = y < 0 ? 0 : y >= sh ? sh - 1 : y;
      return (cy * sw + cx) * 4;
    };
    const similar = (i1, i2) => {
      const a1 = d[i1 + 3], a2 = d[i2 + 3];
      if (Math.abs(a1 - a2) > 90) return false;
      if (a1 < 40 && a2 < 40) return true;
      return colorDistSq(d[i1], d[i1 + 1], d[i1 + 2], d[i2], d[i2 + 1], d[i2 + 2]) <= eqThresholdSq;
    };
    const writePx = (ox, oy, srcIdx) => {
      const oi = (oy * dw + ox) * 4;
      out[oi] = d[srcIdx];
      out[oi + 1] = d[srcIdx + 1];
      out[oi + 2] = d[srcIdx + 2];
      out[oi + 3] = d[srcIdx + 3];
    };

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const P = pxAt(x, y);
        const A = pxAt(x, y - 1); // Up
        const B = pxAt(x + 1, y); // Right
        const C = pxAt(x - 1, y); // Left
        const D = pxAt(x, y + 1); // Down

        let p1 = P, p2 = P, p3 = P, p4 = P;
        if (!similar(C, B) && !similar(A, D)) {
          if (similar(C, A)) p1 = C;
          if (similar(A, B)) p2 = B;
          if (similar(D, C)) p3 = C;
          if (similar(B, D)) p4 = B;
        }

        const ox = x * 2;
        const oy = y * 2;
        writePx(ox, oy, p1);
        writePx(ox + 1, oy, p2);
        writePx(ox, oy + 1, p3);
        writePx(ox + 1, oy + 1, p4);
      }
    }

    octx.putImageData(outImg, 0, 0);
    return outC;
  }
}
