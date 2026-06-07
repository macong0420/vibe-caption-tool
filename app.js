"use strict";

const MAX_IMAGE_SIDE = 1600;
const DEFAULT_CANVAS = { width: 1080, height: 1440 };
const SELECTION_PADDING = 8;
const ROTATE_HANDLE_OFFSET = 44;
const ROTATE_HANDLE_RADIUS = 10;
const ROTATION_SNAP_DEGREES = 15;

const fonts = [
  {
    label: "清爽黑体",
    value: '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
    weight: 800,
  },
  {
    label: "优雅宋体",
    value: '"Noto Serif SC", "Songti SC", "SimSun", serif',
    weight: 900,
  },
  {
    label: "可爱手写",
    value: '"Ma Shan Zheng", "KaiTi", "STKaiti", cursive',
    weight: 400,
  },
  {
    label: "快乐手账",
    value: '"ZCOOL KuaiLe", "Comic Sans MS", cursive',
    weight: 400,
  },
  {
    label: "随手涂鸦",
    value: '"Long Cang", "Marker Felt", cursive',
    weight: 400,
  },
  {
    label: "系统圆体",
    value: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    weight: 700,
  },
];

const dom = {
  canvas: document.getElementById("editorCanvas"),
  viewport: document.getElementById("canvasViewport"),
  canvasMeta: document.getElementById("canvasMeta"),
  uploadInput: document.getElementById("imageUpload"),
  uploadButton: document.getElementById("uploadButton"),
  addTextButton: document.getElementById("addTextButton"),
  addCalloutButton: document.getElementById("addCalloutButton"),
  exportButton: document.getElementById("exportButton"),
  undoButton: document.getElementById("undoButton"),
  redoButton: document.getElementById("redoButton"),
  duplicateButton: document.getElementById("duplicateButton"),
  deleteButton: document.getElementById("deleteButton"),
  ratioSelect: document.getElementById("ratioSelect"),
  fitSelect: document.getElementById("fitSelect"),
  bgColorInput: document.getElementById("bgColorInput"),
  formatSelect: document.getElementById("formatSelect"),
  scaleSelect: document.getElementById("scaleSelect"),
  emptyInspector: document.getElementById("emptyInspector"),
  textInspector: document.getElementById("textInspector"),
  stickerInspector: document.getElementById("stickerInspector"),
  textContentInput: document.getElementById("textContentInput"),
  fontFamilySelect: document.getElementById("fontFamilySelect"),
  fontSizeInput: document.getElementById("fontSizeInput"),
  textRotationInput: document.getElementById("textRotationInput"),
  textColorInput: document.getElementById("textColorInput"),
  strokeColorInput: document.getElementById("strokeColorInput"),
  strokeWidthInput: document.getElementById("strokeWidthInput"),
  shadowInput: document.getElementById("shadowInput"),
  textOpacityInput: document.getElementById("textOpacityInput"),
  stickerColorInput: document.getElementById("stickerColorInput"),
  stickerRotationInput: document.getElementById("stickerRotationInput"),
  stickerSizeInput: document.getElementById("stickerSizeInput"),
  stickerStrokeInput: document.getElementById("stickerStrokeInput"),
  stickerOpacityInput: document.getElementById("stickerOpacityInput"),
  bringForwardButton: document.getElementById("bringForwardButton"),
  sendBackwardButton: document.getElementById("sendBackwardButton"),
  resetSelectionButton: document.getElementById("resetSelectionButton"),
  toast: document.getElementById("toast"),
};

const ctx = dom.canvas.getContext("2d");

const state = {
  width: DEFAULT_CANVAS.width,
  height: DEFAULT_CANVAS.height,
  backgroundColor: "#f6f2ed",
  image: null,
  imageSrc: "",
  imageFit: "cover",
  objects: [],
  selectedId: null,
  drag: null,
  history: [],
  redo: [],
};

let idSeed = 0;
let toastTimer = 0;

