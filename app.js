// ---------- state ----------
let tags = new Set();
let mobilenetModel = null;

// ---------- elements ----------
const dropzone = document.getElementById('dropzone');
const clapBody = document.getElementById('clapBody');
const clapLabel = document.getElementById('clapLabel');
const fileInput = document.getElementById('fileInput');
const previewVideo = document.getElementById('previewVideo');
const framePanel = document.getElementById('framePanel');
const frameCanvas = document.getElementById('frameCanvas');
const scanDot = document.getElementById('scanDot');
const chipsEl = document.getElementById('chips');
const newTagInput = document.getElementById('newTag');
const durationSelect = document.getElementById('durationSelect');
const searchYTBtn = document.getElementById('searchYT');
const searchTikTokBtn = document.getElementById('searchTikTok');
const searchIGBtn = document.getElementById('searchIG');
const statusLine = document.getElementById('statusLine');
const resultsEl = document.getElementById('results');

// ---------- upload interactions ----------
clapBody.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', e => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', e => {
  if (e.target.files[0]) handleFile(e.target.files[0]);
});

function handleFile(file) {
  if (!file.type.startsWith('video/')) {
    setStatus('That doesn\'t look like a video file.', true);
    return;
  }
  const url = URL.createObjectURL(file);
  previewVideo.src = url;
  previewVideo.hidden = false;
  clapLabel.hidden = true;
  previewVideo.currentTime = 0;
  previewVideo.addEventListener('loadeddata', onVideoReady, { once: true });
}

async function onVideoReady() {
  // seek to 1s (or 10% in, for very short clips) to avoid a black first frame
  const seekTo = Math.min(1, previewVideo.duration * 0.1);
  previewVideo.currentTime = seekTo;
  await new Promise(res => previewVideo.addEventListener('seeked', res, { once: true }));

  const w = previewVideo.videoWidth, h = previewVideo.videoHeight;
  frameCanvas.width = w;
  frameCanvas.height = h;
  const ctx = frameCanvas.getContext('2d');
  ctx.drawImage(previewVideo, 0, 0, w, h);

  framePanel.hidden = false;
  framePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Fast local tags first, then enrich with the AI caption once it returns.
  await runAutoTagging();
  runAICaption();
}

// ---------- in-browser auto-tagging (instant, MobileNet) ----------
async function runAutoTagging() {
  scanDot.classList.add('active');
  setStatus('Scanning frame for tags…');
  try {
    if (!mobilenetModel) {
      mobilenetModel = await mobilenet.load({ version: 2, alpha: 1.0 });
    }
    const predictions = await mobilenetModel.classify(frameCanvas, 5);
    tags = new Set();
    predictions.forEach(p => {
      if (p.probability > 0.08) {
        p.className.split(',').forEach(part => {
          const clean = part.trim().split(' ').slice(-2).join(' '); // keep it short
          if (clean) tags.add(clean.toLowerCase());
        });
      }
    });
    if (tags.size === 0) tags.add('clip');
    renderChips();
    setStatus('Tagged locally. Getting an AI description too…');
  } catch (err) {
    console.error(err);
    setStatus('Auto-tagging failed — you can still add tags manually.', true);
    renderChips();
  } finally {
    scanDot.classList.remove('active');
  }
}

// ---------- AI captioning (Hugging Face BLIP, via serverless function) ----------
const STOPWORDS = new Set(['a','an','the','of','in','on','at','with','and','to','is','are','this','that','it','for']);

async function runAICaption() {
  try {
    const dataUrl = frameCanvas.toDataURL('image/jpeg', 0.85);
    const res = await fetch('/api/caption', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl }),
    });
    const data = await res.json();

    if (!res.ok) {
      const hint = data.estimated_time
        ? ` (model is warming up, retry in ~${Math.ceil(data.estimated_time)}s)`
        : '';
      setStatus(`AI description unavailable${hint} — local tags still work fine.`, true);
      return;
    }

    const caption = data.caption;
    addCaptionChip(caption);
    caption
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 2 && !STOPWORDS.has(w))
      .forEach(w => tags.add(w));

    renderChips();
    setStatus('Tagged with AI. Edit the tags below, then search.');
  } catch (err) {
    console.error(err);
    setStatus('AI description request failed — local tags still work fine.', true);
  }
}

function addCaptionChip(caption) {
  const existing = document.getElementById('aiCaption');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.id = 'aiCaption';
  el.className = 'ai-caption';
  el.textContent = `AI sees: "${caption}"`;
  chipsEl.parentNode.insertBefore(el, chipsEl);
}

function renderChips() {
  chipsEl.innerHTML = '';
  [...tags].forEach(tag => {
    const chip = document.createElement('div');
    chip.className = 'chip auto';
    chip.innerHTML = `<span>${escapeHtml(tag)}</span>`;
    const removeBtn = document.createElement('button');
    removeBtn.textContent = '✕';
    removeBtn.onclick = () => { tags.delete(tag); renderChips(); };
    chip.appendChild(removeBtn);
    chipsEl.appendChild(chip);
  });
}

newTagInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && newTagInput.value.trim()) {
    tags.add(newTagInput.value.trim().toLowerCase());
    newTagInput.value = '';
    renderChips();
  }
});

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- search actions ----------
function currentQuery() {
  return [...tags].join(' ');
}

searchYTBtn.addEventListener('click', searchYouTube);

async function searchYouTube() {
  const q = currentQuery();
  if (!q) { setStatus('Add at least one tag first.', true); return; }

  setStatus(`Searching YouTube for "${q}"…`);
  resultsEl.innerHTML = '';
  searchYTBtn.disabled = true;

  try {
    const duration = durationSelect.value;
    const res = await fetch(`/api/youtube?q=${encodeURIComponent(q)}&duration=${duration}`);
    const data = await res.json();

    if (!res.ok) {
      setStatus(data.error || 'Search failed. Check your API key setup (see README).', true);
      return;
    }
    if (!data.items || data.items.length === 0) {
      setStatus('No results. Try broader or different tags.');
      return;
    }
    setStatus(`Found ${data.items.length} clips.`);
    renderResults(data.items);
  } catch (err) {
    console.error(err);
    setStatus('Network error while searching YouTube.', true);
  } finally {
    searchYTBtn.disabled = false;
  }
}

function renderResults(items) {
  resultsEl.innerHTML = '';
  items.forEach(item => {
    const a = document.createElement('a');
    a.className = 'result-card';
    a.href = `https://www.youtube.com/watch?v=${item.id}`;
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML = `
      <img class="result-thumb" src="${item.thumbnail}" alt="" loading="lazy">
      <div class="result-meta">
        <div class="result-title">${escapeHtml(item.title)}</div>
        <div class="result-channel">${escapeHtml(item.channelTitle)}</div>
      </div>
    `;
    resultsEl.appendChild(a);
  });
}

searchTikTokBtn.addEventListener('click', () => {
  const q = currentQuery();
  if (!q) { setStatus('Add at least one tag first.', true); return; }
  window.open(`https://www.tiktok.com/search?q=${encodeURIComponent(q)}`, '_blank');
});

searchIGBtn.addEventListener('click', () => {
  const first = [...tags][0];
  if (!first) { setStatus('Add at least one tag first.', true); return; }
  const tag = first.replace(/\s+/g, '');
  window.open(`https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`, '_blank');
});

function setStatus(msg, isError = false) {
  statusLine.textContent = msg;
  statusLine.classList.toggle('error', isError);
}
