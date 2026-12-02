/**
 * Prosaic Intelligence — Algorithmic Botanical Visual Engine
 * Replicates all 16 computer-vision & printmaking filters + Difference typography
 * and the 50-step ping-pong choreography from the reference video.
 */

const FILTER_MODES = [
  { id: 'tensor', name: '01 / 像素张量矩阵', en: 'Tensor Matrix', desc: '粗粒度像素网格 + 亮度量化数值标注' },
  { id: 'quad_overlay', name: '02 / 四叉树边缘叠印', en: 'Quadtree Overlay', desc: '平滑蓝晒底图 + 自适应边缘四叉树网格' },
  { id: 'quad_mosaic', name: '03 / 四叉树量化色块', en: 'Quadtree Mosaic', desc: '递归四叉树分割 + 三阶色彩量化填充' },
  { id: 'spores', name: '04 / 有机孢子晕染', en: 'Organic Spores', desc: '花瓣内部随机分布的深蓝有机墨点' },
  { id: 'quad_wire', name: '05 / 纯四叉树线框', en: 'Quadtree Wireframe', desc: '仅保留自适应四叉树几何结构线框' },
  { id: 'circle_pack', name: '06 / 四叉树圆堆积', en: 'Circle Packing', desc: '四叉树叶节点内切圆堆积，边缘密集内部疏朗' },
  { id: 'halftone', name: '07 / 半调网点阵列', en: 'Halftone Dots', desc: '经典印刷半调圆点，半径随墨色浓度缩放' },
  { id: 'cyanotype', name: '08 / 蓝晒原图质感', en: 'Cyanotype Original', desc: '连续色调蓝晒摄影质感与微胶片颗粒' },
  { id: 'pixel_fine', name: '09 / 细腻像素阶梯', en: 'Fine Pixelation', desc: '中等粒度像素化，保留花瓣柔和明暗过渡' },
  { id: 'bayer', name: '10 / 拜耳有序抖动', en: 'Bayer Crosshatch', desc: '8×8 拜耳矩阵有序网纹抖动与茎秆融合' },
  { id: 'scanline', name: '11 / 垂直版画扫描线', en: 'Scanline Engraving', desc: '垂直光栅线条，线宽随局部灰度动态调制' },
  { id: 'stipple', name: '12 / 随机噪点点云', en: 'Stochastic Stipple', desc: '高频概率散点抖动，呈现沙粒版画质感' },
  { id: 'ghost', name: '13 / 极简残影过渡', en: 'Ghost Halftone', desc: '极低对比度微网点残影，用于转场留白' },
  { id: 'contour', name: '14 / 植物志边缘线稿', en: 'Botanical Contour', desc: 'Sobel 梯度边缘提取 + 内部微点刻画' },
  { id: 'subpixel', name: '15 / 子像素故障色块', en: 'Subpixel Glitch', desc: '粗颗粒马赛克块内嵌随机深浅子像素块' },
  { id: 'stretch_v', name: '16 / 垂直像素拉伸', en: 'Vertical Slit-Scan', desc: '局部行像素向画布顶部无限拉伸故障' },
  { id: 'stretch_h', name: '17 / 水平像素拉伸', en: 'Horizontal Slit-Scan', desc: '局部列像素向画布左侧无限拉伸故障' }
];