function createId(prefix) {
  idSeed += 1;
  return `${prefix}-${Date.now()}-${idSeed}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function degreesToRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function radiansToDegrees(radians) {
  return (radians * 180) / Math.PI;
}

function normalizeRotation(degrees) {
  const normalized = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return Math.round(normalized * 10) / 10;
}

function getSelectedObject() {
  return state.objects.find((object) => object.id === state.selectedId) || null;
}

function snapshot() {
  return JSON.stringify({
    width: state.width,
    height: state.height,
    backgroundColor: state.backgroundColor,
    imageSrc: state.imageSrc,
    imageFit: state.imageFit,
    objects: state.objects,
    selectedId: state.selectedId,
  });
}

function commitHistory() {
  const next = snapshot();
  if (state.history[state.history.length - 1] === next) {
    return;
  }
  state.history.push(next);
  if (state.history.length > 40) {
    state.history.shift();
  }
  state.redo = [];
  updateHistoryButtons();
}

async function applySnapshot(serialized) {
  const data = JSON.parse(serialized);
  state.width = data.width;
  state.height = data.height;
  state.backgroundColor = data.backgroundColor;
  state.imageFit = data.imageFit;
  state.objects = data.objects;
  state.selectedId = data.selectedId;
  state.imageSrc = data.imageSrc || "";
  state.image = state.imageSrc ? await loadImage(state.imageSrc) : null;
  resizeCanvas();
  syncControls();
  render();
}

async function undo() {
  if (state.history.length <= 1) {
    return;
  }
  state.redo.push(state.history.pop());
  await applySnapshot(state.history[state.history.length - 1]);
  updateHistoryButtons();
}

async function redo() {
  if (!state.redo.length) {
    return;
  }
  const next = state.redo.pop();
  state.history.push(next);
  await applySnapshot(next);
  updateHistoryButtons();
}

function updateHistoryButtons() {
  dom.undoButton.disabled = state.history.length <= 1;
  dom.redoButton.disabled = state.redo.length === 0;
}

function showToast(message) {
  clearTimeout(toastTimer);
  dom.toast.textContent = message;
  dom.toast.classList.add("show");
  toastTimer = window.setTimeout(() => {
    dom.toast.classList.remove("show");
  }, 2200);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = src;
  });
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

function getPresetSize(value, image) {
  if (value === "3:4") return { width: 1080, height: 1440 };
  if (value === "1:1") return { width: 1200, height: 1200 };
  if (value === "9:16") return { width: 1080, height: 1920 };
  if (value === "16:9") return { width: 1600, height: 900 };

  if (image) {
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    return {
      width: Math.round(image.naturalWidth * scale),
      height: Math.round(image.naturalHeight * scale),
    };
  }

  return { ...DEFAULT_CANVAS };
}

function resizeCanvas() {
  dom.canvas.width = state.width;
  dom.canvas.height = state.height;
  dom.canvasMeta.textContent = `${state.width} × ${state.height}`;
  fitCanvasToViewport();
}

function fitCanvasToViewport() {
  const rect = dom.viewport.getBoundingClientRect();
  const padding = window.innerWidth < 780 ? 28 : 48;
  const maxWidth = Math.max(260, rect.width - padding);
  const maxHeight = Math.max(360, window.innerHeight - 176);
  const scale = Math.min(maxWidth / state.width, maxHeight / state.height, 1);
  dom.canvas.style.width = `${Math.round(state.width * scale)}px`;
  dom.canvas.style.height = `${Math.round(state.height * scale)}px`;
}

function getPointerPosition(event) {
  const rect = dom.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * state.width,
    y: ((event.clientY - rect.top) / rect.height) * state.height,
  };
}

function getImageDrawRect() {
  if (!state.image) {
    return null;
  }

  const canvasRatio = state.width / state.height;
  const imageRatio = state.image.naturalWidth / state.image.naturalHeight;
  let width;
  let height;

  if (state.imageFit === "contain") {
    if (imageRatio > canvasRatio) {
      width = state.width;
      height = width / imageRatio;
    } else {
      height = state.height;
      width = height * imageRatio;
    }
  } else if (imageRatio > canvasRatio) {
    height = state.height;
    width = height * imageRatio;
  } else {
    width = state.width;
    height = width / imageRatio;
  }

  return {
    x: (state.width - width) / 2,
    y: (state.height - height) / 2,
    width,
    height,
  };
}

function setupCanvasContext(context, scale = 1) {
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, state.width, state.height);
  context.fillStyle = state.backgroundColor;
  context.fillRect(0, 0, state.width, state.height);
}

function render(options = {}) {
  const includeSelection = options.includeSelection !== false;
  setupCanvasContext(ctx);

  const imageRect = getImageDrawRect();
  if (imageRect) {
    ctx.drawImage(state.image, imageRect.x, imageRect.y, imageRect.width, imageRect.height);
  } else {
    drawEmptyCanvasPrompt(ctx);
  }

  state.objects.forEach((object) => {
    if (object.type === "text") {
      drawTextObject(ctx, object);
    } else {
      drawStickerObject(ctx, object);
    }
  });

  if (includeSelection) {
    const selected = getSelectedObject();
    if (selected) {
      drawSelection(ctx, selected);
    }
  }
}

function drawEmptyCanvasPrompt(context) {
  context.save();
  context.fillStyle = "rgba(29, 35, 43, 0.08)";
  context.fillRect(0, 0, state.width, state.height);
  context.fillStyle = "rgba(29, 35, 43, 0.62)";
  context.font = `700 ${Math.max(28, state.width * 0.04)}px "Noto Sans SC", sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("上传一张图片开始配字", state.width / 2, state.height / 2);
  context.restore();
}

