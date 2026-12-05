/**
 * Pure placement math for the floating quick dock: where the launcher sits,
 * which edge it snaps to, how the fan spreads, and where the menu and detail
 * panels land. Every coordinate is local to the stage overlay that hosts the
 * launcher, and every function is free of DOM access so layout can be tested
 * without a browser.
 */

/** Edge a dragged launcher snaps to; `free` keeps the pointer position. */
export type Edge = 'free' | 'left' | 'right' | 'bottom'

/** Launcher top-left in stage coordinates, plus the edge it is docked to. */
export interface Position {
  x: number
  y: number
  edge: Edge
}

/** Stage size in stage coordinates, and the height of its fixed top bar. */
export interface Bounds {
  width: number
  height: number
  top: number
}

/** A rendered box: the launcher, a flyout menu, or a detail panel. */
export interface Size {
  width: number
  height: number
}

/** A box positioned relative to the launcher. */
export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** One fan icon: container-relative top-left, plus the CSS entry offset. */
export interface FanPoint {
  x: number
  y: number
  fromX: number
  fromY: number
}

/** Everything the fan needs: container box, icon boxes, and the two arcs. */
export interface Fan {
  left: number
  top: number
  width: number
  height: number
  points: FanPoint[]
  rim: string
  guide: string
}

/** Where a flyout menu or detail panel lands, relative to the launcher. */
export interface Placement {
  left: number
  top: number
  side: 'left' | 'right' | 'top' | 'below'
}

/** Gap kept between the launcher and the stage edges. */
const SPACING = 12
/** Pointer distance from an edge that triggers a snap. */
const SNAP = 32
/** Hit area of a fan icon. */
const BUTTON = 48
/** Half a fan icon, from its centre to its box edge. */
const ICON_HALF = BUTTON / 2
/** Gap between the fan arc and its guide line. */
const GUIDE_GAP = 24
/** Step between icons in the compact fallback grid. */
const GRID_STEP = 44

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value))

/** Stage edges in absolute coordinates, after padding and the top bar. */
interface FanBounds {
  left: number
  right: number
  top: number
  bottom: number
}

interface ArcPoint {
  angle: number
  x: number
  y: number
}

/** A fitted arc plus the two arcs drawn through it. */
interface FittedFan {
  points: ArcPoint[]
  radius: number
  clockwise: boolean
}

/**
 * Keep the launcher inside the padded stage, snapping docked edges.
 *
 * The docked edges own their row and column, so a stale pointer coordinate
 * never drags the launcher off its edge; `free` positions are only clamped.
 * @param position - desired launcher top-left and its snap edge.
 * @param bounds - stage size and fixed top-bar height.
 * @param size - rendered launcher size.
 * @returns the launcher position that fits the stage.
 */
export function placeLauncher(position: Position, bounds: Bounds, size: Size): Position {
  const ceiling = bounds.top + SPACING
  const right = Math.max(SPACING, bounds.width - size.width - SPACING)
  const bottom = Math.max(ceiling, bounds.height - SPACING - size.height)
  const desiredX = Number.isFinite(position.x)
    ? position.x
    : (bounds.width - size.width) / 2
  const left =
    position.edge === 'left'
      ? SPACING
      : position.edge === 'right'
        ? right
        : clamp(desiredX, SPACING, right)
  const top =
    position.edge === 'bottom'
      ? bottom
      : clamp(Number.isFinite(position.y) ? position.y : ceiling, ceiling, bottom)
  return { x: left, y: top, edge: position.edge }
}

/**
 * Pick the edge a pointer should snap the launcher to.
 * @param x - pointer x in stage coordinates.
 * @param y - pointer y in stage coordinates.
 * @param bounds - stage size and fixed top-bar height.
 * @returns the nearest snap edge, or `free` away from every edge.
 */
export function magnet(x: number, y: number, bounds: Bounds): Edge {
  if (y >= bounds.height - SNAP) return 'bottom'
  if (x <= SNAP) return 'left'
  if (x >= bounds.width - SNAP) return 'right'
  return 'free'
}

/**
 * Search outward from the preferred direction for an arc that keeps all icons
 * inside the stage, widening the sweep from tight to broad.
 * @returns the first arc that fits, or `null` when the stage is too small.
 */