// 25 forward steps (0.0s -> 5.5s), mirrored in ping-pong mode for 5.5s -> 11.0s
const FORWARD_SEQUENCE = [
  { flower: 0, mode: 'tensor', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'tensor', seed: 2, cellScale: 1.0 },
  { flower: 0, mode: 'quad_overlay', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'quad_mosaic', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'spores', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'quad_mosaic', seed: 2, cellScale: 0.9 },
  { flower: 0, mode: 'quad_wire', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'circle_pack', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'halftone', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'cyanotype', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'pixel_fine', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'bayer', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'scanline', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'stipple', seed: 1, cellScale: 1.0 },
  { flower: 0, mode: 'ghost', seed: 1, cellScale: 1.0 },
  // Switch to Flower #2
  { flower: 1, mode: 'tensor', seed: 3, cellScale: 1.0 },
  { flower: 1, mode: 'tensor', seed: 4, cellScale: 1.0 },
  { flower: 1, mode: 'tensor', seed: 5, cellScale: 1.0 },
  { flower: 1, mode: 'contour', seed: 1, cellScale: 1.0 },
  { flower: 1, mode: 'subpixel', seed: 1, cellScale: 1.0 },
  { flower: 1, mode: 'stretch_v', seed: 1, cellScale: 1.0 },
  { flower: 1, mode: 'stretch_h', seed: 1, cellScale: 1.0 },
  { flower: 1, mode: 'stretch_h', seed: 2, cellScale: 1.0 },
  { flower: 1, mode: 'subpixel', seed: 2, cellScale: 1.0 },
  { flower: 1, mode: 'subpixel', seed: 3, cellScale: 1.0 }
];

// Full 50-step ping-pong choreography (0..24 then 24..0)
const CHOREOGRAPHY = [
  ...FORWARD_SEQUENCE,
  ...[...FORWARD_SEQUENCE].reverse()
];

