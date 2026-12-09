(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const canvas = $("#editorCanvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const uploadInput = $("#uploadImage");
  const dropZone = $("#dropZone");
  const emptyState = $("#emptyState");
  const exportDialog = $("#exportDialog");

  let originalImage = null;
  let imageLoaded = false;
  let state = defaultState();
  let history = [];
  let historyIndex = -1;
  let compareMode = false;

  function defaultState() {
    return {
      crop: null, brightness: 100, contrast: 100, saturation: 100,
      blur: 0, hue: 0, temperature: 0, filter: "normal",
      rotation: 0, flipH: 1, flipV: 1, outputSize: null,
      textItems: [], stickers: [], frame: "none", watermark: null
    };
  }

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function announce(message) {
    const info = $("#imageInfo");
    if (info) info.textContent = message;
  }

  function updateHistoryButtons() {
    $("#undoBtn").disabled = historyIndex <= 0;
    $("#redoBtn").disabled = historyIndex < 0 || historyIndex >= history.length - 1;
  }

  function snapshot() {
    if (!imageLoaded) return;
    if (historyIndex < history.length - 1) history = history.slice(0, historyIndex + 1);
    history.push(clone(state));
    if (history.length > 40) history.shift();
    historyIndex = history.length - 1;
    updateHistoryButtons();
  }

  function undo() {
    if (historyIndex <= 0) return;
    state = clone(history[--historyIndex]);
    syncControls();
    render();
    updateHistoryButtons();
  }

  function redo() {
    if (historyIndex >= history.length - 1) return;
    state = clone(history[++historyIndex]);
    syncControls();
    render();
    updateHistoryButtons();
  }

  $("#undoBtn").addEventListener("click", undo);
  $("#redoBtn").addEventListener("click", redo);

  function loadFile(file) {
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      announce("Unsupported file type. Choose JPG, PNG or WebP.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      announce("The selected image is larger than 25 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => announce("The selected file could not be read. Please try another image.");
    reader.onload = () => {
      const nextImage = new Image();
      nextImage.onload = () => {
        if (!nextImage.naturalWidth || !nextImage.naturalHeight) {
          announce("This image has invalid dimensions.");
          return;
        }
        originalImage = nextImage;
        imageLoaded = true;
        state = defaultState();
        emptyState.hidden = true;
        canvas.hidden = false;
        $("#cropX").value = 0;
        $("#cropY").value = 0;
        $("#cropW").value = nextImage.naturalWidth;
        $("#cropH").value = nextImage.naturalHeight;
        $("#resizeW").value = nextImage.naturalWidth;
        $("#resizeH").value = nextImage.naturalHeight;
        $("#canvasDimensions").textContent = `${nextImage.naturalWidth} × ${nextImage.naturalHeight}px`;
        announce(file.name);
        history = [];
        historyIndex = -1;
        syncControls();
        snapshot();
        render();
        uploadInput.value = "";
      };
      nextImage.onerror = () => announce("The image could not be decoded. Try a different file.");
      nextImage.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  uploadInput.addEventListener("change", (event) => loadFile(event.target.files[0]));

  ["dragenter", "dragover"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropZone.classList.add("dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      event.stopPropagation();
      dropZone.classList.remove("dragging");
    });
  });
  dropZone.addEventListener("drop", (event) => {
    const file = event.dataTransfer && event.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  function cropRect() {
    return state.crop || {
      x: 0, y: 0,
      w: originalImage.naturalWidth,
      h: originalImage.naturalHeight
    };
  }

  function filterString() {
    const filters = {
      normal: "",
      grayscale: " grayscale(100%)",
      sepia: " sepia(100%)",
      vintage: " sepia(45%) contrast(110%) saturate(80%)",
      warm: " sepia(22%) saturate(115%)",
      cool: " hue-rotate(12deg) saturate(90%)",
      cinematic: " contrast(120%) saturate(85%)",
      fade: " contrast(85%) saturate(75%)"
    };
    return `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturation}%) blur(${state.blur}px) hue-rotate(${state.hue}deg)${filters[state.filter] || ""}`;
  }

  function makeWorkingCanvas(showOriginal = false) {
    const crop = showOriginal
      ? { x: 0, y: 0, w: originalImage.naturalWidth, h: originalImage.naturalHeight }
      : cropRect();
    const rotation = showOriginal ? 0 : ((state.rotation % 360) + 360) % 360;
    const sideways = rotation === 90 || rotation === 270;
    const work = document.createElement("canvas");
    work.width = sideways ? crop.h : crop.w;
    work.height = sideways ? crop.w : crop.h;
    const workCtx = work.getContext("2d");
    if (!workCtx) throw new Error("Canvas is not supported by this browser.");

    workCtx.save();
    workCtx.translate(work.width / 2, work.height / 2);
    workCtx.rotate((rotation * Math.PI) / 180);
    if (!showOriginal) workCtx.scale(state.flipH, state.flipV);
    workCtx.filter = showOriginal ? "none" : filterString();
    workCtx.drawImage(
      originalImage, crop.x, crop.y, crop.w, crop.h,
      -crop.w / 2, -crop.h / 2, crop.w, crop.h
    );
    workCtx.restore();

    if (showOriginal) return work;

    if (state.temperature !== 0) {
      workCtx.save();
      workCtx.globalAlpha = Math.abs(state.temperature) / 500;
      workCtx.fillStyle = state.temperature > 0 ? "#ff8a32" : "#438dff";
      workCtx.fillRect(0, 0, work.width, work.height);
      workCtx.restore();
    }

    drawFrame(workCtx, work.width, work.height);
    drawStickers(workCtx, work.width, work.height);
    drawText(workCtx, work.width, work.height);
    drawWatermark(workCtx, work.width, work.height);
    return work;
  }

  function drawFrame(targetCtx, width, height) {
    if (state.frame === "none") return;
    const thickness = Math.max(8, Math.round(Math.min(width, height) * 0.035));
    const colors = { white: "#ffffff", black: "#111111", pink: "#ed35e8" };
    targetCtx.save();
    targetCtx.fillStyle = colors[state.frame] || "#ffffff";
    targetCtx.fillRect(0, 0, width, thickness);
    targetCtx.fillRect(0, height - thickness, width, thickness);
    targetCtx.fillRect(0, 0, thickness, height);
    targetCtx.fillRect(width - thickness, 0, thickness, height);
    targetCtx.restore();
  }

  function drawStickers(targetCtx, width, height) {
    targetCtx.save();
    state.stickers.forEach((item) => {
      const fontSize = item.size * (width / Math.max(1, cropRect().w));
      targetCtx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(item.value, item.x * width, item.y * height);
    });
    targetCtx.restore();
  }

  function drawText(targetCtx, width, height) {
    targetCtx.save();
    state.textItems.forEach((item) => {
      const size = Math.max(8, item.size * (width / Math.max(1, cropRect().w)));
      targetCtx.font = `700 ${size}px "${String(item.font).replace(/["\\]/g, "")}"`;
      targetCtx.fillStyle = item.color;
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.shadowColor = "rgba(0,0,0,.45)";
      targetCtx.shadowBlur = Math.max(1, size * 0.08);
      targetCtx.fillText(item.text, item.x * width, item.y * height, width * 0.9);
    });
    targetCtx.restore();
  }

  function drawWatermark(targetCtx, width, height) {
    if (!state.watermark) return;
    targetCtx.save();
    const size = Math.max(14, width * 0.025);
    targetCtx.globalAlpha = state.watermark.opacity;
    targetCtx.font = `600 ${size}px Arial`;
    targetCtx.fillStyle = "#ffffff";
    targetCtx.textAlign = "right";
    targetCtx.textBaseline = "bottom";
    targetCtx.shadowColor = "#000000";
    targetCtx.shadowBlur = 4;
    targetCtx.fillText(state.watermark.text, width - size, height - size, width * 0.8);
    targetCtx.restore();
  }

  function render(showOriginal = false) {
    if (!imageLoaded) return;
    try {
      const work = makeWorkingCanvas(showOriginal);
      const requested = showOriginal || !state.outputSize
        ? { w: work.width, h: work.height }
        : state.outputSize;

      // Avoid allocating an unexpectedly huge preview/export canvas.
      if (requested.w * requested.h > 100_000_000) {
        throw new Error("The requested output is too large. Use dimensions below 10,000 × 10,000 pixels.");
      }

      canvas.width = requested.w;
      canvas.height = requested.h;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(work, 0, 0, canvas.width, canvas.height);

      $("#canvasDimensions").textContent = `${canvas.width} × ${canvas.height}px`;
    } catch (error) {
      announce(error.message || "Unable to render this image.");
    }
  }

  const sliderNames = ["brightness", "contrast", "saturation", "blur", "hue", "temperature"];
  const units = { brightness: "%", contrast: "%", saturation: "%", blur: "px", hue: "°", temperature: "" };

  sliderNames.forEach((name) => {
    $(`#${name}`).addEventListener("input", (event) => {
      state[name] = Number(event.target.value);
      $(`#${name}Value`).textContent = event.target.value + units[name];
      render();
    });
    $(`#${name}`).addEventListener("change", () => snapshot());
  });

  document.querySelectorAll(".filter-btn").forEach((button) => {
    button.addEventListener("click", () => {
      if (!imageLoaded) return;
      state.filter = button.dataset.filter;
      document.querySelectorAll(".filter-btn").forEach((item) => item.classList.toggle("active", item === button));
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

  $("#rotateLeft").addEventListener("click", () => transform(() => state.rotation -= 90));
  $("#rotateRight").addEventListener("click", () => transform(() => state.rotation += 90));
  $("#flipH").addEventListener("click", () => transform(() => state.flipH *= -1));
  $("#flipV").addEventListener("click", () => transform(() => state.flipV *= -1));

  $("#applyCrop").addEventListener("click", () => {
    if (!imageLoaded) return;
    const imageW = originalImage.naturalWidth;
    const imageH = originalImage.naturalHeight;
    const x = Math.floor(Number($("#cropX").value));
    const y = Math.floor(Number($("#cropY").value));
    const w = Math.floor(Number($("#cropW").value));
    const h = Math.floor(Number($("#cropH").value));
    if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w < 1 || h < 1 || x + w > imageW || y + h > imageH) {
      alert(`Enter a valid crop area within the original image (${imageW} × ${imageH}).`);
      return;
    }
    state.crop = { x, y, w, h };
    state.outputSize = null;
    $("#resizeW").value = w;
    $("#resizeH").value = h;
    render();
    snapshot();
  });

  $("#applyResize").addEventListener("click", () => {
    if (!imageLoaded) return;
    const base = cropRect();
    let w = Number($("#resizeW").value);
    let h = Number($("#resizeH").value);
    if ($("#keepRatio").checked) {
      if (w > 0 && h > 0) h = Math.round(w * base.h / base.w);
      else if (w > 0) h = Math.round(w * base.h / base.w);
      else if (h > 0) w = Math.round(h * base.w / base.h);
    }
    w = Math.floor(w);
    h = Math.floor(h);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1 || w > 10000 || h > 10000 || w * h > 100_000_000) {
      alert("Enter valid dimensions. Each side must be between 1 and 10,000 pixels and the total output must be reasonable.");
      return;
    }
    state.outputSize = { w, h };
    $("#resizeW").value = w;
    $("#resizeH").value = h;
    render();
    snapshot();
  });

  $("#keepRatio").addEventListener("change", () => {
    if (!imageLoaded || !$("#keepRatio").checked) return;
    const base = cropRect();
    if ($("#resizeW").value) $("#resizeH").value = Math.round(Number($("#resizeW").value) * base.h / base.w);
    else if ($("#resizeH").value) $("#resizeW").value = Math.round(Number($("#resizeH").value) * base.w / base.h);
  });

  $("#addText").addEventListener("click", () => {
    if (!imageLoaded) return;
    const text = $("#overlayText").value.trim();
    if (!text) return alert("Enter some text first.");
    const size = Number($("#textSize").value);
    if (!Number.isFinite(size) || size < 8 || size > 300) return alert("Font size must be between 8 and 300.");
    state.textItems.push({
      text, size, color: $("#textColor").value, font: $("#textFont").value,
      x: clamp(Number($("#textX").value) || 50, 0, 100) / 100,
      y: clamp(Number($("#textY").value) || 85, 0, 100) / 100
    });
    render();
    snapshot();
  });

  document.querySelectorAll("[data-sticker]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!imageLoaded) return;
      state.stickers.push({
        value: button.dataset.sticker, size: Number($("#stickerSize").value), x: 0.5, y: 0.5
      });
      render();
      snapshot();
    });
  });

  $("#stickerSize").addEventListener("input", (event) => {
    $("#stickerSizeValue").textContent = `${event.target.value}px`;
  });

  function setFrame(frame, buttonId) {
    if (!imageLoaded) return;
    state.frame = frame;
    document.querySelectorAll("#frameNone,#frameWhite,#frameBlack,#framePink")
      .forEach((button) => button.classList.toggle("selected", button.id === buttonId.slice(1)));
    render();
    snapshot();
  }

  $("#frameNone").addEventListener("click", () => setFrame("none", "#frameNone"));
  $("#frameWhite").addEventListener("click", () => setFrame("white", "#frameWhite"));
  $("#frameBlack").addEventListener("click", () => setFrame("black", "#frameBlack"));
  $("#framePink").addEventListener("click", () => setFrame("pink", "#framePink"));

  $("#watermarkOpacity").addEventListener("input", (event) => {
    $("#watermarkOpacityValue").textContent = `${event.target.value}%`;
  });
  $("#applyWatermark").addEventListener("click", () => {
    if (!imageLoaded) return;
    const text = $("#watermarkText").value.trim();
    if (!text) return alert("Enter watermark text first.");
    state.watermark = { text, opacity: Number($("#watermarkOpacity").value) / 100 };
    render();
    snapshot();
  });

  const compareBtn = $("#compareBtn");
  function startCompare(event) {
    if (!imageLoaded) return;
    event.preventDefault();
    compareMode = true;
    compareBtn.classList.add("comparing");
    render(true);
  }
  function endCompare() {
    if (!compareMode) return;
    compareMode = false;
    compareBtn.classList.remove("comparing");
    render();
  }
  compareBtn.addEventListener("pointerdown", startCompare);
  ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"].forEach((eventName) => {
    compareBtn.addEventListener(eventName, endCompare);
  });
  window.addEventListener("pointerup", endCompare);
  window.addEventListener("blur", endCompare);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) endCompare();
  });

  function syncControls() {
    sliderNames.forEach((name) => {
      $(`#${name}`).value = state[name];
      $(`#${name}Value`).textContent = state[name] + units[name];
    });
    document.querySelectorAll(".filter-btn").forEach((button) => {
      button.classList.toggle("active", button.dataset.filter === state.filter);
    });
    ["none", "white", "black", "pink"].forEach((frame) => {
      const id = `frame${frame[0].toUpperCase()}${frame.slice(1)}`;
      $(`#${id}`).classList.toggle("selected", state.frame === frame);
    });
    $("#cropX").value = state.crop ? state.crop.x : 0;
    $("#cropY").value = state.crop ? state.crop.y : 0;
    $("#cropW").value = state.crop ? state.crop.w : (originalImage ? originalImage.naturalWidth : 0);
    $("#cropH").value = state.crop ? state.crop.h : (originalImage ? originalImage.naturalHeight : 0);
    const base = cropRect();
    $("#resizeW").value = state.outputSize ? state.outputSize.w : base.w;
    $("#resizeH").value = state.outputSize ? state.outputSize.h : base.h;
    $("#stickerSizeValue").textContent = `${$("#stickerSize").value}px`;
    $("#watermarkOpacityValue").textContent = `${$("#watermarkOpacity").value}%`;
    $("#canvasDimensions").textContent = imageLoaded ? `${canvas.width} × ${canvas.height}px` : "No image loaded";
  }

  $("#resetBtn").addEventListener("click", () => {
    if (!imageLoaded) return;
    state = defaultState();
    syncControls();
    render();
    snapshot();
  });

  $("#downloadBtn").addEventListener("click", () => {
    if (!imageLoaded) return alert("Upload an image before exporting.");
    if (typeof exportDialog.showModal === "function") exportDialog.showModal();
    else exportImage();
  });

  $("#exportQuality").addEventListener("input", (event) => {
    $("#qualityValue").textContent = `${event.target.value}%`;
  });

  $("#confirmExport").addEventListener("click", (event) => {
    event.preventDefault();
    exportImage();
    if (exportDialog.open) exportDialog.close();
  });

  function exportImage() {
    if (!imageLoaded) return;
    try {
      // Always render from current state so export is independent of preview scaling.
      const source = makeWorkingCanvas(false);
      const outputSize = state.outputSize || { w: source.width, h: source.height };
      const output = document.createElement("canvas");
      output.width = outputSize.w;
      output.height = outputSize.h;
      const outCtx = output.getContext("2d");
      if (!outCtx) throw new Error("Could not create export canvas.");
      const format = $("#exportFormat").value;
      const quality = Number($("#exportQuality").value) / 100;
      if (format === "image/jpeg") {
        outCtx.fillStyle = "#ffffff";
        outCtx.fillRect(0, 0, output.width, output.height);
      }
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = "high";
      outCtx.drawImage(source, 0, 0, output.width, output.height);
      output.toBlob((blob) => {
        if (!blob) return alert("Export failed. Try another format or smaller dimensions.");
        const extension = format === "image/jpeg" ? "jpg" : format === "image/webp" ? "webp" : "png";
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `XCraft-Edited-Image.${extension}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, format, quality);
    } catch (error) {
      alert(error.message || "Could not export this image.");
    }
  }

  updateHistoryButtons();
})();
