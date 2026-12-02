/**
 * Prosaic Intelligence — Interactive Studio Controller
 */

const PALETTES = [
  { name: '经典钴蓝', ink: '#0C37AA', paper: '#EFEFEA' },
  { name: '普鲁士蓝', ink: '#0A285E', paper: '#EAE8E1' },
  { name: '电光克莱因', ink: '#002FA7', paper: '#F4F4F6' },
  { name: '孔雀石绿', ink: '#0B5D46', paper: '#EFECE6' },
  { name: '朱砂版画', ink: '#A61C24', paper: '#F2ECE4' },
  { name: '极简碳黑', ink: '#181A20', paper: '#EBEBEB' }
];

document.addEventListener('DOMContentLoaded', async () => {
  const canvas = document.getElementById('stageCanvas');
  const engine = new window.BotanicalEngine(canvas);

  // State
  let playMode = 'choreo'; // 'choreo' | 'single'
  let isPlaying = true;
  let currentStep = 0; // 0..49
  let activeFilter = 'quad_overlay';
  let activeFlower = 0;
  let stepIntervalMs = 220; // 50 steps * 220ms = 11.0s
  let lastStepTime = performance.now();

  // Audio setup
  const bgmAudio = new Audio();
  bgmAudio.loop = true;
  if (window.PRESET_ASSETS && window.PRESET_ASSETS.bgm) {
    bgmAudio.src = window.PRESET_ASSETS.bgm;
  } else {
    bgmAudio.src = 'assets/bgm.mp3';
  }
  let audioEnabled = false;

  // Load initial generated flower presets
  const loadPresetImage = (src, slot) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        engine.analyzeImage(img, slot);
        const thumb = document.getElementById(`thumbSlot${slot}`);
        if (thumb) thumb.src = img.src;
        resolve();
      };
      img.src = src;
    });
  };

  const src1 = (window.PRESET_ASSETS && window.PRESET_ASSETS.flower1) || 'assets/flower_1.jpg';
  const src2 = (window.PRESET_ASSETS && window.PRESET_ASSETS.flower2) || 'assets/flower_2.jpg';
  await Promise.all([
    loadPresetImage(src1, 0),
    loadPresetImage(src2, 1)
  ]);

  // --- UI INITIALIZATION ---
  const stepTrack = document.getElementById('stepTrack');
  const stepCells = [];
  window.CHOREOGRAPHY.forEach((item, idx) => {
    const cell = document.createElement('div');
    cell.className = `step-cell ${item.flower === 1 ? 'flower-2' : ''}`;
    cell.title = `Step ${idx + 1}: ${item.mode} (Flower #${item.flower + 1})`;
    cell.addEventListener('click', () => {
      currentStep = idx;
      if (bgmAudio && !bgmAudio.paused && bgmAudio.duration) {
        bgmAudio.currentTime = (idx / 50) * bgmAudio.duration;
      }
      renderCurrentState();
    });
    stepTrack.appendChild(cell);
    stepCells.push(cell);
  });

  // Populate 17 Filter Pills
  const filterGrid = document.getElementById('filterGrid');
  const filterButtons = {};
  window.FILTER_MODES.forEach((f) => {
    const btn = document.createElement('button');
    btn.className = 'filter-pill';
    btn.innerHTML = `
      <span class="filter-pill-title">${f.name}</span>
      <span class="filter-pill-sub">${f.desc}</span>
    `;
    btn.addEventListener('click', () => {
      activeFilter = f.id;
      setPlayMode('single');
      renderCurrentState();
    });
    filterGrid.appendChild(btn);
    filterButtons[f.id] = btn;
  });

  // Populate Palettes
  const paletteGrid = document.getElementById('paletteGrid');
  PALETTES.forEach((pal, i) => {
    const btn = document.createElement('button');
    btn.className = `swatch-btn ${i === 0 ? 'active' : ''}`;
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

  // Mode switching ('choreo' vs 'single')
  const modeChoreoBtn = document.getElementById('modeChoreoBtn');
  const modeSingleBtn = document.getElementById('modeSingleBtn');

  function setPlayMode(mode) {
    playMode = mode;
    modeChoreoBtn.classList.toggle('active', mode === 'choreo');
    modeSingleBtn.classList.toggle('active', mode === 'single');
    renderCurrentState();
  }

  modeChoreoBtn.addEventListener('click', () => setPlayMode('choreo'));
  modeSingleBtn.addEventListener('click', () => setPlayMode('single'));

  // Play / Pause & Step transport
  const playPauseBtn = document.getElementById('playPauseBtn');
  playPauseBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    playPauseBtn.textContent = isPlaying ? '⏸ 暂停' : '▶ 播放';
    if (!isPlaying && audioEnabled) {
      bgmAudio.pause();
    } else if (isPlaying && audioEnabled) {
      bgmAudio.play().catch(() => {});
    }
  });

  document.getElementById('prevStepBtn').addEventListener('click', () => {
    isPlaying = false;
    playPauseBtn.textContent = '▶ 播放';
    bgmAudio.pause();
    currentStep = (currentStep - 1 + 50) % 50;
    renderCurrentState();
  });

  document.getElementById('nextStepBtn').addEventListener('click', () => {
    isPlaying = false;
    playPauseBtn.textContent = '▶ 播放';
    bgmAudio.pause();
    currentStep = (currentStep + 1) % 50;
    renderCurrentState();
  });

  // Audio BGM Toggle
  const audioBtn = document.getElementById('audioToggleBtn');
  audioBtn.addEventListener('click', () => {
    audioEnabled = !audioEnabled;
    if (audioEnabled) {
      audioBtn.textContent = '🔊 原声卡点: 开启';
      audioBtn.classList.add('btn-primary');
      if (isPlaying) {
        bgmAudio.currentTime = (currentStep / 50) * (bgmAudio.duration || 10.98);
        bgmAudio.play().catch(() => {});
      }
    } else {
      audioBtn.textContent = '🔇 原声卡点: 关闭';
      audioBtn.classList.remove('btn-primary');
      bgmAudio.pause();
    }
  });

  // Parameter Controls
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
    renderCurrentState();
  });

  document.getElementById('paperColorInput').addEventListener('input', (e) => {
    engine.params.paperColor = e.target.value;
    renderCurrentState();
  });

  document.getElementById('speedSlider').addEventListener('input', (e) => {
    stepIntervalMs = parseInt(e.target.value, 10);
    document.getElementById('speedVal').textContent = `${stepIntervalMs}ms`;
  });

  // Flower Slot Selection & Custom Upload
  [0, 1].forEach((slot) => {
    const card = document.getElementById(`assetCard${slot}`);
    const fileInput = document.getElementById(`fileInput${slot}`);

    card.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      activeFlower = slot;
      document.getElementById('assetCard0').classList.toggle('active', activeFlower === 0);
      document.getElementById('assetCard1').classList.toggle('active', activeFlower === 1);
      if (playMode === 'single') renderCurrentState();
    });

    document.getElementById(`uploadBtn${slot}`).addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        loadPresetImage(ev.target.result, slot).then(() => {
          activeFlower = slot;
          renderCurrentState();
        });
      };
      reader.readAsDataURL(file);
    });
  });

  // Export PNG Frame
  document.getElementById('exportPngBtn').addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = `prosaic-intelligence-step-${currentStep + 1}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  });

  // Record 11s Video (Canvas Stream + MediaRecorder)
  const recordBtn = document.getElementById('recordVideoBtn');
  let mediaRecorder = null;
  let recordedChunks = [];

  recordBtn.addEventListener('click', () => {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
      return;
    }

    recordedChunks = [];
    const stream = canvas.captureStream(30);
    const mimeTypes = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];
    const supportedMime = mimeTypes.find(m => MediaRecorder.isTypeSupported(m)) || '';

    mediaRecorder = new MediaRecorder(stream, supportedMime ? { mimeType: supportedMime, videoBitsPerSecond: 12000000 } : {});
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      recordBtn.classList.remove('recording');
      recordBtn.textContent = '⏺ 录制导出 11s 视频';
      const blob = new Blob(recordedChunks, { type: supportedMime || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `prosaic-intelligence-replica.webm`;
      a.click();
    };

    // Start from Step 0 for a clean full 50-step loop
    currentStep = 0;
    setPlayMode('choreo');
    isPlaying = true;
    playPauseBtn.textContent = '⏸ 暂停';
    recordBtn.classList.add('recording');
    recordBtn.textContent = '⏹ 录制中 (点击停止)...';
    mediaRecorder.start();

    // Auto stop after one full 50-step cycle (~11s)
    setTimeout(() => {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
    }, stepIntervalMs * 50 + 150);
  });

  // Render function
  const hudBadge = document.getElementById('hudBadge');
  const timeReadout = document.getElementById('timeReadout');

  function renderCurrentState() {
    let flowerIdx, modeId, seedVal;

    if (playMode === 'choreo') {
      const stepObj = window.CHOREOGRAPHY[currentStep];
      flowerIdx = stepObj.flower;
      modeId = stepObj.mode;
      seedVal = stepObj.seed;
    } else {
      flowerIdx = activeFlower;
      modeId = activeFilter;
      seedVal = (currentStep % 4) + 1;
    }

    engine.renderFrame({
      flowerIndex: flowerIdx,
      mode: modeId,
      seed: seedVal
    });

    // Update UI highlights
    stepCells.forEach((c, idx) => c.classList.toggle('active', idx === currentStep));
    Object.entries(filterButtons).forEach(([id, btn]) => {
      btn.classList.toggle('active', id === modeId);
    });
    document.getElementById('assetCard0').classList.toggle('active', flowerIdx === 0);
    document.getElementById('assetCard1').classList.toggle('active', flowerIdx === 1);

    const modeMeta = window.FILTER_MODES.find(m => m.id === modeId);
    const sec = ((currentStep / 50) * 10.98).toFixed(2);
    hudBadge.textContent = `STEP ${String(currentStep + 1).padStart(2, '0')}/50 · ${sec}s · ${modeMeta ? modeMeta.name : modeId} · 花卉 #${flowerIdx + 1}`;
    timeReadout.textContent = `${sec}s / 10.98s (Step ${currentStep + 1}/50)`;
  }

  // Main Animation Loop
  function tick(now) {
    if (isPlaying) {
      if (audioEnabled && !bgmAudio.paused && bgmAudio.duration) {
        const progress = (bgmAudio.currentTime % bgmAudio.duration) / bgmAudio.duration;
        const targetStep = Math.min(49, Math.floor(progress * 50));
        if (targetStep !== currentStep) {
          currentStep = targetStep;
          renderCurrentState();
        }
      } else if (now - lastStepTime >= stepIntervalMs) {
        lastStepTime = now;
        currentStep = (currentStep + 1) % 50;
        renderCurrentState();
      }
    }
    requestAnimationFrame(tick);
  }

  renderCurrentState();
  requestAnimationFrame(tick);
});