function fitFan(
  count: number,
  centerX: number,
  centerY: number,
  preferred: number,
  bounds: FanBounds,
): FittedFan | null {
  const steps = count - 1
  const directions = [0, 1, -1, 2, -2, 3, -3, 4]
  for (const spread of [2.36, 1.9, 1.5, 1.15]) {
    const sweep = Math.min(spread, steps * 0.52)
    const radius = steps
      ? Math.max(76, 50 / (2 * Math.sin(sweep / steps / 2)))
      : 76
    for (const turn of directions) {
      const direction = preferred + (turn * Math.PI) / 4
      const clockwise = Math.cos(direction) >= -0.01
      const points = Array.from({ length: count }, (_, index) => {
        const offset = steps ? sweep * (index / steps - 0.5) : 0
        const angle = direction + (clockwise ? offset : -offset)
        return {
          angle,
          x: centerX + radius * Math.cos(angle),
          y: centerY + radius * Math.sin(angle),
        }
      })
      if (
        points.every(
          point =>
            point.x - ICON_HALF >= bounds.left &&
            point.x + ICON_HALF <= bounds.right &&
            point.y - ICON_HALF >= bounds.top &&
            point.y + ICON_HALF <= bounds.bottom,
        )
      ) {
        return { points, radius, clockwise }
      }
    }
  }
  return null
}

/**
 * Last resort on a cramped stage: pack icons into a grid on whichever side has
 * more room. Rows may spill past the padding; the caller still gets a box.
 */
function compactFan(
  count: number,
  centerX: number,
  centerY: number,
  bounds: FanBounds,
): ArcPoint[] {
  const availableAbove = centerY - 28 - bounds.top
  const availableBelow = bounds.bottom - centerY - 28
  const above = availableAbove >= availableBelow
  const maxColumns = Math.max(1, Math.floor((bounds.right - bounds.left) / GRID_STEP))
  const rows = Math.max(1, Math.floor(Math.max(availableAbove, availableBelow) / GRID_STEP))
  const columns = Math.min(
    maxColumns,
    Math.max(Math.min(count, 3), Math.ceil(count / rows)),
  )
  const left = clamp(
    centerX - columns * (GRID_STEP / 2),
    bounds.left,
    bounds.right - columns * GRID_STEP,
  )
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns)
    const distance =
      50 + (above ? Math.ceil(count / columns) - 1 - row : row) * GRID_STEP
    return {
      angle: 0,
      x: left + GRID_STEP / 2 + (index % columns) * GRID_STEP,
      y: centerY + (above ? -distance : distance),
    }
  })
}

/** SVG arc through the outer icons, or an empty string for a lone icon. */
function arcPath(
  fan: FittedFan | null,
  points: ArcPoint[],
  centerX: number,
  centerY: number,
  leftEdge: number,
  topEdge: number,
  offset: number,
): string {
  if (!fan || points.length < 2) return ''
  const radius = fan.radius + offset
  const coordinate = (point: ArcPoint): string =>
    `${centerX - leftEdge + radius * Math.cos(point.angle)} ${
      centerY - topEdge + radius * Math.sin(point.angle)
    }`
  return `M ${coordinate(points[0])} A ${radius} ${radius} 0 0 ${
    Number(fan.clockwise)
  } ${coordinate(points[points.length - 1])}`
}

/**
 * Lay the visible entries out around the launcher.
 *
 * The returned box is relative to the launcher (`left`/`top` are non-positive,
 * because the fan grows up and to the left), while each point is the icon's
 * top-left inside that box. `fromX`/`fromY` feed the CSS entry transition, so
 * icons fly in from the launcher centre.
 * @param count - number of visible entries.
 * @param position - launcher top-left and snap edge.
 * @param bounds - stage size and fixed top-bar height.
 * @returns the fan container, icon points, and its two arc paths.
 */
export function fanLayout(count: number, position: Position, bounds: Bounds): Fan {
  const centerX = position.x + ICON_HALF
  const centerY = position.y + ICON_HALF
  const fanBounds: FanBounds = {
    left: SPACING,
    right: bounds.width - SPACING,
    top: bounds.top + 4,
    bottom: bounds.height - SPACING,
  }
  const preferred =
    position.edge === 'bottom'
      ? -Math.PI / 2
      : centerX > bounds.width / 2
        ? Math.PI
        : 0
  const fitted = fitFan(count, centerX, centerY, preferred, fanBounds)
  const points = fitted?.points ?? compactFan(count, centerX, centerY, fanBounds)

  // The container includes the launcher so the pointer can cross the gaps.
  const leftEdge = Math.min(position.x, ...points.map(point => point.x - ICON_HALF))
  const topEdge = Math.min(position.y, ...points.map(point => point.y - ICON_HALF))
  const width =
    Math.max(position.x + BUTTON, ...points.map(point => point.x + ICON_HALF)) - leftEdge
  const height =
    Math.max(position.y + BUTTON, ...points.map(point => point.y + ICON_HALF)) - topEdge

  return {
    left: leftEdge - position.x,
    top: topEdge - position.y,
    width,
    height,
    points: points.map(point => ({
      x: point.x - leftEdge - (ICON_HALF - 4),
      y: point.y - topEdge - (ICON_HALF - 4),
      fromX: (centerX - point.x) * 0.8,
      fromY: (centerY - point.y) * 0.8,
    })),
    rim: arcPath(fitted, points, centerX, centerY, leftEdge, topEdge, 0),
    guide: arcPath(fitted, points, centerX, centerY, leftEdge, topEdge, GUIDE_GAP),
  }
}

