(function () {
  var PLUGIN_NAME = "FigGrid";
  var LEGACY_PLUGIN_NAME = "LogoGrid";
  var SETTINGS_STORAGE_KEY = "figGridSettings";
  var LEGACY_SETTINGS_STORAGE_KEY = "logoGridSettings";
  var PLUGIN_NAMESPACE = "figgrid";
  var LEGACY_PLUGIN_NAMESPACE = "logogrid";
  var OVERLAY_PREFIX = PLUGIN_NAME + " /";
  var MODULE_PREFIX = PLUGIN_NAME + " -";
  var LEGACY_OVERLAY_PREFIX = LEGACY_PLUGIN_NAME + " /";
  var LEGACY_MODULE_PREFIX = LEGACY_PLUGIN_NAME + " -";
  var KAPPA = 0.5522847498307936;
  var ORIGINAL_ARTWORK_COLOR = "#bfbfbf";
  var FIXED_STYLE = {
    guideColor: "#000000",
    anchorColor: "#ffffff",
    anchorStrokeColor: "#111827",
    handleColor: "#00bfff",
    handlePointColor: "#00bfff",
    outlineColor: "#00bfff",
    gridlineColor: "#000000",
    opacity: 1,
    strokeWidth: 1,
    pointSize: 6
  };
  var DEFAULT_SETTINGS = {
    modules: { anchors: true, handles: true, outlines: true, gridlines: true },
    style: FIXED_STYLE,
    gridlines: {
      sensitivity: 4,
      density: "balanced",
      extendPercent: 0.2,
      includeBounds: true,
      includeCenters: true,
      includeDiagonals: false,
      maxLines: 80
    },
    outlines: {
      completeCircles: true
    },
    output: {
      lockOverlay: false,
      clearPrevious: true,
      placeMode: "overlay-original",
      offsetX: 80
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function mergeSettings(input) {
    var defaults = clone(DEFAULT_SETTINGS);
    if (!input || typeof input !== "object") return defaults;
    return {
      modules: Object.assign({}, defaults.modules, input.modules || {}),
      style: Object.assign({}, FIXED_STYLE, {
        strokeWidth: (input.style && input.style.strokeWidth != null) ? input.style.strokeWidth : FIXED_STYLE.strokeWidth,
        pointSize:   (input.style && input.style.pointSize   != null) ? input.style.pointSize   : FIXED_STYLE.pointSize
      }),
      gridlines: Object.assign({}, defaults.gridlines, input.gridlines || {}),
      outlines: Object.assign({}, defaults.outlines, input.outlines || {}, { completeCircles: true }),
      output: Object.assign({}, defaults.output, input.output || {}, { lockOverlay: false, clearPrevious: true, placeMode: "overlay-original" })
    };
  }

  function decodeUtf8(bytes) {
    var chunks = [];
    var units = [];

    function flush() {
      if (units.length === 0) return;
      chunks.push(String.fromCharCode.apply(String, units));
      units = [];
    }

    function pushCodePoint(codePoint) {
      if (codePoint <= 65535) {
        units.push(codePoint);
      } else {
        var adjusted = codePoint - 65536;
        units.push(55296 + (adjusted >> 10), 56320 + (adjusted & 1023));
      }

      if (units.length >= 8192) flush();
    }

    for (var index = 0; index < bytes.length; index += 1) {
      var first = bytes[index];
      if (first < 128) {
        pushCodePoint(first);
      } else if ((first & 224) === 192 && index + 1 < bytes.length) {
        var second = bytes[++index];
        pushCodePoint(((first & 31) << 6) | (second & 63));
      } else if ((first & 240) === 224 && index + 2 < bytes.length) {
        var second3 = bytes[++index];
        var third = bytes[++index];
        pushCodePoint(((first & 15) << 12) | ((second3 & 63) << 6) | (third & 63));
      } else if ((first & 248) === 240 && index + 3 < bytes.length) {
        var second4 = bytes[++index];
        var third4 = bytes[++index];
        var fourth = bytes[++index];
        pushCodePoint(((first & 7) << 18) | ((second4 & 63) << 12) | ((third4 & 63) << 6) | (fourth & 63));
      } else {
        pushCodePoint(65533);
      }
    }

    flush();
    return chunks.join("");
  }

  figma.showUI(typeof __html__ !== "undefined" ? __html__ : "<p>FigGrid UI failed to load.</p>", {
    width: 380,
    height: 515,
    themeColors: true
  });

  boot();

  figma.on("selectionchange", function () {
    postSelectionStatus();
  });

  figma.ui.onmessage = async function (message) {
    try {
      if (message.type === "refresh-selection") {
        postSelectionStatus();
        return;
      }

      if (message.type === "resize-ui") {
        figma.ui.resize(message.payload.width, message.payload.height);
        return;
      }

      if (message.type === "save-settings") {
        await figma.clientStorage.setAsync(SETTINGS_STORAGE_KEY, message.payload);
        return;
      }

      if (message.type === "close-plugin") {
        figma.closePlugin();
        return;
      }

      if (message.type === "clear-overlay") {
        var selectedNode = getSelectedNode();
        var selectedOverlay = selectedNode && (selectedNode.name.indexOf(OVERLAY_PREFIX) === 0 || selectedNode.name.indexOf(LEGACY_OVERLAY_PREFIX) === 0);
        var removed = clearFigGridOverlays(selectedOverlay ? undefined : selectedNode && selectedNode.id);
        figma.notify(removed > 0 ? "Cleared " + removed + " " + PLUGIN_NAME + " overlay" + (removed === 1 ? "" : "s") + "." : "No " + PLUGIN_NAME + " overlays found.");
        postSelectionStatus();
        return;
      }

      if (message.type === "generate" || message.type === "generate-all") {
        var settings = mergeSettings(message.payload);
        if (message.type === "generate-all") {
          settings.modules = { anchors: true, handles: true, outlines: true, gridlines: true };
        }
        await figma.clientStorage.setAsync(SETTINGS_STORAGE_KEY, settings);
        await generate(settings);
      }
    } catch (error) {
      post({
        type: "generation-error",
        payload: {
          message: error instanceof Error ? error.message : PLUGIN_NAME + " failed unexpectedly.",
          code: "GENERATION_FAILED"
        }
      });
      post({ type: "busy", payload: { busy: false } });
    }
  };

  async function boot() {
    var storedSettings = await figma.clientStorage.getAsync(SETTINGS_STORAGE_KEY);
    var legacySettings = storedSettings ? undefined : await figma.clientStorage.getAsync(LEGACY_SETTINGS_STORAGE_KEY);
    var settings = mergeSettings(storedSettings || legacySettings);
    post({ type: "settings-loaded", payload: settings });
    postSelectionStatus();
  }

  async function generate(settings) {
    var validation = validateSelection();
    post({ type: "selection-status", payload: validation });
    if (!validation.ok) throw new Error(validation.errors[0] || "Select a supported vector logo first.");

    var selectedNode = getSelectedNode();
    var bounds = selectedNode ? getNodeBounds(selectedNode) : undefined;
    if (!selectedNode || !bounds || bounds.width <= 0 || bounds.height <= 0) {
      throw new Error("Selected node has no usable bounds. Try selecting the logo frame or a visible vector group.");
    }

    post({ type: "busy", payload: { busy: true, label: "Exporting SVG" } });
    var svgText = "";
    try {
      var bytes = await selectedNode.exportAsync({ format: "SVG" });
      svgText = decodeUtf8(bytes);
    } catch (error) {
      throw new Error(("SVG export failed. " + (error instanceof Error ? error.message : "")).trim());
    }

    post({ type: "busy", payload: { busy: true, label: "Parsing geometry" } });
    var geometry = parseSvg(svgText, bounds);
    post({
      type: "selection-status",
      payload: Object.assign({}, validation, {
        pathCount: geometry.stats.pathCount,
        anchorCount: geometry.stats.anchorCount,
        estimatedComplexity: geometry.stats.estimatedComplexity,
        warnings: validation.warnings.concat(geometry.warnings)
      })
    });

    if (geometry.stats.pathCount === 0) {
      throw new Error(PLUGIN_NAME + " could not find supported vector paths in this SVG. Try flattening or simplifying the selection.");
    }

    post({ type: "busy", payload: { busy: true, label: "Creating overlays" } });
    var result = createOverlay(selectedNode, validation.nodeName || selectedNode.name, geometry, settings);
    post({ type: "generation-complete", payload: result });
    post({ type: "busy", payload: { busy: false } });
  }

  function post(message) {
    figma.ui.postMessage(message);
  }

  function postSelectionStatus() {
    post({ type: "selection-status", payload: validateSelection() });
  }

  function getSelectedNode() {
    return figma.currentPage.selection[0];
  }

  function validateSelection() {
    var selection = figma.currentPage.selection;
    var warnings = [];
    var errors = [];
    if (selection.length === 0) return { ok: false, warnings: warnings, errors: ["Select a logo, vector, or group first."] };
    if (selection.length > 1) {
      return {
        ok: false,
        warnings: warnings,
        errors: ["Multiple selections are not supported in this MVP. Group the logo first, then run " + PLUGIN_NAME + "."]
      };
    }

    var node = selection[0];
    var bounds = getNodeBounds(node);
    var validRootTypes = {
      VECTOR: true,
      BOOLEAN_OPERATION: true,
      GROUP: true,
      FRAME: true,
      COMPONENT: true,
      INSTANCE: true,
      RECTANGLE: true,
      ELLIPSE: true,
      POLYGON: true,
      STAR: true,
      LINE: true
    };

    if (isFigGridGeneratedNode(node)) {
      return {
        ok: false,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        width: bounds && bounds.width,
        height: bounds && bounds.height,
        warnings: warnings,
        errors: ["This is a generated " + PLUGIN_NAME + " overlay. Select the original logo or vector artwork before generating again."]
      };
    }

    if (!validRootTypes[node.type]) {
      return {
        ok: false,
        nodeId: node.id,
        nodeName: node.name,
        nodeType: node.type,
        width: bounds && bounds.width,
        height: bounds && bounds.height,
        warnings: warnings,
        errors: [messageForUnsupportedNode(node)]
      };
    }

    inspectNodeTree(node, warnings, errors);
    var stats = estimateNodeStats(node);
    var estimatedComplexity = estimateSelectionComplexity(stats.vectorLikeCount, stats.totalCount);
    if (estimatedComplexity === "complex") {
      warnings.push("This logo is complex. Generated gridlines may be noisy; Simple density can produce cleaner output.");
    }

    return {
      ok: errors.length === 0,
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      width: bounds && bounds.width,
      height: bounds && bounds.height,
      estimatedComplexity: estimatedComplexity,
      warnings: unique(errors.length ? warnings : warnings),
      errors: unique(errors)
    };
  }

  function getNodeBounds(node) {
    var box = "absoluteBoundingBox" in node ? node.absoluteBoundingBox : undefined;
    if (box) return { x: box.x, y: box.y, width: box.width, height: box.height };
    if (node.absoluteTransform && typeof node.width === "number" && typeof node.height === "number") {
      return { x: node.absoluteTransform[0][2], y: node.absoluteTransform[1][2], width: node.width, height: node.height };
    }
    return undefined;
  }

  function isFigGridGeneratedNode(node) {
    var current = node;
    while (current) {
      if (current.name && (current.name.indexOf(OVERLAY_PREFIX) === 0 || current.name.indexOf(MODULE_PREFIX) === 0 || current.name.indexOf(LEGACY_OVERLAY_PREFIX) === 0 || current.name.indexOf(LEGACY_MODULE_PREFIX) === 0)) return true;
      if (typeof current.getSharedPluginData === "function" && (current.getSharedPluginData(PLUGIN_NAMESPACE, "originalNodeId") || current.getSharedPluginData(LEGACY_PLUGIN_NAMESPACE, "originalNodeId"))) return true;
      current = current.parent;
    }
    return false;
  }

  function inspectNodeTree(node, warnings, errors) {
    if (node.type === "TEXT") {
      errors.push("This selection contains live text. Convert text to outlines before generating a construction grid.");
      return;
    }
    if (node.type === "CONNECTOR" || node.type === "WIDGET" || node.type === "SLICE" || node.type === "SECTION") {
      errors.push(messageForUnsupportedNode(node));
      return;
    }
    if (isImageOnlyNode(node)) {
      errors.push("Raster images are not supported in v1. Use a vector logo or trace it first.");
      return;
    }
    if ("children" in node) {
      for (var i = 0; i < node.children.length; i++) inspectNodeTree(node.children[i], warnings, errors);
    }
  }

  function isImageOnlyNode(node) {
    if (!("fills" in node)) return false;
    var fills = node.fills;
    if (fills === figma.mixed || !Array.isArray(fills) || fills.length === 0) return false;
    var visible = fills.filter(function (fill) { return fill.visible !== false; });
    return visible.length > 0 && visible.every(function (fill) { return fill.type === "IMAGE"; });
  }

  function messageForUnsupportedNode(node) {
    if (node.type === "TEXT") return "This selection contains live text. Convert text to outlines before generating a construction grid.";
    if (node.type === "RECTANGLE" && isImageOnlyNode(node)) return "Raster images are not supported in v1. Use a vector logo or trace it first.";
    return "Unsupported selection type: " + node.type + ". Select a vector logo, vector group, frame, or component.";
  }

  function estimateNodeStats(node) {
    var validShapeTypes = {
      VECTOR: true,
      BOOLEAN_OPERATION: true,
      RECTANGLE: true,
      ELLIPSE: true,
      POLYGON: true,
      STAR: true,
      LINE: true
    };
    var totalCount = 1;
    var vectorLikeCount = validShapeTypes[node.type] ? 1 : 0;
    if ("children" in node) {
      for (var i = 0; i < node.children.length; i++) {
        var child = estimateNodeStats(node.children[i]);
        totalCount += child.totalCount;
        vectorLikeCount += child.vectorLikeCount;
      }
    }
    return { totalCount: totalCount, vectorLikeCount: vectorLikeCount };
  }

  function estimateSelectionComplexity(vectorLikeCount, totalCount) {
    if (vectorLikeCount <= 10 && totalCount <= 20) return "simple";
    if (vectorLikeCount <= 40 && totalCount <= 80) return "medium";
    return "complex";
  }

  function unique(values) {
    return values.filter(function (value, index) { return values.indexOf(value) === index; });
  }

  function parseSvg(svgText, targetBounds) {
    var rootAttributes = extractRootSvgAttributes(svgText);
    var viewBox = extractViewBox(rootAttributes, targetBounds);
    var baseMatrix = normalizationMatrix(viewBox, targetBounds);
    var paths = [];
    var warnings = [];
    var transformStack = [baseMatrix];
    var skipStack = [];
    var skipDepth = 0;
    var tagPattern = /<\s*(\/?)([a-zA-Z][\w:-]*)([^<>]*?)(\/?)\s*>/g;
    var skipTags = { defs: true, clippath: true, mask: true, pattern: true, symbol: true, style: true, metadata: true, title: true, desc: true };
    var match;

    while ((match = tagPattern.exec(svgText)) !== null) {
      var closing = match[1] === "/";
      var tag = match[2].toLowerCase();
      var rawAttributes = match[3] || "";
      var selfClosing = match[4] === "/" || rawAttributes.trim().slice(-1) === "/";

      if (closing) {
        if (skipStack.pop()) skipDepth = Math.max(0, skipDepth - 1);
        if (transformStack.length > 1) transformStack.pop();
        continue;
      }

      var attrs = parseAttributes(rawAttributes);
      var hidden = isSvgHidden(attrs);
      var localTransform = parseTransform(attrs.transform);
      var currentMatrix = multiplyMatrix(transformStack[transformStack.length - 1], localTransform);
      var startsSkipScope = !!skipTags[tag] || hidden;
      var shouldSkip = skipDepth > 0 || startsSkipScope;

      if (!shouldSkip) {
        var pathIndex = paths.length;
        if (tag === "path" && attrs.d) paths.push(parsePathData(attrs.d, pathIndex, currentMatrix, "path"));
        else if (tag === "rect") maybePush(paths, buildRect(attrs, pathIndex, currentMatrix));
        else if (tag === "circle") maybePush(paths, buildEllipse(attrs, pathIndex, currentMatrix, true));
        else if (tag === "ellipse") maybePush(paths, buildEllipse(attrs, pathIndex, currentMatrix, false));
        else if (tag === "line") maybePush(paths, buildLine(attrs, pathIndex, currentMatrix));
        else if (tag === "polyline" || tag === "polygon") maybePush(paths, buildPolyline(attrs, pathIndex, currentMatrix, tag === "polygon", tag));
      }

      if (!selfClosing) {
        transformStack.push(currentMatrix);
        skipStack.push(startsSkipScope);
        if (startsSkipScope) skipDepth += 1;
      }
    }

    paths.forEach(function (path) {
      var extrema = [];
      path.segments.forEach(function (segment) { extrema = extrema.concat(segmentExtrema(segment)); });
      path.keyPoints = path.keyPoints.concat(extrema);
      warnings = warnings.concat(path.warnings);
    });

    var anchors = flatten(paths.map(function (path) { return path.anchors; }));
    var handles = flatten(paths.map(function (path) { return path.handles; }));
    var segments = flatten(paths.map(function (path) { return path.segments; }));
    var keyPoints = flatten(paths.map(function (path) { return path.keyPoints; }));
    var fallback = fallbackBounds(targetBounds.x, targetBounds.y, targetBounds.width, targetBounds.height);
    var bounds = computeGeometryBounds(segments, keyPoints.concat(anchors.map(function (anchor) { return anchor.point; })), fallback);
    var commandCount = segments.length;
    var complexity = estimateGeometryComplexity(paths.length, commandCount, anchors.length);
    if (paths.length === 0) warnings.push("No supported SVG paths or shapes were found.");

    return {
      bounds: bounds,
      paths: paths,
      anchors: anchors,
      handles: handles,
      outlineSegments: segments,
      keyPoints: keyPoints,
      warnings: warnings,
      stats: {
        pathCount: paths.length,
        commandCount: commandCount,
        anchorCount: anchors.length,
        handleCount: handles.length,
        warningCount: warnings.length,
        estimatedComplexity: complexity
      }
    };
  }

  function maybePush(array, value) {
    if (value) array.push(value);
  }

  function flatten(array) {
    return Array.prototype.concat.apply([], array);
  }

  function extractRootSvgAttributes(svgText) {
    var match = svgText.match(/<svg\b([^>]*)>/i);
    return match ? parseAttributes(match[1]) : {};
  }

  function extractViewBox(attrs, targetBounds) {
    var viewBox = attrs.viewBox || attrs.viewbox;
    if (viewBox) {
      var parts = viewBox.split(/[\s,]+/).filter(Boolean).map(Number);
      if (parts.length >= 4 && parts.every(Number.isFinite)) {
        return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
      }
    }
    return {
      minX: 0,
      minY: 0,
      width: toNumber(attrs.width, targetBounds.width),
      height: toNumber(attrs.height, targetBounds.height)
    };
  }

  function parseAttributes(input) {
    var attributes = {};
    var matcher = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    var match;
    while ((match = matcher.exec(input)) !== null) attributes[match[1]] = match[2] || match[3] || "";
    return attributes;
  }

  function parseStyle(style) {
    var out = {};
    if (!style) return out;
    style.split(";").forEach(function (part) {
      var pair = part.split(":");
      if (pair.length === 2 && pair[0].trim()) out[pair[0].trim()] = pair[1].trim();
    });
    return out;
  }

  function isSvgHidden(attrs) {
    var style = parseStyle(attrs.style);
    return attrs.display === "none" || attrs.visibility === "hidden" || style.display === "none" || style.visibility === "hidden";
  }

  function toNumber(input, fallback) {
    var parsed = Number.parseFloat(input || "");
    return Number.isFinite(parsed) ? parsed : fallback || 0;
  }

  function normalizationMatrix(viewBox, target) {
    var sx = target.width / (viewBox.width || target.width || 1);
    var sy = target.height / (viewBox.height || target.height || 1);
    return { a: sx, b: 0, c: 0, d: sy, e: target.x - viewBox.minX * sx, f: target.y - viewBox.minY * sy };
  }

  function identityMatrix() {
    return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  }

  function multiplyMatrix(left, right) {
    return {
      a: left.a * right.a + left.c * right.b,
      b: left.b * right.a + left.d * right.b,
      c: left.a * right.c + left.c * right.d,
      d: left.b * right.c + left.d * right.d,
      e: left.a * right.e + left.c * right.f + left.e,
      f: left.b * right.e + left.d * right.f + left.f
    };
  }

  function applyMatrix(point, matrix) {
    return { x: point.x * matrix.a + point.y * matrix.c + matrix.e, y: point.x * matrix.b + point.y * matrix.d + matrix.f };
  }

  function parseTransform(transform) {
    if (!transform) return identityMatrix();
    var matcher = /([a-zA-Z]+)\(([^)]*)\)/g;
    var result = identityMatrix();
    var match;
    while ((match = matcher.exec(transform)) !== null) {
      var name = match[1].toLowerCase();
      var values = match[2].split(/[\s,]+/).filter(Boolean).map(Number);
      var next = identityMatrix();
      if (name === "matrix" && values.length >= 6) next = { a: values[0], b: values[1], c: values[2], d: values[3], e: values[4], f: values[5] };
      else if (name === "translate") next = { a: 1, b: 0, c: 0, d: 1, e: values[0] || 0, f: values.length > 1 ? values[1] : 0 };
      else if (name === "scale") next = { a: values[0] || 1, b: 0, c: 0, d: values.length > 1 ? values[1] : values[0] || 1, e: 0, f: 0 };
      else if (name === "rotate") {
        var angle = ((values[0] || 0) * Math.PI) / 180;
        next = { a: Math.cos(angle), b: Math.sin(angle), c: -Math.sin(angle), d: Math.cos(angle), e: 0, f: 0 };
      }
      result = multiplyMatrix(result, next);
    }
    return result;
  }

  function parsePathData(d, pathIndex, matrix, source) {
    var tokens = d.match(/[AaCcHhLlMmQqSsTtVvZz]|[-+]?(?:(?:\d*\.\d+)|(?:\d+\.?))(?:[eE][-+]?\d+)?/g) || [];
    var index = 0;
    var command = "";
    var commandIndex = 0;
    var current = { x: 0, y: 0 };
    var subpathStart = { x: 0, y: 0 };
    var previousCubicControl;
    var previousQuadraticControl;
    var previousWasCubic = false;
    var previousWasQuadratic = false;
    var anchors = [];
    var handles = [];
    var segments = [];
    var warnings = [];

    function isCommand(token) { return !!token && /^[A-Za-z]$/.test(token); }
    function hasNumber() { return index < tokens.length && !isCommand(tokens[index]); }
    function read() { return Number(tokens[index++]); }
    function toPoint(x, y, relative) { return relative ? { x: current.x + x, y: current.y + y } : { x: x, y: y }; }
    function tx(point) { return applyMatrix(point, matrix); }
    function addAnchor(point, kind) {
      anchors.push({ id: "anchor-" + pathIndex + "-" + commandIndex + "-" + anchors.length, point: tx(point), pathIndex: pathIndex, commandIndex: commandIndex, kind: kind });
    }
    function addHandle(anchor, control, direction) {
      handles.push({
        id: "handle-" + pathIndex + "-" + commandIndex + "-" + handles.length,
        anchor: tx(anchor),
        handleIn: direction === "in" ? tx(control) : undefined,
        handleOut: direction === "out" ? tx(control) : undefined,
        pathIndex: pathIndex,
        commandIndex: commandIndex
      });
    }
    function resetPrevious() {
      previousCubicControl = undefined;
      previousQuadraticControl = undefined;
      previousWasCubic = false;
      previousWasQuadratic = false;
    }

    while (index < tokens.length) {
      if (isCommand(tokens[index])) command = tokens[index++];
      if (!command) break;
      var upper = command.toUpperCase();
      var relative = command !== upper;
      commandIndex += 1;

      if (upper === "Z") {
        segments.push({ kind: "line", from: tx(current), to: tx(subpathStart), pathIndex: pathIndex, commandIndex: commandIndex });
        current = { x: subpathStart.x, y: subpathStart.y };
        addAnchor(current, "close");
        resetPrevious();
        continue;
      }
      if (upper === "M") {
        var first = true;
        while (hasNumber()) {
          var next = toPoint(read(), read(), relative);
          if (first) {
            current = next;
            subpathStart = next;
            addAnchor(current, "move");
            first = false;
          } else {
            segments.push({ kind: "line", from: tx(current), to: tx(next), pathIndex: pathIndex, commandIndex: commandIndex });
            current = next;
            addAnchor(current, "line");
          }
        }
        resetPrevious();
        continue;
      }
      if (upper === "L") {
        while (hasNumber()) {
          var nextL = toPoint(read(), read(), relative);
          segments.push({ kind: "line", from: tx(current), to: tx(nextL), pathIndex: pathIndex, commandIndex: commandIndex });
          current = nextL;
          addAnchor(current, "line");
        }
        resetPrevious();
        continue;
      }
      if (upper === "H") {
        while (hasNumber()) {
          var valueH = read();
          var nextH = { x: relative ? current.x + valueH : valueH, y: current.y };
          segments.push({ kind: "line", from: tx(current), to: tx(nextH), pathIndex: pathIndex, commandIndex: commandIndex });
          current = nextH;
          addAnchor(current, "line");
        }
        resetPrevious();
        continue;
      }
      if (upper === "V") {
        while (hasNumber()) {
          var valueV = read();
          var nextV = { x: current.x, y: relative ? current.y + valueV : valueV };
          segments.push({ kind: "line", from: tx(current), to: tx(nextV), pathIndex: pathIndex, commandIndex: commandIndex });
          current = nextV;
          addAnchor(current, "line");
        }
        resetPrevious();
        continue;
      }
      if (upper === "C") {
        while (hasNumber()) {
          var fromC = current;
          var cp1 = toPoint(read(), read(), relative);
          var cp2 = toPoint(read(), read(), relative);
          var nextC = toPoint(read(), read(), relative);
          segments.push({ kind: "cubic", from: tx(fromC), cp1: tx(cp1), cp2: tx(cp2), to: tx(nextC), pathIndex: pathIndex, commandIndex: commandIndex });
          addHandle(fromC, cp1, "out");
          addHandle(nextC, cp2, "in");
          current = nextC;
          previousCubicControl = cp2;
          previousQuadraticControl = undefined;
          previousWasCubic = true;
          previousWasQuadratic = false;
          addAnchor(current, "curve");
        }
        continue;
      }
      if (upper === "S") {
        while (hasNumber()) {
          var fromS = current;
          var cp1S = previousWasCubic && previousCubicControl ? reflect(previousCubicControl, current) : { x: current.x, y: current.y };
          var cp2S = toPoint(read(), read(), relative);
          var nextS = toPoint(read(), read(), relative);
          segments.push({ kind: "cubic", from: tx(fromS), cp1: tx(cp1S), cp2: tx(cp2S), to: tx(nextS), pathIndex: pathIndex, commandIndex: commandIndex });
          addHandle(fromS, cp1S, "out");
          addHandle(nextS, cp2S, "in");
          current = nextS;
          previousCubicControl = cp2S;
          previousQuadraticControl = undefined;
          previousWasCubic = true;
          previousWasQuadratic = false;
          addAnchor(current, "curve");
        }
        continue;
      }
      if (upper === "Q") {
        while (hasNumber()) {
          var fromQ = current;
          var cpQ = toPoint(read(), read(), relative);
          var nextQ = toPoint(read(), read(), relative);
          segments.push({ kind: "quadratic", from: tx(fromQ), cp: tx(cpQ), to: tx(nextQ), pathIndex: pathIndex, commandIndex: commandIndex });
          addHandle(fromQ, cpQ, "out");
          addHandle(nextQ, cpQ, "in");
          current = nextQ;
          previousQuadraticControl = cpQ;
          previousCubicControl = undefined;
          previousWasCubic = false;
          previousWasQuadratic = true;
          addAnchor(current, "curve");
        }
        continue;
      }
      if (upper === "T") {
        while (hasNumber()) {
          var fromT = current;
          var cpT = previousWasQuadratic && previousQuadraticControl ? reflect(previousQuadraticControl, current) : { x: current.x, y: current.y };
          var nextT = toPoint(read(), read(), relative);
          segments.push({ kind: "quadratic", from: tx(fromT), cp: tx(cpT), to: tx(nextT), pathIndex: pathIndex, commandIndex: commandIndex });
          addHandle(fromT, cpT, "out");
          addHandle(nextT, cpT, "in");
          current = nextT;
          previousQuadraticControl = cpT;
          previousCubicControl = undefined;
          previousWasCubic = false;
          previousWasQuadratic = true;
          addAnchor(current, "curve");
        }
        continue;
      }
      if (upper === "A") {
        while (hasNumber()) {
          read(); read(); read(); read(); read();
          var nextA = toPoint(read(), read(), relative);
          segments.push({ kind: "line", from: tx(current), to: tx(nextA), pathIndex: pathIndex, commandIndex: commandIndex });
          current = nextA;
          addAnchor(current, "line");
        }
        warnings.push("Arc commands were approximated as straight segments in this MVP.");
        resetPrevious();
        continue;
      }
      warnings.push("Unsupported SVG path command \"" + command + "\" was skipped.");
      index += 1;
    }

    return { id: "path-" + pathIndex, pathIndex: pathIndex, source: source || "path", sourceD: d, anchors: anchors, handles: handles, segments: segments, keyPoints: [], warnings: warnings };
  }

  function reflect(point, around) {
    return { x: around.x * 2 - point.x, y: around.y * 2 - point.y };
  }

  function buildRect(attrs, pathIndex, matrix) {
    var x = toNumber(attrs.x);
    var y = toNumber(attrs.y);
    var width = toNumber(attrs.width);
    var height = toNumber(attrs.height);
    if (width <= 0 || height <= 0) return undefined;
    var rawRx = toNumber(attrs.rx);
    var rawRy = toNumber(attrs.ry);
    var rx = Math.min(width / 2, rawRx || rawRy);
    var ry = Math.min(height / 2, rawRy || rawRx);
    if (rx > 0 && ry > 0) return buildRoundedRect(x, y, width, height, rx, ry, pathIndex, matrix);
    var local = [{ x: x, y: y }, { x: x + width, y: y }, { x: x + width, y: y + height }, { x: x, y: y + height }];
    var points = local.map(function (point) { return applyMatrix(point, matrix); });
    var segments = [
      { kind: "line", from: points[0], to: points[1], pathIndex: pathIndex, commandIndex: 0 },
      { kind: "line", from: points[1], to: points[2], pathIndex: pathIndex, commandIndex: 1 },
      { kind: "line", from: points[2], to: points[3], pathIndex: pathIndex, commandIndex: 2 },
      { kind: "line", from: points[3], to: points[0], pathIndex: pathIndex, commandIndex: 3 }
    ];
    return createParsedPath(pathIndex, "rect", points.map(function (point, index) { return createAnchor(point, pathIndex, index, "shape-derived"); }), [], segments, [applyMatrix({ x: x + width / 2, y: y + height / 2 }, matrix)]);
  }

  function buildRoundedRect(x, y, width, height, rx, ry, pathIndex, matrix) {
    var right = x + width;
    var bottom = y + height;
    var localSegments = [
      { kind: "line", from: { x: x + rx, y: y }, to: { x: right - rx, y: y }, pathIndex: pathIndex, commandIndex: 0 },
      { kind: "cubic", from: { x: right - rx, y: y }, cp1: { x: right - rx + rx * KAPPA, y: y }, cp2: { x: right, y: y + ry - ry * KAPPA }, to: { x: right, y: y + ry }, pathIndex: pathIndex, commandIndex: 1 },
      { kind: "line", from: { x: right, y: y + ry }, to: { x: right, y: bottom - ry }, pathIndex: pathIndex, commandIndex: 2 },
      { kind: "cubic", from: { x: right, y: bottom - ry }, cp1: { x: right, y: bottom - ry + ry * KAPPA }, cp2: { x: right - rx + rx * KAPPA, y: bottom }, to: { x: right - rx, y: bottom }, pathIndex: pathIndex, commandIndex: 3 },
      { kind: "line", from: { x: right - rx, y: bottom }, to: { x: x + rx, y: bottom }, pathIndex: pathIndex, commandIndex: 4 },
      { kind: "cubic", from: { x: x + rx, y: bottom }, cp1: { x: x + rx - rx * KAPPA, y: bottom }, cp2: { x: x, y: bottom - ry + ry * KAPPA }, to: { x: x, y: bottom - ry }, pathIndex: pathIndex, commandIndex: 5 },
      { kind: "line", from: { x: x, y: bottom - ry }, to: { x: x, y: y + ry }, pathIndex: pathIndex, commandIndex: 6 },
      { kind: "cubic", from: { x: x, y: y + ry }, cp1: { x: x, y: y + ry - ry * KAPPA }, cp2: { x: x + rx - rx * KAPPA, y: y }, to: { x: x + rx, y: y }, pathIndex: pathIndex, commandIndex: 7 }
    ];
    var segments = localSegments.map(function (segment) { return transformSegment(segment, matrix); });
    var anchors = segments.map(function (segment, index) { return createAnchor(segment.to, pathIndex, index, segment.kind === "line" ? "line" : "curve"); });
    var handles = [];
    segments.forEach(function (segment, index) {
      if (segment.kind !== "cubic") return;
      handles.push({ id: "handle-" + pathIndex + "-" + index + "-out", anchor: segment.from, handleOut: segment.cp1, pathIndex: pathIndex, commandIndex: index });
      handles.push({ id: "handle-" + pathIndex + "-" + index + "-in", anchor: segment.to, handleIn: segment.cp2, pathIndex: pathIndex, commandIndex: index });
    });
    return createParsedPath(pathIndex, "rect", anchors, handles, segments, [applyMatrix({ x: x + width / 2, y: y + height / 2 }, matrix)]);
  }

  function transformSegment(segment, matrix) {
    if (segment.kind === "line") return Object.assign({}, segment, { from: applyMatrix(segment.from, matrix), to: applyMatrix(segment.to, matrix) });
    if (segment.kind === "quadratic") return Object.assign({}, segment, { from: applyMatrix(segment.from, matrix), cp: applyMatrix(segment.cp, matrix), to: applyMatrix(segment.to, matrix) });
    return Object.assign({}, segment, { from: applyMatrix(segment.from, matrix), cp1: applyMatrix(segment.cp1, matrix), cp2: applyMatrix(segment.cp2, matrix), to: applyMatrix(segment.to, matrix) });
  }

  function buildEllipse(attrs, pathIndex, matrix, circle) {
    var cx = toNumber(attrs.cx);
    var cy = toNumber(attrs.cy);
    var rx = circle ? toNumber(attrs.r) : toNumber(attrs.rx);
    var ry = circle ? rx : toNumber(attrs.ry);
    if (rx <= 0 || ry <= 0) return undefined;
    var top = { x: cx, y: cy - ry };
    var right = { x: cx + rx, y: cy };
    var bottom = { x: cx, y: cy + ry };
    var left = { x: cx - rx, y: cy };
    var localSegments = [
      { from: top, cp1: { x: cx + rx * KAPPA, y: cy - ry }, cp2: { x: cx + rx, y: cy - ry * KAPPA }, to: right },
      { from: right, cp1: { x: cx + rx, y: cy + ry * KAPPA }, cp2: { x: cx + rx * KAPPA, y: cy + ry }, to: bottom },
      { from: bottom, cp1: { x: cx - rx * KAPPA, y: cy + ry }, cp2: { x: cx - rx, y: cy + ry * KAPPA }, to: left },
      { from: left, cp1: { x: cx - rx, y: cy - ry * KAPPA }, cp2: { x: cx - rx * KAPPA, y: cy - ry }, to: top }
    ];
    var segments = localSegments.map(function (segment, index) {
      return { kind: "cubic", from: applyMatrix(segment.from, matrix), cp1: applyMatrix(segment.cp1, matrix), cp2: applyMatrix(segment.cp2, matrix), to: applyMatrix(segment.to, matrix), pathIndex: pathIndex, commandIndex: index };
    });
    var anchors = [top, right, bottom, left].map(function (point, index) { return createAnchor(applyMatrix(point, matrix), pathIndex, index, "shape-derived"); });
    var handles = [];
    segments.forEach(function (segment, index) {
      handles.push({ id: "handle-" + pathIndex + "-" + index + "-out", anchor: segment.from, handleOut: segment.cp1, pathIndex: pathIndex, commandIndex: index });
      handles.push({ id: "handle-" + pathIndex + "-" + index + "-in", anchor: segment.to, handleIn: segment.cp2, pathIndex: pathIndex, commandIndex: index });
    });
    return createParsedPath(pathIndex, circle ? "circle" : "ellipse", anchors, handles, segments, [applyMatrix({ x: cx, y: cy }, matrix)]);
  }

  function buildLine(attrs, pathIndex, matrix) {
    var from = applyMatrix({ x: toNumber(attrs.x1), y: toNumber(attrs.y1) }, matrix);
    var to = applyMatrix({ x: toNumber(attrs.x2), y: toNumber(attrs.y2) }, matrix);
    return createParsedPath(pathIndex, "line", [createAnchor(from, pathIndex, 0, "shape-derived"), createAnchor(to, pathIndex, 1, "shape-derived")], [], [{ kind: "line", from: from, to: to, pathIndex: pathIndex, commandIndex: 0 }]);
  }

  function buildPolyline(attrs, pathIndex, matrix, closed, source) {
    var points = parsePoints(attrs.points).map(function (point) { return applyMatrix(point, matrix); });
    if (points.length < 2) return undefined;
    var segments = [];
    for (var i = 0; i < points.length - 1; i++) segments.push({ kind: "line", from: points[i], to: points[i + 1], pathIndex: pathIndex, commandIndex: i });
    if (closed) segments.push({ kind: "line", from: points[points.length - 1], to: points[0], pathIndex: pathIndex, commandIndex: points.length - 1 });
    return createParsedPath(pathIndex, source, points.map(function (point, index) { return createAnchor(point, pathIndex, index, "shape-derived"); }), [], segments);
  }

  function parsePoints(input) {
    if (!input) return [];
    var values = input.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    var points = [];
    for (var i = 0; i < values.length - 1; i += 2) points.push({ x: values[i], y: values[i + 1] });
    return points;
  }

  function createAnchor(point, pathIndex, commandIndex, kind) {
    return { id: "anchor-" + pathIndex + "-" + commandIndex, point: point, pathIndex: pathIndex, commandIndex: commandIndex, kind: kind };
  }

  function createParsedPath(pathIndex, source, anchors, handles, segments, keyPoints, warnings) {
    return { id: "path-" + pathIndex, pathIndex: pathIndex, source: source, anchors: anchors, handles: handles, segments: segments, keyPoints: keyPoints || [], warnings: warnings || [] };
  }

  function fallbackBounds(x, y, width, height) {
    return { x: x, y: y, width: width, height: height, minX: x, minY: y, maxX: x + width, maxY: y + height, centerX: x + width / 2, centerY: y + height / 2 };
  }

  function computeGeometryBounds(segments, keyPoints, fallback) {
    var points = keyPoints.slice();
    segments.forEach(function (segment) {
      points.push(segment.from, segment.to);
      if (segment.kind === "cubic") points.push(segment.cp1, segment.cp2);
      if (segment.kind === "quadratic") points.push(segment.cp);
      points = points.concat(segmentExtrema(segment));
    });
    if (points.length === 0) return fallback;
    var minX = Math.min.apply(null, points.map(function (p) { return p.x; }));
    var minY = Math.min.apply(null, points.map(function (p) { return p.y; }));
    var maxX = Math.max.apply(null, points.map(function (p) { return p.x; }));
    var maxY = Math.max.apply(null, points.map(function (p) { return p.y; }));
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, minX: minX, minY: minY, maxX: maxX, maxY: maxY, centerX: minX + (maxX - minX) / 2, centerY: minY + (maxY - minY) / 2 };
  }

  function estimateGeometryComplexity(pathCount, commandCount, anchorCount) {
    if (anchorCount <= 80 && pathCount <= 10 && commandCount <= 120) return "simple";
    if (anchorCount <= 250 && pathCount <= 40 && commandCount <= 400) return "medium";
    return "complex";
  }

  function cubicAt(p0, p1, p2, p3, t) {
    var mt = 1 - t;
    return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
  }

  function quadraticAt(p0, p1, p2, t) {
    var mt = 1 - t;
    return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
  }

  function cubicExtremaT(p0, p1, p2, p3) {
    var a = -p0 + 3 * p1 - 3 * p2 + p3;
    var b = 2 * (p0 - 2 * p1 + p2);
    var c = -p0 + p1;
    if (Math.abs(a) < 1e-8) {
      if (Math.abs(b) < 1e-8) return [];
      var t = -c / b;
      return t > 0 && t < 1 ? [t] : [];
    }
    var discriminant = b * b - 4 * a * c;
    if (discriminant < 0) return [];
    var root = Math.sqrt(discriminant);
    return [(-b + root) / (2 * a), (-b - root) / (2 * a)].filter(function (t) { return t > 0 && t < 1; });
  }

  function quadraticExtremaT(p0, p1, p2) {
    var denominator = p0 - 2 * p1 + p2;
    if (Math.abs(denominator) < 1e-8) return [];
    var t = (p0 - p1) / denominator;
    return t > 0 && t < 1 ? [t] : [];
  }

  function segmentExtrema(segment) {
    if (segment.kind === "line") return [];
    if (segment.kind === "quadratic") {
      return uniqueNumbers(quadraticExtremaT(segment.from.x, segment.cp.x, segment.to.x).concat(quadraticExtremaT(segment.from.y, segment.cp.y, segment.to.y))).map(function (t) {
        return { x: quadraticAt(segment.from.x, segment.cp.x, segment.to.x, t), y: quadraticAt(segment.from.y, segment.cp.y, segment.to.y, t) };
      });
    }
    return uniqueNumbers(cubicExtremaT(segment.from.x, segment.cp1.x, segment.cp2.x, segment.to.x).concat(cubicExtremaT(segment.from.y, segment.cp1.y, segment.cp2.y, segment.to.y))).map(function (t) {
      return { x: cubicAt(segment.from.x, segment.cp1.x, segment.cp2.x, segment.to.x, t), y: cubicAt(segment.from.y, segment.cp1.y, segment.cp2.y, segment.to.y, t) };
    });
  }

  function uniqueNumbers(values) {
    var out = [];
    values.forEach(function (value) {
      if (out.indexOf(value) === -1) out.push(value);
    });
    return out;
  }

  function generateGridlines(geometry, settings) {
    var expanded = expandedBounds(geometry.bounds, settings.gridlines.extendPercent);
    var lines = [];
    var lineIdCounter = 0;

    var edgeLines = detectEdgeConstructionLines(geometry.outlineSegments, expanded, geometry.bounds);
    for (var i = 0; i < edgeLines.length; i++) {
      var line = edgeLines[i];
      lines.push({
        id: "grid-edge-" + (lineIdCounter++),
        kind: line.angleKind,
        from: line.from,
        to: line.to,
        score: line.score,
        source: "edge"
      });
    }

    if (settings.gridlines.includeBounds) {
      var boundsLines = [
        { kind: "vertical", val: geometry.bounds.minX, from: { x: geometry.bounds.minX, y: expanded.minY }, to: { x: geometry.bounds.minX, y: expanded.maxY } },
        { kind: "vertical", val: geometry.bounds.maxX, from: { x: geometry.bounds.maxX, y: expanded.minY }, to: { x: geometry.bounds.maxX, y: expanded.maxY } },
        { kind: "horizontal", val: geometry.bounds.minY, from: { x: expanded.minX, y: geometry.bounds.minY }, to: { x: expanded.maxX, y: geometry.bounds.minY } },
        { kind: "horizontal", val: geometry.bounds.maxY, from: { x: expanded.minX, y: geometry.bounds.maxY }, to: { x: expanded.maxX, y: geometry.bounds.maxY } }
      ];

      boundsLines.forEach(function (bl) {
        var isDuplicate = lines.some(function (l) {
          if (bl.kind === "vertical" && l.kind === "vertical") return Math.abs(l.from.x - bl.val) < 1.5;
          if (bl.kind === "horizontal" && l.kind === "horizontal") return Math.abs(l.from.y - bl.val) < 1.5;
          return false;
        });
        if (!isDuplicate) {
          lines.push({ id: "grid-bounds-" + (lineIdCounter++), kind: bl.kind, from: bl.from, to: bl.to, score: 10, source: "bounds" });
        }
      });
    }

    if (settings.gridlines.includeCenters) {
      var centerLines = [
        { kind: "vertical", val: geometry.bounds.centerX, from: { x: geometry.bounds.centerX, y: expanded.minY }, to: { x: geometry.bounds.centerX, y: expanded.maxY } },
        { kind: "horizontal", val: geometry.bounds.centerY, from: { x: expanded.minX, y: geometry.bounds.centerY }, to: { x: expanded.maxX, y: geometry.bounds.centerY } }
      ];

      centerLines.forEach(function (cl) {
        var isDuplicate = lines.some(function (l) {
          if (cl.kind === "vertical" && l.kind === "vertical") return Math.abs(l.from.x - cl.val) < 1.5;
          if (cl.kind === "horizontal" && l.kind === "horizontal") return Math.abs(l.from.y - cl.val) < 1.5;
          return false;
        });
        if (!isDuplicate) {
          lines.push({ id: "grid-center-" + (lineIdCounter++), kind: cl.kind, from: cl.from, to: cl.to, score: 9, source: "center" });
        }
      });
    }

    if (settings.gridlines.includeDiagonals) {
      lines.push({ id: "grid-diag-box-1", kind: "diagonal", from: { x: expanded.minX, y: expanded.minY }, to: { x: expanded.maxX, y: expanded.maxY }, score: 8, source: "diagonal" });
      lines.push({ id: "grid-diag-box-2", kind: "diagonal", from: { x: expanded.minX, y: expanded.maxY }, to: { x: expanded.maxX, y: expanded.minY }, score: 8, source: "diagonal" });
    }

    return lines.slice(0, settings.gridlines.maxLines);
  }

  function expandedBounds(bounds, percent) {
    var extendX = bounds.width * percent;
    var extendY = bounds.height * percent;
    return fallbackBounds(bounds.minX - extendX, bounds.minY - extendY, bounds.width + extendX * 2, bounds.height + extendY * 2);
  }

  function detectEdgeConstructionLines(segments, expanded, bounds) {
    var lineSegments = segments.filter(function (s) { return s.kind === "line"; });
    var minLength = Math.max(2, Math.min(bounds.width, bounds.height) * 0.02);
    var rawCandidates = [];

    lineSegments.forEach(function (seg) {
      var len = Math.hypot(seg.to.x - seg.from.x, seg.to.y - seg.from.y);
      if (len < minLength) return;
      var dx = seg.to.x - seg.from.x;
      var dy = seg.to.y - seg.from.y;
      var rad = Math.atan2(dy, dx);
      var deg = (rad * 180) / Math.PI;
      while (deg < 0) deg += 180;
      while (deg >= 180) deg -= 180;
      var normRad = (deg * Math.PI) / 180;
      var dist = -seg.from.x * Math.sin(normRad) + seg.from.y * Math.cos(normRad);
      rawCandidates.push({ p1: seg.from, p2: seg.to, angleDeg: deg, distFromOrigin: dist, length: len });
    });

    var clusters = [];
    var angleTol = 2.0;
    var distTol = Math.max(1.5, Math.max(bounds.width, bounds.height) * 0.008);

    rawCandidates.forEach(function (item) {
      var matched = false;
      for (var i = 0; i < clusters.length; i++) {
        var c = clusters[i];
        var dAngle = Math.abs(item.angleDeg - c.angleDeg);
        if (dAngle > 90) dAngle = 180 - dAngle;
        var dDist = Math.abs(item.distFromOrigin - c.distFromOrigin);
        if (dAngle <= angleTol && dDist <= distTol) {
          c.totalLength += item.length;
          matched = true;
          break;
        }
      }
      if (!matched) {
        clusters.push({ angleDeg: item.angleDeg, distFromOrigin: item.distFromOrigin, totalLength: item.length, sampleP1: item.p1, sampleP2: item.p2 });
      }
    });

    clusters.sort(function (a, b) { return b.totalLength - a.totalLength; });

    var results = [];
    clusters.forEach(function (c) {
      var clipped = extendLineAcrossBox(c.sampleP1, c.sampleP2, expanded);
      if (!clipped) return;
      var angleKind = "diagonal";
      if (Math.abs(c.angleDeg - 0) < 3 || Math.abs(c.angleDeg - 180) < 3) angleKind = "horizontal";
      else if (Math.abs(c.angleDeg - 90) < 3) angleKind = "vertical";
      results.push({ from: clipped.from, to: clipped.to, angleDeg: c.angleDeg, distFromOrigin: c.distFromOrigin, length: c.totalLength, angleKind: angleKind, score: c.totalLength });
    });

    return results;
  }

  function extendLineAcrossBox(p1, p2, box) {
    var dx = p2.x - p1.x;
    var dy = p2.y - p1.y;
    if (Math.hypot(dx, dy) < 1e-6) return null;
    var tValues = [];
    if (Math.abs(dx) > 1e-6) {
      tValues.push((box.minX - p1.x) / dx);
      tValues.push((box.maxX - p1.x) / dx);
    }
    if (Math.abs(dy) > 1e-6) {
      tValues.push((box.minY - p1.y) / dy);
      tValues.push((box.maxY - p1.y) / dy);
    }
    var validPts = [];
    var eps = 0.1;
    tValues.forEach(function (t) {
      var x = p1.x + t * dx;
      var y = p1.y + t * dy;
      if (x >= box.minX - eps && x <= box.maxX + eps && y >= box.minY - eps && y <= box.maxY + eps) {
        if (!validPts.some(function (pt) { return Math.hypot(pt.x - x, pt.y - y) < 0.5; })) {
          validPts.push({ x: x, y: y });
        }
      }
    });
    if (validPts.length < 2) return null;
    var maxDist = -1;
    var pFrom = validPts[0];
    var pTo = validPts[1];
    for (var i = 0; i < validPts.length; i++) {
      for (var j = i + 1; j < validPts.length; j++) {
        var d = Math.hypot(validPts[i].x - validPts[j].x, validPts[i].y - validPts[j].y);
        if (d > maxDist) {
          maxDist = d;
          pFrom = validPts[i];
          pTo = validPts[j];
        }
      }
    }
    return { from: pFrom, to: pTo };
  }

  function createOverlay(selectedNode, selectedNodeName, geometry, settings) {
    if (settings.output.clearPrevious) clearFigGridOverlays(selectedNode.id);
    var offset = settings.output.placeMode === "beside-original" ? { x: geometry.bounds.width + settings.output.offsetX, y: 0 } : { x: 0, y: 0 };
    var moduleGroups = [];
    var anchorsCreated = 0;
    var handlesCreated = 0;
    var outlinesCreated = 0;
    var circleGuidesCreated = 0;
    var gridlinesCreated = 0;

    var tab = settings.activeTab || "grider";
    if (tab === "boxer") {
      var boxerNodes = createBoxerOverlayNodes(geometry, settings, offset);
      gridlinesCreated = boxerNodes.length;
      var boxerGroup = groupIfAny(boxerNodes, MODULE_PREFIX + " Boxer Grid");
      if (boxerGroup) moduleGroups.push(boxerGroup);
    } else if (tab === "outer") {
      var outerNodes = createOuterOverlayNodes(geometry, settings, offset);
      gridlinesCreated = outerNodes.length;
      var outerGroup = groupIfAny(outerNodes, MODULE_PREFIX + " Outer SafeZone");
      if (outerGroup) moduleGroups.push(outerGroup);
    } else {
      if (settings.modules.gridlines) {
        var gridlines = generateGridlines(offsetGeometry(geometry, offset), settings);
        var gridNodes = gridlines.map(function (line) { return createSvgLineNode(line.from, line.to, settings.style.gridlineColor || settings.style.guideColor, settings.style.strokeWidth, settings.style.opacity, "Gridline " + line.kind); });
        gridlinesCreated = gridNodes.length;
        var gridGroup = groupIfAny(gridNodes, MODULE_PREFIX + " Gridlines");
        if (gridGroup) moduleGroups.push(gridGroup);
      }
      if (settings.modules.outlines) {
        var outline = createOutlineNode(geometry, settings, offset);
        if (outline) {
          outlinesCreated = geometry.outlineSegments.length;
          var outlineNodes = [outline];
          var circleNodes = createCircleGuideNodes(geometry, settings, offset);
          circleGuidesCreated = circleNodes.length;
          var circleGroup = groupIfAny(circleNodes, MODULE_PREFIX + " Circles");
          if (circleGroup) outlineNodes.push(circleGroup);
          var outlineGroup = groupIfAny(outlineNodes, MODULE_PREFIX + " Outlines");
          if (outlineGroup) moduleGroups.push(outlineGroup);
        }
      }
      if (settings.modules.handles) {
        var handleNodes = createHandleNodes(geometry, settings, offset);
        handlesCreated = handleNodes.length;
        var handleGroup = groupIfAny(handleNodes, MODULE_PREFIX + " Handles");
        if (handleGroup) moduleGroups.push(handleGroup);
      }
      if (settings.modules.anchors) {
        var anchorNodes = createAnchorNodes(geometry, settings, offset);
        anchorsCreated = anchorNodes.length;
        var anchorGroup = groupIfAny(anchorNodes, MODULE_PREFIX + " Anchors");
        if (anchorGroup) moduleGroups.push(anchorGroup);
      }
    }
    if (moduleGroups.length === 0) throw new Error("No overlay nodes were created. Try enabling at least one module or using a simpler vector logo.");
    var parent = selectedNode.parent || figma.currentPage;
    var overlayGroup = figma.group(moduleGroups, parent);
    overlayGroup.name = OVERLAY_PREFIX + " " + selectedNodeName;
    overlayGroup.setSharedPluginData(PLUGIN_NAMESPACE, "originalNodeId", selectedNode.id);
    overlayGroup.setSharedPluginData(PLUGIN_NAMESPACE, "generatedAt", new Date().toISOString());
    overlayGroup.setSharedPluginData(PLUGIN_NAMESPACE, "settings", JSON.stringify(settings));
    overlayGroup.locked = settings.output.lockOverlay;
    var nodeIndex = parent.children.indexOf(selectedNode);
    if (nodeIndex !== -1 && parent.children.length > 1) {
      parent.insertChild(nodeIndex + 1, overlayGroup);
    }
    recolorOriginalArtwork(selectedNode);
    figma.currentPage.selection = [selectedNode];
    return { overlayGroupId: overlayGroup.id, anchorsCreated: anchorsCreated, handlesCreated: handlesCreated, outlinesCreated: outlinesCreated, circleGuidesCreated: circleGuidesCreated, gridlinesCreated: gridlinesCreated, warnings: geometry.warnings };
  }

  function clearFigGridOverlays(originalNodeId) {
    var overlays = figma.currentPage.findAll(function (node) {
      var isNamedOverlay = node.name.indexOf(OVERLAY_PREFIX) === 0 || node.name.indexOf(LEGACY_OVERLAY_PREFIX) === 0;
      var sharedOriginal = node.getSharedPluginData(PLUGIN_NAMESPACE, "originalNodeId");
      var legacySharedOriginal = node.getSharedPluginData(LEGACY_PLUGIN_NAMESPACE, "originalNodeId");
      if (originalNodeId) return sharedOriginal === originalNodeId || legacySharedOriginal === originalNodeId || (isNamedOverlay && !sharedOriginal && !legacySharedOriginal);
      return isNamedOverlay || !!sharedOriginal || !!legacySharedOriginal;
    });
    overlays.forEach(function (overlay) { overlay.remove(); });
    return overlays.length;
  }

  function createAnchorNodes(geometry, settings, offset) {
    var size = settings.style.pointSize;
    return geometry.anchors.slice(0, 500).map(function (anchor) {
      var point = addOffset(anchor.point, offset);
      var node = figma.createRectangle();
      node.name = "Anchor " + anchor.pathIndex + ":" + anchor.commandIndex;
      node.resize(size, size);
      node.x = point.x - size / 2;
      node.y = point.y - size / 2;
      node.cornerRadius = 0;
      node.fills = [solidPaint(settings.style.anchorColor, settings.style.opacity)];
      applyStroke(node, settings.style.anchorStrokeColor, Math.max(0.5, settings.style.strokeWidth), settings.style.opacity);
      node.strokeAlign = "OUTSIDE";
      return node;
    });
  }

  function createHandleNodes(geometry, settings, offset) {
    var nodes = [];
    var pointSize = Math.max(3, settings.style.pointSize * 0.72);
    geometry.handles.slice(0, 500).forEach(function (handle) {
      [handle.handleIn, handle.handleOut].forEach(function (control) {
        if (!control) return;
        var anchor = addOffset(handle.anchor, offset);
        var point = addOffset(control, offset);
        nodes.push(createSvgLineNode(anchor, point, settings.style.handleColor, settings.style.strokeWidth, settings.style.opacity, "Handle line " + handle.pathIndex + ":" + handle.commandIndex));
        var marker = figma.createEllipse();
        marker.name = "Handle point " + handle.pathIndex + ":" + handle.commandIndex;
        marker.resize(pointSize, pointSize);
        marker.x = point.x - pointSize / 2;
        marker.y = point.y - pointSize / 2;
        marker.fills = [solidPaint("#ffffff", settings.style.opacity)];
        applyStroke(marker, settings.style.handleColor, Math.max(0.5, settings.style.strokeWidth), settings.style.opacity);
        marker.strokeAlign = "OUTSIDE";
        nodes.push(marker);
      });
    });
    return nodes;
  }

  function recolorOriginalArtwork(node) {
    if (shouldRecolorNode(node)) recolorPaints(node);
    if ("children" in node) {
      node.children.forEach(function (child) { recolorOriginalArtwork(child); });
    }
  }

  function shouldRecolorNode(node) {
    return ["GROUP", "FRAME", "COMPONENT", "INSTANCE", "TEXT", "SLICE", "SECTION"].indexOf(node.type) === -1;
  }

  function recolorPaints(node) {
    var paint = solidPaint(ORIGINAL_ARTWORK_COLOR, 1);
    try {
      if (node.fills && hasVisibleNonImagePaints(node.fills)) node.fills = [paint];
    } catch (_) {}
    try {
      if (node.strokes && hasVisiblePaints(node.strokes)) node.strokes = [paint];
    } catch (_) {}
  }

  function hasVisibleNonImagePaints(paints) {
    return Array.isArray(paints) && paints.some(function (paint) { return paint.visible !== false && paint.type !== "IMAGE"; });
  }

  function hasVisiblePaints(paints) {
    return Array.isArray(paints) && paints.some(function (paint) { return paint.visible !== false; });
  }

  function createCircleGuideNodes(geometry, settings, offset) {
    return detectCircleGuides(geometry).map(function (circle, index) {
      var center = addOffset(circle.center, offset);
      var diameter = circle.radius * 2;
      var node = figma.createEllipse();
      node.name = "Circle guide " + (index + 1);
      node.resize(diameter, diameter);
      node.x = center.x - circle.radius;
      node.y = center.y - circle.radius;
      node.fills = [];
      applyStroke(node, settings.style.outlineColor, Math.max(0.5, settings.style.strokeWidth), settings.style.opacity);
      node.strokeAlign = "CENTER";
      return node;
    });
  }

  function detectCircleGuides(geometry) {
    var maxRadius = Math.max(geometry.bounds.width, geometry.bounds.height) * 1.5;
    var circles = [];
    geometry.outlineSegments.forEach(function (segment) {
      if (segment.kind === "line") return;
      var circle = circleGuideFromSegment(segment, maxRadius);
      if (!circle) return;
      var duplicate = circles.some(function (existing) {
        return distance(existing.center, circle.center) <= Math.max(2, Math.min(existing.radius, circle.radius) * 0.08) && Math.abs(existing.radius - circle.radius) <= Math.max(2, Math.min(existing.radius, circle.radius) * 0.08);
      });
      if (!duplicate) circles.push(circle);
    });
    return circles.slice(0, 80);
  }

  function circleGuideFromSegment(segment, maxRadius) {
    var from = pointOnSegment(segment, 0);
    var mid = pointOnSegment(segment, 0.5);
    var to = pointOnSegment(segment, 1);
    var circle = circleFromThreePoints(from, mid, to);
    if (!circle) return undefined;
    var center = circle.center;
    var radius = circle.radius;
    if (radius < 2 || radius > maxRadius) return undefined;
    var chord = distance(from, to);
    var angle = 2 * Math.asin(clamp(chord / (2 * radius), 0, 1));
    if (angle < Math.PI / 6 || angle > Math.PI * 1.05) return undefined;
    var samples = [0, 0.125, 0.25, 0.5, 0.75, 0.875, 1].map(function (t) { return pointOnSegment(segment, t); });
    var maxError = Math.max.apply(null, samples.map(function (point) { return Math.abs(distance(point, center) - radius); }));
    var normalizedError = maxError / radius;
    if (normalizedError > 0.06) return undefined;
    return { center: center, radius: radius, error: normalizedError, pathIndex: segment.pathIndex, commandIndex: segment.commandIndex };
  }

  function pointOnSegment(segment, t) {
    if (segment.kind === "quadratic") {
      return { x: circleQuadraticAt(segment.from.x, segment.cp.x, segment.to.x, t), y: circleQuadraticAt(segment.from.y, segment.cp.y, segment.to.y, t) };
    }
    return { x: circleCubicAt(segment.from.x, segment.cp1.x, segment.cp2.x, segment.to.x, t), y: circleCubicAt(segment.from.y, segment.cp1.y, segment.cp2.y, segment.to.y, t) };
  }

  function circleFromThreePoints(a, b, c) {
    var d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
    if (Math.abs(d) < 0.001) return undefined;
    var a2 = a.x * a.x + a.y * a.y;
    var b2 = b.x * b.x + b.y * b.y;
    var c2 = c.x * c.x + c.y * c.y;
    var center = {
      x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
      y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d
    };
    var radius = distance(center, a);
    return Number.isFinite(radius) ? { center: center, radius: radius } : undefined;
  }

  function circleQuadraticAt(p0, p1, p2, t) {
    var mt = 1 - t;
    return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
  }

  function circleCubicAt(p0, p1, p2, p3, t) {
    var mt = 1 - t;
    return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function createOutlineNode(geometry, settings, offset) {
    if (geometry.outlineSegments.length === 0) return undefined;
    var padding = Math.max(4, settings.style.strokeWidth * 2);
    var localBounds = { minX: geometry.bounds.minX + offset.x - padding, minY: geometry.bounds.minY + offset.y - padding, width: Math.max(1, geometry.bounds.width + padding * 2), height: Math.max(1, geometry.bounds.height + padding * 2) };
    var d = geometry.outlineSegments.map(function (segment) {
      if (segment.kind === "line") {
        var fromL = toLocal(addOffset(segment.from, offset), localBounds);
        var toL = toLocal(addOffset(segment.to, offset), localBounds);
        return "M " + round(fromL.x) + " " + round(fromL.y) + " L " + round(toL.x) + " " + round(toL.y);
      }
      if (segment.kind === "quadratic") {
        var fromQ = toLocal(addOffset(segment.from, offset), localBounds);
        var cpQ = toLocal(addOffset(segment.cp, offset), localBounds);
        var toQ = toLocal(addOffset(segment.to, offset), localBounds);
        return "M " + round(fromQ.x) + " " + round(fromQ.y) + " Q " + round(cpQ.x) + " " + round(cpQ.y) + " " + round(toQ.x) + " " + round(toQ.y);
      }
      var from = toLocal(addOffset(segment.from, offset), localBounds);
      var cp1 = toLocal(addOffset(segment.cp1, offset), localBounds);
      var cp2 = toLocal(addOffset(segment.cp2, offset), localBounds);
      var to = toLocal(addOffset(segment.to, offset), localBounds);
      return "M " + round(from.x) + " " + round(from.y) + " C " + round(cp1.x) + " " + round(cp1.y) + " " + round(cp2.x) + " " + round(cp2.y) + " " + round(to.x) + " " + round(to.y);
    }).join(" ");
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + round(localBounds.width) + '" height="' + round(localBounds.height) + '" viewBox="0 0 ' + round(localBounds.width) + " " + round(localBounds.height) + '"><path d="' + d + '" fill="none" stroke="' + settings.style.outlineColor + '" stroke-width="' + round(settings.style.strokeWidth) + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + round(settings.style.opacity) + '"/></svg>';
    return createUnframedSvgNode(svg, localBounds.minX, localBounds.minY, "FigGrid outline");
  }

  function createSvgLineNode(from, to, color, width, opacity, name) {
    var padding = Math.max(4, width * 2);
    var minX = Math.min(from.x, to.x) - padding;
    var minY = Math.min(from.y, to.y) - padding;
    var svgWidth = Math.max(Math.abs(to.x - from.x) + padding * 2, padding * 2 + width);
    var svgHeight = Math.max(Math.abs(to.y - from.y) + padding * 2, padding * 2 + width);
    var start = { x: from.x - minX, y: from.y - minY };
    var end = { x: to.x - minX, y: to.y - minY };
    var d = "M " + round(start.x) + " " + round(start.y) + " L " + round(end.x) + " " + round(end.y);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + round(svgWidth) + '" height="' + round(svgHeight) + '" viewBox="0 0 ' + round(svgWidth) + " " + round(svgHeight) + '"><path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + round(width) + '" stroke-linecap="butt" opacity="' + round(opacity) + '"/></svg>';
    return createUnframedSvgNode(svg, minX, minY, name);
  }

  function createUnframedSvgNode(svg, x, y, name) {
    var node = figma.createNodeFromSvg(svg);
    node.x = x;
    node.y = y;
    while ("children" in node && node.children.length === 1) {
      var child = node.children[0];
      var childX = node.x + child.x;
      var childY = node.y + child.y;
      figma.currentPage.appendChild(child);
      child.x = childX;
      child.y = childY;
      node.remove();
      node = child;
    }
    node.name = name;
    if ("clipsContent" in node) node.clipsContent = false;
    return node;
  }

  function createLineNode(from, to, color, width, opacity, name) {
    var line = figma.createLine();
    var length = Math.hypot(to.x - from.x, to.y - from.y);
    line.name = name || "Line";
    line.x = from.x;
    line.y = from.y;
    line.resize(length || 0.01, 0);
    line.rotation = Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
    applyStroke(line, color, width, opacity);
    return line;
  }

  function solidPaint(hex, opacity) {
    return { type: "SOLID", color: hexToRgb(hex), opacity: opacity };
  }

  function hexToRgb(hex) {
    var normalized = (hex || "#000000").replace("#", "").trim();
    var value = normalized.length === 3 ? normalized.split("").map(function (c) { return c + c; }).join("") : normalized;
    var parsed = Number.parseInt(value, 16);
    if (!Number.isFinite(parsed)) return { r: 0, g: 0, b: 0 };
    return { r: ((parsed >> 16) & 255) / 255, g: ((parsed >> 8) & 255) / 255, b: (parsed & 255) / 255 };
  }

  function applyStroke(node, color, width, opacity) {
    node.strokes = [solidPaint(color, opacity)];
    node.strokeWeight = width;
  }

  function groupIfAny(nodes, name) {
    if (nodes.length === 0) return undefined;
    var group = figma.group(nodes, figma.currentPage);
    group.name = name;
    return group;
  }

  function addOffset(point, offset) {
    return { x: point.x + offset.x, y: point.y + offset.y };
  }

  function toLocal(point, bounds) {
    return { x: point.x - bounds.minX, y: point.y - bounds.minY };
  }

  function round(value) {
    return Math.round(value * 1000) / 1000;
  }

  function offsetGeometry(geometry, offset) {
    if (offset.x === 0 && offset.y === 0) return geometry;
    function mapPoint(point) { return addOffset(point, offset); }
    return Object.assign({}, geometry, {
      bounds: Object.assign({}, geometry.bounds, {
        x: geometry.bounds.x + offset.x,
        y: geometry.bounds.y + offset.y,
        minX: geometry.bounds.minX + offset.x,
        minY: geometry.bounds.minY + offset.y,
        maxX: geometry.bounds.maxX + offset.x,
        maxY: geometry.bounds.maxY + offset.y,
        centerX: geometry.bounds.centerX + offset.x,
        centerY: geometry.bounds.centerY + offset.y
      }),
      anchors: geometry.anchors.map(function (anchor) { return Object.assign({}, anchor, { point: mapPoint(anchor.point) }); }),
      handles: geometry.handles.map(function (handle) {
        return Object.assign({}, handle, { anchor: mapPoint(handle.anchor), handleIn: handle.handleIn ? mapPoint(handle.handleIn) : undefined, handleOut: handle.handleOut ? mapPoint(handle.handleOut) : undefined });
      }),
      outlineSegments: geometry.outlineSegments.map(function (segment) {
        if (segment.kind === "line") return Object.assign({}, segment, { from: mapPoint(segment.from), to: mapPoint(segment.to) });
        if (segment.kind === "quadratic") return Object.assign({}, segment, { from: mapPoint(segment.from), cp: mapPoint(segment.cp), to: mapPoint(segment.to) });
        return Object.assign({}, segment, { from: mapPoint(segment.from), cp1: mapPoint(segment.cp1), cp2: mapPoint(segment.cp2), to: mapPoint(segment.to) });
      }),
      keyPoints: geometry.keyPoints.map(mapPoint)
    });
  }

  function createBoxerOverlayNodes(geometry, settings, offset) {
    var nodes = [];
    var boxer = settings.boxer || {};
    var bounds = geometry.bounds;
    var baseDimension = Math.min(bounds.width, bounds.height);
    var boxSize = Math.max(4, baseDimension * (boxer.boxSizePercent || 0.1));
    var extend = Math.max(0, baseDimension * (boxer.extendPercent || 0));

    var startX = bounds.minX + offset.x - extend;
    var endX   = bounds.maxX + offset.x + extend;
    var startY = bounds.minY + offset.y - extend;
    var endY   = bounds.maxY + offset.y + extend;

    for (var x = startX; x <= endX + 0.5; x += boxSize) {
      nodes.push(createSvgLineNode({ x: x, y: startY }, { x: x, y: endY }, boxer.gridColor || "#FDAD78", boxer.strokeWidth || 1, boxer.opacity || 0.8, "Boxer Gridline V"));
    }
    for (var y = startY; y <= endY + 0.5; y += boxSize) {
      nodes.push(createSvgLineNode({ x: startX, y: y }, { x: endX, y: y }, boxer.gridColor || "#FDAD78", boxer.strokeWidth || 1, boxer.opacity || 0.8, "Boxer Gridline H"));
    }
    return nodes;
  }

  function createOuterOverlayNodes(geometry, settings, offset) {
    var nodes = [];
    var outer = settings.outer || {};
    var bounds = geometry.bounds;
    var baseDimension = Math.min(bounds.width, bounds.height);
    var margin = Math.max(2, baseDimension * (outer.marginPercent || 0.25));

    var x = bounds.minX + offset.x - margin;
    var y = bounds.minY + offset.y - margin;
    var w = bounds.width + margin * 2;
    var h = bounds.height + margin * 2;

    if (outer.showOuterBorder !== false) {
      var borderNode = figma.createRectangle();
      borderNode.name = "Outer Safe Zone Boundary";
      borderNode.resize(w, h);
      borderNode.x = x;
      borderNode.y = y;
      borderNode.fills = [];
      applyStroke(borderNode, outer.borderColor || "#FDAD78", Math.max(0.5, outer.strokeWidth || 1), outer.opacity || 0.9);
      borderNode.strokeAlign = "OUTSIDE";
      borderNode.dashPattern = [4, 4];
      nodes.push(borderNode);
    }

    if (outer.showCornerBoxes !== false && margin > 1) {
      var cornerPositions = [
        { cx: x, cy: y, name: "Safe Zone Top-Left" },
        { cx: x + w - margin, cy: y, name: "Safe Zone Top-Right" },
        { cx: x, cy: y + h - margin, name: "Safe Zone Bottom-Left" },
        { cx: x + w - margin, cy: y + h - margin, name: "Safe Zone Bottom-Right" }
      ];

      cornerPositions.forEach(function (corner) {
        var cornerNode = figma.createRectangle();
        cornerNode.name = corner.name;
        cornerNode.resize(margin, margin);
        cornerNode.x = corner.cx;
        cornerNode.y = corner.cy;
        cornerNode.fills = [solidPaint(outer.cornerColor || "#3d3d3d", 0.45)];
        applyStroke(cornerNode, outer.borderColor || "#FDAD78", 0.8, 0.6);
        cornerNode.strokeAlign = "INSIDE";
        nodes.push(cornerNode);
      });
    }

    return nodes;
  }
})();
