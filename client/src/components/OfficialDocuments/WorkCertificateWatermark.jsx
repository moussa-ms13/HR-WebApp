import React from "react";

const WATERMARK_CACHE = new Map();

/**
 * Renders a horizontal offscreen strip with native HarfBuzz shaping (keeping Arabic cursive
 * ligatures 100% connected with zero letter-spacing breakage) and warps it smoothly onto
 * a concentric circular annulus via bilinear polar-to-Cartesian remapping.
 */
function renderRingToImageData(targetData, canvasSize, config) {
  const {
    rOuter,
    stripHeight,
    segments, // Either [segA, segB] (2 bullets) or [segA] (1 bullet)
    fontFamily,
    initialFontSize,
    isRtl,
    alphaRgba,
    topCenterOnFirstSegment,
  } = config;

  const rInner = rOuter - stripHeight;
  const rMid = (rOuter + rInner) / 2;
  const stripWidth = Math.round(2 * Math.PI * rMid);

  const stripCanvas = document.createElement("canvas");
  stripCanvas.width = stripWidth;
  stripCanvas.height = stripHeight;
  const sCtx = stripCanvas.getContext("2d");
  if (!sCtx) return;

  sCtx.direction = isRtl ? "rtl" : "ltr";
  sCtx.textBaseline = "middle";
  sCtx.textAlign = "center";

  const bullet = "•";
  let fontSize = initialFontSize;
  const minFillRatio = segments.length === 2 ? 0.76 : 0.78;
  const maxFillRatio = segments.length === 2 ? 0.86 : 0.88;

  const setFont = (px) => {
    sCtx.font = `700 ${px}px ${fontFamily}`;
  };

  setFont(fontSize);
  let segWidths = segments.map((s) => sCtx.measureText(s).width);
  let bulletW = sCtx.measureText(bullet).width;
  let totalTextW =
    segWidths.reduce((a, b) => a + b, 0) + segments.length * bulletW;

  if (totalTextW > stripWidth * maxFillRatio) {
    fontSize = Math.max(
      24,
      Math.floor(fontSize * ((stripWidth * maxFillRatio) / totalTextW))
    );
    setFont(fontSize);
    segWidths = segments.map((s) => sCtx.measureText(s).width);
    bulletW = sCtx.measureText(bullet).width;
    totalTextW =
      segWidths.reduce((a, b) => a + b, 0) + segments.length * bulletW;
  } else if (totalTextW < stripWidth * minFillRatio) {
    fontSize = Math.min(
      Math.floor(stripHeight * 0.72),
      Math.floor(fontSize * ((stripWidth * minFillRatio) / totalTextW))
    );
    setFont(fontSize);
    segWidths = segments.map((s) => sCtx.measureText(s).width);
    bulletW = sCtx.measureText(bullet).width;
  }

  sCtx.clearRect(0, 0, stripWidth, stripHeight);
  sCtx.fillStyle = alphaRgba;
  const midY = Math.round(stripHeight * 0.52);

  let uAnchorCenter = 0;

  if (segments.length === 2) {
    const [wA, wB] = segWidths;
    const gap = Math.max(20, (stripWidth - wA - wB) / 2);
    const centerA = wA / 2;
    const bullet1X = wA + gap / 2;
    const centerB = wA + gap + wB / 2;
    const bullet2X = wA + gap + wB + gap / 2;

    sCtx.fillText(segments[0], centerA, midY);
    sCtx.fillText(bullet, bullet1X, midY);
    sCtx.fillText(segments[1], centerB, midY);
    sCtx.fillText(bullet, bullet2X, midY);

    uAnchorCenter = centerA;
  } else {
    const wA = segWidths[0];
    const gap = Math.max(20, stripWidth - wA);
    const centerA = wA / 2;
    const bulletX = wA + gap / 2;

    sCtx.fillText(segments[0], centerA, midY);
    sCtx.fillText(bullet, bulletX, midY);

    uAnchorCenter = centerA;
  }

  const stripImg = sCtx.getImageData(0, 0, stripWidth, stripHeight);
  const src = stripImg.data;
  const dst = targetData.data;

  const cx = canvasSize / 2;
  const cy = canvasSize / 2;
  const rInnerSq = rInner * rInner;
  const rOuterSq = rOuter * rOuter;
  const twoPi = 2 * Math.PI;

  // Align uAnchorCenter straight at 12 o'clock (-PI/2) so primary title sits cleanly at top arc
  const targetAngle = topCenterOnFirstSegment ? -Math.PI / 2 : -Math.PI / 2;
  const alpha0 = targetAngle - (uAnchorCenter / stripWidth) * twoPi;

  const minX = Math.max(0, Math.floor(cx - rOuter - 1));
  const maxX = Math.min(canvasSize - 1, Math.ceil(cx + rOuter + 1));
  const minY = Math.max(0, Math.floor(cy - rOuter - 1));
  const maxY = Math.min(canvasSize - 1, Math.ceil(cy + rOuter + 1));

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    const dySq = dy * dy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const rSq = dx * dx + dySq;
      if (rSq < rInnerSq || rSq > rOuterSq) continue;

      const r = Math.sqrt(rSq);
      const v = rOuter - r;
      if (v < 0 || v >= stripHeight - 1) continue;

      let angle = Math.atan2(dy, dx) - alpha0;
      angle = ((angle % twoPi) + twoPi) % twoPi;
      const u = (angle / twoPi) * stripWidth;

      // Bilinear interpolation for crisp anti-aliased curved glyph edges
      const u0 = Math.floor(u) % stripWidth;
      const u1 = (u0 + 1) % stripWidth;
      const du = u - Math.floor(u);

      const v0 = Math.floor(v);
      const v1 = v0 + 1;
      const dv = v - v0;

      const i00 = (v0 * stripWidth + u0) * 4;
      const i10 = (v0 * stripWidth + u1) * 4;
      const i01 = (v1 * stripWidth + u0) * 4;
      const i11 = (v1 * stripWidth + u1) * 4;

      const a00 = src[i00 + 3];
      const a10 = src[i10 + 3];
      const a01 = src[i01 + 3];
      const a11 = src[i11 + 3];

      if ((a00 | a10 | a01 | a11) === 0) continue;

      const w00 = (1 - du) * (1 - dv);
      const w10 = du * (1 - dv);
      const w01 = (1 - du) * dv;
      const w11 = du * dv;

      const alpha = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      if (alpha < 1) continue;

      const outIdx = (y * canvasSize + x) * 4;
      // Blend pure black ink at subtle watermark alpha (print-safe light gray)
      dst[outIdx] = 0;
      dst[outIdx + 1] = 0;
      dst[outIdx + 2] = 0;
      dst[outIdx + 3] = Math.min(255, Math.round(alpha));
    }
  }
}

