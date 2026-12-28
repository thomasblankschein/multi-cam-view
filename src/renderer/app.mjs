import { CameraPane } from './camera-pane.mjs';
import { translate } from './i18n.mjs';
import { loadSettings, saveSettings } from './settings.mjs';

const settings = loadSettings();
const t = (key, values) => translate(settings.language, key, values);
const save = () => saveSettings(settings);
let cameras = [];

const panes = ['paneX', 'paneY'].map((titleKey, index) => new CameraPane({
  titleKey,
  settings,
  state: settings.panes[index],
  translate: t,
  onChange: save,
  onSelectCamera: (deviceId) => selectCamera(index, deviceId),
}));
document.querySelector('main').append(...panes.map((pane) => pane.element));

function applyLanguage() {
  document.documentElement.lang = settings.language;
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll('[data-i18n-title]')) {
    element.title = t(element.dataset.i18nTitle);
    element.setAttribute('aria-label', element.title);
  }
  for (const button of document.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', button.dataset.language === settings.language);
  }
  for (const pane of panes) {
    pane.showCameras(cameras);
    pane.render();
  }
}

/** Selecting the camera of the other pane swaps both cameras. */
async function selectCamera(index, deviceId) {
  const pane = panes[index];
  const other = panes[1 - index];
  const swap = deviceId && other.state.deviceId === deviceId;
  if (swap) other.state.deviceId = pane.state.deviceId;
  pane.state.deviceId = deviceId;
  save();
  panes.forEach((item) => item.showCameras(cameras));
  if (swap) other.stop('starting');
  await pane.start();
  if (swap) await other.start();
}

/** Fills panes that were never configured with cameras that are still free. */
function assignFreeCameras() {
  for (const pane of panes) {
    if (pane.state.deviceId) continue;
    const free = cameras.find(({ deviceId }) => panes.every((item) => item.state.deviceId !== deviceId));
    if (free) pane.state.deviceId = free.deviceId;
  }
  save();
}

async function refreshCameras({ assign = false } = {}) {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const known = new Set(cameras.map(({ deviceId }) => deviceId));
  cameras = devices.filter(({ kind, deviceId }) => kind === 'videoinput' && deviceId);
  const added = cameras.some(({ deviceId }) => !known.has(deviceId));
  if (assign || added) assignFreeCameras();
  for (const pane of panes) {
    pane.showCameras(cameras);
    const present = cameras.some(({ deviceId }) => deviceId === pane.state.deviceId);
    if (pane.running && !present) pane.stop('disconnected');
    else if (!pane.running && present) await pane.start();
    else if (!pane.running && !present && pane.state.deviceId) pane.stop('disconnected');
  }
}

function bindToggle(id, key, apply) {
  const input = document.getElementById(id);
  input.checked = settings[key];
  input.addEventListener('change', () => {
    settings[key] = input.checked;
    save();
    apply();
  });
  apply();
}

const renderAll = () => panes.forEach((pane) => pane.render());
bindToggle('show-crosshair', 'showCrosshair', renderAll);
bindToggle('lock-crosshair', 'lockCrosshair', renderAll);
bindToggle('always-on-top', 'alwaysOnTop', () => window.desktop.setAlwaysOnTop(settings.alwaysOnTop));

const color = document.getElementById('crosshair-color');
color.value = settings.crosshairColor;
color.addEventListener('input', () => {
  settings.crosshairColor = color.value;
  save();
  renderAll();
});

const toggleFullscreen = () => (document.fullscreenElement
  ? document.exitFullscreen()
  : document.documentElement.requestFullscreen());
document.getElementById('fullscreen').addEventListener('click', toggleFullscreen);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'F11') return;
  event.preventDefault();
  toggleFullscreen();
});

for (const button of document.querySelectorAll('[data-language]')) {
  button.addEventListener('click', () => {
    settings.language = button.dataset.language;
    save();
    applyLanguage();
  });
}

// Plugging in a camera fires several events; handle them one after the other.
let refreshing = Promise.resolve();
const queueRefresh = (options) => {
  refreshing = refreshing.then(() => refreshCameras(options)).catch(console.error);
};
navigator.mediaDevices.addEventListener('devicechange', () => queueRefresh());

applyLanguage();
queueRefresh({ assign: true });
