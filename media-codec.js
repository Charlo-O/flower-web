/**
 * Media Codec & Loader Utilities (Zero-Dependency, Works Offline & on file://)
 * - Decodes Animated GIFs (WebCodecs ImageDecoder + Pure-JS GIF89a/LZW fallback)
 * - Encodes Animated GIFs (Pure-JS GIF89a + Median-Cut 256-color quantizer + Fast LZW)
 * - Loads Video files & Static Images into a unified MediaAsset format
 */

(function (global) {
  'use strict';

  // =========================================================================
  // 1. PURE-JS GIF89a DECODER (Fallback when ImageDecoder is unavailable)
  // =========================================================================

  function decodeGifPureJS(buffer, maxFrames = 120) {
    const data = new Uint8Array(buffer);
    let pos = 0;

    const readByte = () => data[pos++];
    const readU16 = () => {
      const v = data[pos] | (data[pos + 1] << 8);
      pos += 2;
      return v;
    };
    const readSubBlocks = () => {
      const chunks = [];
      let total = 0;
      while (pos < data.length) {
        const size = readByte();
        if (size === 0) break;
        const slice = data.subarray(pos, pos + size);
        chunks.push(slice);
        total += slice.length;
        pos += size;
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        out.set(c, offset);
        offset += c.length;
      }
      return out;
    };

    const sig = String.fromCharCode(data[0], data[1], data[2], data[3], data[4], data[5]);
    if (sig !== 'GIF87a' && sig !== 'GIF89a') {
      throw new Error('Invalid GIF signature');
    }
    pos = 6;

    const width = readU16();
    const height = readU16();
    const packed = readByte();
    const bgColorIndex = readByte();
    readByte(); // pixelAspectRatio

    const hasGCT = (packed & 0x80) !== 0;
    const gctSize = 1 << ((packed & 0x07) + 1);
    let gct = null;
    if (hasGCT) {
      gct = data.subarray(pos, pos + gctSize * 3);
      pos += gctSize * 3;
    }

    function lzwDecode(minCodeSize, encoded, pixelCount) {
      const clearCode = 1 << minCodeSize;
      const eoiCode = clearCode + 1;
      let codeSize = minCodeSize + 1;
      let codeMask = (1 << codeSize) - 1;
      let nextCode = eoiCode + 1;

      const prefix = new Int32Array(4096);
      const suffix = new Uint8Array(4096);
      const stack = new Uint8Array(4096);

      for (let i = 0; i < clearCode; i++) {
        prefix[i] = -1;
        suffix[i] = i;
      }

      const output = new Uint8Array(pixelCount);
      let outPos = 0;

      let bitBuf = 0;
      let bitCount = 0;
      let bytePos = 0;

      const readCode = () => {
        while (bitCount < codeSize && bytePos < encoded.length) {
          bitBuf |= encoded[bytePos++] << bitCount;
          bitCount += 8;
        }
        if (bitCount < codeSize) return eoiCode;
        const code = bitBuf & codeMask;
        bitBuf >>= codeSize;
        bitCount -= codeSize;
        return code;
      };

      let prevCode = -1;
      let firstChar = 0;

      while (outPos < pixelCount) {
        const code = readCode();
        if (code === eoiCode) break;
        if (code === clearCode) {
          codeSize = minCodeSize + 1;
          codeMask = (1 << codeSize) - 1;
          nextCode = eoiCode + 1;
          prevCode = -1;
          continue;
        }

        let curCode = code;
        let stackPos = 0;

        if (curCode >= nextCode) {
          if (prevCode === -1) break;
          stack[stackPos++] = firstChar;
          curCode = prevCode;
        }

        while (curCode >= clearCode) {
          stack[stackPos++] = suffix[curCode];
          curCode = prefix[curCode];
          if (curCode < 0 || stackPos >= 4096) break;
        }

        firstChar = suffix[curCode];
        stack[stackPos++] = firstChar;

        while (stackPos > 0 && outPos < pixelCount) {
          output[outPos++] = stack[--stackPos];
        }

        if (prevCode !== -1 && nextCode < 4096) {
          prefix[nextCode] = prevCode;
          suffix[nextCode] = firstChar;
          nextCode++;
          if (nextCode > codeMask && codeSize < 12) {
            codeSize++;
            codeMask = (1 << codeSize) - 1;
          }
        }
        prevCode = code;
      }

      return output;
    }

    // Compositing buffer
    const compCanvas = document.createElement('canvas');
    compCanvas.width = width;
    compCanvas.height = height;
    const compCtx = compCanvas.getContext('2d', { willReadFrequently: true });
    compCtx.clearRect(0, 0, width, height);

    const frames = [];
    let gce = { delayMs: 100, disposal: 0, transparentIndex: -1 };

    while (pos < data.length && frames.length < maxFrames) {
      const blockId = readByte();
      if (blockId === 0x3b) {
        break; // Trailer
      } else if (blockId === 0x21) {
        // Extension block
        const label = readByte();
        if (label === 0xf9) {
          const blockSize = readByte();
          const gcePacked = readByte();
          const delayCs = readU16();
          const transIdx = readByte();
          // Skip remaining bytes if blockSize > 4
          if (blockSize > 4) pos += blockSize - 4;
          readByte(); // terminator 0x00
          gce = {
            delayMs: delayCs <= 1 ? 80 : delayCs * 10,
            disposal: (gcePacked >> 2) & 0x07,
            transparentIndex: (gcePacked & 0x01) !== 0 ? transIdx : -1
          };
        } else {
          readSubBlocks();
        }
      } else if (blockId === 0x2c) {
        // Image Descriptor
        const left = readU16();
        const top = readU16();
        const fw = readU16();
        const fh = readU16();
        const imgPacked = readByte();
        const hasLCT = (imgPacked & 0x80) !== 0;
        const interlaced = (imgPacked & 0x40) !== 0;
        const lctSize = 1 << ((imgPacked & 0x07) + 1);

        let colorTable = gct;
        if (hasLCT) {
          colorTable = data.subarray(pos, pos + lctSize * 3);
          pos += lctSize * 3;
        }

        const minCodeSize = readByte();
        const encoded = readSubBlocks();
        const indices = lzwDecode(minCodeSize, encoded, fw * fh);

        // Save previous state if disposal == 3 (restore to previous)
        let prevSnapshot = null;
        if (gce.disposal === 3) {
          prevSnapshot = compCtx.getImageData(0, 0, width, height);
        }

        // Paint frame patch onto compositing canvas
        const patchCanvas = document.createElement('canvas');
        patchCanvas.width = fw;
        patchCanvas.height = fh;
        const patchCtx = patchCanvas.getContext('2d');
        const patchImg = patchCtx.createImageData(fw, fh);
        const pd = patchImg.data;

        const interlaceStarts = [0, 4, 2, 1];
        const interlaceSteps = [8, 8, 4, 2];

        const writeRow = (srcRow, dstRow) => {
          const srcOffset = srcRow * fw;
          const dstOffset = dstRow * fw * 4;
          for (let x = 0; x < fw; x++) {
            const cIdx = indices[srcOffset + x];
            if (cIdx === gce.transparentIndex || !colorTable) {
              pd[dstOffset + x * 4 + 3] = 0;
            } else {
              pd[dstOffset + x * 4] = colorTable[cIdx * 3];
              pd[dstOffset + x * 4 + 1] = colorTable[cIdx * 3 + 1];
              pd[dstOffset + x * 4 + 2] = colorTable[cIdx * 3 + 2];
              pd[dstOffset + x * 4 + 3] = 255;
            }
          }
        };

        if (interlaced) {
          let srcRow = 0;
          for (let pass = 0; pass < 4; pass++) {
            for (let y = interlaceStarts[pass]; y < fh; y += interlaceSteps[pass]) {
              writeRow(srcRow++, y);
            }
          }
        } else {
          for (let y = 0; y < fh; y++) {
            writeRow(y, y);
          }
        }

        patchCtx.putImageData(patchImg, 0, 0);
        compCtx.drawImage(patchCanvas, left, top);

        // Snapshot composite onto clean white-backed frame canvas (scaled down if giant)
        const maxDim = 960;
        let outW = width;
        let outH = height;
        if (Math.max(outW, outH) > maxDim) {
          const s = maxDim / Math.max(outW, outH);
          outW = Math.round(outW * s);
          outH = Math.round(outH * s);
        }
        const frameCanvas = document.createElement('canvas');
        frameCanvas.width = outW;
        frameCanvas.height = outH;
        const fCtx = frameCanvas.getContext('2d');
        fCtx.fillStyle = '#FFFFFF';
        fCtx.fillRect(0, 0, outW, outH);
        fCtx.drawImage(compCanvas, 0, 0, outW, outH);

        frames.push({
          canvas: frameCanvas,
          delayMs: gce.delayMs
        });

        // Apply disposal for next frame
        if (gce.disposal === 2) {
          compCtx.clearRect(left, top, fw, fh);
        } else if (gce.disposal === 3 && prevSnapshot) {
          compCtx.putImageData(prevSnapshot, 0, 0);
        }

        // Reset GCE defaults for next frame
        gce = { delayMs: 100, disposal: 0, transparentIndex: -1 };
      } else {
        // Unknown byte; bail safely
        break;
      }
    }

    if (frames.length === 0) {
      throw new Error('No frames decoded from GIF');
    }

    const totalDurationMs = frames.reduce((acc, f) => acc + f.delayMs, 0);
    return {
      frames,
      width: frames[0].canvas.width,
      height: frames[0].canvas.height,
      totalDurationMs,
      isAnimated: frames.length > 1
    };
  }

  /**
   * Decodes an animated GIF or WebP file into an array of white-backed frame canvases + delays.
   * Uses native WebCodecs ImageDecoder when available, with pure-JS GIF89a fallback.
   */
  async function decodeAnimatedImage(file, maxFrames = 120) {
    const buffer = await file.arrayBuffer();
    const mime = file.type || (file.name.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/gif');

    // Attempt WebCodecs ImageDecoder first (handles both GIF and animated WebP natively)
    if (typeof ImageDecoder !== 'undefined') {
      try {
        const supported = await ImageDecoder.isTypeSupported(mime);
        if (supported) {
          const decoder = new ImageDecoder({ data: buffer.slice(0), type: mime });
          await decoder.tracks.ready;
          const track = decoder.tracks.selectedTrack;
          // Wait for full stream metadata so frameCount is accurate
          try {
            await decoder.completed;
          } catch (_) {
            // Some streams resolve tracks.ready before completed; proceed safely
          }
          const totalCount = track ? track.frameCount : 1;
          const count = Math.min(totalCount, maxFrames);
          const step = totalCount > maxFrames ? totalCount / maxFrames : 1;

          const frames = [];
          for (let i = 0; i < count; i++) {
            const frameIdx = Math.min(totalCount - 1, Math.floor(i * step));
            const res = await decoder.decode({ frameIndex: frameIdx });
            const vf = res.image;
            const rawW = vf.displayWidth || vf.codedWidth;
            const rawH = vf.displayHeight || vf.codedHeight;
            const maxDim = 960;
            let outW = rawW;
            let outH = rawH;
            if (Math.max(outW, outH) > maxDim) {
              const s = maxDim / Math.max(outW, outH);
              outW = Math.round(outW * s);
              outH = Math.round(outH * s);
            }
            const fc = document.createElement('canvas');
            fc.width = outW;
            fc.height = outH;
            const fCtx = fc.getContext('2d');
            fCtx.fillStyle = '#FFFFFF';
            fCtx.fillRect(0, 0, outW, outH);
            fCtx.drawImage(vf, 0, 0, outW, outH);

            // duration is in microseconds
            const rawMs = vf.duration ? Math.round(vf.duration / 1000) : 80;
            const delayMs = Math.max(20, Math.round(rawMs * step));
            vf.close();
            frames.push({ canvas: fc, delayMs });
          }
          decoder.close();

          if (frames.length > 0) {
            const totalDurationMs = frames.reduce((acc, f) => acc + f.delayMs, 0);
            return {
              frames,
              width: frames[0].canvas.width,
              height: frames[0].canvas.height,
              totalDurationMs,
              isAnimated: frames.length > 1
            };
          }
        }
      } catch (err) {
        console.warn('ImageDecoder failed, falling back to pure-JS decoder:', err);
      }
    }

    // Fallback for GIF using Pure-JS GIF89a parser
    if (mime === 'image/gif' || file.name.toLowerCase().endsWith('.gif')) {
      return decodeGifPureJS(buffer, maxFrames);
    }

    return null;
  }

  // =========================================================================
  // 2. PURE-JS GIF89a ENCODER (Median-Cut 256-Color Palette + Fast LZW)
  // =========================================================================

  function buildMedianCutPalette(rgbaFrames, maxColors = 256) {
    // Sample pixels evenly across all provided frames
    const sample = [];
    const totalFrames = rgbaFrames.length;
    const perFrameBudget = Math.max(1200, Math.floor(24000 / Math.max(1, totalFrames)));

    for (let f = 0; f < totalFrames; f++) {
      const rgba = rgbaFrames[f];
      const pixelCount = rgba.length >> 2;
      const stride = Math.max(1, Math.floor(pixelCount / perFrameBudget));
      for (let p = 0; p < pixelCount; p += stride) {
        const idx = p << 2;
        sample.push([rgba[idx], rgba[idx + 1], rgba[idx + 2]]);
      }
    }

    // Deduplicate to quantized 6-bit buckets with weights for fast, exact median cut
    const bucketMap = new Map();
    for (let i = 0; i < sample.length; i++) {
      const c = sample[i];
      const key = ((c[0] >> 1) << 14) | ((c[1] >> 1) << 7) | (c[2] >> 1);
      const existing = bucketMap.get(key);
      if (existing) {
        existing.r += c[0];
        existing.g += c[1];
        existing.b += c[2];
        existing.count++;
      } else {
        bucketMap.set(key, { r: c[0], g: c[1], b: c[2], count: 1 });
      }
    }

    const uniqueColors = [];
    for (const v of bucketMap.values()) {
      uniqueColors.push({
        r: Math.round(v.r / v.count),
        g: Math.round(v.g / v.count),
        b: Math.round(v.b / v.count),
        count: v.count
      });
    }

    // Ensure pure white is always preserved cleanly in the palette
    const palette = new Uint8Array(256 * 3);

    if (uniqueColors.length <= maxColors) {
      let idx = 0;
      for (const c of uniqueColors) {
        palette[idx * 3] = c.r;
        palette[idx * 3 + 1] = c.g;
        palette[idx * 3 + 2] = c.b;
        idx++;
      }
      while (idx < 256) {
        palette[idx * 3] = 255;
        palette[idx * 3 + 1] = 255;
        palette[idx * 3 + 2] = 255;
        idx++;
      }
      return palette;
    }

    const makeBox = (items) => {
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
      let totalWeight = 0;
      for (let i = 0; i < items.length; i++) {
        const c = items[i];
        if (c.r < rMin) rMin = c.r;
        if (c.r > rMax) rMax = c.r;
        if (c.g < gMin) gMin = c.g;
        if (c.g > gMax) gMax = c.g;
        if (c.b < bMin) bMin = c.b;
        if (c.b > bMax) bMax = c.b;
        totalWeight += c.count;
      }
      const rSpan = rMax - rMin;
      const gSpan = gMax - gMin;
      const bSpan = bMax - bMin;
      const longestAxis = rSpan >= gSpan && rSpan >= bSpan ? 'r' : (gSpan >= bSpan ? 'g' : 'b');
      const maxSpan = Math.max(rSpan, gSpan, bSpan);
      return { items, totalWeight, longestAxis, score: maxSpan * Math.sqrt(totalWeight) };
    };

    const boxes = [makeBox(uniqueColors)];
    // Reserve 1 slot for pure white (255,255,255) so white backgrounds never shift
    const targetBoxes = maxColors - 1;

    while (boxes.length < targetBoxes) {
      // Pick box with highest score that has > 1 unique color
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i].items.length > 1 && boxes[i].score > bestScore) {
          bestScore = boxes[i].score;
          bestIdx = i;
        }
      }
      if (bestIdx === -1) break;

      const box = boxes[bestIdx];
      const axis = box.longestAxis;
      box.items.sort((a, b) => a[axis] - b[axis]);

      // Split near weighted median
      let acc = 0;
      const halfWeight = box.totalWeight * 0.5;
      let splitIdx = 1;
      for (let i = 0; i < box.items.length - 1; i++) {
        acc += box.items[i].count;
        if (acc >= halfWeight) {
          splitIdx = i + 1;
          break;
        }
      }
      const left = box.items.slice(0, splitIdx);
      const right = box.items.slice(splitIdx);
      boxes.splice(bestIdx, 1, makeBox(left), makeBox(right));
    }

    let pIdx = 0;
    // Slot 0: pure white
    palette[0] = 255;
    palette[1] = 255;
    palette[2] = 255;
    pIdx = 1;

    for (const box of boxes) {
      if (pIdx >= 256) break;
      let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
      for (const c of box.items) {
        rSum += c.r * c.count;
        gSum += c.g * c.count;
        bSum += c.b * c.count;
        wSum += c.count;
      }
      palette[pIdx * 3] = Math.round(rSum / wSum);
      palette[pIdx * 3 + 1] = Math.round(gSum / wSum);
      palette[pIdx * 3 + 2] = Math.round(bSum / wSum);
      pIdx++;
    }

    while (pIdx < 256) {
      palette[pIdx * 3] = 255;
      palette[pIdx * 3 + 1] = 255;
      palette[pIdx * 3 + 2] = 255;
      pIdx++;
    }

    return palette;
  }

  class GifEncoder {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.frames = []; // { rgba: Uint8ClampedArray, delayMs: number }
    }

    addFrame(imageData, delayMs = 80) {
      this.frames.push({
        rgba: new Uint8ClampedArray(imageData.data),
        delayMs: Math.max(20, delayMs)
      });
    }

    async encode(onProgress, shouldCancel) {
      if (this.frames.length === 0) throw new Error('No frames added to GifEncoder');

      const W = this.width;
      const H = this.height;

      // 1. Build optimal 256-color global palette across frames
      const keyRgbas = [];
      const sampleCount = Math.min(this.frames.length, 8);
      for (let i = 0; i < sampleCount; i++) {
        const idx = Math.floor((i * this.frames.length) / sampleCount);
        keyRgbas.push(this.frames[idx].rgba);
      }
      const palette = buildMedianCutPalette(keyRgbas, 256);

      // Lazy 6-bit RGB lookup table (64x64x64 = 262,144 entries) for O(1) color mapping
      const lut = new Int16Array(262144);
      lut.fill(-1);

      const mapColor = (r, g, b) => {
        // Exact fast-path for pure white
        if (r >= 253 && g >= 253 && b >= 253) return 0;
        const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
        let mapped = lut[key];
        if (mapped !== -1) return mapped;

        let bestIdx = 0;
        let bestDist = 1e9;
        for (let i = 0; i < 256; i++) {
          const dr = r - palette[i * 3];
          const dg = g - palette[i * 3 + 1];
          const db = b - palette[i * 3 + 2];
          // Weighted Euclidean color distance
          const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
            if (dist === 0) break;
          }
        }
        lut[key] = bestIdx;
        return bestIdx;
      };

      // Byte chunks collector
      const outChunks = [];
      const pushBytes = (arr) => outChunks.push(new Uint8Array(arr));

      // Header: GIF89a
      pushBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

      // Logical Screen Descriptor: GCT flag = 1, colorRes = 7, sort = 0, gctSize = 7 (256 colors) -> 0xF7
      pushBytes([
        W & 0xff, (W >> 8) & 0xff,
        H & 0xff, (H >> 8) & 0xff,
        0xf7, 0x00, 0x00
      ]);

      // Global Color Table (768 bytes)
      outChunks.push(palette);

      // NETSCAPE2.0 Infinite Loop Application Extension
      pushBytes([
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00
      ]);

      // Reusable index buffer & LZW hash table (prime size 8192 power-of-2 mask)
      const pixelCount = W * H;
      const indexed = new Uint8Array(pixelCount);
      const HASH_SIZE = 8192;
      const HASH_MASK = HASH_SIZE - 1;
      const hashKeys = new Int32Array(HASH_SIZE);
      const hashVals = new Int16Array(HASH_SIZE);

      const compressLZW = (pixels) => {
        const minCodeSize = 8;
        const clearCode = 256;
        const eoiCode = 257;
        let codeSize = 9;
        let nextCode = 258;
        let maxCode = 511;

        hashKeys.fill(-1);

        // Pre-allocate generous buffer for compressed bytes (handles worst-case LZW expansion)
        const out = new Uint8Array(Math.ceil(pixels.length * 1.65) + 8192);
        let outLen = 0;

        // Sub-block staging
        const block = new Uint8Array(256);
        let blockLen = 0;

        let bitBuf = 0;
        let bitCount = 0;

        const flushBlock = () => {
          if (blockLen > 0) {
            out[outLen++] = blockLen;
            out.set(block.subarray(0, blockLen), outLen);
            outLen += blockLen;
            blockLen = 0;
          }
        };

        const emitCode = (code) => {
          bitBuf |= code << bitCount;
          bitCount += codeSize;
          while (bitCount >= 8) {
            block[blockLen++] = bitBuf & 0xff;
            bitBuf >>= 8;
            bitCount -= 8;
            if (blockLen === 255) flushBlock();
          }
        };

        emitCode(clearCode);

        let prefix = pixels[0];
        for (let i = 1; i < pixels.length; i++) {
          const k = pixels[i];
          const key = (prefix << 8) | k;
          let slot = ((prefix << 5) ^ k ^ (prefix >> 3)) & HASH_MASK;
          let found = -1;

          while (hashKeys[slot] !== -1) {
            if (hashKeys[slot] === key) {
              found = hashVals[slot];
              break;
            }
            slot = (slot + 1) & HASH_MASK;
          }

          if (found !== -1) {
            prefix = found;
          } else {
            emitCode(prefix);
            if (nextCode < 4096) {
              hashKeys[slot] = key;
              hashVals[slot] = nextCode;
              if (nextCode > maxCode && codeSize < 12) {
                codeSize++;
                maxCode = (1 << codeSize) - 1;
              }
              nextCode++;
            } else {
              emitCode(clearCode);
              hashKeys.fill(-1);
              codeSize = 9;
              nextCode = 258;
              maxCode = 511;
            }
            prefix = k;
          }
        }

        emitCode(prefix);
        emitCode(eoiCode);

        if (bitCount > 0) {
          block[blockLen++] = bitBuf & 0xff;
        }
        flushBlock();
        out[outLen++] = 0x00; // Block terminator

        return out.subarray(0, outLen);
      };

      for (let f = 0; f < this.frames.length; f++) {
        if (shouldCancel && shouldCancel()) {
          return null;
        }

        const frame = this.frames[f];
        const rgba = frame.rgba;

        // Quantize frame pixels
        for (let p = 0; p < pixelCount; p++) {
          const idx = p << 2;
          indexed[p] = mapColor(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
        }

        // Graphic Control Extension
        const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
        pushBytes([
          0x21, 0xf9, 0x04,
          0x04, // disposal = 1 (do not dispose), no transparency
          delayCs & 0xff, (delayCs >> 8) & 0xff,
          0x00, 0x00
        ]);

        // Image Descriptor
        pushBytes([
          0x2c,
          0x00, 0x00, 0x00, 0x00,
          W & 0xff, (W >> 8) & 0xff,
          H & 0xff, (H >> 8) & 0xff,
          0x00
        ]);

        // LZW Minimum Code Size = 8
        pushBytes([0x08]);

        // Compressed LZW sub-blocks
        const compressed = compressLZW(indexed);
        outChunks.push(compressed.slice());

        if (onProgress) {
          onProgress((f + 1) / this.frames.length, f + 1, this.frames.length);
        }

        // Yield to event loop so frosted glass progress bar stays silky smooth
        await new Promise((r) => setTimeout(r, 0));
      }

      // Trailer
      pushBytes([0x3b]);

      return new Blob(outChunks, { type: 'image/gif' });
    }
  }

  // =========================================================================
  // 3. UNIFIED MEDIA LOADER (Image / Animated GIF & WebP / Video)
  // =========================================================================

  function seekVideo(video, timeSec) {
    return new Promise((resolve) => {
      const clamped = Math.max(0, Math.min(timeSec, Math.max(0, (video.duration || 0) - 0.01)));
      if (Math.abs(video.currentTime - clamped) < 0.008 && video.readyState >= 2) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        video.removeEventListener('seeked', done);
        requestAnimationFrame(() => resolve());
      };
      video.addEventListener('seeked', done, { once: true });
      video.currentTime = clamped;
      // Fallback timeout so a stubborn codec never hangs export
      setTimeout(done, 450);
    });
  }

  async function loadMediaFile(file) {
    const lowerName = (file.name || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();

    const isVideo =
      mime.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(lowerName);

    const isGifOrWebp =
      mime === 'image/gif' ||
      mime === 'image/webp' ||
      /\.(gif|webp)$/.test(lowerName);

    // 1. Video file
    if (isVideo) {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.crossOrigin = 'anonymous';
      // Attach invisibly to DOM so Chromium never throttles offscreen video decoding
      video.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:2px;height:2px;opacity:0.001;pointer-events:none;';
      document.body.appendChild(video);
      video.src = url;

      await new Promise((resolve, reject) => {
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          video.remove();
          reject(new Error('无法解码该视频格式，请尝试 MP4 / WebM / MOV 文件'));
        };
        const cleanup = () => {
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('error', onErr);
        };
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('error', onErr);
        video.load();
      });

      // Capture first-frame thumbnail
      const thumbCanvas = document.createElement('canvas');
      const vw = video.videoWidth || 640;
      const vh = video.videoHeight || 480;
      const scale = Math.min(1, 320 / Math.max(vw, vh));
      thumbCanvas.width = Math.max(1, Math.round(vw * scale));
      thumbCanvas.height = Math.max(1, Math.round(vh * scale));
      const tCtx = thumbCanvas.getContext('2d');
      tCtx.fillStyle = '#FFFFFF';
      tCtx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
      tCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const thumbUrl = thumbCanvas.toDataURL('image/jpeg', 0.86);

      video.play().catch(() => {});

      return {
        kind: 'video',
        name: file.name,
        url,
        video,
        duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4.0,
        width: vw,
        height: vh,
        thumbUrl,
        badge: `VIDEO · ${(Number.isFinite(video.duration) ? video.duration : 4).toFixed(1)}s`,
        dispose: () => {
          video.pause();
          video.src = '';
          video.remove();
          URL.revokeObjectURL(url);
        }
      };
    }

    // 2. Potentially animated GIF / WebP
    if (isGifOrWebp) {
      try {
        const decoded = await decodeAnimatedImage(file, 120);
        if (decoded && decoded.isAnimated) {
          const thumbUrl = decoded.frames[0].canvas.toDataURL('image/jpeg', 0.86);
          const previewUrl = URL.createObjectURL(file);
          return {
            kind: 'gif',
            name: file.name,
            previewUrl,
            frames: decoded.frames,
            totalDurationMs: decoded.totalDurationMs,
            width: decoded.width,
            height: decoded.height,
            thumbUrl,
            badge: `GIF · ${decoded.frames.length}帧`,
            dispose: () => {
              URL.revokeObjectURL(previewUrl);
            }
          };
        }
      } catch (err) {
        console.warn('Animated image decode failed, falling back to static image:', err);
      }
    }

    // 3. Standard static image (JPG / PNG / static GIF / static WebP / SVG)
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('无法读取该图片文件'));
      img.src = url;
    });

    return {
      kind: 'image',
      name: file.name,
      img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      thumbUrl: url,
      badge: 'IMAGE',
      dispose: () => {
        URL.revokeObjectURL(url);
      }
    };
  }

  /**
   * Pick best supported MediaRecorder MIME type (prefers MP4 H.264 for Apple compatibility,
   * falls back gracefully to WebM VP9/VP8).
   */
  function pickBestVideoMime() {
    if (typeof MediaRecorder === 'undefined') {
      return { mime: '', ext: 'webm' };
    }
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
      { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      } catch (_) {}
    }
    return { mime: '', ext: 'webm' };
  }

  global.MediaCodec = {
    decodeAnimatedImage,
    GifEncoder,
    loadMediaFile,
    seekVideo,
    pickBestVideoMime
  };
})(window);
