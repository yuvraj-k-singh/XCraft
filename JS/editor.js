const $ = (selector) => document.querySelector(selector);
const canvas = $("#editorCanvas");
const ctx = canvas.getContext("2d");
const uploadInput = $("#uploadImage");
const dropZone = $("#dropZone");
const emptyState = $("#emptyState");

let originalImage = new Image();
let imageLoaded = false;
let state = defaultState();
let history = [];
let historyIndex = -1;
let compareMode = false;

function defaultState() {
  return {
    crop: null,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    blur: 0,
    hue: 0,
    temperature: 0,
    filter: "normal",
    rotation: 0,
    flipH: 1,
    flipV: 1,
    textItems: [],
    stickers: [],
    frame: "none",
    watermark: null
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function snapshot() {
  if (!imageLoaded) return;
  const copy = clone(state);
  if (historyIndex < history.length - 1) {
    history = history.slice(0, historyIndex + 1);
  }
  history.push(copy);
  if (history.length > 40) {
    history.shift();
  }
  historyIndex = history.length - 1;
  updateHistoryButtons();
}

function updateHistoryButtons() {
  $("#undoBtn").disabled = historyIndex <= 0;
  $("#redoBtn").disabled = historyIndex >= history.length - 1;
}

function undo() {
  if (historyIndex <= 0) return;
  historyIndex--;
  state = clone(history[historyIndex]);
  syncControls();
  render();
  updateHistoryButtons();
}

function redo() {
  if (historyIndex >= history.length - 1) return;
  historyIndex++;
  state = clone(history[historyIndex]);
  syncControls();
  render();
  updateHistoryButtons();
}

$("#undoBtn").addEventListener("click", undo);
$("#redoBtn").addEventListener("click", redo);

function loadFile(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    alert("Please choose a JPG, PNG or WebP image.");
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    alert("Please choose an image smaller than 25 MB.");
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => alert("Could not read this image.");
  reader.onload = () => {
    const nextImage = new Image();
    nextImage.onload = () => {
      originalImage = nextImage;
      imageLoaded = true;
      state = defaultState();
      emptyState.hidden = true;
      canvas.hidden = false;
      $("#imageInfo").textContent = file.name;
      $("#canvasDimensions").textContent = `${nextImage.naturalWidth} × ${nextImage.naturalHeight}px`;
      $("#cropW").value = nextImage.naturalWidth;
      $("#cropH").value = nextImage.naturalHeight;
      $("#resizeW").value = nextImage.naturalWidth;
      $("#resizeH").value = nextImage.naturalHeight;
      history = [];
      historyIndex = -1;
      snapshot();
      syncControls();
      render();
    };
    nextImage.onerror = () => alert("This image could not be decoded.");
    nextImage.src = reader.result;
  };
  reader.readAsDataURL(file);
}

uploadInput.addEventListener("change", (e) => loadFile(e.target.files[0]));

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragging");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("dragging");
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragging");
  loadFile(e.dataTransfer.files[0]);
});

function cropRect() {
  const w = originalImage.naturalWidth;
  const h = originalImage.naturalHeight;
  return state.crop || { x: 0, y: 0, w, h };
}

function filterString() {
  let extra = "";
  if (state.filter === "grayscale") extra = " grayscale(100%)";
  if (state.filter === "sepia") extra = " sepia(100%)";
  if (state.filter === "vintage") extra = " sepia(45%) contrast(110%) saturate(80%)";
  if (state.filter === "warm") extra = " sepia(22%) saturate(115%)";
  if (state.filter === "cool") extra = " hue-rotate(12deg) saturate(90%)";
  if (state.filter === "cinematic") extra = " contrast(120%) saturate(85%)";
  if (state.filter === "fade") extra = " contrast(85%) saturate(75%)";

  return `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturation}%) blur(${state.blur}px) hue-rotate(${state.hue}deg)${extra}`;
}