/**
 * Place the flyout menu beside the launcher.
 *
 * The menu opens away from the nearest screen edge: to the right on the left
 * half, to the left on the right half, and centred above a bottom-docked
 * launcher.
 * @param position - launcher top-left and snap edge.
 * @param bounds - stage size and fixed top-bar height.
 * @param size - rendered menu size.
 * @returns the menu box relative to the launcher, and which side it opened to.
 */
export function menuPlacement(position: Position, bounds: Bounds, size: Size): Placement {
  const toLeft = position.x + ICON_HALF > bounds.width / 2
  const ceiling = bounds.top + SPACING
  const layoutX =
    position.edge === 'bottom'
      ? position.x + ICON_HALF - size.width / 2
      : toLeft
        ? position.x - size.width - 8
        : position.x + BUTTON + 8
  const layoutY =
    position.edge === 'bottom' ? position.y - size.height - 8 : position.y - BUTTON
  const left = clamp(layoutX, SPACING, bounds.width - size.width - SPACING)
  const top = clamp(layoutY, ceiling, bounds.height - SPACING - size.height)
  return {
    left: left - position.x,
    top: top - position.y,
    side: position.edge === 'bottom' ? 'top' : toLeft ? 'left' : 'right',
  }
}

/**
 * Place the detail panel beside the flyout (or the launcher itself).
 *
 * Candidates are tried in preference order — above the flyout when the
 * launcher is docked to the bottom, otherwise beside it, then above, then
 * below — and the first that fits wins. When none fit, the panel falls back to
 * whichever of right/below overflows less.
 * @param anchor - flyout box relative to the launcher.
 * @param triggerTop - hovered row offset inside the flyout.
 * @param position - launcher top-left and snap edge.
 * @param bounds - stage size and fixed top-bar height.
 * @param size - rendered detail size.
 * @param preferAbove - try the top slot first (bottom-docked launcher).
 * @returns the panel box relative to the launcher, and its side.
 */
export function detailPlacement(
  anchor: Rect,
  triggerTop: number,
  position: Position,
  bounds: Bounds,
  size: Size,
  preferAbove: boolean,
): Placement {
  const boundsX = position.x + anchor.left
  const boundsY = position.y + anchor.top
  const right = boundsX + anchor.width + 8
  const left = boundsX - size.width - 8
  const above = boundsY - size.height - 8
  const below = boundsY + anchor.height + 8
  const preferredRight = position.x + ICON_HALF <= bounds.width / 2
  const places: Record<Placement['side'], [number, number, boolean]> = {
    right: [right, position.y + anchor.top + triggerTop - 8, right + size.width <= bounds.width - SPACING],
    left: [left, position.y + anchor.top + triggerTop - 8, left >= SPACING],
    top: [
      boundsX + (anchor.width - size.width) / 2,
      above,
      above >= bounds.top + SPACING,
    ],
    below: [
      boundsX + (anchor.width - size.width) / 2,
      below,
      below + size.height <= bounds.height - SPACING,
    ],
  }
  const sides: Placement['side'][] = preferredRight ? ['right', 'left'] : ['left', 'right']
  const choices: Placement['side'][] = preferAbove
    ? ['top', ...sides, 'below']
    : [...sides, 'top', 'below']
  const side =
    choices.find(key => places[key][2]) ??
    (below + size.height > bounds.height - SPACING ? 'right' : 'below')
  const [preferredX, preferredY] = places[side]
  return {
    left: clamp(preferredX, SPACING, bounds.width - size.width - SPACING) - position.x,
    top:
      clamp(preferredY, bounds.top + 4, bounds.height - SPACING - size.height) -
      position.y,
    side,
  }
}
