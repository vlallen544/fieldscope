const element = id => document.getElementById(id);
const fileInput = element('image-file');
const dropZone = element('drop-zone');
const scan = element('scan');
const startModel = element('start-model');
const confidence = element('confidence');
const preview = element('preview');
const settings = document.querySelector('.settings');
const results = document.querySelector('.results');
const imageSwitch = document.querySelector('.image-switch');
const sampleButtons = [...document.querySelectorAll('.sample')];
let inputImage;
let originalUrl;
let annotatedUrl;
let busy = false;
let selection = 0;

function showNotice(message = '') {
  const notice = element('notice');
  notice.textContent = message;
  notice.hidden = !message;
}

function setModel(ready, running = false, serverAvailable = true) {
  const status = element('model-status');
  status.textContent = running ? 'Model ready' : ready ? 'Model available' : serverAvailable ? 'Model setup needed' : 'Server unavailable';
  status.classList.toggle('available', ready && !running);
  status.classList.toggle('ready', running);
  startModel.dataset.running = String(running);
  startModel.disabled = running;
  element('start-label').textContent = running ? 'Model ready' : 'Start model';
  startModel.querySelector('.start-symbol').textContent = running ? '✓' : '▷';
}

async function updateModelStatus() {
  try {
    const response = await fetch('/api/status', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const status = await response.json();
    setModel(status.ready, status.running);
  } catch {
    setModel(false, false, false);
  }
}

function showImage(annotated) {
  preview.src = annotated ? annotatedUrl : originalUrl;
  preview.alt = annotated ? 'Field photo with detected plants outlined' : 'Original field photo';
  element('original').setAttribute('aria-pressed', String(!annotated));
  element('annotated').setAttribute('aria-pressed', String(annotated));
}

function chooseImage(file, label, sample) {
  if (!file) return false;
  if (file.size > 12 * 1024 * 1024) {
    showNotice('Choose an image smaller than 12 MB.');
    return false;
  }
  if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    showNotice('Choose a JPG, PNG, or WebP image.');
    return false;
  }
  if (originalUrl) URL.revokeObjectURL(originalUrl);
  inputImage = file;
  originalUrl = URL.createObjectURL(file);
  annotatedUrl = undefined;
  element('file-label').textContent = label;
  element('empty').hidden = true;
  preview.hidden = false;
  element('download').hidden = true;
  element('download').removeAttribute('href');
  imageSwitch.hidden = true;
  element('summary').textContent = 'Image loaded. Select Detect weeds to scan it.';
  sampleButtons.forEach(button => button.setAttribute('aria-pressed', String(button === sample)));
  element('sample-name').textContent = sample ? label : '';
  scan.disabled = false;
  showNotice();
  showImage(false);
  return true;
}

function chooseUpload(file) {
  if (busy) return;
  selection += 1;
  chooseImage(file, file?.name);
}

fileInput.addEventListener('change', () => {
  chooseUpload(fileInput.files[0]);
  fileInput.value = '';
});
dropZone.addEventListener('click', event => { if (busy) event.preventDefault(); });
dropZone.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!busy) fileInput.click();
  }
});
for (const name of ['dragenter', 'dragover']) {
  dropZone.addEventListener(name, event => {
    event.preventDefault();
    if (!busy) dropZone.classList.add('dragging');
  });
}
for (const name of ['dragleave', 'drop']) {
  dropZone.addEventListener(name, event => {
    event.preventDefault();
    dropZone.classList.remove('dragging');
  });
}
dropZone.addEventListener('drop', event => chooseUpload(event.dataTransfer.files[0]));

async function loadSample(button) {
  if (busy) return false;
  const requestId = ++selection;
  try {
    const response = await fetch(`/static/photos/${button.dataset.photo}.jpg`);
    if (!response.ok) throw new Error();
    const file = await response.blob();
    return selection === requestId && !busy && chooseImage(file, button.dataset.name, button);
  } catch {
    if (selection === requestId) showNotice('The sample could not be loaded.');
    return false;
  }
}

sampleButtons.forEach(button => button.addEventListener('click', () => loadSample(button)));
startModel.addEventListener('click', async () => {
  startModel.disabled = true;
  element('start-label').textContent = 'Starting model…';
  const notice = element('model-notice');
  notice.hidden = true;
  try {
    const response = await fetch('/api/model/start', { method: 'POST' });
    const status = await response.json();
    if (!response.ok) throw new Error(status.error);
    setModel(status.ready, status.running);
  } catch (error) {
    notice.textContent = error.message;
    notice.hidden = false;
    startModel.disabled = false;
    element('start-label').textContent = 'Start model';
  }
});

function setBusy(value) {
  busy = value;
  scan.disabled = value || !inputImage;
  sampleButtons.forEach(button => { button.disabled = value; });
  confidence.disabled = value;
  element('show-crops').disabled = value;
  settings.setAttribute('aria-busy', String(value));
  results.setAttribute('aria-busy', String(value));
  scan.firstChild.textContent = value ? 'Scanning photo… ' : 'Detect weeds ';
}

scan.addEventListener('click', async () => {
  if (!inputImage || busy) return;
  selection += 1;
  setBusy(true);
  showNotice();
  element('summary').textContent = 'Scanning image…';
  const includeCrops = element('show-crops').checked;
  const form = new FormData();
  form.append('image', inputImage, 'field-photo');
  form.append('confidence', (Number(confidence.value) / 100).toFixed(2));
  form.append('show_crops', String(includeCrops));
  try {
    const response = await fetch('/api/detect', { method: 'POST', body: form });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    annotatedUrl = data.image;
    const weedCount = data.counts.weed;
    const cropCount = data.counts.crop;
    const weedText = weedCount ? `${weedCount} ${weedCount === 1 ? 'weed' : 'weeds'} detected` : 'No weeds detected at this confidence';
    element('summary').textContent = includeCrops ? `${weedText} · ${cropCount} ${cropCount === 1 ? 'crop' : 'crops'}` : weedText;
    element('download').href = annotatedUrl;
    element('download').hidden = false;
    imageSwitch.hidden = false;
    setModel(true, data.running);
    showImage(true);
  } catch (error) {
    element('summary').textContent = 'Scan could not be completed.';
    annotatedUrl = undefined;
    imageSwitch.hidden = true;
    element('download').hidden = true;
    element('download').removeAttribute('href');
    showImage(false);
    showNotice(error.message || 'The local server could not process this image.');
    updateModelStatus();
  } finally {
    setBusy(false);
  }
});

confidence.addEventListener('input', () => { element('confidence-value').value = `${confidence.value}%`; });
element('original').addEventListener('click', () => showImage(false));
element('annotated').addEventListener('click', () => showImage(true));
updateModelStatus();

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let previewMotion;

preview.addEventListener('load', () => {
  if (reducedMotion.matches) return;
  previewMotion?.cancel();
  previewMotion = preview.animate([{ opacity: .55, scale: '.99' }, { opacity: 1, scale: '1' }],
    { duration: 330, easing: 'cubic-bezier(.2,.7,.24,1)' });
});