function getCircularWatermarkDataUrl(lang = "ar") {
  const key = lang === "fr" ? "fr_v1" : "ar_v1";
  if (WATERMARK_CACHE.has(key)) {
    return WATERMARK_CACHE.get(key);
  }
  if (typeof document === "undefined") return "";

  const SIZE = 960;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const imgData = ctx.createImageData(SIZE, SIZE);
  // Subtle print-safe watermark intensity (~8.5% black => #eaeaea on white paper)
  const WATERMARK_RGBA = "rgba(0, 0, 0, 0.088)";

  if (lang === "fr") {
    renderRingToImageData(imgData, SIZE, {
      rOuter: 462,
      stripHeight: 84,
      segments: [
        "Ministère des Finances",
        "Direction Générale du Domaine National",
      ],
      fontFamily: "'Calibri', 'Arial', 'Segoe UI', sans-serif",
      initialFontSize: 54,
      isRtl: false,
      alphaRgba: WATERMARK_RGBA,
      topCenterOnFirstSegment: true,
    });

    renderRingToImageData(imgData, SIZE, {
      rOuter: 298,
      stripHeight: 68,
      segments: ["DIRECTION RÉGIONALE DU DOMAINE NATIONAL DE CHLEF"],
      fontFamily: "'Calibri', 'Arial', 'Segoe UI', sans-serif",
      initialFontSize: 40,
      isRtl: false,
      alphaRgba: WATERMARK_RGBA,
      topCenterOnFirstSegment: true,
    });
  } else {
    renderRingToImageData(imgData, SIZE, {
      rOuter: 462,
      stripHeight: 92,
      segments: ["وزارة المالية", "المديرية العامة للأملاك الوطنية"],
      fontFamily: "'Traditional Arabic', 'Amiri', 'Arial', serif",
      initialFontSize: 60,
      isRtl: true,
      alphaRgba: WATERMARK_RGBA,
      topCenterOnFirstSegment: true,
    });

    renderRingToImageData(imgData, SIZE, {
      rOuter: 298,
      stripHeight: 76,
      segments: ["المديرية الجهوية للأملاك الوطنية بالشلف"],
      fontFamily: "'Traditional Arabic', 'Amiri', 'Arial', serif",
      initialFontSize: 48,
      isRtl: true,
      alphaRgba: WATERMARK_RGBA,
      topCenterOnFirstSegment: true,
    });
  }

  ctx.putImageData(imgData, 0, 0);
  const dataUrl = canvas.toDataURL("image/png");
  WATERMARK_CACHE.set(key, dataUrl);
  return dataUrl;
}

/**
 * WorkCertificateWatermark — Centered, non-interactive double concentric circular watermark
 * matching official originals (1000116171.jpg & 1000116172.jpg).
 */
export default function WorkCertificateWatermark({ lang = "ar" }) {
  const src = getCircularWatermarkDataUrl(lang);
  if (!src) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute",
        top: "55.5%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        width: "140mm",
        height: "140mm",
        pointerEvents: "none",
        userSelect: "none",
        zIndex: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          display: "block",
          pointerEvents: "none",
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      />
    </div>
  );
}