function getTextLines(object) {
  return String(object.text || "").split("\n").map((line) => line || " ");
}

function setTextFont(context, object) {
  context.font = `${object.fontWeight || 700} ${object.fontSize}px ${object.fontFamily}`;
}

function measureTextObject(context, object) {
  context.save();
  setTextFont(context, object);
  const lines = getTextLines(object);
  const width = Math.max(...lines.map((line) => context.measureText(line).width), object.fontSize);
  const lineHeight = object.fontSize * object.lineHeight;
  const height = lines.length * lineHeight;
  context.restore();
  return { width, height, lineHeight, lines };
}

function drawTextObject(context, object) {
  const metrics = measureTextObject(context, object);
  context.save();
  context.globalAlpha = object.opacity;
  context.translate(object.x, object.y);
  context.rotate(degreesToRadians(object.rotation));
  setTextFont(context, object);
  context.textBaseline = "middle";
  context.textAlign = object.align;
  context.lineJoin = "round";

  if (object.shadowBlur > 0) {
    context.shadowColor = object.shadowColor;
    context.shadowBlur = object.shadowBlur;
    context.shadowOffsetX = object.shadowBlur * 0.35;
    context.shadowOffsetY = object.shadowBlur * 0.35;
  }

  metrics.lines.forEach((line, index) => {
    const y = (index - (metrics.lines.length - 1) / 2) * metrics.lineHeight;
    const x = getAlignedTextX(object.align, metrics.width);

    if (object.strokeWidth > 0) {
      context.strokeStyle = object.strokeColor;
      context.lineWidth = object.strokeWidth;
      context.strokeText(line, x, y);
    }

    context.fillStyle = object.color;
    context.fillText(line, x, y);
  });

  context.restore();
}

function getAlignedTextX(align, width) {
  if (align === "left") return -width / 2;
  if (align === "right") return width / 2;
  return 0;
}

function drawStickerObject(context, object) {
  context.save();
  context.globalAlpha = object.opacity;
  context.translate(object.x, object.y);
  context.rotate(degreesToRadians(object.rotation));
  context.strokeStyle = object.color;
  context.fillStyle = object.color;
  context.lineWidth = object.strokeWidth;
  context.lineCap = "round";
  context.lineJoin = "round";

  if (object.kind === "curve-arrow") {
    drawCurveArrow(context, object.width, object.height);
  } else if (object.kind === "straight-arrow") {
    drawStraightArrow(context, object.width, object.height);
  } else if (object.kind === "circle") {
    drawHandCircle(context, object.width, object.height);
  } else if (object.kind === "sparkle") {
    drawSparkle(context, object.width, object.height);
  } else if (object.kind === "wave") {
    drawWave(context, object.width, object.height);
  } else if (object.kind === "heart") {
    drawHeart(context, object.width, object.height);
  }

  context.restore();
}

function drawCurveArrow(context, width, height) {
  context.beginPath();
  context.moveTo(-width * 0.42, -height * 0.08);
  context.quadraticCurveTo(width * 0.1, -height * 0.38, width * 0.38, height * 0.18);
  context.stroke();
  drawArrowHead(context, width * 0.38, height * 0.18, radiansToDegrees(Math.atan2(0.56 * height, 0.28 * width)));
}

function drawStraightArrow(context, width, height) {
  context.beginPath();
  context.moveTo(-width * 0.42, 0);
  context.lineTo(width * 0.34, 0);
  context.stroke();
  drawArrowHead(context, width * 0.34, 0, 0);
}

function drawArrowHead(context, x, y, angle) {
  const size = Math.max(12, context.lineWidth * 3.2);
  context.save();
  context.translate(x, y);
  context.rotate(degreesToRadians(angle));
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(-size, -size * 0.62);
  context.moveTo(0, 0);
  context.lineTo(-size, size * 0.62);
  context.stroke();
  context.restore();
}

