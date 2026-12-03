/**
 * Prosaic Intelligence — Interactive Apple-Style Studio Controller
 * Supports Image / Animated GIF / Video uploads, live algorithmic filtering,
 * pure-white gallery palettes, and per-effect + full-choreography Video & GIF exports.
 */

const PALETTES = [
  { name: '纯净钴蓝', ink: '#0C37AA', paper: '#FFFFFF' },
  { name: '普鲁士蓝', ink: '#0A285E', paper: '#FFFFFF' },
  { name: '克莱因蓝', ink: '#002FA7', paper: '#FFFFFF' },
  { name: '森林松绿', ink: '#0B5D46', paper: '#FFFFFF' },
  { name: '朱砂赤印', ink: '#B4232A', paper: '#FFFFFF' },
  { name: '石墨碳黑', ink: '#1D1D1F', paper: '#FFFFFF' }
];

const DEFAULT_SLOT_LABELS = [
  '素材 #1 · 侧姿百合',
  '素材 #2 · 盛放百合'
];

document.addEventListener('DOMContentLoaded', async () => {
  const canvas = document.getElementById('stageCanvas');
  const engine = new window.BotanicalEngine(canvas);

  // Core Playback State
  let playMode = 'choreo'; // 'choreo' | 'single'
  let isPlaying = true;
  let currentStep = 0; // 0..49
  let activeFilter = 'quad_overlay';
  let activeFlower = 0;
  let stepIntervalMs = 220;
  let lastStepTime = performance.now();
  let lastTickTime = performance.now();
  let kineticPhase = 0; // 0..1 continuous smooth loop phase for single-filter live animation
  let lastKineticRenderTime = performance.now();

  // Unified Media Slots [slot0, slot1]
  const mediaSlots = [null, null];
  const presetSrcs = [
    (window.PRESET_ASSETS && window.PRESET_ASSETS.flower1) || 'assets/flower_1.jpg',
    (window.PRESET_ASSETS && window.PRESET_ASSETS.flower2) || 'assets/flower_2.jpg'
  ];

  // Export State
  const exportState = {
    active: false,
    cancelled: false,
    recorder: null
  };

  // Audio BGM setup
  const bgmAudio = new Audio();
  bgmAudio.loop = true;
  bgmAudio.src = (window.PRESET_ASSETS && window.PRESET_ASSETS.bgm) || 'assets/bgm.mp3';
  let audioEnabled = false;

  // Toast helper
  let toastTimer = null;
  const toastEl = document.getElementById('toast');
  function showToast(msg, duration = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, duration);
  }

  // Download helper
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // Load default botanical preset into slot
  async function loadPresetSlot(slot) {
    const prev = mediaSlots[slot];
    if (prev && prev.dispose) prev.dispose();

    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise((resolve) => {
      img.onload = resolve;
      img.onerror = resolve;
      img.src = presetSrcs[slot];
    });

    mediaSlots[slot] = {
      kind: 'image',
      name: DEFAULT_SLOT_LABELS[slot],
      isCustom: false,
      img,
      thumbUrl: img.src,
      badge: 'IMAGE',
      gifIndex: 0,
      gifElapsedMs: 0,
      lastVideoTime: -1
    };

    engine.analyzeImage(img, slot);
    updateSlotCardUI(slot);
  }

  function updateSlotCardUI(slot) {
    const asset = mediaSlots[slot];
    if (!asset) return;

    const imgEl = document.getElementById(`thumbSlot${slot}`);
    const vidEl = document.getElementById(`videoThumb${slot}`);
    const badgeEl = document.getElementById(`badgeSlot${slot}`);
    const labelEl = document.getElementById(`labelSlot${slot}`);
    const resetBtn = document.getElementById(`resetSlot${slot}`);

    if (asset.kind === 'video') {
      imgEl.classList.add('hidden');
      vidEl.classList.remove('hidden');
      vidEl.src = asset.url;
      vidEl.play().catch(() => {});
    } else {
      vidEl.pause();
      vidEl.removeAttribute('src');
      vidEl.classList.add('hidden');
      imgEl.classList.remove('hidden');
      imgEl.src = asset.kind === 'gif' ? asset.previewUrl : asset.thumbUrl;
    }

    badgeEl.textContent = asset.badge;
    badgeEl.classList.toggle('is-video', asset.kind === 'video');
    badgeEl.classList.toggle('is-gif', asset.kind === 'gif');

    labelEl.textContent = asset.name;
    labelEl.title = asset.name;
    resetBtn.classList.toggle('hidden', !asset.isCustom);
  }

  async function handleFileUpload(file, slot) {
    if (!file) return;
    const isMedia =
      file.type.startsWith('image/') ||
      file.type.startsWith('video/') ||
      /\.(png|jpe?g|webp|gif|svg|bmp|mp4|webm|mov|m4v|ogv)$/i.test(file.name);

    if (!isMedia) {
      showToast('请上传图片、GIF 动图或 MP4 / WebM / MOV 视频文件');
      return;
    }

    try {
      showToast(`正在载入 ${file.name}...`, 4000);
      const loaded = await window.MediaCodec.loadMediaFile(file);

      // Cleanup previous custom asset
      const prev = mediaSlots[slot];
      if (prev && prev.dispose) prev.dispose();

      mediaSlots[slot] = {
        ...loaded,
        isCustom: true,
        gifIndex: 0,
        gifElapsedMs: 0,
        lastVideoTime: -1
      };

      // Immediately analyze initial frame
      if (loaded.kind === 'video') {
        engine.analyzeImage(loaded.video, slot);
        if (!isPlaying) loaded.video.pause();
      } else if (loaded.kind === 'gif') {
        engine.analyzeImage(loaded.frames[0].canvas, slot);
      } else {
        engine.analyzeImage(loaded.img, slot);
      }

      updateSlotCardUI(slot);
      activeFlower = slot;
      document.getElementById('assetCard0').classList.toggle('active', activeFlower === 0);
      document.getElementById('assetCard1').classList.toggle('active', activeFlower === 1);
      renderCurrentState();
      showToast(`已载入素材 #${slot + 1} · ${loaded.badge}`);
    } catch (err) {
      console.error('Upload error:', err);
      showToast(err && err.message ? err.message : '素材载入失败，请尝试其他文件');
    }
  }

  // Load initial two preset botanical specimens
  await Promise.all([loadPresetSlot(0), loadPresetSlot(1)]);

  // =========================================================================
  // UI INITIALIZATION
  // =========================================================================

  // 1. 50-Step Choreography Track
  const stepTrack = document.getElementById('stepTrack');
  const stepCells = [];
  window.CHOREOGRAPHY.forEach((item, idx) => {
    const cell = document.createElement('div');
    cell.className = `step-cell ${item.flower === 1 ? 'flower-2' : ''}`;
    cell.title = `Step ${idx + 1}: ${item.mode} (素材 #${item.flower + 1})`;
    cell.addEventListener('click', () => {
      if (exportState.active) return;
      currentStep = idx;
      if (bgmAudio && !bgmAudio.paused && bgmAudio.duration) {
        bgmAudio.currentTime = (idx / 50) * bgmAudio.duration;
      }
      renderCurrentState();
    });
    stepTrack.appendChild(cell);
    stepCells.push(cell);
  });

  // 2. 17 Algorithmic Filter Rows (each with individual Video & GIF export buttons!)
  const filterGrid = document.getElementById('filterGrid');
  const filterRows = {};
  const allPerEffectExportBtns = [];

  window.FILTER_MODES.forEach((f) => {
    const parts = f.name.split(' / ');
    const numStr = parts[0] || '';
    const titleStr = parts[1] || f.name;

    const row = document.createElement('div');
    row.className = 'filter-row';
    row.setAttribute('role', 'button');
    row.setAttribute('tabindex', '0');

    row.innerHTML = `
      <div class="filter-row-main">
        <span class="filter-index">${numStr}</span>
        <div class="filter-meta">
          <span class="filter-row-title">${titleStr}</span>
          <span class="filter-row-sub">${f.desc}</span>
        </div>
      </div>
      <div class="filter-export-actions">
        <button class="filter-exp-btn exp-video" type="button" title="单独导出「${titleStr}」高清视频">
          <svg class="icon-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="6 4 20 12 6 20 6 4"></polygon>
          </svg>
          <span>视频</span>
        </button>
        <button class="filter-exp-btn exp-gif" type="button" title="单独导出「${titleStr}」动图 GIF">
          <span>GIF</span>
        </button>
      </div>
    `;

    const selectThisFilter = () => {
      if (exportState.active) return;
      activeFilter = f.id;
      setPlayMode('single');
      renderCurrentState();
    };

    row.addEventListener('click', selectThisFilter);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectThisFilter();
      }
    });

    const videoBtn = row.querySelector('.exp-video');
    const gifBtn = row.querySelector('.exp-gif');
    allPerEffectExportBtns.push(videoBtn, gifBtn);

    videoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      exportEffectAsVideo(f.id, activeFlower);
    });

    gifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      exportEffectAsGif(f.id, activeFlower);
    });

    filterGrid.appendChild(row);
    filterRows[f.id] = row;
  });

  // 3. Curated Pure-White Gallery Palettes
  const paletteGrid = document.getElementById('paletteGrid');
  PALETTES.forEach((pal, i) => {
    const btn = document.createElement('button');
    btn.className = `swatch-btn ${i === 0 ? 'active' : ''}`;
    btn.type = 'button';
    btn.innerHTML = `
      <span class="swatch-dot" style="background:${pal.ink}"></span>
      <span>${pal.name}</span>
    `;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      engine.params.inkColor = pal.ink;
      engine.params.paperColor = pal.paper;
      document.getElementById('inkColorInput').value = pal.ink;
      document.getElementById('paperColorInput').value = pal.paper;
      renderCurrentState();
    });
    paletteGrid.appendChild(btn);
  });

  // 4. Mode Switching ('choreo' vs 'single')
  const modeChoreoBtn = document.getElementById('modeChoreoBtn');
  const modeSingleBtn = document.getElementById('modeSingleBtn');
  const recordBtnLabel = document.getElementById('recordBtnLabel');
  const exportGifBtn = document.getElementById('exportGifBtn');

  function updateExportButtonLabels() {
    if (exportState.active) return;
    if (playMode === 'choreo') {
      recordBtnLabel.textContent = '导出编舞视频';
      exportGifBtn.querySelector('span').textContent = '导出编舞 GIF';
    } else {
      recordBtnLabel.textContent = '导出滤镜视频';
      exportGifBtn.querySelector('span').textContent = '导出滤镜 GIF';
    }
  }

  function setPlayMode(mode) {
    playMode = mode;
    modeChoreoBtn.classList.toggle('active', mode === 'choreo');
    modeChoreoBtn.setAttribute('aria-selected', String(mode === 'choreo'));
    modeSingleBtn.classList.toggle('active', mode === 'single');
    modeSingleBtn.setAttribute('aria-selected', String(mode === 'single'));
    updateExportButtonLabels();
    renderCurrentState();
  }

  modeChoreoBtn.addEventListener('click', () => {
    if (!exportState.active) setPlayMode('choreo');
  });
  modeSingleBtn.addEventListener('click', () => {
    if (!exportState.active) setPlayMode('single');
  });

  // 5. Playback Transport Controls
  const playPauseBtn = document.getElementById('playPauseBtn');
  const pauseIcon = document.getElementById('pauseIcon');
  const playIcon = document.getElementById('playIcon');

  function syncPlayIcons() {
    pauseIcon.classList.toggle('hidden', !isPlaying);
    playIcon.classList.toggle('hidden', isPlaying);
  }

  function syncSlotVideoPlayback(playing) {
    mediaSlots.forEach((slot) => {
      if (slot && slot.kind === 'video' && slot.video) {
        if (playing) {
          slot.video.play().catch(() => {});
        } else {
          slot.video.pause();
        }
      }
    });
  }

  playPauseBtn.addEventListener('click', () => {
    if (exportState.active) return;
    isPlaying = !isPlaying;
    syncPlayIcons();
    syncSlotVideoPlayback(isPlaying);
    if (!isPlaying && audioEnabled) {
      bgmAudio.pause();
    } else if (isPlaying && audioEnabled) {
      bgmAudio.play().catch(() => {});
    }
  });

  document.getElementById('prevStepBtn').addEventListener('click', () => {
    if (exportState.active) return;
    isPlaying = false;
    syncPlayIcons();
    syncSlotVideoPlayback(false);
    bgmAudio.pause();
    currentStep = (currentStep - 1 + 50) % 50;
    renderCurrentState();
  });

  document.getElementById('nextStepBtn').addEventListener('click', () => {
    if (exportState.active) return;
    isPlaying = false;
    syncPlayIcons();
    syncSlotVideoPlayback(false);
    bgmAudio.pause();
    currentStep = (currentStep + 1) % 50;
    renderCurrentState();
  });

  // 6. Audio BGM Toggle
  const audioBtn = document.getElementById('audioToggleBtn');
  const audioIconOff = document.getElementById('audioIconOff');
  const audioIconOn = document.getElementById('audioIconOn');
  const audioBtnLabel = document.getElementById('audioBtnLabel');

  audioBtn.addEventListener('click', () => {
    audioEnabled = !audioEnabled;
    audioIconOff.classList.toggle('hidden', audioEnabled);
    audioIconOn.classList.toggle('hidden', !audioEnabled);
    audioBtn.classList.toggle('active-toggle', audioEnabled);
    audioBtnLabel.textContent = audioEnabled ? '原声开启' : '原声关闭';

    if (audioEnabled) {
      if (isPlaying) {
        bgmAudio.currentTime = (currentStep / 50) * (bgmAudio.duration || 10.98);
        bgmAudio.play().catch(() => {});
      }
    } else {
      bgmAudio.pause();
    }
  });

  // 7. Parameter Controls
  const bindInput = (id, paramKey, valId, formatter = v => v) => {
    const el = document.getElementById(id);
    const valEl = valId ? document.getElementById(valId) : null;
    el.addEventListener('input', () => {
      const val = el.type === 'range' ? parseFloat(el.value) : el.value;
      engine.params[paramKey] = val;
      if (valEl) valEl.textContent = formatter(val);
      renderCurrentState();
    });
  };

  bindInput('titleTextInput', 'titleText');
  bindInput('fontSizeSlider', 'fontSize', 'fontSizeVal', v => `${v}px`);
  bindInput('cellSizeSlider', 'cellSize', 'cellSizeVal', v => `${v}px`);
  bindInput('contrastSlider', 'contrast', 'contrastVal', v => `${Math.round(v * 100)}%`);
  bindInput('grainSlider', 'grainAmount', 'grainVal', v => `${Math.round(v * 1000) / 10}%`);
  bindInput('stretchSlider', 'stretchPos', 'stretchVal', v => `${Math.round(v * 100)}%`);

  document.getElementById('invertTextCheck').addEventListener('change', (e) => {
    engine.params.invertText = e.target.checked;
    renderCurrentState();
  });

  document.getElementById('inkColorInput').addEventListener('input', (e) => {
    engine.params.inkColor = e.target.value;
    document.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('active'));
    renderCurrentState();
  });

  document.getElementById('paperColorInput').addEventListener('input', (e) => {
    engine.params.paperColor = e.target.value;
    document.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('active'));
    renderCurrentState();
  });

  document.getElementById('speedSlider').addEventListener('input', (e) => {
    stepIntervalMs = parseInt(e.target.value, 10);
    document.getElementById('speedVal').textContent = `${stepIntervalMs}ms`;
  });

  // 8. Media Slot Selection, File Upload, Drag-and-Drop & Reset
  [0, 1].forEach((slot) => {
    const card = document.getElementById(`assetCard${slot}`);
    const fileInput = document.getElementById(`fileInput${slot}`);
    const uploadBtn = document.getElementById(`uploadBtn${slot}`);
    const resetBtn = document.getElementById(`resetSlot${slot}`);

    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      activeFlower = slot;
      document.getElementById('assetCard0').classList.toggle('active', activeFlower === 0);
      document.getElementById('assetCard1').classList.toggle('active', activeFlower === 1);
      if (playMode === 'single') renderCurrentState();
    });

    uploadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });

    resetBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await loadPresetSlot(slot);
      renderCurrentState();
      showToast(`已恢复默认素材 #${slot + 1}`);
    });

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      fileInput.value = '';
      if (file) handleFileUpload(file, slot);
    });

    // Drag & Drop support for images, GIFs & videos
    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      card.classList.add('drag-over');
    });
    card.addEventListener('dragleave', () => {
      card.classList.remove('drag-over');
    });
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFileUpload(file, slot);
    });
  });

  // =========================================================================
  // EXPORT SYSTEM (PNG / PER-EFFECT GIF & VIDEO / FULL CHOREO GIF & VIDEO)
  // =========================================================================

  const exportProgressCard = document.getElementById('exportProgressCard');
  const exportProgressTitle = document.getElementById('exportProgressTitle');
  const exportProgressSub = document.getElementById('exportProgressSub');
  const exportProgressFill = document.getElementById('exportProgressFill');
  const cancelExportBtn = document.getElementById('cancelExportBtn');
  const recordVideoBtn = document.getElementById('recordVideoBtn');
  const quickExportVideoBtn = document.getElementById('quickExportVideoBtn');
  const quickExportGifBtn = document.getElementById('quickExportGifBtn');

  // Reusable downscale canvas for crisp, fast GIF export (640x450 exact 64:45 ratio)
  const gifCanvas = document.createElement('canvas');
  gifCanvas.width = 640;
  gifCanvas.height = 450;
  const gifCtx = gifCanvas.getContext('2d', { willReadFrequently: true });
  gifCtx.imageSmoothingEnabled = true;
  gifCtx.imageSmoothingQuality = 'high';

  function setExportUI(busy, title = '', sub = '', pct = 0) {
    exportState.active = busy;
    exportProgressCard.classList.toggle('hidden', !busy);
    if (busy) {
      exportProgressTitle.textContent = title;
      exportProgressSub.textContent = sub;
      exportProgressFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }

    exportGifBtn.disabled = busy;
    quickExportVideoBtn.disabled = busy;
    quickExportGifBtn.disabled = busy;
    allPerEffectExportBtns.forEach((b) => { b.disabled = busy; });

    if (!busy) {
      recordVideoBtn.classList.remove('recording');
      recordVideoBtn.disabled = false;
      updateExportButtonLabels();
    }
  }

  function updateExportProgress(pct, subText) {
    exportProgressFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (subText !== undefined) exportProgressSub.textContent = subText;
  }

  cancelExportBtn.addEventListener('click', () => {
    if (!exportState.active) return;
    exportState.cancelled = true;
    if (exportState.recorder && exportState.recorder.state === 'recording') {
      try {
        exportState.recorder.stop();
      } catch (_) {}
    }
    showToast('已取消导出');
  });

  function getFilterLabel(modeId) {
    const meta = window.FILTER_MODES.find(m => m.id === modeId);
    return meta ? meta.name : modeId;
  }

  function getActiveModeId() {
    if (playMode === 'choreo') {
      return window.CHOREOGRAPHY[currentStep].mode;
    }
    return activeFilter;
  }

  function getActiveSlotIndex() {
    if (playMode === 'choreo') {
      return window.CHOREOGRAPHY[currentStep].flower;
    }
    return activeFlower;
  }

  // Export High-Res PNG Frame
  document.getElementById('exportPngBtn').addEventListener('click', () => {
    const modeId = getActiveModeId();
    const link = document.createElement('a');
    link.download = `prosaic-${modeId}-step-${currentStep + 1}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast(`已导出高清帧 (${modeId}.png)`);
  });

  // Helper: sample a GIF frame at elapsedMs
  function getGifFrameAtTime(slot, elapsedMs) {
    if (!slot || slot.kind !== 'gif' || !slot.frames.length) return null;
    const total = Math.max(1, slot.totalDurationMs);
    let t = elapsedMs % total;
    for (let i = 0; i < slot.frames.length; i++) {
      if (t < slot.frames[i].delayMs) return slot.frames[i];
      t -= slot.frames[i].delayMs;
    }
    return slot.frames[slot.frames.length - 1];
  }

  // --- A. SINGLE EFFECT -> ANIMATED GIF ---
  async function exportEffectAsGif(modeId, slotIdx) {
    if (exportState.active) {
      showToast('当前有导出任务正在进行，请稍候');
      return;
    }

    const filterLabel = getFilterLabel(modeId);
    const slot = mediaSlots[slotIdx] || mediaSlots[0];
    const wasPlaying = isPlaying;

    exportState.cancelled = false;
    exportState.recorder = null;
    isPlaying = false;
    syncPlayIcons();
    bgmAudio.pause();
    syncSlotVideoPlayback(false);

    setExportUI(true, `导出单滤镜 GIF · ${filterLabel}`, '准备帧序列...', 2);
    recordVideoBtn.disabled = true;

    try {
      const encoder = new window.MediaCodec.GifEncoder(gifCanvas.width, gifCanvas.height);

      if (slot && slot.kind === 'gif' && slot.frames.length > 1) {
        // Sample up to 60 frames preserving overall GIF rhythm
        const maxOut = 60;
        const step = slot.frames.length > maxOut ? slot.frames.length / maxOut : 1;
        const count = Math.min(slot.frames.length, maxOut);

        for (let i = 0; i < count; i++) {
          if (exportState.cancelled) break;
          const srcIdx = Math.min(slot.frames.length - 1, Math.floor(i * step));
          const frame = slot.frames[srcIdx];
          engine.analyzeImage(frame.canvas, slotIdx);
          engine.renderFrame({
            flowerIndex: slotIdx,
            mode: modeId,
            seed: (i % 6) + 1
          });
          gifCtx.drawImage(canvas, 0, 0, gifCanvas.width, gifCanvas.height);
          const delayMs = Math.max(30, Math.round(frame.delayMs * step));
          encoder.addFrame(gifCtx.getImageData(0, 0, gifCanvas.width, gifCanvas.height), delayMs);

          updateExportProgress(
            5 + (i + 1) / count * 42,
            `渲染动图帧 ${i + 1} / ${count}`
          );
          await new Promise(r => setTimeout(r, 0));
        }
      } else if (slot && slot.kind === 'video' && slot.video) {
        const dur = Math.min(Math.max(slot.duration || 4.0, 1.0), 5.0);
        const fps = 12;
        const count = Math.max(12, Math.min(60, Math.round(dur * fps)));
        const delayMs = Math.round(1000 / fps);
        const savedTime = slot.video.currentTime;

        for (let i = 0; i < count; i++) {
          if (exportState.cancelled) break;
          const t = (i / count) * dur;
          await window.MediaCodec.seekVideo(slot.video, t);
          engine.analyzeImage(slot.video, slotIdx);
          engine.renderFrame({
            flowerIndex: slotIdx,
            mode: modeId,
            seed: (i % 6) + 1
          });
          gifCtx.drawImage(canvas, 0, 0, gifCanvas.width, gifCanvas.height);
          encoder.addFrame(gifCtx.getImageData(0, 0, gifCanvas.width, gifCanvas.height), delayMs);

          updateExportProgress(
            5 + (i + 1) / count * 42,
            `采样视频帧 ${i + 1} / ${count} (${t.toFixed(1)}s)`
          );
          await new Promise(r => setTimeout(r, 0));
        }
        await window.MediaCodec.seekVideo(slot.video, savedTime);
      } else {
        // Static image: render a silky 32-frame (2.56s @ 12.5fps) seamless kinetic loop
        const count = 32;
        const delayMs = 80;
        for (let i = 0; i < count; i++) {
          if (exportState.cancelled) break;
          engine.renderFrame({
            flowerIndex: slotIdx,
            mode: modeId,
            seed: i + 1,
            phase: i / count,
            kinetic: true
          });
          gifCtx.drawImage(canvas, 0, 0, gifCanvas.width, gifCanvas.height);
          encoder.addFrame(gifCtx.getImageData(0, 0, gifCanvas.width, gifCanvas.height), delayMs);

          updateExportProgress(
            5 + (i + 1) / count * 42,
            `生成动态帧 ${i + 1} / ${count}`
          );
          await new Promise(r => setTimeout(r, 0));
        }
      }

      if (!exportState.cancelled) {
        updateExportProgress(48, '正在 LZW 编码 GIF...');
        const blob = await encoder.encode(
          (ratio, cur, total) => {
            updateExportProgress(48 + ratio * 52, `编码 GIF 帧 ${cur} / ${total} (${Math.round(48 + ratio * 52)}%)`);
          },
          () => exportState.cancelled
        );

        if (blob && !exportState.cancelled) {
          const filename = `prosaic-${modeId}.gif`;
          downloadBlob(blob, filename);
          showToast(`导出完成：${filename} (${(blob.size / 1024 / 1024).toFixed(2)} MB)`);
        }
      }
    } catch (err) {
      console.error('GIF export error:', err);
      showToast('GIF 导出失败，请重试');
    } finally {
      setExportUI(false);
      isPlaying = wasPlaying;
      syncPlayIcons();
      syncSlotVideoPlayback(isPlaying);
      renderCurrentState();
    }
  }

  // --- B. FULL 50-STEP CHOREOGRAPHY -> ANIMATED GIF ---
  async function exportChoreoAsGif() {
    if (exportState.active) {
      showToast('当前有导出任务正在进行，请稍候');
      return;
    }

    const wasPlaying = isPlaying;
    exportState.cancelled = false;
    exportState.recorder = null;
    isPlaying = false;
    syncPlayIcons();
    bgmAudio.pause();
    syncSlotVideoPlayback(false);

    setExportUI(true, '导出完整编舞 GIF · 50步循环', '渲染编舞序列...', 2);
    recordVideoBtn.disabled = true;

    try {
      const encoder = new window.MediaCodec.GifEncoder(gifCanvas.width, gifCanvas.height);
      const total = window.CHOREOGRAPHY.length;

      for (let i = 0; i < total; i++) {
        if (exportState.cancelled) break;
        const stepObj = window.CHOREOGRAPHY[i];
        const slot = mediaSlots[stepObj.flower];

        if (slot && slot.kind === 'video' && slot.video) {
          const t = ((i * stepIntervalMs) / 1000) % Math.max(0.2, slot.duration || 4);
          await window.MediaCodec.seekVideo(slot.video, t);
          engine.analyzeImage(slot.video, stepObj.flower);
        } else if (slot && slot.kind === 'gif' && slot.frames.length > 0) {
          const gf = getGifFrameAtTime(slot, i * stepIntervalMs);
          if (gf) engine.analyzeImage(gf.canvas, stepObj.flower);
        }

        engine.renderFrame({
          flowerIndex: stepObj.flower,
          mode: stepObj.mode,
          seed: stepObj.seed
        });

        gifCtx.drawImage(canvas, 0, 0, gifCanvas.width, gifCanvas.height);
        encoder.addFrame(gifCtx.getImageData(0, 0, gifCanvas.width, gifCanvas.height), stepIntervalMs);

        updateExportProgress(
          4 + (i + 1) / total * 44,
          `渲染编舞帧 ${i + 1} / ${total}`
        );
        await new Promise(r => setTimeout(r, 0));
      }

      if (!exportState.cancelled) {
        updateExportProgress(48, '正在编码 50 步编舞 GIF...');
        const blob = await encoder.encode(
          (ratio, cur, tot) => {
            updateExportProgress(48 + ratio * 52, `编码 GIF 帧 ${cur} / ${tot} (${Math.round(48 + ratio * 52)}%)`);
          },
          () => exportState.cancelled
        );

        if (blob && !exportState.cancelled) {
          downloadBlob(blob, 'prosaic-choreography.gif');
          showToast(`导出完成：prosaic-choreography.gif (${(blob.size / 1024 / 1024).toFixed(2)} MB)`);
        }
      }
    } catch (err) {
      console.error('Choreo GIF export error:', err);
      showToast('编舞 GIF 导出失败');
    } finally {
      setExportUI(false);
      isPlaying = wasPlaying;
      syncPlayIcons();
      syncSlotVideoPlayback(isPlaying);
      renderCurrentState();
    }
  }

  // --- C. SINGLE EFFECT -> HIGH-RES VIDEO (.mp4 / .webm) ---
  async function exportEffectAsVideo(modeId, slotIdx) {
    if (exportState.active) {
      showToast('当前有导出任务正在进行，请稍候');
      return;
    }

    const filterLabel = getFilterLabel(modeId);
    const slot = mediaSlots[slotIdx] || mediaSlots[0];
    const wasPlaying = isPlaying;

    const { mime, ext } = window.MediaCodec.pickBestVideoMime();
    if (typeof MediaRecorder === 'undefined') {
      showToast('当前浏览器不支持视频录制，请尝试导出 GIF');
      return;
    }

    exportState.cancelled = false;
    isPlaying = false;
    syncPlayIcons();
    bgmAudio.pause();
    syncSlotVideoPlayback(false);

    let durationMs = 4000;
    if (slot && slot.kind === 'video') {
      durationMs = Math.min(Math.max((slot.duration || 4.0) * 1000, 2500), 15000);
    } else if (slot && slot.kind === 'gif') {
      durationMs = Math.min(Math.max(slot.totalDurationMs || 3000, 3000), 12000);
    }

    setExportUI(
      true,
      `导出单滤镜视频 · ${filterLabel}`,
      `正在录制 ${(durationMs / 1000).toFixed(1)}s (${ext.toUpperCase()})...`,
      0
    );
    recordVideoBtn.classList.add('recording');
    recordBtnLabel.textContent = '录制中...';

    // Prepare animated source from beginning and render clean initial frame before recording
    if (slot && slot.kind === 'video' && slot.video) {
      await window.MediaCodec.seekVideo(slot.video, 0);
      await slot.video.play().catch(() => {});
      engine.analyzeImage(slot.video, slotIdx);
      engine.renderFrame({ flowerIndex: slotIdx, mode: modeId, seed: 1 });
    } else if (slot && slot.kind === 'gif' && slot.frames.length > 0) {
      engine.analyzeImage(slot.frames[0].canvas, slotIdx);
      engine.renderFrame({ flowerIndex: slotIdx, mode: modeId, seed: 1 });
    } else {
      engine.renderFrame({ flowerIndex: slotIdx, mode: modeId, seed: 1, phase: 0, kinetic: true });
    }

    const chunks = [];
    const stream = canvas.captureStream(30);
    const recorderOpts = mime ? { mimeType: mime, videoBitsPerSecond: 12000000 } : { videoBitsPerSecond: 12000000 };
    const recorder = new MediaRecorder(stream, recorderOpts);
    exportState.recorder = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const finishedPromise = new Promise((resolve) => {
      recorder.onstop = () => {
        if (!exportState.cancelled && chunks.length > 0) {
          const blob = new Blob(chunks, { type: mime || 'video/webm' });
          const filename = `prosaic-${modeId}.${ext}`;
          downloadBlob(blob, filename);
          showToast(`视频导出完成：${filename}`);
        }
        resolve();
      };
    });

    const startTime = performance.now();
    let lastVidTime = -1;
    let lastGifFrame = null;
    let lastDrawTime = -100;

    recorder.start(100);

    await new Promise((resolveLoop) => {
      function stepRecord(now) {
        if (exportState.cancelled) {
          if (recorder.state === 'recording') recorder.stop();
          resolveLoop();
          return;
        }

        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);

        // Pace rendering at ~30fps to match captureStream(30) and keep main thread responsive
        if (now - lastDrawTime >= 30 || elapsed >= durationMs) {
          lastDrawTime = now;
          if (slot && slot.kind === 'video' && slot.video) {
            if (slot.video.readyState >= 2 && Math.abs(slot.video.currentTime - lastVidTime) >= 0.025) {
              lastVidTime = slot.video.currentTime;
              engine.analyzeImage(slot.video, slotIdx);
            }
            engine.renderFrame({
              flowerIndex: slotIdx,
              mode: modeId,
              seed: Math.floor(elapsed / 180) + 1
            });
          } else if (slot && slot.kind === 'gif' && slot.frames.length > 0) {
            const gf = getGifFrameAtTime(slot, elapsed);
            if (gf && gf !== lastGifFrame) {
              lastGifFrame = gf;
              engine.analyzeImage(gf.canvas, slotIdx);
            }
            engine.renderFrame({
              flowerIndex: slotIdx,
              mode: modeId,
              seed: Math.floor(elapsed / 180) + 1
            });
          } else {
            engine.renderFrame({
              flowerIndex: slotIdx,
              mode: modeId,
              seed: Math.floor(elapsed / 140) + 1,
              phase: progress,
              kinetic: true
            });
          }

          updateExportProgress(
            progress * 100,
            `录制 ${(elapsed / 1000).toFixed(1)}s / ${(durationMs / 1000).toFixed(1)}s · ${ext.toUpperCase()}`
          );
        }

        if (elapsed >= durationMs) {
          if (recorder.state === 'recording') recorder.stop();
          resolveLoop();
          return;
        }
        requestAnimationFrame(stepRecord);
      }
      requestAnimationFrame(stepRecord);
    });

    await finishedPromise;

    exportState.recorder = null;
    setExportUI(false);
    isPlaying = wasPlaying;
    syncPlayIcons();
    syncSlotVideoPlayback(isPlaying);
    renderCurrentState();
  }

  // --- D. FULL 50-STEP CHOREOGRAPHY -> VIDEO ---
  async function exportChoreoAsVideo() {
    if (exportState.active) {
      if (exportState.recorder && exportState.recorder.state === 'recording') {
        exportState.recorder.stop();
      }
      return;
    }

    const { mime, ext } = window.MediaCodec.pickBestVideoMime();
    if (typeof MediaRecorder === 'undefined') {
      showToast('当前浏览器不支持视频录制，请尝试导出 GIF');
      return;
    }

    const wasPlaying = isPlaying;
    const totalDurationMs = stepIntervalMs * 50;

    exportState.cancelled = false;
    isPlaying = false;
    syncPlayIcons();
    bgmAudio.pause();
    syncSlotVideoPlayback(true);

    setExportUI(
      true,
      '导出 50 步卡点编舞视频',
      `正在录制 ${(totalDurationMs / 1000).toFixed(1)}s (${ext.toUpperCase()})...`,
      0
    );
    recordVideoBtn.classList.add('recording');
    recordBtnLabel.textContent = '停止录制';

    const chunks = [];
    const stream = canvas.captureStream(30);
    const recorderOpts = mime ? { mimeType: mime, videoBitsPerSecond: 12000000 } : { videoBitsPerSecond: 12000000 };
    const recorder = new MediaRecorder(stream, recorderOpts);
    exportState.recorder = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const finishedPromise = new Promise((resolve) => {
      recorder.onstop = () => {
        if (!exportState.cancelled && chunks.length > 0) {
          const blob = new Blob(chunks, { type: mime || 'video/webm' });
          const filename = `prosaic-choreography.${ext}`;
          downloadBlob(blob, filename);
          showToast(`编舞视频导出完成：${filename}`);
        }
        resolve();
      };
    });

    const startTime = performance.now();
    const lastVidTimes = [-1, -1];
    const lastGifFrames = [null, null];

    recorder.start(100);

    await new Promise((resolveLoop) => {
      function stepChoreo(now) {
        if (exportState.cancelled || recorder.state !== 'recording') {
          if (recorder.state === 'recording') recorder.stop();
          resolveLoop();
          return;
        }

        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / totalDurationMs);
        const stepIdx = Math.min(49, Math.floor(elapsed / stepIntervalMs));
        const stepObj = window.CHOREOGRAPHY[stepIdx];
        const slot = mediaSlots[stepObj.flower];

        if (slot && slot.kind === 'video' && slot.video) {
          if (slot.video.readyState >= 2 && Math.abs(slot.video.currentTime - lastVidTimes[stepObj.flower]) >= 0.03) {
            lastVidTimes[stepObj.flower] = slot.video.currentTime;
            engine.analyzeImage(slot.video, stepObj.flower);
          }
        } else if (slot && slot.kind === 'gif' && slot.frames.length > 0) {
          const gf = getGifFrameAtTime(slot, elapsed);
          if (gf && gf !== lastGifFrames[stepObj.flower]) {
            lastGifFrames[stepObj.flower] = gf;
            engine.analyzeImage(gf.canvas, stepObj.flower);
          }
        }

        currentStep = stepIdx;
        engine.renderFrame({
          flowerIndex: stepObj.flower,
          mode: stepObj.mode,
          seed: stepObj.seed
        });
        updateHUDOnly(stepObj.flower, stepObj.mode);

        updateExportProgress(
          progress * 100,
          `Step ${String(stepIdx + 1).padStart(2, '0')}/50 · ${(elapsed / 1000).toFixed(1)}s / ${(totalDurationMs / 1000).toFixed(1)}s`
        );

        if (elapsed >= totalDurationMs) {
          if (recorder.state === 'recording') recorder.stop();
          resolveLoop();
          return;
        }
        requestAnimationFrame(stepChoreo);
      }
      requestAnimationFrame(stepChoreo);
    });

    await finishedPromise;

    exportState.recorder = null;
    setExportUI(false);
    isPlaying = wasPlaying;
    syncPlayIcons();
    syncSlotVideoPlayback(isPlaying);
    renderCurrentState();
  }

  // Topbar Global Export Actions
  exportGifBtn.addEventListener('click', () => {
    if (playMode === 'choreo') {
      exportChoreoAsGif();
    } else {
      exportEffectAsGif(activeFilter, activeFlower);
    }
  });

  recordVideoBtn.addEventListener('click', () => {
    if (exportState.active && exportState.recorder && exportState.recorder.state === 'recording') {
      exportState.recorder.stop();
      return;
    }
    if (playMode === 'choreo') {
      exportChoreoAsVideo();
    } else {
      exportEffectAsVideo(activeFilter, activeFlower);
    }
  });

  // Stage Floating Quick Single-Effect Export Pill
  quickExportVideoBtn.addEventListener('click', () => {
    exportEffectAsVideo(getActiveModeId(), getActiveSlotIndex());
  });

  quickExportGifBtn.addEventListener('click', () => {
    exportEffectAsGif(getActiveModeId(), getActiveSlotIndex());
  });

  // =========================================================================
  // RENDERING & ANIMATION LOOP
  // =========================================================================

  const hudText = document.getElementById('hudText');
  const timeReadout = document.getElementById('timeReadout');
  const quickExportLabel = document.getElementById('quickExportLabel');

  function updateHUDOnly(flowerIdx, modeId) {
    stepCells.forEach((c, idx) => c.classList.toggle('active', idx === currentStep));
    Object.entries(filterRows).forEach(([id, row]) => {
      row.classList.toggle('active', id === modeId);
    });
    document.getElementById('assetCard0').classList.toggle('active', flowerIdx === 0);
    document.getElementById('assetCard1').classList.toggle('active', flowerIdx === 1);

    const modeMeta = window.FILTER_MODES.find(m => m.id === modeId);
    const slot = mediaSlots[flowerIdx];
    const slotTag = slot && slot.kind !== 'image' ? ` · ${slot.badge}` : ` · 素材 #${flowerIdx + 1}`;
    const totalSec = (stepIntervalMs * 50) / 1000;
    const sec = ((currentStep / 50) * totalSec).toFixed(2);

    const shortTitle = modeMeta ? (modeMeta.name.split(' / ')[1] || modeMeta.name) : modeId;
    hudText.textContent = playMode === 'choreo'
      ? `STEP ${String(currentStep + 1).padStart(2, '0')}/50 · ${sec}s · ${modeMeta ? modeMeta.name : modeId}${slotTag}`
      : `单滤镜锁定 · ${modeMeta ? modeMeta.name : modeId}${slotTag}`;

    quickExportLabel.textContent = shortTitle;
    timeReadout.textContent = `${sec}s / ${totalSec.toFixed(2)}s · Step ${String(currentStep + 1).padStart(2, '0')}/50`;
  }

  function renderCurrentState() {
    let flowerIdx, modeId, seedVal;
    let useKinetic = false;
    let phaseVal = 0;

    if (playMode === 'choreo') {
      const stepObj = window.CHOREOGRAPHY[currentStep];
      flowerIdx = stepObj.flower;
      modeId = stepObj.mode;
      seedVal = stepObj.seed;
    } else {
      flowerIdx = activeFlower;
      modeId = activeFilter;
      const slot = mediaSlots[flowerIdx];
      const isStaticImg = !slot || slot.kind === 'image';
      useKinetic = isStaticImg;
      phaseVal = kineticPhase;
      seedVal = isStaticImg ? (Math.floor(kineticPhase * 24) + 1) : ((currentStep % 6) + 1);
    }

    engine.renderFrame({
      flowerIndex: flowerIdx,
      mode: modeId,
      seed: seedVal,
      phase: phaseVal,
      kinetic: useKinetic
    });

    updateHUDOnly(flowerIdx, modeId);
  }

  // Advance live video or animated GIF frame for a slot if needed
  function syncAnimatedSlotFrame(slotIdx, dtMs) {
    const slot = mediaSlots[slotIdx];
    if (!slot) return false;

    if (slot.kind === 'video' && slot.video) {
      if (slot.video.readyState >= 2 && Math.abs(slot.video.currentTime - slot.lastVideoTime) >= 0.036) {
        slot.lastVideoTime = slot.video.currentTime;
        engine.analyzeImage(slot.video, slotIdx);
        return true;
      }
      return false;
    }

    if (slot.kind === 'gif' && slot.frames && slot.frames.length > 1) {
      slot.gifElapsedMs += dtMs;
      let changed = false;
      let guard = 0;
      while (slot.gifElapsedMs >= slot.frames[slot.gifIndex].delayMs && guard < 10) {
        slot.gifElapsedMs -= slot.frames[slot.gifIndex].delayMs;
        slot.gifIndex = (slot.gifIndex + 1) % slot.frames.length;
        changed = true;
        guard++;
      }
      if (changed) {
        engine.analyzeImage(slot.frames[slot.gifIndex].canvas, slotIdx);
        return true;
      }
    }

    return false;
  }

  function tick(now) {
    const dt = Math.min(100, Math.max(0, now - lastTickTime));
    lastTickTime = now;

    if (isPlaying && !exportState.active) {
      let needsRender = false;

      if (playMode === 'choreo') {
        if (audioEnabled && !bgmAudio.paused && bgmAudio.duration) {
          const progress = (bgmAudio.currentTime % bgmAudio.duration) / bgmAudio.duration;
          const targetStep = Math.min(49, Math.floor(progress * 50));
          if (targetStep !== currentStep) {
            currentStep = targetStep;
            needsRender = true;
          }
        } else if (now - lastStepTime >= stepIntervalMs) {
          lastStepTime = now;
          currentStep = (currentStep + 1) % 50;
          needsRender = true;
        }
        const activeSlotIdx = window.CHOREOGRAPHY[currentStep].flower;
        if (syncAnimatedSlotFrame(activeSlotIdx, dt)) {
          needsRender = true;
        }
      } else {
        // Single filter mode
        const slot = mediaSlots[activeFlower];
        if (slot && (slot.kind === 'video' || slot.kind === 'gif')) {
          if (syncAnimatedSlotFrame(activeFlower, dt)) {
            needsRender = true;
          }
          if (now - lastStepTime >= stepIntervalMs) {
            lastStepTime = now;
            currentStep = (currentStep + 1) % 50;
            needsRender = true;
          }
        } else {
          // Static image: smooth 30fps live kinetic motion so preview matches exported video/GIF
          kineticPhase = (kineticPhase + dt / 4000) % 1;
          if (now - lastKineticRenderTime >= 33) {
            lastKineticRenderTime = now;
            needsRender = true;
          }
        }
      }

      if (needsRender) {
        renderCurrentState();
      }
    }

    requestAnimationFrame(tick);
  }

  updateExportButtonLabels();
  renderCurrentState();
  requestAnimationFrame(tick);
});
