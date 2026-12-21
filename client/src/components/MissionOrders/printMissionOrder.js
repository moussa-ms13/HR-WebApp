import React from "react";
import { createRoot } from "react-dom/client";
import MissionOrderDocument from "./MissionOrderDocument";
import { formatEmployeeName } from "../../utils/employeeUtils";

/**
 * Normalizes a mission order record (from API or live form state) into the exact shape
 * expected by MissionOrderDocument.
 */
export function normalizeMissionOrderForDocument(order = {}) {
  const emp = order.Employee || order.employee || null;
  const fullName =
    order.EmployeeFullName ||
    (emp ? formatEmployeeName(emp, "") : "") ||
    "";

  return {
    ...order,
    EmployeeFullName: fullName,
  };
}

/**
 * Isolated 2-Page A4 Duplex Print Engine for «أمر بمهمة / Ordre de Mission».
 * - 100% Offline/Intranet-safe: loads local `/fonts/sakkal-majalla-*.ttf` with `document.fonts.ready` wait.
 * - Zero extra margins (`@page { size: A4 portrait; margin: 0mm !important; }`).
 * - Strictly prints Page 1 (Face 1) + Page 2 (Face 2) with zero 3rd-page bleed.
 */
export function printMissionOrderInIframe(rawOrder = {}, customTitle = "") {
  const order = normalizeMissionOrderForDocument(rawOrder);
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "";
  const docTitle =
    customTitle ||
    `أمر_بمهمة_${order.OrderNumber || ""}_${order.OrderYear || ""}_${order.EmployeeFullName || ""}`.replace(
      /\s+/g,
      "_"
    );

  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.top = "-10000px";
    iframe.style.left = "-10000px";
    iframe.style.width = "210mm";
    iframe.style.height = "297mm";
    iframe.style.border = "none";
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    iframeDoc.open();
    iframeDoc.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${docTitle}</title>
  <style>
    @font-face {
      font-family: 'Sakkal Majalla';
      font-style: normal;
      font-weight: 400;
      font-display: block;
      src: local('Sakkal Majalla'), url('${origin}/fonts/sakkal-majalla-regular.ttf') format('truetype');
    }
    @font-face {
      font-family: 'Sakkal Majalla';
      font-style: normal;
      font-weight: 700;
      font-display: block;
      src: local('Sakkal Majalla Bold'), local('SakkalMajalla-Bold'), url('${origin}/fonts/sakkal-majalla-bold.ttf') format('truetype');
    }
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      direction: rtl;
      background: #ffffff !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 210mm;
      font-family: 'Sakkal Majalla', 'Traditional Arabic', 'Times New Roman', serif;
      color: #000000;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .mo-flag-ribbon,
    .mo-flag-ribbon *,
    .mission-flag-ribbon,
    .mission-flag-ribbon * {
      stroke: none !important;
      stroke-width: 0 !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .mo-field-row {
      display: flex;
      align-items: baseline;
      width: 100%;
    }
    .mo-dot-leader {
      flex: 1 1 8px;
      min-width: 8px;
      height: 0;
      border-bottom: 1px dotted #000000;
      margin: 0 3px;
      align-self: baseline;
    }
    .mo-inline-value {
      border-bottom: none !important;
      text-decoration: none !important;
    }
    @page {
      size: A4 portrait;
      margin: 0mm !important;
    }
    @media print {
      html, body {
        width: 210mm !important;
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      .mission-order-document {
        gap: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .mission-sheet-wrapper {
        box-shadow: none !important;
        border: none !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .mo-page,
      .mission-a4-sheet {
        width: 210mm !important;
        height: 297mm !important;
        min-width: 210mm !important;
        min-height: 297mm !important;
        max-width: 210mm !important;
        max-height: 297mm !important;
        margin: 0 !important;
        box-shadow: none !important;
        border: none !important;
        overflow: hidden !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .mission-page-1 {
        page-break-after: always !important;
        break-after: page !important;
      }
      .mission-page-2 {
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
    }
  </style>
</head>
<body>
  <div id="mission-print-root"></div>
</body>
</html>`);
    iframeDoc.close();

    const mountPoint = iframeDoc.getElementById("mission-print-root");
    const root = createRoot(mountPoint);
    root.render(
      React.createElement(MissionOrderDocument, {
        order,
        pageGap: 0,
        showShadow: false,
        viewMode: "both",
      })
    );

    const attemptPrint = () => {
      const sheets = iframeDoc.querySelectorAll(".mo-page");
      if (!sheets || sheets.length < 2) {
        setTimeout(attemptPrint, 80);
        return;
      }

      const printNow = () => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (err) {
          console.error("Mission order print failed:", err);
        }

        const cleanup = () => {
          try {
            root.unmount();
          } catch (_) {}
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
          resolve();
        };

        try {
          iframe.contentWindow.addEventListener("afterprint", cleanup, { once: true });
        } catch (_) {}
        setTimeout(cleanup, 60000);
      };

      if (iframeDoc.fonts && iframeDoc.fonts.ready) {
        Promise.race([
          iframeDoc.fonts.ready,
          new Promise((r) => setTimeout(r, 1200)),
        ]).then(() => setTimeout(printNow, 100));
      } else {
        setTimeout(printNow, 250);
      }
    };

    setTimeout(attemptPrint, 100);
  });
}
