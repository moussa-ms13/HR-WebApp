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
 * 100% LAN/Intranet-safe (zero external Google Fonts or CDN requests).
 * Strictly prints Page 1 (Face 1) + Page 2 (Face 2) with zero 3rd-page bleed.
 */
export function printMissionOrderInIframe(rawOrder = {}, customTitle = "") {
  const order = normalizeMissionOrderForDocument(rawOrder);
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
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      direction: rtl;
      background: #ffffff;
      margin: 0 !important;
      padding: 0 !important;
      width: 210mm;
      font-family: 'Traditional Arabic', 'Times New Roman', serif;
      color: #000000;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .mission-flag-ribbon,
    .mission-flag-ribbon * {
      stroke: none !important;
      stroke-width: 0 !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
    }
    @page {
      size: A4 portrait;
      margin: 0;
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
      .mission-a4-sheet {
        width: 210mm !important;
        height: 297mm !important;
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
    root.render(React.createElement(MissionOrderDocument, { order, pageGap: 0, showShadow: false }));

    const attemptPrint = () => {
      const sheets = iframeDoc.querySelectorAll(".mission-a4-sheet");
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

      setTimeout(printNow, 150);
    };

    setTimeout(attemptPrint, 120);
  });
}
