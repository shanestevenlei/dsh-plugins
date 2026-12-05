import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detailPlacement,
  fanLayout,
  magnet,
  menuPlacement,
  placeLauncher,
} from './src/geometry.ts';

const SPACING = 12;
const SNAP = 32;
const BUTTON = 48;
const ICON = 40;

const near = (actual, expected, label, tolerance = 1e-6) => {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, received ${actual}`,
  );
};

/** Absolute centre of a fan button from its container-relative top-left. */
const centreOf = (point, leftEdge, topEdge) => ({
  x: point.x + 20 + leftEdge,
  y: point.y + 20 + topEdge,
});

test('placeLauncher keeps a free position that already fits', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 220 };
  const placed = placeLauncher({ x: 300, y: 200, edge: 'free' }, bounds, size);
  assert.deepEqual(placed, { x: 300, y: 200, edge: 'free' });
});

test('placeLauncher clamps a free position inside the padded stage', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 220 };
  const right = bounds.width - size.width - SPACING;
  const bottom = bounds.height - size.height - SPACING;

  assert.deepEqual(placeLauncher({ x: -400, y: -400, edge: 'free' }, bounds, size), {
    x: SPACING,
    y: bounds.top + SPACING,
    edge: 'free',
  });
  assert.deepEqual(placeLauncher({ x: 9999, y: 9999, edge: 'free' }, bounds, size), {
    x: right,
    y: bottom,
    edge: 'free',
  });
});

test('placeLauncher pins the launcher to each docked edge', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 220 };
  const right = bounds.width - size.width - SPACING;
  const bottom = bounds.height - size.height - SPACING;

  assert.deepEqual(placeLauncher({ x: 400, y: 300, edge: 'left' }, bounds, size), {
    x: SPACING,
    y: 300,
    edge: 'left',
  });
  assert.deepEqual(placeLauncher({ x: 400, y: 300, edge: 'right' }, bounds, size), {
    x: right,
    y: 300,
    edge: 'right',
  });
  // The bottom edge owns its row: the incoming y is ignored.
  assert.deepEqual(placeLauncher({ x: 400, y: 5, edge: 'bottom' }, bounds, size), {
    x: 400,
    y: bottom,
    edge: 'bottom',
  });
});

test('placeLauncher never pushes a right-docked launcher off a narrow stage', () => {
  const bounds = { width: 120, height: 200, top: 0 };
  const size = { width: 180, height: 220 };
  const placed = placeLauncher({ x: 10, y: 10, edge: 'right' }, bounds, size);
  assert.equal(placed.x, SPACING);
  assert.equal(placed.y, SPACING);
});

test('magnet snaps near the bottom, left and right edges', () => {
  const bounds = { width: 1000, height: 800, top: 40 };

  assert.equal(magnet(500, bounds.height - SNAP, bounds), 'bottom');
  assert.equal(magnet(500, bounds.height - 1, bounds), 'bottom');
  assert.equal(magnet(500, 600, bounds), 'free');

  assert.equal(magnet(SNAP, 600, bounds), 'left');
  assert.equal(magnet(SNAP + 1, 600, bounds), 'free');
  assert.equal(magnet(bounds.width - SNAP, 600, bounds), 'right');
  assert.equal(magnet(bounds.width - SNAP - 1, 600, bounds), 'free');

  // Bottom wins when two magnets overlap.
  assert.equal(magnet(0, bounds.height, bounds), 'bottom');
});

test('fanLayout places every icon on one arc inside the stage', () => {
  const bounds = { width: 1280, height: 800, top: 48 };
  const position = { x: 56, y: 600, edge: 'free' };
  const count = 4;
  const fan = fanLayout(count, position, bounds);

  assert.equal(fan.points.length, count);
  assert.ok(fan.left <= 0, 'fan container must start at or before the launcher');
  assert.ok(fan.top <= 0, 'fan container must start at or above the launcher');

  const leftEdge = position.x + fan.left;
  const topEdge = position.y + fan.top;
  const centre = { x: position.x + BUTTON / 2, y: position.y + BUTTON / 2 };

  // Container box covers the launcher plus every icon's 48px hit area.
  assert.ok(leftEdge <= position.x);
  assert.ok(topEdge <= position.y);
  assert.ok(leftEdge + fan.width >= position.x + BUTTON);
  assert.ok(topEdge + fan.height >= position.y + BUTTON);

  const radii = fan.points.map(point => {
    const box = centreOf(point, leftEdge, topEdge);
    return Math.hypot(box.x - centre.x, box.y - centre.y);
  });
  for (const radius of radii) near(radius, radii[0], 'icons share one radius');

  // The 40px icon sits centred in its 48px hit area; the container is padded
  // by 24px, so the hit box may overhang by 4px on each side.
  for (const point of fan.points) {
    assert.ok(point.x >= -4 && point.y >= -4, 'points live inside the container');
    assert.ok(point.x + ICON <= fan.width, 'icon fits horizontally');
    assert.ok(point.y + ICON <= fan.height, 'icon fits vertically');
    assert.ok(leftEdge + point.x >= SPACING + 24);
    assert.ok(topEdge + point.y >= bounds.top + 4 + 24);
    assert.ok(leftEdge + point.x + BUTTON <= bounds.width - SPACING - 24);
  }

  for (const point of fan.points) {
    const box = centreOf(point, leftEdge, topEdge);
    near(point.fromX, (centre.x - box.x) * 0.8, 'fromX');
    near(point.fromY, (centre.y - box.y) * 0.8, 'fromY');
  }
});

test('fanLayout draws a rim through the icons and a guide 24px outside it', () => {
  const bounds = { width: 1280, height: 800, top: 48 };
  const position = { x: 56, y: 600, edge: 'free' };
  const fan = fanLayout(4, position, bounds);
  const leftEdge = position.x + fan.left;
  const topEdge = position.y + fan.top;

  const parse = path => {
    const match = /^M ([\d.-]+) ([\d.-]+) A ([\d.-]+) ([\d.-]+) 0 0 ([01]) ([\d.-]+) ([\d.-]+)$/.exec(path);
    assert.ok(match, `unexpected arc path: ${path}`);
    const [, x1, y1, rx, ry, hand, x2, y2] = match.map(Number);
    return { x1, y1, rx, ry, hand, x2, y2 };
  };

  const rim = parse(fan.rim);
  const guide = parse(fan.guide);

  near(rim.x1, fan.points[0].x + 20, 'rim starts at the first icon');
  near(rim.y1, fan.points[0].y + 20, 'rim starts at the first icon');
  near(rim.x2, fan.points.at(-1).x + 20, 'rim ends at the last icon');
  near(rim.y2, fan.points.at(-1).y + 20, 'rim ends at the last icon');
  assert.equal(rim.rx, rim.ry);
  near(guide.rx, rim.rx + 24, 'guide sits 24px outside the rim');
  near(guide.ry, rim.ry + 24, 'guide sits 24px outside the rim');
  assert.equal(guide.hand, rim.hand);
  assert.ok(fan.left <= 0);
  assert.ok(fan.top < 0);
});

test('fanLayout omits the arc for a single icon', () => {
  const bounds = { width: 1280, height: 800, top: 48 };
  const position = { x: 56, y: 600, edge: 'free' };
  const fan = fanLayout(1, position, bounds);
  const centre = { x: position.x + BUTTON / 2, y: position.y + BUTTON / 2 };
  const box = centreOf(fan.points[0], position.x + fan.left, position.y + fan.top);

  near(Math.hypot(box.x - centre.x, box.y - centre.y), 76, 'a lone icon sits 76px out');
  assert.equal(fan.rim, '');
  assert.equal(fan.guide, '');
});

test('fanLayout falls back to a compact grid when no arc fits', () => {
  const bounds = { width: 260, height: 260, top: 40 };
  const position = { x: SPACING, y: 120, edge: 'left' };
  const count = 6;
  const fan = fanLayout(count, position, bounds);

  assert.equal(fan.points.length, count);
  assert.equal(fan.rim, '');
  assert.equal(fan.guide, '');

  const leftEdge = position.x + fan.left;
  const topEdge = position.y + fan.top;
  const firstRow = fan.points.slice(0, 5);
  assert.equal(new Set(firstRow.map(point => point.y)).size, 1, 'one row shares a y');
  for (let index = 1; index < firstRow.length; index += 1) {
    near(firstRow[index].x - firstRow[index - 1].x, 44, 'columns sit on the 44px step');
  }
  near(fan.points[5].y - firstRow[0].y, 44, 'wrapped row sits one step below');
  for (const point of fan.points) {
    assert.ok(point.x >= 0 && point.y >= 0);
    assert.ok(leftEdge + point.x >= SPACING, 'grid starts inside the left padding');
    assert.ok(leftEdge + point.x + BUTTON <= bounds.width, 'grid stays inside the stage');
  }
});

test('fanLayout still reports a container when every entry is hidden', () => {
  const bounds = { width: 1280, height: 800, top: 48 };
  const position = { x: 56, y: 600, edge: 'free' };
  const fan = fanLayout(0, position, bounds);

  assert.deepEqual(fan.points, []);
  assert.equal(fan.left, 0);
  assert.equal(fan.top, 0);
  assert.equal(fan.width, BUTTON);
  assert.equal(fan.height, BUTTON);
  assert.equal(fan.rim, '');
  assert.equal(fan.guide, '');
});

test('menuPlacement opens to the right on the left half of the stage', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 220 };
  const position = { x: 100, y: 300, edge: 'free' };
  const menu = menuPlacement(position, bounds, size);

  assert.deepEqual(menu, { left: 56, top: -48, side: 'right' });
});

test('menuPlacement flips to the left on the right half of the stage', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 220 };
  const position = { x: 700, y: 300, edge: 'free' };
  const menu = menuPlacement(position, bounds, size);

  assert.equal(menu.side, 'left');
  assert.equal(menu.left, -180 - 8);
  assert.equal(menu.top, -48);
});

test('menuPlacement centres above a bottom-docked button', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 120 };
  const position = { x: 400, y: 760, edge: 'bottom' };
  const menu = menuPlacement(position, bounds, size);

  assert.equal(menu.side, 'top');
  assert.equal(menu.left, 24 - size.width / 2);
  assert.equal(menu.top, -size.height - 8);
});

test('menuPlacement clamps a menu that would leave the stage', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 180, height: 220 };
  const high = menuPlacement({ x: 100, y: 10, edge: 'free' }, bounds, size);
  assert.equal(high.top, bounds.top + SPACING - 10);

  const wide = { width: 200, height: 500 };
  const narrow = menuPlacement({ x: 90, y: 100, edge: 'free' }, wide, size);
  // Clamped to the 12px stage padding, then expressed relative to the launcher.
  assert.equal(narrow.left, SPACING - 90);
});

test('detailPlacement prefers the right side of the launcher', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 260, height: 200 };
  const position = { x: 100, y: 300, edge: 'free' };
  const anchor = { left: 0, top: 0, width: 120, height: 300 };
  const detail = detailPlacement(anchor, 100, position, bounds, size, false);

  assert.deepEqual(detail, { left: 128, top: 92, side: 'right' });
});

test('detailPlacement flips left when the launcher sits on the right half', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 260, height: 200 };
  const position = { x: 800, y: 300, edge: 'free' };
  const anchor = { left: 0, top: 0, width: 120, height: 300 };
  const detail = detailPlacement(anchor, 100, position, bounds, size, false);

  assert.equal(detail.side, 'left');
  assert.equal(detail.left, -260 - 8);
});

test('detailPlacement prefers above a bottom-docked launcher', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 260, height: 200 };
  const position = { x: 400, y: 760, edge: 'bottom' };
  const anchor = { left: 0, top: 0, width: 120, height: 300 };
  const detail = detailPlacement(anchor, 100, position, bounds, size, true);

  assert.equal(detail.side, 'top');
  assert.equal(detail.left, 400 + (120 - 260) / 2 - 400);
  assert.equal(detail.top, 760 - 200 - 8 - 760);
});

test('detailPlacement lands below when neither side nor above fits', () => {
  const bounds = { width: 300, height: 800, top: 40 };
  const size = { width: 260, height: 200 };
  const position = { x: 50, y: 40, edge: 'free' };
  const anchor = { left: 0, top: 0, width: 120, height: 300 };
  const detail = detailPlacement(anchor, 0, position, bounds, size, false);

  assert.equal(detail.side, 'below');
  // The preferred centre would leave the stage, so it clamps to the padding.
  assert.equal(detail.left, SPACING - 50);
});

test('detailPlacement falls back to the right side when every candidate overflows', () => {
  const bounds = { width: 300, height: 500, top: 40 };
  const size = { width: 260, height: 200 };
  const position = { x: 50, y: 60, edge: 'free' };
  const anchor = { left: 0, top: 0, width: 120, height: 300 };
  const detail = detailPlacement(anchor, 0, position, bounds, size, false);

  assert.equal(detail.side, 'right');
  // Preferred coordinates are clamped into the stage, then made launcher-relative.
  assert.equal(detail.left, 28 - 50);
  assert.equal(detail.top, 60 - 8 - 60);
});

test('detailPlacement offsets by the anchor and trigger row', () => {
  const bounds = { width: 1000, height: 800, top: 40 };
  const size = { width: 260, height: 200 };
  const position = { x: 100, y: 300, edge: 'free' };
  const anchor = { left: 40, top: 0, width: 200, height: 300 };
  const detail = detailPlacement(anchor, 120, position, bounds, size, false);

  // right of the container: 100 + 40 + 200 + 8, relative to the launcher.
  assert.equal(detail.left, 100 + 40 + 200 + 8 - 100);
  // aligned with the trigger row: 300 + 0 + 120 - 8, relative to the launcher.
  assert.equal(detail.top, 300 + 120 - 8 - 300);
  assert.equal(detail.side, 'right');
});
