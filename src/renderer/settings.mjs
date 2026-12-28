const STORAGE_KEY = 'multi-cam-view';

const defaultPane = () => ({
  deviceId: '',
  resolution: '1280x720',
  rotation: 0,
  flipH: false,
  flipV: false,
  zoom: 1,
  // Fractions of the image size relative to the image centre, so they survive a
  // change of resolution.
  center: { x: 0, y: 0 },
  crosshair: { x: 0, y: 0 },
});

const defaults = () => ({
  language: navigator.language.startsWith('de') ? 'de' : 'en',
  showCrosshair: true,
  lockCrosshair: false,
  crosshairColor: '#00ff66',
  alwaysOnTop: false,
  panes: [defaultPane(), defaultPane()],
});

export function loadSettings() {
  const base = defaults();
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
    return {
      ...base,
      ...stored,
      panes: base.panes.map((pane, index) => ({ ...pane, ...stored.panes?.[index] })),
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
