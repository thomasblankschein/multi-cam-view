import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_ZOOM, imageToScreen, limitCenter, limitToImage, orient, scaleOf, screenToImage, unorient, zoomAt,
} from '../src/renderer/geometry.mjs';

const baseView = {
  width: 1280, height: 720, stageWidth: 640, stageHeight: 480,
  rotation: 0, flipH: false, flipV: false, zoom: 1, center: { x: 0, y: 0 },
};
const orientations = [0, 90, 180, 270].flatMap((rotation) =>
  [false, true].flatMap((flipH) => [false, true].map((flipV) => ({ rotation, flipH, flipV }))));

function assertClose(actual, expected) {
  assert.ok(Math.abs(actual.x - expected.x) < 1e-6 && Math.abs(actual.y - expected.y) < 1e-6,
    `${JSON.stringify(actual)} is not close to ${JSON.stringify(expected)}`);
}

test('fits the whole image into the stage', () => {
  assert.equal(scaleOf(baseView), 0.5);
  assert.equal(scaleOf({ ...baseView, rotation: 90 }), 0.375);
});

test('rotates clockwise on screen', () => {
  assertClose(orient({ x: 0, y: -1 }, { rotation: 90 }), { x: 1, y: 0 });
});

test('screen and image coordinates are inverse in every orientation', () => {
  for (const orientation of orientations) {
    const view = { ...baseView, ...orientation, zoom: 3, center: { x: 40, y: -25 } };
    const point = { x: 123, y: -45 };
    assertClose(unorient(orient(point, view), view), point);
    assertClose(screenToImage(imageToScreen(point, view), view), point);
  }
});

test('zooming keeps the point below the pointer in place', () => {
  for (const orientation of orientations) {
    const view = { ...baseView, ...orientation, zoom: 4 };
    const pointer = { x: 300, y: 260 };
    const next = zoomAt(view, pointer, 6);
    assertClose(screenToImage(pointer, next), screenToImage(pointer, view));
  }
});

test('zoom and positions stay within their limits', () => {
  assert.equal(zoomAt(baseView, { x: 0, y: 0 }, 99).zoom, MAX_ZOOM);
  assertClose(limitCenter({ ...baseView, center: { x: 500, y: 500 } }), { x: 0, y: 0 });
  assertClose(limitCenter({ ...baseView, zoom: 2, center: { x: 5000, y: 0 } }), { x: 320, y: 0 });
  assertClose(limitToImage({ x: 9999, y: -9999 }, baseView), { x: 640, y: -360 });
});