function drawHandCircle(context, width, height) {
  context.beginPath();
  context.ellipse(0, 0, width * 0.42, height * 0.34, -0.08, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.ellipse(width * 0.02, height * 0.01, width * 0.38, height * 0.3, 0.12, 0.3, Math.PI * 1.94);
  context.stroke();
}

function drawSparkle(context, width, height) {
  const long = Math.min(width, height) * 0.42;
  const short = long * 0.44;
  context.beginPath();
  context.moveTo(0, -long);
  context.lineTo(0, long);
  context.moveTo(-long, 0);
  context.lineTo(long, 0);
  context.moveTo(-short, -short);
  context.lineTo(short, short);
  context.moveTo(short, -short);
  context.lineTo(-short, short);
  context.stroke();
}

function drawWave(context, width, height) {
  context.beginPath();
  const amplitude = height * 0.18;
  const left = -width * 0.42;
  const right = width * 0.42;
  const steps = 36;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = left + (right - left) * t;
    const y = Math.sin(t * Math.PI * 4) * amplitude;
    if (i === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }
  context.stroke();
}

function drawHeart(context, width, height) {
  const scale = Math.min(width, height) / 80;
  context.save();
  context.scale(scale, scale);
  context.beginPath();
  context.moveTo(0, 25);
  context.bezierCurveTo(-42, 0, -32, -34, -8, -28);
  context.bezierCurveTo(0, -26, 6, -18, 8, -18);
  context.bezierCurveTo(14, -32, 50, -28, 40, 6);
  context.bezierCurveTo(35, 24, 16, 38, 0, 52);
  context.bezierCurveTo(-12, 40, -26, 32, 0, 25);
  context.stroke();
  context.restore();
}

function drawSelection(context, object) {
  const frame = getSelectionFrame(context, object);
  context.save();
  context.translate(object.x, object.y);
  context.rotate(degreesToRadians(object.rotation));
  context.strokeStyle = "#0f766e";
  context.lineWidth = 2;
  context.setLineDash([8, 6]);
  context.strokeRect(frame.left, frame.top, frame.width, frame.height);
  context.setLineDash([]);

  context.beginPath();
  context.moveTo(0, frame.top);
  context.lineTo(frame.rotateHandle.x, frame.rotateHandle.y + ROTATE_HANDLE_RADIUS);
  context.stroke();

  context.fillStyle = "#ffffff";
  context.strokeStyle = "#0f766e";
  [
    [frame.left, frame.top],
    [frame.left + frame.width, frame.top],
    [frame.left + frame.width, frame.top + frame.height],
    [frame.left, frame.top + frame.height],
  ].forEach(([x, y]) => {
    context.beginPath();
    context.arc(x, y, 6, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  });

  context.beginPath();
  context.arc(frame.rotateHandle.x, frame.rotateHandle.y, ROTATE_HANDLE_RADIUS, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.beginPath();
  context.arc(frame.rotateHandle.x, frame.rotateHandle.y, 3, 0, Math.PI * 2);
  context.fillStyle = "#0f766e";
  context.fill();
  context.restore();
}

function getObjectBounds(context, object) {
  if (object.type === "text") {
    return measureTextObject(context, object);
  }
  return { width: object.width, height: object.height };
}

function getSelectionFrame(context, object) {
  const bounds = getObjectBounds(context, object);
  const width = bounds.width + SELECTION_PADDING * 2;
  const height = bounds.height + SELECTION_PADDING * 2;
  return {
    width,
    height,
    left: -width / 2,
    top: -height / 2,
    rotateHandle: {
      x: 0,
      y: -height / 2 - ROTATE_HANDLE_OFFSET,
    },
  };
}

function pointToLocal(point, object) {
  const angle = -degreesToRadians(object.rotation);
  const dx = point.x - object.x;
  const dy = point.y - object.y;
  return {
    x: dx * Math.cos(angle) - dy * Math.sin(angle),
    y: dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

function objectContainsPoint(object, point) {
  const bounds = getObjectBounds(ctx, object);
  const local = pointToLocal(point, object);
  const pad = object.type === "text" ? 16 : 10;
  return (
    local.x >= -bounds.width / 2 - pad &&
    local.x <= bounds.width / 2 + pad &&
    local.y >= -bounds.height / 2 - pad &&
    local.y <= bounds.height / 2 + pad
  );
}

function rotationHandleContainsPoint(object, point) {
  const frame = getSelectionFrame(ctx, object);
  const local = pointToLocal(point, object);
  const dx = local.x - frame.rotateHandle.x;
  const dy = local.y - frame.rotateHandle.y;
  return Math.hypot(dx, dy) <= ROTATE_HANDLE_RADIUS + 8;
}

function findObjectAt(point) {
  for (let index = state.objects.length - 1; index >= 0; index -= 1) {
    if (objectContainsPoint(state.objects[index], point)) {
      return state.objects[index];
    }
  }
  return null;
}

function createTextObject(overrides = {}) {
  return {
    id: createId("text"),
    type: "text",
    text: "在右侧修改文字",
    x: state.width / 2,
    y: state.height * 0.25,
    rotation: 0,
    fontSize: Math.round(Math.max(42, state.width * 0.07)),
    fontFamily: fonts[2].value,
    fontWeight: fonts[2].weight,
    color: "#ffffff",
    strokeColor: "#4b3b32",
    strokeWidth: 3,
    shadowBlur: 8,
    shadowColor: "rgba(0,0,0,0.28)",
    opacity: 1,
    lineHeight: 1.14,
    align: "center",
    ...overrides,
  };
}

function createStickerObject(kind, overrides = {}) {
  const baseSize = Math.round(Math.min(state.width, state.height) * 0.22);
  return {
    id: createId("sticker"),
    type: "sticker",
    kind,
    x: state.width / 2,
    y: state.height / 2,
    width: baseSize,
    height: kind === "wave" || kind === "straight-arrow" ? Math.round(baseSize * 0.45) : baseSize,
    rotation: kind === "curve-arrow" ? 16 : 0,
    color: "#ffffff",
    strokeWidth: Math.max(6, Math.round(baseSize * 0.045)),
    opacity: 1,
    ...overrides,
  };
}

function addObject(object) {
  state.objects.push(object);
  state.selectedId = object.id;
  commitHistory();
  syncControls();
  render();
}

function addText(overrides) {
  addObject(createTextObject(overrides));
}

function addSticker(kind, overrides) {
  addObject(createStickerObject(kind, overrides));
}

function addHandCallout() {
  const text = createTextObject({
    text: "mic mini\n¥152",
    x: state.width * 0.68,
    y: state.height * 0.36,
    rotation: -7,
    fontSize: Math.round(Math.max(34, state.width * 0.055)),
    fontFamily: fonts[3].value,
    fontWeight: fonts[3].weight,
    strokeColor: "rgba(88, 69, 56, 0.55)",
    strokeWidth: 2,
  });
  const arrow = createStickerObject("curve-arrow", {
    x: state.width * 0.58,
    y: state.height * 0.28,
    width: state.width * 0.26,
    height: state.height * 0.14,
    rotation: 28,
    strokeWidth: Math.max(5, state.width * 0.006),
  });
  state.objects.push(arrow, text);
  state.selectedId = text.id;
  commitHistory();
  syncControls();
  render();
}

function addTemplate(template) {
  if (template === "hand-white") {
    addText({
      text: "VibeCoding\n日常小工具!",
      x: state.width * 0.42,
      y: state.height * 0.18,
      rotation: -11,
      fontSize: Math.round(state.width * 0.065),
      fontFamily: fonts[3].value,
      fontWeight: fonts[3].weight,
      strokeColor: "rgba(78, 63, 52, 0.62)",
      strokeWidth: 3,
      shadowBlur: 6,
    });
    return;
  }

  if (template === "center-title") {
    const title = createTextObject({
      text: "米米大房间\n装修日记",
      x: state.width / 2,
      y: state.height * 0.19,
      fontSize: Math.round(state.width * 0.08),
      fontFamily: fonts[1].value,
      fontWeight: fonts[1].weight,
      strokeWidth: 0,
      shadowBlur: 4,
    });
    const sub = createTextObject({
      text: "Room deco diary EP01\nbuilding my content studio",
      x: state.width / 2,
      y: state.height * 0.31,
      fontSize: Math.round(state.width * 0.025),
      fontFamily: fonts[0].value,
      fontWeight: 700,
      strokeWidth: 0,
      shadowBlur: 3,
      lineHeight: 1.35,
    });
    state.objects.push(title, sub);
    state.selectedId = title.id;
    commitHistory();
    syncControls();
    render();
    return;
  }

  if (template === "price-tag") {
    addText({
      text: "翻页器\n¥89",
      x: state.width * 0.46,
      y: state.height * 0.78,
      rotation: -12,
      fontSize: Math.round(state.width * 0.048),
      fontFamily: fonts[4].value,
      fontWeight: fonts[4].weight,
      strokeColor: "rgba(77, 60, 48, 0.64)",
      strokeWidth: 2,
    });
    return;
  }

  if (template === "serif-diary") {
    addText({
      text: "episode 01\n装修日记",
      y: state.height * 0.2,
      fontSize: Math.round(state.width * 0.078),
      fontFamily: fonts[1].value,
      fontWeight: fonts[1].weight,
      strokeWidth: 0,
      shadowBlur: 4,
      lineHeight: 1.08,
    });
  }
}

async function handleUpload(file) {
  if (!file) {
    return;
  }
  try {
    const dataUrl = await readFileAsDataURL(file);
    const image = await loadImage(dataUrl);
    state.image = image;
    state.imageSrc = dataUrl;
    const size = getPresetSize(dom.ratioSelect.value, image);
    state.width = size.width;
    state.height = size.height;
    state.selectedId = null;
    resizeCanvas();
    commitHistory();
    syncControls();
    render();
    showToast("图片已载入");
  } catch (error) {
    showToast(error.message);
  }
}

function updateCanvasRatio() {
  const size = getPresetSize(dom.ratioSelect.value, state.image);
  state.width = size.width;
  state.height = size.height;
  state.objects.forEach((object) => {
    object.x = clamp(object.x, 0, state.width);
    object.y = clamp(object.y, 0, state.height);
  });
  resizeCanvas();
  commitHistory();
  render();
}

function updateTextFromInspector() {
  const object = getSelectedObject();
  if (!object || object.type !== "text") {
    return;
  }

  const font = fonts[Number(dom.fontFamilySelect.value)] || fonts[0];
  object.text = dom.textContentInput.value;
  object.fontFamily = font.value;
  object.fontWeight = font.weight;
  object.fontSize = Number(dom.fontSizeInput.value);
  object.rotation = normalizeRotation(Number(dom.textRotationInput.value));
  object.color = dom.textColorInput.value;
  object.strokeColor = dom.strokeColorInput.value;
  object.strokeWidth = Number(dom.strokeWidthInput.value);
  object.shadowBlur = Number(dom.shadowInput.value);
  object.opacity = Number(dom.textOpacityInput.value);
  render();
}

function updateStickerFromInspector() {
  const object = getSelectedObject();
  if (!object || object.type !== "sticker") {
    return;
  }

  const size = Number(dom.stickerSizeInput.value);
  const ratio = object.height / object.width;
  object.color = dom.stickerColorInput.value;
  object.rotation = normalizeRotation(Number(dom.stickerRotationInput.value));
  object.width = size;
  object.height = object.kind === "straight-arrow" || object.kind === "wave" ? size * 0.45 : size * ratio;
  object.strokeWidth = Number(dom.stickerStrokeInput.value);
  object.opacity = Number(dom.stickerOpacityInput.value);
  render();
}

function commitInspectorChange() {
  commitHistory();
  syncControls();
}

function findFontIndex(value) {
  return Math.max(0, fonts.findIndex((font) => font.value === value));
}

function syncControls() {
  dom.bgColorInput.value = state.backgroundColor;
  dom.fitSelect.value = state.imageFit;
  dom.emptyInspector.hidden = Boolean(getSelectedObject());
  dom.textInspector.hidden = true;
  dom.stickerInspector.hidden = true;

  const selected = getSelectedObject();
  const hasSelection = Boolean(selected);
  dom.duplicateButton.disabled = !hasSelection;
  dom.deleteButton.disabled = !hasSelection;
  dom.bringForwardButton.disabled = !hasSelection;
  dom.sendBackwardButton.disabled = !hasSelection;
  dom.resetSelectionButton.disabled = !hasSelection;

  if (!selected) {
    return;
  }

  if (selected.type === "text") {
    dom.textInspector.hidden = false;
    dom.textContentInput.value = selected.text;
    dom.fontFamilySelect.value = String(findFontIndex(selected.fontFamily));
    dom.fontSizeInput.value = String(selected.fontSize);
    dom.textRotationInput.value = String(selected.rotation);
    dom.textColorInput.value = selected.color;
    dom.strokeColorInput.value = selected.strokeColor;
    dom.strokeWidthInput.value = String(selected.strokeWidth);
    dom.shadowInput.value = String(selected.shadowBlur);
    dom.textOpacityInput.value = String(selected.opacity);
    document.querySelectorAll("[data-align]").forEach((button) => {
      button.classList.toggle("active", button.dataset.align === selected.align);
    });
  } else {
    dom.stickerInspector.hidden = false;
    dom.stickerColorInput.value = selected.color;
    dom.stickerRotationInput.value = String(selected.rotation);
    dom.stickerSizeInput.value = String(Math.round(selected.width));
    dom.stickerStrokeInput.value = String(selected.strokeWidth);
    dom.stickerOpacityInput.value = String(selected.opacity);
  }
}

function selectObject(id) {
  state.selectedId = id;
  syncControls();
  render();
}

function deleteSelected() {
  if (!state.selectedId) {
    return;
  }
  state.objects = state.objects.filter((object) => object.id !== state.selectedId);
  state.selectedId = null;
  commitHistory();
  syncControls();
  render();
}

function duplicateSelected() {
  const object = getSelectedObject();
  if (!object) {
    return;
  }
  const copy = JSON.parse(JSON.stringify(object));
  copy.id = createId(object.type);
  copy.x += 32;
  copy.y += 32;
  state.objects.push(copy);
  state.selectedId = copy.id;
  commitHistory();
  syncControls();
  render();
}

function moveLayer(direction) {
  const index = state.objects.findIndex((object) => object.id === state.selectedId);
  if (index < 0) {
    return;
  }
  const target = direction === "up" ? index + 1 : index - 1;
  if (target < 0 || target >= state.objects.length) {
    return;
  }
  const [object] = state.objects.splice(index, 1);
  state.objects.splice(target, 0, object);
  commitHistory();
  render();
}

function centerSelection() {
  const object = getSelectedObject();
  if (!object) {
    return;
  }
  object.x = state.width / 2;
  object.y = state.height / 2;
  commitHistory();
  syncControls();
  render();
}

function getRotationAngle(point, object) {
  return radiansToDegrees(Math.atan2(point.y - object.y, point.x - object.x));
}

function syncRotationControl(object) {
  if (object.type === "text") {
    dom.textRotationInput.value = String(object.rotation);
  } else {
    dom.stickerRotationInput.value = String(object.rotation);
  }
}

function updateCanvasCursor(point) {
  const selected = getSelectedObject();
  if (selected && rotationHandleContainsPoint(selected, point)) {
    dom.canvas.style.cursor = "grab";
    return;
  }

  dom.canvas.style.cursor = findObjectAt(point) ? "move" : "default";
}

function handlePointerDown(event) {
  const point = getPointerPosition(event);
  const selected = getSelectedObject();
  if (selected && rotationHandleContainsPoint(selected, point)) {
    event.preventDefault();
    dom.canvas.setPointerCapture(event.pointerId);
    dom.canvas.style.cursor = "grabbing";
    state.drag = {
      mode: "rotate",
      id: selected.id,
      startAngle: getRotationAngle(point, selected),
      startRotation: selected.rotation,
      moved: false,
    };
    return;
  }

  const object = findObjectAt(point);
  if (!object) {
    state.selectedId = null;
    state.drag = null;
    dom.canvas.style.cursor = "default";
    syncControls();
    render();
    return;
  }

  event.preventDefault();
  dom.canvas.setPointerCapture(event.pointerId);
  state.selectedId = object.id;
  state.drag = {
    mode: "move",
    id: object.id,
    startX: point.x,
    startY: point.y,
    objectX: object.x,
    objectY: object.y,
    moved: false,
  };
  syncControls();
  render();
}

function handlePointerMove(event) {
  if (!state.drag) {
    updateCanvasCursor(getPointerPosition(event));
    return;
  }
  const object = state.objects.find((item) => item.id === state.drag.id);
  if (!object) {
    return;
  }
  const point = getPointerPosition(event);

  if (state.drag.mode === "rotate") {
    let rotation = state.drag.startRotation + getRotationAngle(point, object) - state.drag.startAngle;
    if (event.shiftKey) {
      rotation = Math.round(rotation / ROTATION_SNAP_DEGREES) * ROTATION_SNAP_DEGREES;
    }
    object.rotation = normalizeRotation(rotation);
    state.drag.moved = Math.abs(object.rotation - state.drag.startRotation) > 0.1;
    syncRotationControl(object);
    render();
    return;
  }

  const dx = point.x - state.drag.startX;
  const dy = point.y - state.drag.startY;
  object.x = state.drag.objectX + dx;
  object.y = state.drag.objectY + dy;
  state.drag.moved = Math.abs(dx) + Math.abs(dy) > 1;
  render();
}

function handlePointerUp(event) {
  if (!state.drag) {
    return;
  }
  if (state.drag.moved) {
    commitHistory();
  }
  try {
    dom.canvas.releasePointerCapture(event.pointerId);
  } catch {
    // Ignore browsers that release pointer capture automatically.
  }
  state.drag = null;
  updateCanvasCursor(getPointerPosition(event));
}

function handleKeyboard(event) {
  const active = document.activeElement;
  const isEditing =
    active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName);
  if (isEditing) {
    return;
  }

  const object = getSelectedObject();
  if (!object) {
    return;
  }

  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    deleteSelected();
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
    event.preventDefault();
    duplicateSelected();
    return;
  }

  const step = event.shiftKey ? 10 : 2;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
    if (event.key === "ArrowUp") object.y -= step;
    if (event.key === "ArrowDown") object.y += step;
    if (event.key === "ArrowLeft") object.x -= step;
    if (event.key === "ArrowRight") object.x += step;
    commitHistory();
    render();
  }
}

async function exportImage() {
  const scale = Number(dom.scaleSelect.value);
  const format = dom.formatSelect.value;
  const exportCanvas = document.createElement("canvas");
  const exportContext = exportCanvas.getContext("2d");
  exportCanvas.width = state.width * scale;
  exportCanvas.height = state.height * scale;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  exportContext.setTransform(scale, 0, 0, scale, 0, 0);
  exportContext.clearRect(0, 0, state.width, state.height);
  exportContext.fillStyle = state.backgroundColor;
  exportContext.fillRect(0, 0, state.width, state.height);
  const imageRect = getImageDrawRect();
  if (imageRect) {
    exportContext.drawImage(state.image, imageRect.x, imageRect.y, imageRect.width, imageRect.height);
  }
  state.objects.forEach((object) => {
    if (object.type === "text") {
      drawTextObject(exportContext, object);
    } else {
      drawStickerObject(exportContext, object);
    }
  });

  exportCanvas.toBlob(
    (blob) => {
      if (!blob) {
        showToast("导出失败");
        return;
      }
      const extension = format === "image/jpeg" ? "jpg" : "png";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `vibe-caption-${state.width}x${state.height}@${scale}x.${extension}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("已导出图片");
    },
    format,
    0.92,
  );
}

function setupFontOptions() {
  fonts.forEach((font, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = font.label;
    dom.fontFamilySelect.appendChild(option);
  });
}

function bindEvents() {
  dom.uploadButton.addEventListener("click", () => dom.uploadInput.click());
  dom.uploadInput.addEventListener("change", (event) => handleUpload(event.target.files[0]));
  dom.addTextButton.addEventListener("click", () => addText());
  dom.addCalloutButton.addEventListener("click", addHandCallout);
  dom.exportButton.addEventListener("click", exportImage);
  dom.undoButton.addEventListener("click", undo);
  dom.redoButton.addEventListener("click", redo);
  dom.duplicateButton.addEventListener("click", duplicateSelected);
  dom.deleteButton.addEventListener("click", deleteSelected);
  dom.ratioSelect.addEventListener("change", updateCanvasRatio);
  dom.fitSelect.addEventListener("change", () => {
    state.imageFit = dom.fitSelect.value;
    commitHistory();
    render();
  });
  dom.bgColorInput.addEventListener("input", () => {
    state.backgroundColor = dom.bgColorInput.value;
    render();
  });
  dom.bgColorInput.addEventListener("change", commitHistory);

  document.querySelectorAll("[data-template]").forEach((button) => {
    button.addEventListener("click", () => addTemplate(button.dataset.template));
  });
  document.querySelectorAll("[data-sticker]").forEach((button) => {
    button.addEventListener("click", () => addSticker(button.dataset.sticker));
  });
  document.querySelectorAll("[data-align]").forEach((button) => {
    button.addEventListener("click", () => {
      const object = getSelectedObject();
      if (object && object.type === "text") {
        object.align = button.dataset.align;
        commitHistory();
        syncControls();
        render();
      }
    });
  });

  [
    dom.textContentInput,
    dom.fontFamilySelect,
    dom.fontSizeInput,
    dom.textRotationInput,
    dom.textColorInput,
    dom.strokeColorInput,
    dom.strokeWidthInput,
    dom.shadowInput,
    dom.textOpacityInput,
  ].forEach((input) => {
    input.addEventListener("input", updateTextFromInspector);
    input.addEventListener("change", commitInspectorChange);
  });

  [
    dom.stickerColorInput,
    dom.stickerRotationInput,
    dom.stickerSizeInput,
    dom.stickerStrokeInput,
    dom.stickerOpacityInput,
  ].forEach((input) => {
    input.addEventListener("input", updateStickerFromInspector);
    input.addEventListener("change", commitInspectorChange);
  });

  dom.bringForwardButton.addEventListener("click", () => moveLayer("up"));
  dom.sendBackwardButton.addEventListener("click", () => moveLayer("down"));
  dom.resetSelectionButton.addEventListener("click", centerSelection);

  dom.canvas.addEventListener("pointerdown", handlePointerDown);
  dom.canvas.addEventListener("pointermove", handlePointerMove);
  dom.canvas.addEventListener("pointerup", handlePointerUp);
  dom.canvas.addEventListener("pointercancel", handlePointerUp);
  dom.viewport.addEventListener("dragover", (event) => {
    event.preventDefault();
    dom.viewport.classList.add("is-dragging");
  });
  dom.viewport.addEventListener("dragleave", () => {
    dom.viewport.classList.remove("is-dragging");
  });
  dom.viewport.addEventListener("drop", (event) => {
    event.preventDefault();
    dom.viewport.classList.remove("is-dragging");
    const file = [...event.dataTransfer.files].find((item) => item.type.startsWith("image/"));
    if (file) {
      handleUpload(file);
    }
  });
  window.addEventListener("paste", (event) => {
    const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/"));
    if (file) {
      handleUpload(file);
    }
  });
  window.addEventListener("keydown", handleKeyboard);
  window.addEventListener("resize", fitCanvasToViewport);
}

function init() {
  setupFontOptions();
  resizeCanvas();
  bindEvents();
  state.selectedId = null;
  commitHistory();
  syncControls();
  render();
}

init();
