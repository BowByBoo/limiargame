/*
 * LIMIAR — navegação isométrica compartilhada.
 * Este módulo não desenha nem depende do DOM: projeta coordenadas, calcula
 * rotas A* e suaviza caminhos para heróis e futuras entidades do mundo.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LimiarNavigation = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function clientToCanvasPoint(clientX, clientY, rect, logicalWidth, logicalHeight) {
    const width = Math.max(.0001, Number(rect?.width) || 0.0001);
    const height = Math.max(.0001, Number(rect?.height) || 0.0001);
    const targetWidth = Math.max(1, Number(logicalWidth) || width);
    const targetHeight = Math.max(1, Number(logicalHeight) || height);
    return {
      x: clamp((Number(clientX) - (Number(rect?.left) || 0)) * targetWidth / width, 0, targetWidth),
      y: clamp((Number(clientY) - (Number(rect?.top) || 0)) * targetHeight / height, 0, targetHeight)
    };
  }

  function screenToWorldPoint(screenX, screenY, view) {
    const tileWidth = Number(view.tileWidth) || 72;
    const tileHeight = Number(view.tileHeight) || 36;
    const scale = Math.max(.0001, Number(view.scale) || 1);
    const angle = Number(view.rotation) || 0;
    const u = (screenX - view.width * .5) / scale + (Number(view.cameraX) || 0);
    const v = (screenY - view.height * .53) / scale + (Number(view.cameraY) || 0);
    const rx = (u / (tileWidth * .5) + v / (tileHeight * .5)) * .5;
    const ry = (v / (tileHeight * .5) - u / (tileWidth * .5)) * .5;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return {
      x: rx * cosine + ry * sine,
      y: -rx * sine + ry * cosine
    };
  }

  function worldToScreenPoint(x, y, view) {
    const tileWidth = Number(view.tileWidth) || 72;
    const tileHeight = Number(view.tileHeight) || 36;
    const scale = Math.max(.0001, Number(view.scale) || 1);
    const angle = Number(view.rotation) || 0;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const rx = x * cosine - y * sine;
    const ry = x * sine + y * cosine;
    return {
      x: view.width * .5 + ((rx - ry) * tileWidth * .5 - (Number(view.cameraX) || 0)) * scale,
      y: view.height * .53 + ((rx + ry) * tileHeight * .5 - (Number(view.cameraY) || 0)) * scale
    };
  }

  function makeMinHeap() {
    const items = [];
    const less = (a, b) => a.f < b.f || (a.f === b.f && a.h < b.h);
    return {
      get size() { return items.length; },
      push(item) {
        items.push(item);
        let i = items.length - 1;
        while (i > 0) {
          const parent = (i - 1) >> 1;
          if (!less(items[i], items[parent])) break;
          [items[i], items[parent]] = [items[parent], items[i]];
          i = parent;
        }
      },
      pop() {
        if (!items.length) return null;
        const first = items[0];
        const last = items.pop();
        if (items.length) {
          items[0] = last;
          let i = 0;
          while (true) {
            const left = i * 2 + 1;
            const right = left + 1;
            let smallest = i;
            if (left < items.length && less(items[left], items[smallest])) smallest = left;
            if (right < items.length && less(items[right], items[smallest])) smallest = right;
            if (smallest === i) break;
            [items[i], items[smallest]] = [items[smallest], items[i]];
            i = smallest;
          }
        }
        return first;
      }
    };
  }

  function findPath(start, destination, options = {}) {
    const step = Math.max(.1, Number(options.step) || .5);
    const width = Math.max(2, Number(options.width) || 28);
    const height = Math.max(2, Number(options.height) || 22);
    const canWalk = typeof options.canWalk === 'function' ? options.canWalk : () => true;
    const tolerance = Math.max(.08, Number(options.targetTolerance) || step * .72);
    const cols = Math.ceil(width / step) + 1;
    const rows = Math.ceil(height / step) + 1;
    const total = cols * rows;
    const toIndex = (x, y) => y * cols + x;
    const toPoint = (id) => ({ x: (id % cols) * step, y: Math.floor(id / cols) * step });
    const toCell = (value, max) => clamp(Math.round(value / step), 1, max - 2);
    const startX = toCell(start.x, cols);
    const startY = toCell(start.y, rows);
    const goalX = toCell(destination.x, cols);
    const goalY = toCell(destination.y, rows);
    const startId = toIndex(startX, startY);
    const parent = new Int32Array(total);
    parent.fill(-2);
    const gScore = new Float64Array(total);
    gScore.fill(Infinity);
    const closed = new Uint8Array(total);
    const open = makeMinHeap();
    const heuristic = (point) => distance(point, destination);
    const initialPoint = toPoint(startId);
    let bestId = startId;
    let bestDistance = heuristic(initialPoint);
    let reachedId = -1;
    let expanded = 0;

    parent[startId] = -1;
    gScore[startId] = 0;
    const startH = heuristic(initialPoint);
    open.push({ id: startId, g: 0, h: startH, f: startH });

    const directions = [
      [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
      [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]
    ];

    while (open.size && expanded < total) {
      const current = open.pop();
      const id = current.id;
      if (closed[id] || current.g > gScore[id] + 1e-8) continue;
      closed[id] = 1;
      expanded++;

      const point = toPoint(id);
      const remaining = heuristic(point);
      if (remaining < bestDistance) {
        bestDistance = remaining;
        bestId = id;
      }
      if (remaining <= tolerance && (id !== startId || bestDistance <= tolerance)) {
        reachedId = id;
        break;
      }

      const cx = id % cols;
      const cy = Math.floor(id / cols);
      for (const [ox, oy, cost] of directions) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 1 || ny < 1 || nx >= cols - 1 || ny >= rows - 1) continue;
        const nextId = toIndex(nx, ny);
        if (closed[nextId]) continue;
        const nextPoint = toPoint(nextId);
        if (!canWalk(nextPoint.x, nextPoint.y)) continue;
        if (ox && oy) {
          const horizontal = toPoint(toIndex(cx + ox, cy));
          const vertical = toPoint(toIndex(cx, cy + oy));
          if (!canWalk(horizontal.x, horizontal.y) || !canWalk(vertical.x, vertical.y)) continue;
        }
        const tentative = current.g + cost * step;
        if (tentative + 1e-8 >= gScore[nextId]) continue;
        parent[nextId] = id;
        gScore[nextId] = tentative;
        const h = heuristic(nextPoint);
        open.push({ id: nextId, g: tentative, h, f: tentative + h });
      }
    }

    const endId = reachedId >= 0 ? reachedId : bestId;
    if (endId === startId) {
      return {
        path: [], reached: bestDistance <= tolerance,
        endpoint: initialPoint, expanded
      };
    }
    const path = [];
    let cursor = endId;
    while (cursor !== -1 && cursor !== startId) {
      path.push(toPoint(cursor));
      cursor = parent[cursor];
      if (path.length > total) break;
    }
    path.reverse();
    return {
      path,
      reached: reachedId >= 0,
      endpoint: path[path.length - 1] || initialPoint,
      expanded
    };
  }

  function lineIsWalkable(from, to, canWalk, sampleStep = .14) {
    const length = distance(from, to);
    const samples = Math.max(1, Math.ceil(length / Math.max(.04, sampleStep)));
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      if (!canWalk(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)) return false;
    }
    return true;
  }

  function smoothPath(start, path, canWalk, sampleStep = .14) {
    if (!Array.isArray(path) || path.length < 2 || typeof canWalk !== 'function') return (path || []).map(p => ({ x: p.x, y: p.y }));
    const result = [];
    let anchor = { x: start.x, y: start.y };
    let index = 0;
    while (index < path.length) {
      let farthest = index;
      for (let candidate = path.length - 1; candidate > index; candidate--) {
        if (lineIsWalkable(anchor, path[candidate], canWalk, sampleStep)) {
          farthest = candidate;
          break;
        }
      }
      result.push({ x: path[farthest].x, y: path[farthest].y });
      anchor = path[farthest];
      index = farthest + 1;
    }
    return result;
  }

  return Object.freeze({
    clientToCanvasPoint,
    screenToWorldPoint,
    worldToScreenPoint,
    findPath,
    lineIsWalkable,
    smoothPath
  });
});