function render(showOriginal = false) {
  if (!imageLoaded) return;

  const c = cropRect();
  const rot = ((state.rotation % 360) + 360) % 360;
  const side = rot === 90 || rot === 270;
  canvas.width = side ? c.h : c.w;
  canvas.height = side ? c.w : c.h;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(state.flipH, state.flipV);
  ctx.filter = showOriginal ? "none" : filterString();
  ctx.drawImage(originalImage, c.x, c.y, c.w, c.h, -c.w / 2, -c.h / 2, c.w, c.h);
  ctx.restore();

  if (showOriginal) return;

  if (state.temperature !== 0) {
    ctx.save();
    ctx.globalAlpha = Math.abs(state.temperature) / 500;
    ctx.fillStyle = state.temperature > 0 ? "#ff8a32" : "#438dff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  drawFrame();
  drawStickers();
  drawText();
  drawWatermark();
}

function drawFrame() {
  if (state.frame === "none") return;

  const thickness = Math.max(8, Math.round(Math.min(canvas.width, canvas.height) * 0.035));
  const colors = {
    white: "#ffffff",
    black: "#111111",
    pink: "#ed35e8"
  };

  ctx.save();
  ctx.fillStyle = colors[state.frame] || "#ffffff";
  ctx.fillRect(0, 0, canvas.width, thickness);
  ctx.fillRect(0, canvas.height - thickness, canvas.width, thickness);
  ctx.fillRect(0, 0, thickness, canvas.height);
  ctx.fillRect(canvas.width - thickness, 0, thickness, canvas.height);
  ctx.restore();
}

function drawStickers() {
  ctx.save();
  state.stickers.forEach((item) => {
    ctx.font = `${item.size}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.value, item.x * canvas.width, item.y * canvas.height);
  });
  ctx.restore();
}

function drawText() {
  ctx.save();
  state.textItems.forEach((item) => {
    const size = Math.max(8, item.size * (canvas.width / Math.max(1, cropRect().w)));
    ctx.font = `700 ${size}px ${item.font}`;
    ctx.fillStyle = item.color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = Math.max(1, size * 0.08);
    ctx.fillText(item.text, item.x * canvas.width, item.y * canvas.height);
  });
  ctx.restore();
}

function drawWatermark() {
  if (!state.watermark) return;

  ctx.save();
  const wm = state.watermark;
  const size = Math.max(14, canvas.width * 0.025);
  ctx.globalAlpha = wm.opacity;
  ctx.font = `600 ${size}px Arial`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.shadowColor = "#000000";
  ctx.shadowBlur = 4;
  ctx.fillText(wm.text, canvas.width - size, canvas.height - size);
  ctx.restore();
}

const sliderNames = ["brightness", "contrast", "saturation", "blur", "hue", "temperature"];
const units = {
  brightness: "%",
  contrast: "%",
  saturation: "%",
  blur: "px",
  hue: "°",
  temperature: ""
};

sliderNames.forEach((name) => {
  $(`#${name}`).addEventListener("input", (e) => {
    state[name] = Number(e.target.value);
    $(`#${name}Value`).textContent = e.target.value + units[name];
    render();
  });

  $(`#${name}`).addEventListener("change", () => snapshot());
});

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!imageLoaded) return;
    state.filter = btn.dataset.filter;
    document.querySelectorAll(".filter-btn").forEach((b) => {
      b.classList.toggle("active", b === btn);
    });
    render();
    snapshot();
  });
});

function transform(action) {
  if (!imageLoaded) return;
  action();
  render();
  snapshot();
}

$("#rotateLeft").addEventListener("click", () => transform(() => (state.rotation -= 90)));
$("#rotateRight").addEventListener("click", () => transform(() => (state.rotation += 90)));
$("#flipH").addEventListener("click", () => transform(() => (state.flipH *= -1)));
$("#flipV").addEventListener("click", () => transform(() => (state.flipV *= -1)));

$("#applyCrop").addEventListener("click", () => {
  if (!imageLoaded) return;
  const w = originalImage.naturalWidth;
  const h = originalImage.naturalHeight;
  const x = Math.max(0, Math.floor(Number($("#cropX").value) || 0));
  const y = Math.max(0, Math.floor(Number($("#cropY").value) || 0));
  const cw = Math.floor(Number($("#cropW").value));
  const ch = Math.floor(Number($("#cropH").value));

  if (!Number.isFinite(cw) || !Number.isFinite(ch) || cw < 1 || ch < 1 || x + cw > w || y + ch > h) {
    alert(`Crop must fit inside the original image (${w} × ${h}).`);
    return;
  }

  state.crop = { x, y, w: cw, h: ch };
  render();
  snapshot();
});

$("#applyResize").addEventListener("click", () => {
  if (!imageLoaded) return;
  const old = cropRect();
  let w = Math.floor(Number($("#resizeW").value));
  let h = Math.floor(Number($("#resizeH").value));

  if ($("#keepRatio").checked) {
    if ($("#resizeW").value && !$("#resizeH").value) {
      h = Math.round((w * old.h) / old.w);
    } else if ($("#resizeH").value && !$("#resizeW").value) {
      w = Math.round((h * old.w) / old.h);
    } else if ($("#resizeW").value) {
      h = Math.round((w * old.h) / old.w);
    }
  }

  if (!w || !h || w < 1 || h < 1 || w > 10000 || h > 10000) {
    alert("Enter valid dimensions between 1 and 10,000 pixels.");
    return;
  }

  state.outputSize = { w, h };
  render();
  snapshot();
  $("#canvasDimensions").textContent = `${w} × ${h}px output`;
});

$("#keepRatio").addEventListener("change", () => {
  if (!imageLoaded || !$("#keepRatio").checked) return;
  const base = cropRect();
  if ($("#resizeW").value) {
    $("#resizeH").value = Math.round((Number($("#resizeW").value) * base.h) / base.w);
  }
});

