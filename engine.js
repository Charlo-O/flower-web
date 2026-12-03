/**
 * Prosaic Intelligence — Algorithmic Botanical Visual Engine
 * Supports static images, live animated GIF frames, live video streams,
 * and rich seamless kinetic motion for all 17 computer-vision & printmaking filters.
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

    // Reusable offscreen staging canvas for image/video/GIF analysis
    this.tempCanvas = document.createElement('canvas');
    this.tempCanvas.width = this.width;
    this.tempCanvas.height = this.height;
    this.tempCtx = this.tempCanvas.getContext('2d', { willReadFrequently: true });

    // Offscreen work buffer for crisp vector overlays
    this.inkCanvas = document.createElement('canvas');
    this.inkCanvas.width = this.width;
    this.inkCanvas.height = this.height;
    this.inkCtx = this.inkCanvas.getContext('2d', { willReadFrequently: true });

    // Reusable buffers (zero per-frame GC allocation)
    this.outInk = new Float32Array(this.width * this.height);
    this.warpedInk = new Float32Array(this.width * this.height);
    this.rowDx = new Float32Array(this.height);
    this.rowDy = new Float32Array(this.height);
    this.finalImg = this.ctx.createImageData(this.width, this.height);

    // Pre-allocated slot caches [slot0, slot1] with lazy feature maps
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
      paperColor: '#FFFFFF',
      cellSize: 18,
      contrast: 1.08,
      grainAmount: 0.018,
      stretchPos: 0.43
    };
  }

  _createSlotState(slotIndex) {
    const W = this.width;
    const H = this.height;
    const stride = W + 1;
    const sum = new Float64Array((W + 1) * (H + 1));
    const sumSq = new Float64Array((W + 1) * (H + 1));
    const ink = new Float32Array(W * H);
    const edge = new Float32Array(W * H);

    return {
      slotIndex,
      ink,
      sum,
      sumSq,
      edge,
      spores: [],
      quadLeaves: [],
      bounds: { minX: 0, maxX: W - 1, minY: 0, maxY: H - 1 },
      hasSum: false,
      hasSumSq: false,
      hasEdge: false,
      hasSpores: false,
      hasQuad: false,
      hasBounds: false,
      queryMean: (x0, y0, w, h) => {
        const x1 = Math.max(0, Math.min(W, x0 | 0));
        const y1 = Math.max(0, Math.min(H, y0 | 0));
        const x2 = Math.max(0, Math.min(W, (x0 + w) | 0));
        const y2 = Math.max(0, Math.min(H, (y0 + h) | 0));
        const area = (x2 - x1) * (y2 - y1);
        if (area <= 0) return 0;
        const s = sum[y2 * stride + x2] - sum[y1 * stride + x2] - sum[y2 * stride + x1] + sum[y1 * stride + x1];
        return s / area;
      },
      queryRegion: (x0, y0, w, h) => {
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
      }
    };
  }

  /**
   * Analyzes any drawable source (HTMLImageElement, HTMLVideoElement, HTMLCanvasElement, ImageBitmap)
   * into the slot's ink density map with lazy secondary feature maps.
   */
  analyzeImage(drawable, slotIndex = 0, scaleFit = 0.84) {
    if (!drawable) return;
    const srcW = drawable.videoWidth || drawable.naturalWidth || drawable.width;
    const srcH = drawable.videoHeight || drawable.naturalHeight || drawable.height;
    if (!srcW || !srcH) return;

    const W = this.width;
    const H = this.height;
    const tCtx = this.tempCtx;

    tCtx.fillStyle = '#FFFFFF';
    tCtx.fillRect(0, 0, W, H);

    const imgAspect = srcW / srcH;
    let drawH = H * scaleFit;
    let drawW = drawH * imgAspect;
    if (drawW > W * 0.9) {
      drawW = W * 0.9;
      drawH = drawW / imgAspect;
    }
    const drawX = (W - drawW) * 0.5;
    const drawY = (H - drawH) * 0.52;
    tCtx.drawImage(drawable, drawX, drawY, drawW, drawH);

    if (!this.sources[slotIndex]) {
      this.sources[slotIndex] = this._createSlotState(slotIndex);
    }
    const state = this.sources[slotIndex];
    const rgba = tCtx.getImageData(0, 0, W, H).data;
    const ink = state.ink;
    const total = W * H;

    for (let i = 0; i < total; i++) {
      const idx = i << 2;
      const r = rgba[idx] * (1 / 255);
      const g = rgba[idx + 1] * (1 / 255);
      const b = rgba[idx + 2] * (1 / 255);
      const a = rgba[idx + 3] * (1 / 255);
      const lum = (0.25 * r + 0.55 * g + 0.20 * b) * a + (1 - a);
      let d = (0.94 - lum) * (1 / 0.86);
      if (d <= 0) {
        ink[i] = 0;
      } else if (d >= 1) {
        ink[i] = 1;
      } else {
        ink[i] = Math.pow(d, 0.82);
      }
    }

    state.hasSum = false;
    state.hasSumSq = false;
    state.hasEdge = false;
    state.hasSpores = false;
    state.hasQuad = false;
    state.hasBounds = false;
  }

  _ensureSum(src, needSq = false) {
    if (src.hasSum && (!needSq || src.hasSumSq)) return;
    const W = this.width;
    const H = this.height;
    const stride = W + 1;
    const ink = src.ink;
    const sum = src.sum;
    const sumSq = src.sumSq;

    if (needSq) {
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
      src.hasSum = true;
      src.hasSumSq = true;
    } else {
      for (let y = 1; y <= H; y++) {
        let rowSum = 0;
        const srcRow = (y - 1) * W;
        const dstRow = y * stride;
        const prevRow = (y - 1) * stride;
        for (let x = 1; x <= W; x++) {
          rowSum += ink[srcRow + x - 1];
          sum[dstRow + x] = sum[prevRow + x] + rowSum;
        }
      }
      src.hasSum = true;
    }
  }

  _ensureEdge(src) {
    if (src.hasEdge) return;
    const W = this.width;
    const H = this.height;
    const ink = src.ink;
    const edge = src.edge;
    edge.fill(0);

    for (let y = 1; y < H - 1; y++) {
      const ym1 = (y - 1) * W;
      const y0 = y * W;
      const yp1 = (y + 1) * W;
      for (let x = 1; x < W - 1; x++) {
        const gx =
          -ink[ym1 + x - 1] + ink[ym1 + x + 1] +
          -2 * ink[y0 + x - 1] + 2 * ink[y0 + x + 1] +
          -ink[yp1 + x - 1] + ink[yp1 + x + 1];
        const gy =
          -ink[ym1 + x - 1] - 2 * ink[ym1 + x] - ink[ym1 + x + 1] +
          ink[yp1 + x - 1] + 2 * ink[yp1 + x] + ink[yp1 + x + 1];
        const mag = Math.sqrt(gx * gx + gy * gy) * 1.8;
        edge[y0 + x] = mag > 1 ? 1 : mag;
      }
    }
    src.hasEdge = true;
  }

  _ensureSpores(src) {
    if (src.hasSpores) return;
    const W = this.width;
    const H = this.height;
    const ink = src.ink;
    const spores = [];
    for (let i = 0; i < 420; i++) {
      const sx = Math.floor(hash2D(i, 11, src.slotIndex + 5) * W);
      const sy = Math.floor(hash2D(i, 29, src.slotIndex + 5) * H);
      const d = ink[sy * W + sx];
      if (d > 0.22 && d < 0.88) {
        const radius = 3 + hash2D(i, 47, src.slotIndex + 5) * 8.5;
        const phaseOffset = hash2D(i, 71, src.slotIndex + 5);
        const driftAngle = hash2D(i, 93, src.slotIndex + 5) * Math.PI * 2;
        spores.push({ x: sx, y: sy, r: radius, intensity: Math.min(1, d + 0.35), phaseOffset, driftAngle });
      }
    }
    src.spores = spores;
    src.hasSpores = true;
  }

  _ensureQuad(src) {
    if (src.hasQuad) return;
    this._ensureSum(src, true);
    const W = this.width;
    const H = this.height;
    const queryRegion = src.queryRegion;
    const rootSize = 56;
    const minSize = 7;
    const leaves = [];

    const subdivide = (x, y, size) => {
      if (x >= W || y >= H) return;
      const { mean, std } = queryRegion(x, y, size, size);
      if (mean < 0.012 && std < 0.02) return;

      const isBoundary = (mean > 0.025 && mean < 0.62 && std > 0.065) || std > 0.13;
      if (size > minSize && isBoundary) {
        const half = size * 0.5;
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

    src.quadLeaves = leaves;
    src.hasQuad = true;
  }

  /**
   * Builds a live animated quadtree in <1ms using a traveling spatial wave that
   * recursively splits and re-folds cells across the botanical silhouette.
   */
  _buildDynamicQuadLeaves(src, phase) {
    this._ensureSum(src, true);
    const W = this.width;
    const H = this.height;
    const queryRegion = src.queryRegion;
    const rootSize = 56;
    const leaves = [];
    const twoPi = Math.PI * 2;

    const subdivide = (x, y, size) => {
      if (x >= W || y >= H) return;
      const { mean, std } = queryRegion(x, y, size, size);
      if (mean < 0.012 && std < 0.02) return;

      const cx = (x + size * 0.5) / W;
      const cy = (y + size * 0.5) / H;
      const diag = cx * 0.65 + cy * 0.35;
      const wave = 0.5 + 0.5 * Math.sin((diag - phase) * twoPi);

      // Wave actively splits cells down to 7px at peak, and merges up to 28-56px in trough
      const localMin = wave > 0.58 ? 7 : (wave > 0.25 ? 14 : 28);
      const boundaryStd = 0.045 + (1 - wave) * 0.13;
      const highStd = 0.095 + (1 - wave) * 0.16;

      const isBoundary = (mean > 0.022 && mean < 0.68 && std > boundaryStd) || std > highStd;
      if (size > localMin && isBoundary) {
        const half = size * 0.5;
        subdivide(x, y, half);
        subdivide(x + half, y, half);
        subdivide(x, y + half, half);
        subdivide(x + half, y + half, half);
      } else if (mean > 0.02) {
        leaves.push({ x, y, size, mean, std, wave });
      }
    };

    for (let y = 0; y < H; y += rootSize) {
      for (let x = 0; x < W; x += rootSize) {
        subdivide(x, y, rootSize);
      }
    }
    return leaves;
  }

  /**
   * Computes a silky stem-anchored botanical breeze warp of any scalar field (ink or edge)
   * into this.warpedInk in ~2ms (seamless periodic loop over phase in [0..1)).
   */
  _computeBreezeField(field, phase, ampX = 22, ampY = 9) {
    const W = this.width;
    const H = this.height;
    const dst = this.warpedInk;
    const rowDx = this.rowDx;
    const rowDy = this.rowDy;
    const t = phase * Math.PI * 2;

    for (let y = 0; y < H; y++) {
      const lift = Math.pow(Math.max(0, (H - y) / H), 1.25);
      rowDx[y] = (Math.sin(t + y * 0.0068) * ampX + Math.sin(t * 2 - y * 0.011) * (ampX * 0.22)) * lift;
      rowDy[y] = Math.cos(t + y * 0.0055) * ampY * lift;
    }

    for (let y = 0; y < H; y++) {
      const dx = Math.round(rowDx[y]);
      const dy = Math.round(rowDy[y]);
      let sy = y + dy;
      const dstRow = y * W;
      if (sy < 0 || sy >= H) {
        dst.fill(0, dstRow, dstRow + W);
        continue;
      }
      const srcRow = sy * W;
      for (let x = 0; x < W; x++) {
        const sx = x + dx;
        dst[dstRow + x] = (sx >= 0 && sx < W) ? field[srcRow + sx] : 0;
      }
    }
    return dst;
  }

  _ensureBounds(src) {
    if (src.hasBounds) return;
    const W = this.width;
    const H = this.height;
    const ink = src.ink;
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (let y = 0; y < H; y += 4) {
      const row = y * W;
      for (let x = 0; x < W; x += 4) {
        if (ink[row + x] > 0.15) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (minX >= maxX || minY >= maxY) {
      minX = Math.round(W * 0.15);
      maxX = Math.round(W * 0.85);
      minY = Math.round(H * 0.15);
      maxY = Math.round(H * 0.85);
    }
    src.bounds = { minX, maxX, minY, maxY };
    src.hasBounds = true;
  }

  /**
   * Renders a specific filter mode onto the normalized ink buffer, applies Difference
   * typography, and maps to the final Duotone Ink/Paper canvas.
   *
   * @param {object} opts
   * @param {number} opts.flowerIndex Slot index (0 or 1)
   * @param {string} opts.mode Filter ID from FILTER_MODES
   * @param {number} opts.seed Deterministic seed for stochastic filters
   * @param {number} [opts.phase=0] Periodic animation phase [0..1) for seamless kinetic loops
   * @param {boolean} [opts.kinetic=false] Enable rich seamless kinetic animation per filter
   */
  renderFrame({ flowerIndex = 0, mode = 'quad_overlay', seed = 1, phase = 0, kinetic = false }) {
    const src = this.sources[flowerIndex] || this.sources[0];
    if (!src) return;

    const W = this.width;
    const H = this.height;
    const twoPi = Math.PI * 2;
    const wave = kinetic ? Math.sin(phase * twoPi) : 0;
    const contrast = this.params.contrast;
    const baseCell = Math.max(8, Math.round(this.params.cellSize));

    const outInk = this.outInk;
    outInk.fill(0);
    const ink = src.ink;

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

    // --- 17 FILTER MODE IMPLEMENTATIONS ---
    if (mode === 'cyanotype') {
      const field = kinetic ? this._computeBreezeField(ink, phase, 26, 10) : ink;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        const sunWave = kinetic ? (0.88 + 0.28 * (0.5 + 0.5 * Math.sin((y / H - phase) * twoPi))) : 1;
        const c = contrast * sunWave;
        for (let x = 0; x < W; x++) {
          const v = field[row + x] * c;
          outInk[row + x] = v > 1 ? 1 : v;
        }
      }
    } else if (mode === 'quad_overlay') {
      const baseField = kinetic ? this._computeBreezeField(ink, phase, 14, 5) : ink;
      for (let i = 0; i < W * H; i++) {
        const v = baseField[i] * contrast * 0.9;
        outInk[i] = v > 1 ? 1 : v;
      }
      const leaves = kinetic ? this._buildDynamicQuadLeaves(src, phase) : (this._ensureQuad(src), src.quadLeaves);
      for (const leaf of leaves) {
        const alpha = kinetic
          ? Math.min(1, 0.42 + leaf.mean * 0.45 + (leaf.wave || 0) * 0.35)
          : Math.min(1, 0.55 + leaf.mean * 0.45);
        strokeRectInk(leaf.x, leaf.y, leaf.size, leaf.size, alpha);
      }
    } else if (mode === 'quad_mosaic') {
      const leaves = kinetic ? this._buildDynamicQuadLeaves(src, phase) : (this._ensureQuad(src), src.quadLeaves);
      for (const leaf of leaves) {
        let qVal = 0;
        const waveMod = kinetic ? ((leaf.wave || 0.5) - 0.5) * 0.24 : 0;
        const m = leaf.mean * contrast + waveMod;
        if (m > 0.40) qVal = 0.94;
        else if (m > 0.16) qVal = 0.28;
        else if (m > 0.04) qVal = 0.09;
        if (qVal > 0) {
          fillRectInk(leaf.x, leaf.y, leaf.size, leaf.size, qVal);
        }
        strokeRectInk(leaf.x, leaf.y, leaf.size, leaf.size, kinetic ? (0.52 + (leaf.wave || 0) * 0.4) : 0.72);
      }
    } else if (mode === 'quad_wire') {
      const leaves = kinetic ? this._buildDynamicQuadLeaves(src, phase) : (this._ensureQuad(src), src.quadLeaves);
      for (const leaf of leaves) {
        const wireVal = kinetic
          ? Math.min(0.98, 0.38 + (leaf.wave || 0) * 0.58)
          : 0.68;
        strokeRectInk(leaf.x, leaf.y, leaf.size, leaf.size, wireVal);
      }
    } else if (mode === 'spores') {
      this._ensureSpores(src);
      const baseField = kinetic ? this._computeBreezeField(ink, phase, 18, 7) : ink;
      for (let i = 0; i < W * H; i++) {
        const v = baseField[i] * contrast * 0.86;
        outInk[i] = v > 1 ? 1 : v;
      }
      for (let idx = 0; idx < src.spores.length; idx++) {
        const sp = src.spores[idx];
        let sx = sp.x;
        let sy = sp.y;
        let curR = sp.r;
        let alphaBoost = 0.65;

        if (kinetic) {
          const localP = (phase + sp.phaseOffset) % 1;
          const bloom = Math.sin(localP * Math.PI); // 0 -> 1 -> 0 smooth lifecycle
          curR = sp.r * (0.25 + 1.55 * bloom);
          const orbit = Math.sin(phase * twoPi + sp.driftAngle);
          sx = sp.x + orbit * 20;
          sy = sp.y - Math.sin(localP * Math.PI) * 26 + Math.cos(phase * twoPi + sp.driftAngle) * 10;
          alphaBoost = 0.85 * bloom;
        }

        if (curR < 1.2) continue;
        const rSq = curR * curR;
        const x1 = Math.max(0, Math.floor(sx - curR));
        const x2 = Math.min(W - 1, Math.ceil(sx + curR));
        const y1 = Math.max(0, Math.floor(sy - curR));
        const y2 = Math.min(H - 1, Math.ceil(sy + curR));
        for (let y = y1; y <= y2; y++) {
          const row = y * W;
          const dy = y - sy;
          for (let x = x1; x <= x2; x++) {
            const dx = x - sx;
            const distSq = dx * dx + dy * dy;
            if (distSq <= rSq && baseField[row + x] > 0.06) {
              const falloff = 1 - Math.sqrt(distSq) / curR;
              const nv = outInk[row + x] + falloff * alphaBoost;
              outInk[row + x] = nv > 1 ? 1 : nv;
            }
          }
        }
      }
    } else if (mode === 'circle_pack') {
      const leaves = kinetic ? this._buildDynamicQuadLeaves(src, phase) : (this._ensureQuad(src), src.quadLeaves);
      this.inkCtx.fillStyle = '#000000';
      this.inkCtx.fillRect(0, 0, W, H);
      this.inkCtx.strokeStyle = '#FFFFFF';
      this.inkCtx.lineWidth = 1.45;
      for (const leaf of leaves) {
        const cx = leaf.x + leaf.size * 0.5;
        const cy = leaf.y + leaf.size * 0.5;
        const scale = kinetic
          ? (0.26 + 0.24 * Math.sin(phase * twoPi + (cx * 0.008 - cy * 0.006)) * 0.5 + 0.16 * (leaf.wave || 0.5))
          : 0.45;
        const r = Math.max(1.5, leaf.size * scale);
        this.inkCtx.beginPath();
        this.inkCtx.arc(cx, cy, r, 0, twoPi);
        this.inkCtx.stroke();
      }
      const cData = this.inkCtx.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) {
        outInk[i] = (cData[i << 2] * (1 / 255)) * 0.9;
      }
    } else if (mode === 'halftone') {
      this._ensureSum(src, false);
      const step = Math.max(8, Math.round(baseCell * (kinetic ? (0.68 + 0.24 * wave) : 0.58)));
      const shiftX = kinetic ? Math.round(phase * step * 2) % step : 0;
      const shiftY = kinetic ? Math.round(phase * step) % step : 0;
      this.inkCtx.fillStyle = '#000000';
      this.inkCtx.fillRect(0, 0, W, H);
      this.inkCtx.fillStyle = '#FFFFFF';
      for (let y = -step + shiftY; y < H; y += step) {
        for (let x = -step + shiftX; x < W; x += step) {
          const mean = src.queryMean(x, y, step, step);
          if (mean > 0.032) {
            const diagWave = kinetic
              ? (0.72 + 0.56 * (0.5 + 0.5 * Math.sin((x / W + y / H - phase * 2) * twoPi)))
              : 1;
            const r = Math.min(step * 0.54, Math.sqrt(Math.max(0, mean * contrast * diagWave)) * step * 0.52);
            this.inkCtx.beginPath();
            this.inkCtx.arc(x + step * 0.5, y + step * 0.5, r, 0, twoPi);
            this.inkCtx.fill();
          }
        }
      }
      const cData = this.inkCtx.getImageData(0, 0, W, H).data;
      for (let i = 0; i < W * H; i++) {
        outInk[i] = cData[i << 2] * (1 / 255);
      }
    } else if (mode === 'pixel_fine') {
      this._ensureSum(src, false);
      // Smoothly breathe pixel resolution between fine crisp grid and chunky mosaic blocks
      const step = kinetic
        ? Math.max(6, Math.round(baseCell * (0.85 + 0.52 * wave)))
        : Math.max(5, Math.round(baseCell * 0.55));
      const offX = kinetic ? Math.round(Math.sin(phase * twoPi) * step * 0.5) : 0;
      for (let y = 0; y < H; y += step) {
        for (let x = -step + offX; x < W; x += step) {
          const mean = src.queryMean(x, y, step, step);
          if (mean > 0.025) {
            const ripple = kinetic ? 0.16 * Math.sin(((x + y) / W - phase) * twoPi) : 0;
            fillRectInk(x, y, step, step, Math.max(0.04, Math.min(1, mean * contrast + ripple)));
          }
        }
      }
    } else if (mode === 'bayer') {
      const field = kinetic ? this._computeBreezeField(ink, phase, 24, 9) : ink;
      const shiftX = kinetic ? Math.round(phase * 16) : 0;
      const shiftY = kinetic ? Math.round(phase * 8) : 0;
      for (let y = 0; y < H; y++) {
        const bRow = BAYER_8X8[(y + shiftY) & 7];
        const row = y * W;
        const expWave = kinetic ? (0.76 + 0.52 * (0.5 + 0.5 * Math.sin((y / H - phase) * twoPi))) : 1;
        const c = contrast * expWave;
        for (let x = 0; x < W; x++) {
          const v = field[row + x] * c;
          if (v > 0.02) {
            const threshold = bRow[(x + shiftX) & 7];
            outInk[row + x] = v > threshold ? 0.94 : v * 0.42;
          }
        }
      }
    } else if (mode === 'scanline') {
      const field = kinetic ? this._computeBreezeField(ink, phase, 20, 7) : ink;
      const period = kinetic ? 7 : 4;
      const offset = kinetic ? Math.round(phase * period * 4) : 0;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        const lineWave = kinetic ? (0.75 + 0.48 * (0.5 + 0.5 * Math.sin((y / H - phase) * twoPi))) : 1;
        const c = contrast * lineWave;
        for (let x = 0; x < W; x++) {
          const v = field[row + x] * c;
          if (v > 0.02) {
            const phaseX = ((x + offset) % period) / period;
            outInk[row + x] = phaseX < v * 0.95 ? Math.min(1, 0.35 + v * 0.65) : v * 0.18;
          }
        }
      }
    } else if (mode === 'stipple') {
      const field = kinetic ? this._computeBreezeField(ink, phase, 22, 8) : ink;
      const activeSeed = kinetic ? (seed + Math.floor(phase * 24) * 7) : seed;
      for (let y = 0; y < H; y += 2) {
        const row = y * W;
        const densWave = kinetic ? (0.78 + 0.44 * (0.5 + 0.5 * Math.sin((y / H - phase) * twoPi))) : 1;
        for (let x = 0; x < W; x += 2) {
          const v = field[row + x] * contrast * densWave;
          if (v > 0.03) {
            const rnd = hash2D(x >> 1, y >> 1, activeSeed + 19);
            if (rnd < Math.pow(Math.min(1, v), 0.85) * 0.92) {
              fillRectInk(x, y, 2, 2, Math.min(1, 0.65 + v * 0.35));
            }
          }
        }
      }
    } else if (mode === 'ghost') {
      const field = kinetic ? this._computeBreezeField(ink, phase, 28, 12) : ink;
      const step = 4;
      const bitShift = kinetic ? (Math.floor(phase * 12) * 2) : 0;
      for (let y = 0; y < H; y += step) {
        const row = y * W;
        const veilWave = kinetic ? (0.14 + 0.36 * (0.5 + 0.5 * Math.sin((y / H - phase) * twoPi))) : 0.22;
        for (let x = 0; x < W; x += step) {
          const v = field[row + x];
          if (v > 0.05 && ((x + y + bitShift) & 4) === 0) {
            fillRectInk(x, y, 2, 2, Math.min(0.65, v * veilWave * 1.4));
          }
        }
      }
    } else if (mode === 'contour') {
      this._ensureEdge(src);
      const edgeField = kinetic ? this._computeBreezeField(src.edge, phase, 22, 8) : src.edge;
      const dotSeed = kinetic ? (31 + Math.floor(phase * 24) * 13) : 31;
      for (let y = 0; y < H; y++) {
        const row = y * W;
        // Scanning ink highlight sweeps smoothly from stem bottom up through the bloom
        const scanDist = kinetic ? Math.abs(((1 - y / H) - phase + 1.5) % 1 - 0.5) : 1;
        const scanGlow = kinetic ? (1.05 + 1.15 * Math.exp(-scanDist * scanDist * 28)) : 1.45;
        for (let x = 0; x < W; x++) {
          const e = edgeField[row + x];
          if (e > 0.12) {
            const ev = e * scanGlow;
            outInk[row + x] = ev > 1 ? 1 : ev;
          } else if (ink[row + x] > 0.24 && hash2D(x, y, dotSeed) < ink[row + x] * 0.09) {
            outInk[row + x] = 0.52;
          }
        }
      }
    } else if (mode === 'subpixel') {
      this._ensureSum(src, false);
      const step = Math.max(12, Math.round(baseCell * (kinetic ? (1.15 + 0.25 * wave) : 1.15)));
      const sub = Math.max(4, Math.round(step / 3));
      const activeSeed = kinetic ? (Math.floor(phase * 18) * 17 + seed) : seed;
      const glitchBandY = kinetic ? (phase * H) : -999;

      for (let y = 0; y < H; y += step) {
        const inGlitchBand = kinetic && Math.abs(y - glitchBandY) < 75;
        const rowShift = inGlitchBand ? Math.round((hash2D(y, activeSeed, 55) - 0.5) * 44) : 0;
        for (let x = 0; x < W; x += step) {
          const mean = src.queryMean(x, y, step, step);
          if (mean > 0.035) {
            const baseVal = Math.min(0.92, mean * contrast * 0.9);
            fillRectInk(x + rowShift, y, step, step, baseVal);
            for (let sy = 0; sy < 3; sy++) {
              for (let sx = 0; sx < 3; sx++) {
                const r = hash2D(x + sx, y + sy, activeSeed + 101);
                if (r > (inGlitchBand ? 0.52 : 0.68)) {
                  const delta = r > 0.82 ? 0.34 : -0.28;
                  fillRectInk(
                    x + rowShift + sx * sub,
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
      this._ensureBounds(src);
      const bounds = src.bounds;
      for (let i = 0; i < W * H; i++) {
        const v = ink[i] * contrast;
        outInk[i] = v > 1 ? 1 : v;
      }
      // Dramatic slit-scan curtain sweeping smoothly up & down across the flower
      const posFrac = kinetic
        ? (0.48 + 0.30 * Math.sin(phase * twoPi))
        : this.params.stretchPos;
      const sliceY = Math.max(2, Math.min(H - 2, Math.round(bounds.minY + (bounds.maxY - bounds.minY) * posFrac)));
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
      this._ensureBounds(src);
      const bounds = src.bounds;
      for (let i = 0; i < W * H; i++) {
        const v = ink[i] * contrast;
        outInk[i] = v > 1 ? 1 : v;
      }
      // Dramatic horizontal slit-scan sweeping smoothly across the petals
      const basePos = kinetic
        ? (0.50 + 0.28 * Math.sin(phase * twoPi))
        : (seed === 2 ? 0.42 : 0.48);
      const sliceX = Math.max(2, Math.min(W - 2, Math.round(bounds.minX + (bounds.maxX - bounds.minX) * basePos)));
      const yStart = Math.max(0, bounds.minY);
      const yEnd = Math.min(H - 1, bounds.maxY);
      const gapCenter = kinetic ? (yStart + (yEnd - yStart) * ((phase + 0.25) % 1)) : -1;

      for (let y = yStart; y <= yEnd; y++) {
        if (kinetic && Math.abs(y - gapCenter) < 14) {
          for (let x = 0; x < sliceX; x++) {
            outInk[y * W + x] = 0;
          }
          continue;
        }
        if (!kinetic && seed === 2 && y > yEnd - 48 && y < yEnd - 16) {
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
      this._ensureSum(src, false);
      const step = Math.max(14, Math.round(baseCell * (kinetic ? (1.12 + 0.22 * wave) : 1.1)));
      const activeSeed = kinetic ? (Math.floor(phase * 16) + seed) : seed;
      const scanY = kinetic ? (phase * H) : -999;
      const digitCells = [];

      for (let y = 0; y < H; y += step) {
        const nearScan = kinetic && Math.abs(y - scanY) < 90;
        for (let x = 0; x < W; x += step) {
          const mean = src.queryMean(x, y, step, step);
          if (mean > 0.035) {
            const boost = nearScan ? 0.22 : 0;
            const cellVal = Math.min(0.98, 0.18 + mean * contrast * 0.82 + boost);
            fillRectInk(x, y, step - 1, step - 1, cellVal);
            const r = hash2D((x / step) | 0, (y / step) | 0, activeSeed);
            if (r > (nearScan ? 0.28 : 0.54)) {
              const digit = Math.min(9, Math.floor(((mean * 9.7 + r * 3.1 + (kinetic ? phase * 5 : 0)) % 1) * 10));
              digitCells.push({ x, y, step, digit, cellVal });
            }
          }
        }
      }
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
          const dMask = dData[i << 2] * (1 / 255);
          if (dMask > 0.2) {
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
        const tAlpha = tData[i << 2] * (1 / 255);
        if (tAlpha > 0.01) {
          const bgInk = outInk[i];
          if (invert) {
            const invertedInk = bgInk > 0.36 ? (1.0 - bgInk) * 0.12 : 0.98;
            outInk[i] = bgInk * (1 - tAlpha) + invertedInk * tAlpha;
          } else {
            outInk[i] = bgInk > tAlpha * 0.98 ? bgInk : tAlpha * 0.98;
          }
        }
      }
    }

    // --- FINAL DUOTONE COLOR MAPPING + REFINED PAPER GRAIN ---
    const inkRgb = hexToRgb(this.params.inkColor);
    const paperRgb = hexToRgb(this.params.paperColor);
    const grainAmt = this.params.grainAmount * 255;
    const isPureWhitePaper = paperRgb.r >= 252 && paperRgb.g >= 252 && paperRgb.b >= 252;
    const grainShift = kinetic ? ((Math.floor(phase * 36) * 7919) % (W * H)) : 0;

    const dst = this.finalImg.data;
    const total = W * H;
    const dR = inkRgb.r - paperRgb.r;
    const dG = inkRgb.g - paperRgb.g;
    const dB = inkRgb.b - paperRgb.b;
    const grainMap = this.grainMap;

    for (let i = 0; i < total; i++) {
      let d = outInk[i];
      if (d < 0) d = 0;
      else if (d > 1) d = 1;

      const idx = i << 2;
      if (d === 0 && isPureWhitePaper) {
        dst[idx] = 255;
        dst[idx + 1] = 255;
        dst[idx + 2] = 255;
        dst[idx + 3] = 255;
        continue;
      }

      const gSample = grainMap[(i + grainShift) % total];
      const gWeight = isPureWhitePaper ? (0.14 + 0.86 * d) : (0.45 + 0.55 * d);
      const g = gSample * grainAmt * gWeight;

      let r = paperRgb.r + dR * d + g;
      let gg = paperRgb.g + dG * d + g;
      let b = paperRgb.b + dB * d + g;
      dst[idx] = r < 0 ? 0 : (r > 255 ? 255 : r);
      dst[idx + 1] = gg < 0 ? 0 : (gg > 255 ? 255 : gg);
      dst[idx + 2] = b < 0 ? 0 : (b > 255 ? 255 : b);
      dst[idx + 3] = 255;
    }

    this.ctx.putImageData(this.finalImg, 0, 0);
  }
}

window.FILTER_MODES = FILTER_MODES;
window.CHOREOGRAPHY = CHOREOGRAPHY;
window.BotanicalEngine = BotanicalEngine;
