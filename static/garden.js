import { createPlantRenderer } from './plant-mesh.js';

const root = document.getElementById('garden-story');
const bar = document.getElementById('garden-bar');
const specimen = document.getElementById('specimen');
const canvas = document.getElementById('specimen-canvas');
const home = document.getElementById('plant-home');
const dock = document.getElementById('plant-dock');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const compactLayout = matchMedia('(max-width: 700px)');
const leafLayer = document.querySelector('.falling-leaves');
const clamp = number => Math.max(0, Math.min(1, number));
const interpolate = (from, to, progress) => from + (to - from) * progress;

let renderPlant;
let frame = 0;
let lastFrame = 0;
let lastDraw = -100;
let needsMeasure = true;
let geometry;
let progress;
let visible = true;

function setupPlant() {
  try {
    renderPlant = createPlantRenderer(canvas);
  } catch (error) {
    console.warn('Using the static seedling fallback.', error);
    renderPlant = null;
  }
  lastDraw = -100;
  specimen.classList.toggle('is-3d', Boolean(renderPlant));
  scheduleFrame();
}

canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  renderPlant = null;
  specimen.classList.remove('is-3d');
});
canvas.addEventListener('webglcontextrestored', setupPlant);

for (let index = 0; index < 15; index += 1) {
  const leaf = document.createElement('i');
  const length = 13 + Math.random() * 15;
  leaf.className = 'falling-leaf';
  leaf.style.setProperty('--left', `${39 + Math.random() * 57}%`);
  leaf.style.setProperty('--top', `${15 + Math.random() * 190}px`);
  leaf.style.setProperty('--size', `${6 + Math.random() * 12}px`);
  leaf.style.setProperty('--time', `${length}s`);
  leaf.style.setProperty('--delay', `${-Math.random() * length}s`);
  leaf.style.setProperty('--sway', `${-61 + Math.random() * 93}px`);
  leaf.style.setProperty('--drift', `${-230 + Math.random() * 230}px`);
  leafLayer.append(leaf);
}

function measure() {
  const bounds = root.getBoundingClientRect();
  const start = home.getBoundingClientRect();
  const end = dock.getBoundingClientRect();
  const startX = start.left - bounds.left + start.width * .5;
  const startY = start.top - bounds.top + start.height * .5;
  const endX = end.left - bounds.left + end.width * .5;
  const endY = end.top - bounds.top + end.height * .5;
  const beginScroll = Math.max(0, bounds.top + scrollY) + (compactLayout.matches ? 110 : 70);
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  const endScroll = Math.min(endY + bounds.top + scrollY - innerHeight * .48, maxScroll);
  const startScale = compactLayout.matches ? .89 : 1.04;
  const endScale = Math.min(.82, (end.width + 48) / (specimen.clientWidth * .79));
  geometry = { startX, startY, endX, endY, startScale, endScale, beginScroll, scrollDistance: Math.max(1, endScroll - beginScroll) };
  needsMeasure = false;
}

function scheduleFrame() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function draw(time) {
  frame = 0;
  bar.classList.toggle('is-floating', scrollY > 50);
  const delta = Math.min(60, time - lastFrame);
  lastFrame = time;
  const resized = needsMeasure;
  if (needsMeasure) measure();
  const { startX, startY, endX, endY, startScale, endScale, beginScroll, scrollDistance } = geometry;
  const target = clamp((scrollY - beginScroll) / scrollDistance);
  const reduced = motionPreference.matches;
  progress = reduced || progress === undefined || resized ? target : interpolate(progress, target, 1 - Math.exp(-delta / 108));
  if (Math.abs(target - progress) < .0015) progress = target;
  const coast = 1 - progress;
  const hover = reduced ? 0 : Math.sin(time / 1450) * (4 + coast * 5);
  specimen.style.setProperty('--plant-x', `${interpolate(startX, endX, progress)}px`);
  specimen.style.setProperty('--plant-y', `${interpolate(startY, endY, progress) + hover}px`);
  specimen.style.setProperty('--plant-scale', interpolate(startScale, endScale, progress));
  if (renderPlant && (reduced || resized || time - lastDraw > 28)) {
    const yaw = reduced ? .42 : .42 + progress * 2.95 + Math.sin(time / 2400) * (.06 + coast * .095);
    const pitch = reduced ? .12 : .12 + Math.sin(Math.PI * progress) * .24 + Math.sin(time / 2200) * .035;
    const breeze = reduced ? 0 : Math.sin(time / 1630) * .65 + Math.sin(time / 2230) * .35;
    renderPlant(yaw, pitch, breeze);
    lastDraw = time;
  }
  if (!reduced && (visible || progress !== target)) scheduleFrame();
}

const observeSize = new ResizeObserver(() => {
  needsMeasure = true;
  scheduleFrame();
});
observeSize.observe(root);
observeSize.observe(home);
observeSize.observe(dock);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) scheduleFrame();
}).observe(specimen);
addEventListener('scroll', scheduleFrame, { passive: true });
addEventListener('resize', () => {
  needsMeasure = true;
  scheduleFrame();
});
motionPreference.addEventListener('change', scheduleFrame);
setupPlant();