$("#addText").addEventListener("click", () => {
  if (!imageLoaded) return;
  const text = $("#overlayText").value.trim();
  if (!text) {
    alert("Enter some text first.");
    return;
  }

  state.textItems.push({
    text,
    size: Math.max(8, Math.min(300, Number($("#textSize").value) || 48)),
    color: $("#textColor").value,
    font: $("#textFont").value,
    x: Math.max(0, Math.min(100, Number($("#textX").value) || 50)) / 100,
    y: Math.max(0, Math.min(100, Number($("#textY").value) || 85)) / 100
  });

  render();
  snapshot();
});

document.querySelectorAll("[data-sticker]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!imageLoaded) return;
    state.stickers.push({
      value: btn.dataset.sticker,
      size: Number($("#stickerSize").value),
      x: 0.5,
      y: 0.5
    });
    render();
    snapshot();
  });
});

$("#stickerSize").addEventListener("input", (e) => {
  $("#stickerSizeValue").textContent = `${e.target.value}px`;
});

function setFrame(frame, buttonId) {
  if (!imageLoaded) return;
  state.frame = frame;
  document.querySelectorAll("#frameNone, #frameWhite, #frameBlack, #framePink").forEach((b) => {
    b.classList.remove("selected");
  });
  $(buttonId).classList.add("selected");
  render();
  snapshot();
}

$("#frameNone").addEventListener("click", () => setFrame("none", "#frameNone"));
$("#frameWhite").addEventListener("click", () => setFrame("white", "#frameWhite"));
$("#frameBlack").addEventListener("click", () => setFrame("black", "#frameBlack"));
$("#framePink").addEventListener("click", () => setFrame("pink", "#framePink"));

$("#watermarkOpacity").addEventListener("input", (e) => {
  $("#watermarkOpacityValue").textContent = `${e.target.value}%`;
});

$("#applyWatermark").addEventListener("click", () => {
  if (!imageLoaded) return;
  const text = $("#watermarkText").value.trim();
  if (!text) {
    alert("Enter watermark text first.");
    return;
  }
  state.watermark = {
    text,
    opacity: Number($("#watermarkOpacity").value) / 100
  };
  render();
  snapshot();
});

const compareBtn = $("#compareBtn");

function startCompare(e) {
  if (!imageLoaded) return;
  e.preventDefault();
  compareMode = true;
  render(true);
}

function endCompare() {
  if (!compareMode) return;
  compareMode = false;
  render();
}

compareBtn.addEventListener("pointerdown", startCompare);
compareBtn.addEventListener("pointerup", endCompare);
compareBtn.addEventListener("pointerleave", endCompare);
compareBtn.addEventListener("pointercancel", endCompare);
window.addEventListener("pointerup", endCompare);

function syncControls() {
  sliderNames.forEach((name) => {
    $(`#${name}`).value = state[name];
    $(`#${name}Value`).textContent = state[name] + units[name];
  });

  document.querySelectorAll(".filter-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.filter === state.filter);
  });

  $("#stickerSizeValue").textContent = `${$("#stickerSize").value}px`;

  ["none", "white", "black", "pink"].forEach((f) => {
    const id = `#frame${f[0].toUpperCase() + f.slice(1)}`;
    $(id).classList.toggle("selected", state.frame === f);
  });
}

$("#resetBtn").addEventListener("click", () => {
  if (!imageLoaded) return;
  state = defaultState();
  $("#cropX").value = 0;
  $("#cropY").value = 0;
  $("#cropW").value = originalImage.naturalWidth;
  $("#cropH").value = originalImage.naturalHeight;
  $("#resizeW").value = originalImage.naturalWidth;
  $("#resizeH").value = originalImage.naturalHeight;
  syncControls();
  render();
  snapshot();
  $("#canvasDimensions").textContent = `${canvas.width} × ${canvas.height}px`;
});

const exportDialog = $("#exportDialog");

$("#downloadBtn").addEventListener("click", () => {
  if (!imageLoaded) {
    alert("Upload an image before exporting.");
    return;
  }
  if (typeof exportDialog.showModal === "function") {
    exportDialog.showModal();
  } else {
    exportImage();
  }
});

$("#exportQuality").addEventListener("input", (e) => {
  $("#qualityValue").textContent = `${e.target.value}%`;
});

$("#confirmExport").addEventListener("click", (e) => {
  e.preventDefault();
  exportImage();
  exportDialog.close();
});

function exportImage() {
  if (!imageLoaded) return;

  const format = $("#exportFormat").value;
  const quality = Number($("#exportQuality").value) / 100;
  const requested = state.outputSize || { w: canvas.width, h: canvas.height };

  const output = document.createElement("canvas");
  output.width = requested.w;
  output.height = requested.h;
  const outCtx = output.getContext("2d");

  if (format === "image/jpeg") {
    outCtx.fillStyle = "#ffffff";
    outCtx.fillRect(0, 0, output.width, output.height);
  }

  outCtx.drawImage(canvas, 0, 0, output.width, output.height);

  const ext = format === "image/jpeg" ? "jpg" : format === "image/webp" ? "webp" : "png";

  output.toBlob((blob) => {
    if (!blob) {
      alert("Export failed. Try another format.");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `XCraft-Edited-Image.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, format, quality);
}