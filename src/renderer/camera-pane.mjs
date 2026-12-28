import {
  MAX_ZOOM, MIN_ZOOM, imageToScreen, limitCenter, limitToImage, scaleOf,
  screenToImage, unorient, zoomAt,
} from './geometry.mjs';

const RESOLUTIONS = ['640x480', '800x600', '1280x720', '1280x960', '1600x1200', '1920x1080', '2592x1944', '3840x2160'];

const ARROWS = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** One live image with its camera selection, view controls and crosshair. */
export class CameraPane {
  #stream = null;
  #request = 0;
  #message = null;

  /**
   * @param {object} options
   * @param {string} options.titleKey message key of the heading
   * @param {object} options.settings settings of the whole application
   * @param {object} options.state settings of this pane, modified in place
   * @param {Function} options.translate
   * @param {Function} options.onChange called after every change of the state
   * @param {Function} options.onSelectCamera called with the device ID chosen by the user
   */
  constructor(options) {
    Object.assign(this, options);
    const fragment = document.getElementById('pane-template').content.cloneNode(true);
    this.element = fragment.querySelector('.pane');
    this.$ = (selector) => this.element.querySelector(selector);
    this.stage = this.$('.stage');
    this.video = this.$('video');

    this.$('h2').dataset.i18n = this.titleKey;
    this.$('.resolution').append(...RESOLUTIONS.map((value) => new Option(value.replace('x', ' × '), value)));
    this.$('.resolution').value = this.state.resolution;
    Object.assign(this.$('.zoom'), { min: MIN_ZOOM, max: MAX_ZOOM, step: 0.1 });

    this.#bindControls();
    this.#bindStage();
    this.#setMessage('selectCamera');
  }

  get running() {
    return this.#stream !== null;
  }

  #bindControls() {
    this.$('.camera').addEventListener('change', (event) => this.onSelectCamera(event.target.value));
    this.$('.resolution').addEventListener('change', (event) => {
      this.state.resolution = event.target.value;
      this.onChange();
      this.start();
    });
    this.$('.rotate').addEventListener('click', () => this.#rotate());
    this.$('.flip-h').addEventListener('click', () => this.#update({ flipH: !this.state.flipH }));
    this.$('.flip-v').addEventListener('click', () => this.#update({ flipV: !this.state.flipV }));
    this.$('.zoom').addEventListener('input', (event) => this.#zoomAtCrosshair(Number(event.target.value)));
    this.$('.reset-view').addEventListener('click', () => this.#update({ zoom: 1, center: { x: 0, y: 0 } }));
    this.$('.center-crosshair').addEventListener('click', () => this.#update({ crosshair: { x: 0, y: 0 } }));
  }

  #bindStage() {
    let last = null;
    this.stage.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      last = { x: event.clientX, y: event.clientY };
      this.stage.setPointerCapture(event.pointerId);
    });
    this.stage.addEventListener('pointermove', (event) => {
      const view = last && this.#view();
      if (!view) return;
      const scale = scaleOf(view);
      const delta = unorient({ x: (event.clientX - last.x) / scale, y: (event.clientY - last.y) / scale }, view);
      last = { x: event.clientX, y: event.clientY };
      this.#moveCenter({ ...view, center: { x: view.center.x - delta.x, y: view.center.y - delta.y } });
    });
    for (const type of ['pointerup', 'pointercancel']) {
      this.stage.addEventListener(type, () => { last = null; });
    }

    this.stage.addEventListener('dblclick', (event) => {
      const view = this.#view();
      if (view) this.#placeCrosshair(screenToImage(this.#stagePoint(event), view), view);
    });
    this.stage.addEventListener('wheel', (event) => {
      event.preventDefault();
      const view = this.#view();
      if (view) this.#moveCenter(zoomAt(view, this.#stagePoint(event), view.zoom * Math.exp(-event.deltaY / 500)));
    }, { passive: false });
    this.stage.addEventListener('keydown', (event) => {
      const arrow = ARROWS[event.key];
      const view = arrow && this.#view();
      if (!view) return;
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const delta = unorient(arrow, view);
      const position = this.#toPixels(this.state.crosshair, view);
      this.#placeCrosshair({ x: position.x + delta.x * step, y: position.y + delta.y * step }, view);
    });

    this.video.addEventListener('resize', () => this.render());
    new ResizeObserver(() => this.render()).observe(this.stage);
  }

  #stagePoint(event) {
    const bounds = this.stage.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  #toPixels(point, { width, height }) {
    return { x: point.x * width, y: point.y * height };
  }

  #toFractions(point, { width, height }) {
    return { x: point.x / width, y: point.y / height };
  }

