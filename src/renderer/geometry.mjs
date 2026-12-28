// Mapping between camera image and screen.
//
// Image points are pixels relative to the image centre, in the unrotated camera
// image. Because the crosshair and the view centre are stored in this space,
// they stay on the same spot of the workpiece when the view is rotated,
// mirrored, zoomed or resized.
//
// view = { width, height, stageWidth, stageHeight, rotation, flipH, flipV, zoom, center }

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 10;

const limit = (value, min, max) => Math.min(max, Math.max(min, value));

/** Rotates clockwise, then mirrors: image direction to screen direction. */
export function orient({ x, y }, { rotation, flipH, flipV }) {
  const rotated = {
    0: { x, y },
    90: { x: -y, y: x },
    180: { x: -x, y: -y },
    270: { x: y, y: -x },
  }[rotation];
  return { x: flipH ? -rotated.x : rotated.x, y: flipV ? -rotated.y : rotated.y };
}

/** Inverse of orient(). */
export function unorient({ x, y }, { rotation, flipH, flipV }) {
  const mirrored = { x: flipH ? -x : x, y: flipV ? -y : y };
  return orient(mirrored, { rotation: (360 - rotation) % 360, flipH: false, flipV: false });
}

function orientedSize({ width, height, rotation }) {
  return rotation % 180 === 0 ? { width, height } : { width: height, height: width };
}

/** Screen pixels per image pixel. */
export function scaleOf(view) {
  const size = orientedSize(view);
  return Math.min(view.stageWidth / size.width, view.stageHeight / size.height) * view.zoom;
}

export function imageToScreen(point, view) {
  const scale = scaleOf(view);
  const offset = orient({ x: point.x - view.center.x, y: point.y - view.center.y }, view);
  return { x: view.stageWidth / 2 + offset.x * scale, y: view.stageHeight / 2 + offset.y * scale };
}

export function screenToImage(point, view) {
  const scale = scaleOf(view);
  const offset = unorient({
    x: (point.x - view.stageWidth / 2) / scale,
    y: (point.y - view.stageHeight / 2) / scale,
  }, view);
  return { x: view.center.x + offset.x, y: view.center.y + offset.y };
}

/** Keeps a point inside the camera image. */
export function limitToImage({ x, y }, { width, height }) {
  return { x: limit(x, -width / 2, width / 2), y: limit(y, -height / 2, height / 2) };
}

/** Limits panning so that no empty area appears beside an enlarged image. */
export function limitCenter(view) {
  const scale = scaleOf(view);
  const size = orientedSize(view);
  const maxX = Math.max(0, (size.width - view.stageWidth / scale) / 2);
  const maxY = Math.max(0, (size.height - view.stageHeight / scale) / 2);
  const center = orient(view.center, view);
  return unorient({ x: limit(center.x, -maxX, maxX), y: limit(center.y, -maxY, maxY) }, view);
}

/** Zooms while keeping the image point below the given screen point in place. */
export function zoomAt(view, screenPoint, zoom) {
  const anchor = screenToImage(screenPoint, view);
  const next = { ...view, zoom: limit(zoom, MIN_ZOOM, MAX_ZOOM) };
  const moved = screenToImage(screenPoint, next);
  next.center = {
    x: next.center.x + anchor.x - moved.x,
    y: next.center.y + anchor.y - moved.y,
  };
  next.center = limitCenter(next);
  return next;
}
