"use strict";

// Canvas layer stack + locking rules for Podcast Design Canvas.
//
// Locking fixes a layer's position in the stack — not just deletion. Reorder primitives
// respect locked layers: a locked layer cannot move itself, and neighbors cannot displace
// it. DOM-free so the screen and tests share one source of truth.
(function (global) {
  const LAYER_TYPES = {
    speaker: { label: "Speaker video frame", swatch: "#6c4cff", brand: false },
    captions: { label: "Captions", swatch: "#1b1c2e", brand: false },
    "lower-thirds": { label: "Lower-third", swatch: "#4a3aff", brand: false },
    title: { label: "Title moment", swatch: "#ff7a59", brand: false },
    broll: { label: "B-roll zone", swatch: "#9aa0c3", brand: false },
    background: { label: "Shape / background", swatch: "#2a2d4a", brand: false },
    brand: { label: "Logo / show branding", swatch: "#c8324a", brand: true },
    "safe-area": { label: "Safe-area guide", swatch: "#5b5d77", brand: false },
  };

  function getLayerType(type) {
    return LAYER_TYPES[type] || { label: "Layer", swatch: "#5b5d77", brand: false };
  }

  // Default stage layout (% of canvas) — matches app/styles.css preset positions.
  const DEFAULT_LAYOUT = {
    speaker: { x: 12, y: 16, w: 76, h: 62 },
    captions: { x: 14, y: 77, w: 72, h: 14 },
    "lower-thirds": { x: 8, y: 62, w: 42, h: 12 },
    title: { x: 14, y: 10, w: 72, h: 18 },
    broll: { x: 62, y: 30, w: 30, h: 30 },
    background: { x: 0, y: 0, w: 100, h: 100 },
    brand: { x: 72, y: 73, w: 22, h: 18 },
    "safe-area": { x: 6, y: 6, w: 88, h: 88 },
  };

  function defaultLayoutFor(type) {
    const base = DEFAULT_LAYOUT[type];
    if (!base) {
      return { x: 10, y: 10, w: 30, h: 20 };
    }
    return { x: base.x, y: base.y, w: base.w, h: base.h };
  }

  function ensureLayout(layer) {
    const base = (layer && layer.layout) || defaultLayoutFor(layer && layer.type);
    return { x: base.x, y: base.y, w: base.w, h: base.h };
  }

  function layoutsEqual(a, b) {
    const la = a || {};
    const lb = b || {};
    return la.x === lb.x && la.y === lb.y && la.w === lb.w && la.h === lb.h;
  }

  function createLayer(type, id, options) {
    const opts = options || {};
    const meta = getLayerType(type);
    return {
      id: id || `layer-${Date.now()}`,
      type: type,
      visible: opts.visible !== false,
      locked: Boolean(opts.locked),
      brand: meta.brand,
      layout: defaultLayoutFor(type),
    };
  }

  function sampleLayers() {
    return [
      createLayer("captions", "l1"),
      createLayer("speaker", "l2"),
      createLayer("lower-thirds", "l3"),
      createLayer("title", "l4"),
      createLayer("brand", "l5", { locked: true }),
    ];
  }

  function layerIndex(layers, id) {
    if (!Array.isArray(layers)) {
      return -1;
    }
    return layers.findIndex((layer) => layer && layer.id === id);
  }

  function canMoveLayer(layers, index, delta) {
    if (!Array.isArray(layers) || index < 0 || index >= layers.length) {
      return false;
    }
    if (layers[index].locked) {
      return false;
    }
    const target = index + delta;
    if (target < 0 || target >= layers.length) {
      return false;
    }
    if (layers[target].locked) {
      return false;
    }
    return true;
  }

  function moveLayer(layers, index, delta) {
    if (!canMoveLayer(layers, index, delta)) {
      return layers.slice();
    }
    const copy = layers.slice();
    const target = index + delta;
    const moving = copy[index];
    copy[index] = copy[target];
    copy[target] = moving;
    return copy;
  }

  function toggleLock(layers, index) {
    if (!Array.isArray(layers) || index < 0 || index >= layers.length) {
      return layers.slice();
    }
    const copy = layers.slice();
    copy[index] = Object.assign({}, copy[index], { locked: !copy[index].locked });
    return copy;
  }

  function toggleVisibility(layers, index) {
    if (!Array.isArray(layers) || index < 0 || index >= layers.length) {
      return layers.slice();
    }
    const copy = layers.slice();
    copy[index] = Object.assign({}, copy[index], { visible: !copy[index].visible });
    return copy;
  }

  function removeLayer(layers, index) {
    if (!Array.isArray(layers) || index < 0 || index >= layers.length) {
      return layers.slice();
    }
    if (layers[index].locked) {
      return layers.slice();
    }
    const copy = layers.slice();
    copy.splice(index, 1);
    return copy;
  }

  function addLayer(layers, type, id) {
    const list = Array.isArray(layers) ? layers.slice() : [];
    let insertAt = 0;
    while (insertAt < list.length && list[insertAt].locked) {
      insertAt += 1;
    }
    list.splice(insertAt, 0, createLayer(type, id));
    return list;
  }

  function updateLayerLayout(layers, layerId, patch) {
    if (!Array.isArray(layers)) {
      return [];
    }
    const index = layerIndex(layers, layerId);
    if (index < 0) {
      return layers.slice();
    }
    if (layers[index].locked) {
      return layers.slice();
    }
    const copy = layers.slice();
    const layout = ensureLayout(copy[index]);
    const next = Object.assign({}, layout, patch || {});
    copy[index] = Object.assign({}, copy[index], { layout: next });
    return copy;
  }

  function sanitizeLayerStack(previous, next) {
    const prev = Array.isArray(previous) ? previous : [];
    const raw = Array.isArray(next) ? next.map((layer) => Object.assign({}, layer)) : [];
    if (!raw.length) {
      return raw;
    }

    const nextById = new Map(raw.map((layer) => [layer.id, layer]));
    const lockedSlots = [];
    prev.forEach((layer, index) => {
      if (!layer || !layer.locked) {
        return;
      }
      const nextLayer = nextById.get(layer.id);
      if (nextLayer && nextLayer.locked) {
        lockedSlots.push({ index: index, id: layer.id, prevLayer: layer });
      }
    });

    if (!lockedSlots.length) {
      return raw.map((layer) => Object.assign({}, layer, { layout: ensureLayout(layer) }));
    }

    const lockedIds = new Set(lockedSlots.map((slot) => slot.id));
    const unlockedFromNext = raw.filter((layer) => !lockedIds.has(layer.id));
    const result = [];
    let unlockedIdx = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const slot = lockedSlots.find((entry) => entry.index === i);
      if (slot) {
        const nextLayer = nextById.get(slot.id) || slot.prevLayer;
        result.push(Object.assign({}, slot.prevLayer, {
          visible: nextLayer.visible,
          locked: nextLayer.locked,
          layout: ensureLayout(slot.prevLayer),
        }));
      } else if (unlockedIdx < unlockedFromNext.length) {
        const layer = unlockedFromNext[unlockedIdx];
        unlockedIdx += 1;
        result.push(Object.assign({}, layer, { layout: ensureLayout(layer) }));
      }
    }
    while (unlockedIdx < unlockedFromNext.length) {
      const layer = unlockedFromNext[unlockedIdx];
      unlockedIdx += 1;
      result.push(Object.assign({}, layer, { layout: ensureLayout(layer) }));
    }
    return result;
  }

  function visibleLayersForStage(layers) {
    if (!Array.isArray(layers)) {
      return [];
    }
    const visible = [];
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      if (layers[i].visible) {
        visible.push(layers[i]);
      }
    }
    return visible;
  }

  function evaluateLayout(layers) {
    const list = Array.isArray(layers) ? layers : [];
    const checks = [];

    const captionsIdx = list.findIndex((layer) => layer.type === "captions" && layer.visible);
    const speakerIdx = list.findIndex((layer) => layer.type === "speaker" && layer.visible);
    if (captionsIdx >= 0 && speakerIdx >= 0 && speakerIdx < captionsIdx) {
      checks.push({
        title: "Captions may be covered",
        action: "A speaker frame sits above the captions. Move captions higher in the stack so they stay readable.",
        tone: "review",
      });
    }

    list.forEach((layer) => {
      const meta = getLayerType(layer.type);
      if (meta.brand && layer.visible && !layer.locked) {
        checks.push({
          title: "Brand element is unlocked",
          action: "Lock the logo or show branding so its stack position cannot move by accident while editing.",
          tone: "review",
        });
      }
    });

    const hiddenSpeakers = list.filter((layer) => layer.type === "speaker" && !layer.visible).length;
    if (hiddenSpeakers > 0) {
      checks.push({
        title: `${hiddenSpeakers} speaker frame${hiddenSpeakers === 1 ? "" : "s"} hidden`,
        action: "A hidden speaker will not appear in this layout. Show the frame or confirm they are audio-only.",
        tone: "info",
      });
    }

    const hasReview = checks.some((check) => check.tone === "review");
    return { checks, overall: hasReview ? "review" : "ready" };
  }

  const api = {
    LAYER_TYPES,
    DEFAULT_LAYOUT,
    getLayerType,
    defaultLayoutFor,
    ensureLayout,
    layoutsEqual,
    createLayer,
    sampleLayers,
    layerIndex,
    canMoveLayer,
    moveLayer,
    toggleLock,
    toggleVisibility,
    removeLayer,
    addLayer,
    updateLayerLayout,
    sanitizeLayerStack,
    visibleLayersForStage,
    evaluateLayout,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
    return;
  }

  global.PdcCanvasLayers = api;
}(typeof window !== "undefined" ? window : globalThis));