// 8x8 Bayer Ordered Dithering Matrix (normalized 0..1)
const BAYER_8X8 = [
  [ 0, 32,  8, 40,  2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44,  4, 36, 14, 46,  6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [ 3, 35, 11, 43,  1, 33,  9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47,  7, 39, 13, 45,  5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21]
].map(row => row.map(v => v / 64.0));

function hash2D(x, y, seed = 1) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

class BotanicalEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.width = 1280;
    this.height = 900;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    // Offscreen work buffer for rendering the normalized ink mask (0 = paper, 255 = full cobalt ink)
    this.inkCanvas = document.createElement('canvas');
    this.inkCanvas.width = this.width;
    this.inkCanvas.height = this.height;
    this.inkCtx = this.inkCanvas.getContext('2d', { willReadFrequently: true });

    // Precomputed flower analysis caches [flower0, flower1]
    this.sources = [null, null];

    // Precompute deterministic static paper grain texture
    this.grainMap = new Float32Array(this.width * this.height);
    for (let i = 0; i < this.grainMap.length; i++) {
      const x = i % this.width;
      const y = (i / this.width) | 0;
      this.grainMap[i] = (hash2D(x, y, 77) - 0.5);
    }

    this.params = {
      titleText: 'Prosaic Intelligence',
      fontSize: 78,
      fontFamily: "'Cormorant Garamond', 'EB Garamond', Georgia, serif",
      invertText: true,
      inkColor: '#0C37AA',
      paperColor: '#EFEFEA',
      cellSize: 18,
      contrast: 1.08,
      grainAmount: 0.035,
      stretchPos: 0.43
    };
  }

  /**
   * Analyzes an HTMLImageElement into an ink density map, integral image,
   * Sobel contour map, and adaptive quadtree hierarchy.
   */
  analyzeImage(img, slotIndex = 0, scaleFit = 0.84) {
    const W = this.width;
    const H = this.height;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = W;
    tempCanvas.height = H;
    const tCtx = tempCanvas.getContext('2d');

    // Fill pure white background
    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, W, H);

    // Fit image nicely in the center-bottom-right composition
    const imgAspect = img.width / img.height;
    let drawH = H * scaleFit;
    let drawW = drawH * imgAspect;
    if (drawW > W * 0.9) {
      drawW = W * 0.9;
      drawH = drawW / imgAspect;
    }
    const drawX = (W - drawW) * 0.5;
    const drawY = (H - drawH) * 0.52;
    tCtx.drawImage(img, drawX, drawY, drawW, drawH);

    const rgba = tCtx.getImageData(0, 0, W, H).data;
    const ink = new Float32Array(W * H);

    // 1. Compute normalized ink density [0..1]
    for (let i = 0; i < W * H; i++) {
      const r = rgba[i * 4] / 255;
      const g = rgba[i * 4 + 1] / 255;
      const b = rgba[i * 4 + 2] / 255;
      const a = rgba[i * 4 + 3] / 255;
      // Perceived luminance (weighted so blue petals register strong ink density)
      const lum = (0.25 * r + 0.55 * g + 0.20 * b) * a + (1 - a);
      let d = (0.94 - lum) / 0.86;
      d = Math.max(0, Math.min(1, d));
      if (d > 0) {
        d = Math.pow(d, 0.82);
      }
      ink[i] = d;
    }

    // 2. Compute 2D Integral Images (sum & sumSq) for O(1) area queries
    const stride = W + 1;
    const sum = new Float64Array((W + 1) * (H + 1));
    const sumSq = new Float64Array((W + 1) * (H + 1));

    for (let y = 1; y <= H; y++) {
      let rowSum = 0;
      let rowSumSq = 0;
      const srcRow = (y - 1) * W;
      const dstRow = y * stride;
      const prevRow = (y - 1) * stride;
      for (let x = 1; x <= W; x++) {
        const v = ink[srcRow + x - 1];
        rowSum += v;
        rowSumSq += v * v;
        sum[dstRow + x] = sum[prevRow + x] + rowSum;
        sumSq[dstRow + x] = sumSq[prevRow + x] + rowSumSq;
      }
    }

    const queryRegion = (x0, y0, w, h) => {
      const x1 = Math.max(0, Math.min(W, x0 | 0));
      const y1 = Math.max(0, Math.min(H, y0 | 0));
      const x2 = Math.max(0, Math.min(W, (x0 + w) | 0));
      const y2 = Math.max(0, Math.min(H, (y0 + h) | 0));
      const area = (x2 - x1) * (y2 - y1);
      if (area <= 0) return { mean: 0, std: 0 };
      const s = sum[y2 * stride + x2] - sum[y1 * stride + x2] - sum[y2 * stride + x1] + sum[y1 * stride + x1];
      const sq = sumSq[y2 * stride + x2] - sumSq[y1 * stride + x2] - sumSq[y2 * stride + x1] + sumSq[y1 * stride + x1];
      const mean = s / area;
      const variance = Math.max(0, sq / area - mean * mean);
      return { mean, std: Math.sqrt(variance) };
    };

    // 3. Compute Sobel Edge Contour map for Botanical Contour mode
    const edge = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        const gx =
          -ink[(y - 1) * W + (x - 1)] + ink[(y - 1) * W + (x + 1)] +
          -2 * ink[y * W + (x - 1)]   + 2 * ink[y * W + (x + 1)] +
          -ink[(y + 1) * W + (x - 1)] + ink[(y + 1) * W + (x + 1)];
        const gy =
          -ink[(y - 1) * W + (x - 1)] - 2 * ink[(y - 1) * W + x] - ink[(y - 1) * W + (x + 1)] +
           ink[(y + 1) * W + (x - 1)] + 2 * ink[(y + 1) * W + x] + ink[(y + 1) * W + (x + 1)];
        const mag = Math.min(1, Math.hypot(gx, gy) * 1.8);
        edge[idx] = mag;
      }
    }

    // 4. Precompute Organic Spores (for Mode 04) inside petals
    const spores = [];
    for (let i = 0; i < 420; i++) {
      const sx = Math.floor(hash2D(i, 11, slotIndex + 5) * W);
      const sy = Math.floor(hash2D(i, 29, slotIndex + 5) * H);
      const d = ink[sy * W + sx];
      if (d > 0.22 && d < 0.88) {
        const radius = 3 + hash2D(i, 47, slotIndex + 5) * 8.5;
        spores.push({ x: sx, y: sy, r: radius, intensity: Math.min(1, d + 0.35) });
      }
    }

    // 5. Build Adaptive Quadtree helper
    const buildQuadtree = (rootSize = 56, minSize = 7) => {
      const leaves = [];
      const subdivide = (x, y, size) => {
        if (x >= W || y >= H) return;
        const { mean, std } = queryRegion(x, y, size, size);
        // Empty white background: discard
        if (mean < 0.012 && std < 0.02) return;

        // Subdivide if high edge variance or boundary straddling
        const isBoundary = (mean > 0.025 && mean < 0.62 && std > 0.065) || std > 0.13;
        if (size > minSize && isBoundary) {
          const half = size / 2;
          subdivide(x, y, half);
          subdivide(x + half, y, half);
          subdivide(x, y + half, half);
          subdivide(x + half, y + half, half);
        } else if (mean > 0.02) {
          leaves.push({ x, y, size, mean, std });
        }
      };

      for (let y = 0; y < H; y += rootSize) {
        for (let x = 0; x < W; x += rootSize) {
          subdivide(x, y, rootSize);
        }
      }
      return leaves;
    };

    const quadLeaves = buildQuadtree(56, 7);

    // 6. Find bounding box of flower for slit-scan stretch modes
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (let y = 0; y < H; y += 4) {
      for (let x = 0; x < W; x += 4) {
        if (ink[y * W + x] > 0.15) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    this.sources[slotIndex] = {
      ink,
      edge,
      queryRegion,
      quadLeaves,
      spores,
      bounds: { minX, maxX, minY, maxY }
    };
  }

  /**
   * Renders a specific mode onto the normalized ink buffer, applies Difference
   * typography, and maps to the final Duotone Cobalt/Paper canvas with grain.
   */
  renderFrame({ flowerIndex = 0, mode = 'quad_overlay', seed = 1 }) {
    const src = this.sources[flowerIndex] || this.sources[0];
    if (!src) return;

    const W = this.width;
    const H = this.height;
    const contrast = this.params.contrast;
    const baseCell = Math.max(8, Math.round(this.params.cellSize));

    // Float ink buffer [0..1] where 0 = paper background, 1 = solid ink
    const outInk = new Float32Array(W * H);
    const { ink, edge, queryRegion, quadLeaves, spores, bounds } = src;

    const fillRectInk = (x0, y0, w, h, val) => {
      const xStart = Math.max(0, Math.round(x0));
      const yStart = Math.max(0, Math.round(y0));
      const xEnd = Math.min(W, Math.round(x0 + w));
      const yEnd = Math.min(H, Math.round(y0 + h));
      for (let y = yStart; y < yEnd; y++) {
        const row = y * W;
        for (let x = xStart; x < xEnd; x++) {
          outInk[row + x] = val;
        }
      }
    };

    const strokeRectInk = (x0, y0, w, h, val) => {
      const x1 = Math.max(0, Math.min(W - 1, Math.round(x0)));
      const y1 = Math.max(0, Math.min(H - 1, Math.round(y0)));
      const x2 = Math.max(0, Math.min(W - 1, Math.round(x0 + w)));
      const y2 = Math.max(0, Math.min(H - 1, Math.round(y0 + h)));
      for (let x = x1; x <= x2; x++) {
        outInk[y1 * W + x] = val;
        outInk[y2 * W + x] = val;
      }
      for (let y = y1; y <= y2; y++) {
        outInk[y * W + x1] = val;
        outInk[y * W + x2] = val;
      }
    };

    // --- MODE IMPLEMENTATIONS ---
    if (mode === 'cyanotype') {
      for (let i = 0; i < W * H; i++) {
        outInk[i] = Math.min(1, ink[i] * contrast);
      }
    } else if (mode === 'quad_overlay') {
      for (let i = 0; i < W * H; i++) {
        outInk[i] = Math.min(1, ink[i] * contrast * 0.92);
      }
      for (const leaf of quadLeaves) {
        strokeRectInk(leaf.x, leaf.y, leaf.size, leaf.size, Math.min(1, 0.55 + leaf.mean * 0.45));
      }
    } else if (mode === 'quad_mosaic') {
      for (const leaf of quadLeaves) {
        let qVal = 0;
        const m = leaf.mean * contrast;
        if (m > 0.42) qVal = 0.94;
        else if (m > 0.16) qVal = 0.26;
        else if (m > 0.04) qVal = 0.08;
        if (qVal > 0) {
          fillRectInk(leaf.x, leaf.y, leaf.size, leaf.size, qVal);
        }
        strokeRectInk(leaf.x, leaf.y, leaf.size, leaf.size, 0.72);
      }
    } else if (mode === 'quad_wire') {
      for (const leaf of quadLeaves) {
        strokeRectInk(leaf.x, leaf.y, leaf.size, leaf.size, 0.68);
      }
    } else if (mode === 'spores') {
      for (let i = 0; i < W * H; i++) {
        outInk[i] = Math.min(1, ink[i] * contrast * 0.88);
      }
      for (const sp of spores) {
        const rSq = sp.r * sp.r;
        const x1 = Math.max(0, Math.floor(sp.x - sp.r));
        const x2 = Math.min(W - 1, Math.ceil(sp.x + sp.r));
        const y1 = Math.max(0, Math.floor(sp.y - sp.r));
        const y2 = Math.min(H - 1, Math.ceil(sp.y + sp.r));
        for (let y = y1; y <= y2; y++) {
          for (let x = x1; x <= x2; x++) {
            const distSq = (x - sp.x) * (x - sp.x) + (y - sp.y) * (y - sp.y);
            if (distSq <= rSq && ink[y * W + x] > 0.08) {
              const falloff = 1 - Math.sqrt(distSq) / sp.r;
              outInk[y * W + x] = Math.min(1, outInk[y * W + x] + falloff * 0.65);
            }
          }
        }
      }
    } else if (mode === 'circle_pack') {
      // Render crisp hollow circles via 2D context onto inkCanvas, then copy
      this.inkCtx.fillStyle = '#000000';
      this.inkCtx.fillRect(0, 0, W, H);
      this.inkCtx.strokeStyle = '#FFFFFF';
      this.inkCtx.lineWidth = 1.35;
      for (const leaf of quadLeaves) {
        const cx = leaf.x + leaf.size * 0.5;
        const cy = leaf.y + leaf.size * 0.5;
        const r = Math.max(1.5, leaf.size * 0.45);
        this.inkCtx.beginPath();
        this.inkCtx.arc(cx, cy, r, 0, Math.PI * 2);
        this.inkCtx.stroke();
      }
      const cData = this.inkCtx.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) {
        outInk[i] = (cData[i * 4] / 255) * 0.88;
      }
    } else if (mode === 'halftone') {
      const step = Math.max(6, Math.round(baseCell * 0.58));
      this.inkCtx.fillStyle = '#000000';
      this.inkCtx.fillRect(0, 0, W, H);
      this.inkCtx.fillStyle = '#FFFFFF';
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const { mean } = queryRegion(x, y, step, step);
          if (mean > 0.035) {
            const r = Math.min(step * 0.52, Math.sqrt(mean * contrast) * step * 0.52);
            this.inkCtx.beginPath();
            this.inkCtx.arc(x + step * 0.5, y + step * 0.5, r, 0, Math.PI * 2);
            this.inkCtx.fill();
          }
        }
      }
      const cData = this.inkCtx.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) {
        outInk[i] = cData[i * 4] / 255;
      }
    } else if (mode === 'pixel_fine') {
      const step = Math.max(5, Math.round(baseCell * 0.55));
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const { mean } = queryRegion(x, y, step, step);
          if (mean > 0.025) {
            fillRectInk(x, y, step, step, Math.min(1, mean * contrast));
          }
        }
      }
    } else if (mode === 'bayer') {
      for (let y = 0; y < H; y++) {
        const bRow = BAYER_8X8[y & 7];
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const v = ink[row + x] * contrast;
          if (v > 0.02) {
            const threshold = bRow[x & 7];
            const dithered = v > threshold ? 0.92 : v * 0.45;
            outInk[row + x] = dithered;
          }
        }
      }
    } else if (mode === 'scanline') {
      const period = 4;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const v = ink[row + x] * contrast;
          if (v > 0.02) {
            const phase = (x % period) / period;
            outInk[row + x] = phase < v * 0.95 ? Math.min(1, 0.35 + v * 0.65) : v * 0.25;
          }
        }
      }
    } else if (mode === 'stipple') {
      for (let y = 0; y < H; y += 2) {
        for (let x = 0; x < W; x += 2) {
          const v = ink[y * W + x] * contrast;
          if (v > 0.03) {
            const rnd = hash2D(x >> 1, y >> 1, seed + 19);
            if (rnd < Math.pow(v, 0.85) * 0.92) {
              fillRectInk(x, y, 2, 2, Math.min(1, 0.65 + v * 0.35));
            }
          }
        }
      }
    } else if (mode === 'ghost') {
      const step = 4;
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const v = ink[y * W + x];
          if (v > 0.06 && ((x + y) & 4) === 0) {
            fillRectInk(x, y, 2, 2, v * 0.22);
          }
        }
      }
    } else if (mode === 'contour') {
      for (let i = 0; i < W * H; i++) {
        const e = edge[i];
        const d = ink[i];
        if (e > 0.14) {
          outInk[i] = Math.min(1, e * 1.45);
        } else if (d > 0.25 && hash2D(i % W, (i / W) | 0, 31) < d * 0.08) {
          outInk[i] = 0.45;
        }
      }
    } else if (mode === 'subpixel') {
      const step = Math.max(12, Math.round(baseCell * 1.15));
      const sub = Math.max(4, Math.round(step / 3));
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const { mean } = queryRegion(x, y, step, step);
          if (mean > 0.035) {
            const baseVal = Math.min(0.92, mean * contrast * 0.9);
            fillRectInk(x, y, step, step, baseVal);
            // Scatter 1-2 sub-blocks inside
            for (let sy = 0; sy < 3; sy++) {
              for (let sx = 0; sx < 3; sx++) {
                const r = hash2D(x + sx, y + sy, seed + 101);
                if (r > 0.72) {
                  const delta = r > 0.86 ? 0.28 : -0.22;
                  fillRectInk(
                    x + sx * sub,
                    y + sy * sub,
                    sub,
                    sub,
                    Math.max(0.05, Math.min(1, baseVal + delta))
                  );
                }
              }
            }
          }
        }
      }
    } else if (mode === 'stretch_v') {
      // Copy original flower first
      for (let i = 0; i < W * H; i++) {
        outInk[i] = Math.min(1, ink[i] * contrast);
      }
      // Vertical slit-scan extrusion from sliceY up to y = 0
      const sliceY = Math.round(
        bounds.minY + (bounds.maxY - bounds.minY) * this.params.stretchPos
      );
      const xStart = Math.max(0, bounds.minX - 10);
      const xEnd = Math.min(W - 1, bounds.maxX + 10);
      for (let x = xStart; x <= xEnd; x++) {
        const sampleVal = outInk[sliceY * W + x];
        if (sampleVal > 0.03) {
          for (let y = 0; y < sliceY; y++) {
            outInk[y * W + x] = sampleVal;
          }
        }
      }
    } else if (mode === 'stretch_h') {
      // Copy original flower first
      for (let i = 0; i < W * H; i++) {
        outInk[i] = Math.min(1, ink[i] * contrast);
      }
      // Horizontal slit-scan extrusion from sliceX left to x = 0
      const sliceX = Math.round(
        bounds.minX + (bounds.maxX - bounds.minX) * (seed === 2 ? 0.42 : 0.48)
      );
      const yStart = Math.max(0, bounds.minY);
      const yEnd = Math.min(H - 1, bounds.maxY);
      for (let y = yStart; y <= yEnd; y++) {
        // In variant seed=2, create a crisp horizontal white band gap near bottom
        if (seed === 2 && y > yEnd - 48 && y < yEnd - 16) {
          for (let x = 0; x < sliceX; x++) {
            outInk[y * W + x] = 0;
          }
          continue;
        }
        const sampleVal = outInk[y * W + sliceX];
        if (sampleVal > 0.03) {
          for (let x = 0; x < sliceX; x++) {
            outInk[y * W + x] = sampleVal;
          }
        }
      }
    } else if (mode === 'tensor') {
      // Coarse grid + monospace digit overlays
      const step = Math.max(14, Math.round(baseCell * 1.1));
      const digitCells = [];
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          const { mean } = queryRegion(x, y, step, step);
          if (mean > 0.035) {
            const cellVal = Math.min(0.96, 0.18 + mean * contrast * 0.82);
            fillRectInk(x, y, step - 1, step - 1, cellVal);
            const r = hash2D((x / step) | 0, (y / step) | 0, seed);
            if (r > 0.56) {
              const digit = Math.min(9, Math.floor(((mean * 9.7 + r * 3.1) % 1) * 10));
              digitCells.push({ x, y, step, digit, cellVal });
            }
          }
        }
      }
      // Rasterize crisp pixel digits inside selected cells
      if (digitCells.length > 0) {
        this.inkCtx.fillStyle = '#000000';
        this.inkCtx.fillRect(0, 0, W, H);
        this.inkCtx.fillStyle = '#FFFFFF';
        this.inkCtx.font = `bold ${Math.max(10, Math.round(step * 0.72))}px "JetBrains Mono", "Courier New", monospace`;
        this.inkCtx.textAlign = 'center';
        this.inkCtx.textBaseline = 'middle';
        for (const dc of digitCells) {
          this.inkCtx.fillText(String(dc.digit), dc.x + dc.step * 0.5, dc.y + dc.step * 0.53);
        }
        const dData = this.inkCtx.getImageData(0, 0, W, H).data;
        for (let i = 0; i < W * H; i++) {
          const dMask = dData[i * 4] / 255;
          if (dMask > 0.2) {
            // Cut out white digits inside blue cells
            outInk[i] = outInk[i] * (1 - dMask * 0.92);
          }
        }
      }
    }

    // --- TYPOGRAPHY LAYER ("Prosaic Intelligence") WITH DIFFERENCE INVERSION ---
    if (this.params.titleText && this.params.titleText.trim().length > 0) {
      this.inkCtx.fillStyle = '#000000';
      this.inkCtx.fillRect(0, 0, W, H);
      this.inkCtx.fillStyle = '#FFFFFF';
      this.inkCtx.font = `400 ${this.params.fontSize}px ${this.params.fontFamily}`;
      this.inkCtx.textAlign = 'center';
      this.inkCtx.textBaseline = 'middle';
      this.inkCtx.fillText(this.params.titleText, W * 0.5, H * 0.5);

      const tData = this.inkCtx.getImageData(0, 0, W, H).data;
      const invert = this.params.invertText;

      for (let i = 0; i < W * H; i++) {
        const tAlpha = tData[i * 4] / 255;
        if (tAlpha > 0.01) {
          const bgInk = outInk[i];
          if (invert) {
            // Exact mathematical Difference blend: where bgInk is dark blue, text becomes paper-white!
            const invertedInk = bgInk > 0.36 ? (1.0 - bgInk) * 0.12 : 0.98;
            outInk[i] = bgInk * (1 - tAlpha) + invertedInk * tAlpha;
          } else {
            outInk[i] = Math.max(bgInk, tAlpha * 0.98);
          }
        }
      }
    }

    // --- FINAL DUOTONE COLOR MAPPING + PAPER GRAIN ---
    const inkRgb = hexToRgb(this.params.inkColor);
    const paperRgb = hexToRgb(this.params.paperColor);
    const grainAmt = this.params.grainAmount * 255;

    const finalImg = this.ctx.createImageData(W, H);
    const dst = finalImg.data;

    for (let i = 0; i < W * H; i++) {
      const d = Math.max(0, Math.min(1, outInk[i]));
      const g = this.grainMap[i] * grainAmt * (0.45 + 0.55 * d);
      const idx = i * 4;
      dst[idx]     = Math.max(0, Math.min(255, paperRgb.r + (inkRgb.r - paperRgb.r) * d + g));
      dst[idx + 1] = Math.max(0, Math.min(255, paperRgb.g + (inkRgb.g - paperRgb.g) * d + g));
      dst[idx + 2] = Math.max(0, Math.min(255, paperRgb.b + (inkRgb.b - paperRgb.b) * d + g));
      dst[idx + 3] = 255;
    }

    this.ctx.putImageData(finalImg, 0, 0);
  }
}

window.FILTER_MODES = FILTER_MODES;
window.CHOREOGRAPHY = CHOREOGRAPHY;
window.BotanicalEngine = BotanicalEngine;