  /** Current view for the geometry functions, or null without a live image. */
  #view() {
    const { videoWidth: width, videoHeight: height } = this.video;
    const { clientWidth: stageWidth, clientHeight: stageHeight } = this.stage;
    if (!this.running || !width || !stageWidth || !stageHeight) return null;
    const { rotation, flipH, flipV, zoom, center } = this.state;
    const view = {
      width, height, stageWidth, stageHeight, rotation, flipH, flipV, zoom,
      center: this.#toPixels(center, { width, height }),
    };
    view.center = limitCenter(view);
    return view;
  }

  #update(changes) {
    Object.assign(this.state, changes);
    this.onChange();
    this.render();
  }

  #moveCenter(view) {
    this.#update({ zoom: view.zoom, center: this.#toFractions(limitCenter(view), view) });
  }

  #placeCrosshair(point, view) {
    if (this.settings.lockCrosshair || !this.settings.showCrosshair) return;
    this.#update({ crosshair: this.#toFractions(limitToImage(point, view), view) });
  }

  #rotate() {
    // Mirroring is applied after the rotation. With exactly one mirrored axis the
    // angle has to run backwards to turn the visible image clockwise.
    const step = this.state.flipH === this.state.flipV ? 90 : 270;
    this.#update({ rotation: (this.state.rotation + step) % 360 });
  }

  #zoomAtCrosshair(zoom) {
    const view = this.#view();
    if (!view) return this.#update({ zoom });
    const position = imageToScreen(this.#toPixels(this.state.crosshair, view), view);
    const visible = position.x >= 0 && position.y >= 0
      && position.x <= view.stageWidth && position.y <= view.stageHeight;
    const anchor = visible ? position : { x: view.stageWidth / 2, y: view.stageHeight / 2 };
    this.#moveCenter(zoomAt(view, anchor, zoom));
  }

  #setMessage(key, values) {
    this.#message = key && { key, values };
    this.render();
  }

  showCameras(cameras) {
    const { deviceId } = this.state;
    const select = this.$('.camera');
    const names = cameras.map((camera, index) => camera.label || this.translate('cameraNumber', { n: index + 1 }));
    const options = cameras.map((camera, index) => {
      // Two microscopes of the same type report identical names.
      const twins = names.filter((name) => name === names[index]).length > 1;
      const number = names.slice(0, index + 1).filter((name) => name === names[index]).length;
      return new Option(twins ? `${names[index]} #${number}` : names[index], camera.deviceId);
    });
    select.replaceChildren(new Option(this.translate('noSelection'), ''), ...options);
    select.value = cameras.some((camera) => camera.deviceId === deviceId) ? deviceId : '';
  }

  stop(messageKey = 'selectCamera') {
    this.#request += 1;
    this.#release();
    this.#setMessage(messageKey);
  }

  #release() {
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#stream = null;
    this.video.srcObject = null;
  }

  async start() {
    this.stop(this.state.deviceId ? 'starting' : 'selectCamera');
    if (!this.state.deviceId) return;

    const request = this.#request;
    const [width, height] = this.state.resolution.split('x').map(Number);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          deviceId: { exact: this.state.deviceId },
          width: { ideal: width },
          height: { ideal: height },
          frameRate: { ideal: 30 },
          // Use a native camera mode instead of an image cropped by the browser.
          resizeMode: 'none',
        },
      });
      if (request !== this.#request) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.#stream = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (this.#stream === stream) this.stop('disconnected');
      });
      this.video.srcObject = stream;
      this.#setMessage(null);
    } catch (error) {
      if (request !== this.#request) return;
      this.#showError(error);
    }
  }

  #showError(error) {
    const key = {
      NotAllowedError: 'errorDenied',
      NotReadableError: 'errorBusy',
      AbortError: 'errorBusy',
      NotFoundError: 'disconnected',
      OverconstrainedError: 'disconnected',
    }[error.name] ?? 'errorOther';
    this.#setMessage(key, { detail: error.message || error.name });
  }

  render() {
    const { state, settings } = this;
    this.$('.flip-h').setAttribute('aria-pressed', state.flipH);
    this.$('.flip-v').setAttribute('aria-pressed', state.flipV);
    this.$('.zoom').value = state.zoom;
    this.$('.zoom-value').textContent = `${state.zoom.toFixed(1)}×`;
    this.$('.center-crosshair').disabled = settings.lockCrosshair || !settings.showCrosshair;

    const message = this.$('.message');
    message.hidden = !this.#message;
    message.textContent = this.#message ? this.translate(this.#message.key, this.#message.values) : '';

    const view = this.#view();
    this.video.hidden = !view;
    this.$('.crosshair').toggleAttribute('hidden', !view || !settings.showCrosshair);
    this.$('.info').textContent = view ? this.#describeStream(view) : '';
    if (!view) return;
    this.#renderVideo(view);
    this.#renderCrosshair(view);
  }

  #describeStream({ width, height }) {
    const rate = this.#stream.getVideoTracks()[0].getSettings().frameRate;
    return `${width} × ${height}${rate ? ` · ${Math.round(rate)} fps` : ''}`;
  }

  #renderVideo(view) {
    const scale = scaleOf(view);
    const width = view.width * scale;
    const height = view.height * scale;
    const middle = imageToScreen({ x: 0, y: 0 }, view);
    Object.assign(this.video.style, {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${middle.x - width / 2}px, ${middle.y - height / 2}px) `
        + `scale(${view.flipH ? -1 : 1}, ${view.flipV ? -1 : 1}) rotate(${view.rotation}deg)`,
    });
  }

  #renderCrosshair(view) {
    const position = imageToScreen(this.#toPixels(this.state.crosshair, view), view);
    // One line of whole physical pixels stays sharp at display scalings such as 125 %.
    const ratio = window.devicePixelRatio;
    const thickness = Math.max(1, Math.round(ratio)) / ratio;
    const crosshair = this.$('.crosshair');
    crosshair.style.setProperty('--crosshair-color', this.settings.crosshairColor);
    crosshair.style.setProperty('--crosshair-width', `${thickness}px`);
    this.$('.crosshair .horizontal').style.top = `${position.y - thickness / 2}px`;
    this.$('.crosshair .vertical').style.left = `${position.x - thickness / 2}px`;
  }
}
