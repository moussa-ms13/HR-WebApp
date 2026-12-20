import React from "react";
import DocumentQrBadge from "../OfficialDocuments/DocumentQrBadge";
import { formatOfficialDateYMD } from "../OfficialDocuments/officialDocumentUtils";
import {
  extractPureTime,
  deriveShortPlace,
  parseMissionNotes,
} from "./missionOrderUtils";

/**
 * MissionOrderDocument — «أمر بمهمة / Ordre de Mission»
 * 100% Word-faithful 2-page A4 duplex template:
 *   - Offline local font: 'Sakkal Majalla' (15pt Bold static labels, 15pt Regular filled values)
 *   - Exact A4 geometry: 210mm × 297mm, Page 1 padding 13mm 10mm 10mm 10mm, Page 2 padding 10mm
 *   - Page 1: Zero-stroke corner Algerian flag ribbon, QR verification badge, baseline dotted lines,
 *     and bold static «في أداء مهمته(ها)» separated cleanly from regular employee name.
 *   - Page 2: «ملحق (تابع)» full-height bordered frame, exact 10-column proportions from Word XML,
 *     vertical bottom-to-top rotated dates (btLr), horizontal pure HH:MM times, attestations & footnotes.
 */

const INK = "#000000";
const DOC_FONT = "'Sakkal Majalla', 'Traditional Arabic', 'Times New Roman', serif";
const CONDENSED_SERIF = "'Times New Roman', Georgia, serif";

const basePageStyle = {
  position: "relative",
  width: "210mm",
  height: "297mm",
  minWidth: "210mm",
  minHeight: "297mm",
  maxWidth: "210mm",
  maxHeight: "297mm",
  boxSizing: "border-box",
  overflow: "hidden",
  background: "#ffffff",
  color: INK,
  fontFamily: DOC_FONT,
  direction: "rtl",
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact",
  display: "flex",
  flexDirection: "column",
};

/** LTR-isolated inline token (dates, numbers, HH:MM) preventing RTL bidi flips. */
const Ltr = ({ children, weight = 400 }) => (
  <span
    dir="ltr"
    style={{
      unicodeBidi: "isolate",
      whiteSpace: "nowrap",
      display: "inline",
      fontWeight: weight,
    }}
  >
    {children}
  </span>
);

const ymd = (value) => formatOfficialDateYMD(value, "") || "";

/**
 * Fine baseline-aligned dotted fill span:
 * Dynamic values always render in Sakkal Majalla Regular (font-weight: 400), pure #000000,
 * sitting naturally on a crisp 1px black dotted underline.
 */
const DottedFill = ({
  children,
  flex = 1,
  align = "center",
  minWidth = "14mm",
  paddingX = "4px",
}) => (
  <span
    style={{
      flex,
      minWidth,
      borderBottom: `1px dotted ${INK}`,
      textAlign: align,
      fontWeight: 400,
      fontSize: "15pt",
      lineHeight: 1.08,
      padding: `0 ${paddingX} 1px ${paddingX}`,
      color: INK,
      minHeight: "1.08em",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "clip",
    }}
  >
    {children}
  </span>
);

const StaticLabel = ({ children }) => (
  <span
    style={{
      fontWeight: 700,
      fontSize: "15pt",
      lineHeight: 1.15,
      whiteSpace: "nowrap",
      color: INK,
    }}
  >
    {children}
  </span>
);

const Page1Row = ({ children, gap = "6px" }) => (
  <div
    style={{
      display: "flex",
      alignItems: "baseline",
      width: "100%",
      gap,
    }}
  >
    {children}
  </div>
);

/**
 * Top-right diagonal Algerian flag ribbon — flush at top: 0; right: 0;
 * Solid #D21034 (Red inner), #FFFFFF (White middle), #006233 (Green outer) with ZERO strokes/borders.
 */
const FlagRibbon = () => (
  <svg
    className="mission-flag-ribbon"
    width="40mm"
    height="40mm"
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    stroke="none"
    strokeWidth={0}
    style={{
      position: "absolute",
      top: 0,
      right: 0,
      zIndex: 2,
      pointerEvents: "none",
      stroke: "none",
      strokeWidth: 0,
      border: "none",
      outline: "none",
      boxShadow: "none",
      WebkitPrintColorAdjust: "exact",
      printColorAdjust: "exact",
    }}
    aria-hidden="true"
  >
    <polygon
      points="0,0 11,0 100,89 100,100"
      fill="#D21034"
      stroke="none"
      strokeWidth={0}
      style={{ stroke: "none", strokeWidth: 0, border: "none", outline: "none" }}
    />
    <polygon
      points="11,0 21,0 100,79 100,89"
      fill="#FFFFFF"
      stroke="none"
      strokeWidth={0}
      style={{ stroke: "none", strokeWidth: 0, border: "none", outline: "none" }}
    />
    <polygon
      points="21,0 32,0 100,68 100,79"
      fill="#006233"
      stroke="none"
      strokeWidth={0}
      style={{ stroke: "none", strokeWidth: 0, border: "none", outline: "none" }}
    />
  </svg>
);

export function buildMissionOrderQrPayload(order = {}) {
  return [
    "أمر بمهمة / Ordre de Mission",
    `رمز التحقق: ${order.VerificationCode || "-"}`,
    `الرقم: ${order.OrderNumber || "-"}/م.ج.أ.و.ش/${order.OrderYear || "-"}`,
    `المعني: ${order.EmployeeFullName || "-"}`,
    `الوجهة: ${order.Destination || "-"}`,
    `الفترة: ${ymd(order.DepartureDate) || "-"} ← ${ymd(order.ReturnDate) || "-"}`,
    `حرر في: ${ymd(order.IssueDate) || "-"}`,
  ].join("\n");
}

function PageOne({ order }) {
  const name = String(order.EmployeeFullName || "").trim();
  const depDate = ymd(order.DepartureDate);
  const retDate = ymd(order.ReturnDate);
  const issueDate = ymd(order.IssueDate);
  const idDate = ymd(order.IdDocumentDate);
  const depTime = String(order.DepartureTime || "").trim();
  const retTime = String(order.ReturnTime || "").trim();

  return (
    <div
      className="mo-page mission-a4-sheet mission-page-1"
      style={{
        ...basePageStyle,
        padding: "13mm 10mm 10mm 10mm",
        pageBreakAfter: "always",
        breakAfter: "page",
        pageBreakInside: "avoid",
        breakInside: "avoid",
      }}
    >
      <FlagRibbon />

      {/* Top Center Republic Header */}
      <div style={{ textAlign: "center", position: "relative", zIndex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: "18pt", lineHeight: 1.15 }}>
          الجمهورية الجزائرية الديمقراطية الشعبية
        </div>
        <div
          dir="ltr"
          style={{
            fontFamily: DOC_FONT,
            fontWeight: 400,
            fontSize: "15pt",
            lineHeight: 1.2,
            textDecoration: "underline",
            textUnderlineOffset: "3px",
            marginTop: "0.5mm",
          }}
        >
          République Algérienne Démocratique et Populaire
        </div>
      </div>

      {/* Right Ministry Hierarchy + Left QR Verification Badge */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginTop: "4mm",
          position: "relative",
          zIndex: 1,
        }}
      >
        <div
          style={{
            fontWeight: 700,
            fontSize: "15pt",
            lineHeight: 1.35,
            paddingRight: "3mm",
          }}
        >
          <div style={{ paddingRight: "10mm" }}>وزارة المالية</div>
          <div style={{ paddingRight: "3mm" }}>المديرية العامة للأملاك الوطنية</div>
          <div>المديرية الجهوية للأملاك الوطنية بالشلف</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: "3px" }}>
            <span style={{ fontWeight: 700 }}>الرقم:</span>
            <span
              style={{
                display: "inline-block",
                minWidth: "22mm",
                borderBottom: `1px dotted ${INK}`,
                textAlign: "center",
                fontWeight: 400,
                lineHeight: 1.05,
                padding: "0 4px",
              }}
            >
              {order.OrderNumber ? <Ltr weight={400}>{order.OrderNumber}</Ltr> : ""}
            </span>
            <span style={{ fontWeight: 700 }}>/م.ج.أ.و.ش/</span>
            <span style={{ fontWeight: 400 }}>
              <Ltr weight={400}>{order.OrderYear || ""}</Ltr>
            </span>
          </div>
        </div>

        <div style={{ paddingLeft: "2mm" }}>
          <DocumentQrBadge
            payload={buildMissionOrderQrPayload(order)}
            referenceCode={order.VerificationCode || ""}
            size={82}
          />
        </div>
      </div>

      {/* Main Centered Title */}
      <div style={{ textAlign: "center", marginTop: "4.5mm", marginBottom: "7.5mm" }}>
        <div
          style={{
            fontWeight: 700,
            fontSize: "29pt",
            lineHeight: 1.05,
            letterSpacing: 0,
          }}
        >
          أمــــــر بمهـمــــــة
        </div>
        <div
          dir="ltr"
          style={{
            display: "inline-block",
            fontFamily: CONDENSED_SERIF,
            fontWeight: 700,
            fontSize: "24.5pt",
            lineHeight: 1.1,
            letterSpacing: "-0.6px",
            borderBottom: `2px solid ${INK}`,
            paddingBottom: "1px",
            marginTop: "0.5mm",
          }}
        >
          Ordre de Mission
        </div>
      </div>

      {/* Page 1 Form Rows (15pt Bold Labels + 15pt Regular Values on Fine Baseline Dots) */}
      <div style={{ display: "flex", flexDirection: "column", gap: "5.4mm" }}>
        {/* 1. إن السيد(ة) */}
        <Page1Row>
          <StaticLabel>إن السيد(ة):</StaticLabel>
          <DottedFill>{order.IssuerTitle || ""}</DottedFill>
        </Page1Row>

        {/* 2. يأمر السيد(ة) */}
        <Page1Row>
          <StaticLabel>يأمر السيد(ة):</StaticLabel>
          <DottedFill>{name}</DottedFill>
        </Page1Row>

        {/* 3. المنصب + التابع(ة) */}
        <Page1Row gap="8px">
          <StaticLabel>المنصب:</StaticLabel>
          <DottedFill flex={1.05}>{order.EmployeeRankSnapshot || ""}</DottedFill>
          <StaticLabel>التابع (ة):</StaticLabel>
          <DottedFill flex={1.15}>{order.EmployeeUnitSnapshot || ""}</DottedFill>
        </Page1Row>

        {/* 4. بالذهاب في مهمة من + إلى */}
        <Page1Row gap="8px">
          <StaticLabel>بالذهاب في مهمة من:</StaticLabel>
          <DottedFill flex={1.1}>{order.DepartureLocation || ""}</DottedFill>
          <StaticLabel>إلى:</StaticLabel>
          <DottedFill flex={1}>{order.Destination || ""}</DottedFill>
        </Page1Row>

        {/* 5. الموضوع الكامل للمهمة */}
        <Page1Row>
          <StaticLabel>الموضوع الكامل للمهمة:</StaticLabel>
          <DottedFill>{order.MissionSubject || ""}</DottedFill>
        </Page1Row>

        {/* 6. وسائل النقل */}
        <Page1Row>
          <StaticLabel>وسائل النقل:</StaticLabel>
          <DottedFill>{order.TransportMode || ""}</DottedFill>
        </Page1Row>

        {/* 7. تاريخ الذهاب */}
        <Page1Row>
          <StaticLabel>تاريخ الذهاب:</StaticLabel>
          <DottedFill>
            {depDate ? <Ltr weight={400}>{depDate}</Ltr> : ""}
            {depTime ? (
              <span style={{ marginRight: "16mm", fontWeight: 400 }}>{depTime}</span>
            ) : null}
          </DottedFill>
        </Page1Row>

        {/* 8. تاريخ الرجوع */}
        <Page1Row>
          <StaticLabel>تاريخ الرجوع:</StaticLabel>
          <DottedFill>
            {retDate ? <Ltr weight={400}>{retDate}</Ltr> : ""}
            {retTime ? (
              <span style={{ marginRight: "16mm", fontWeight: 400 }}>{retTime}</span>
            ) : null}
          </DottedFill>
        </Page1Row>

        {/* 9. يرجى من السلطات... + [Regular Name] + [BOLD في أداء مهمته(ها)] + [Trailing Dots] */}
        <Page1Row gap="6px">
          <StaticLabel>
            يرجى من السلطات المدنية والعسكرية أن تسهل للسيد (ة):
          </StaticLabel>
          <DottedFill flex={1.15} minWidth="32mm">
            {name}
          </DottedFill>
          <StaticLabel>في أداء مهمته(ها)</StaticLabel>
          <DottedFill flex={0.55} minWidth="18mm">
            {""}
          </DottedFill>
        </Page1Row>

        {/* 10. وثيقة الهوية + المسلمة في + بـ */}
        <Page1Row gap="8px">
          <StaticLabel>وثيقة الهوية:</StaticLabel>
          <DottedFill flex={1.15}>{order.IdDocument || ""}</DottedFill>
          <StaticLabel>المسلمة في:</StaticLabel>
          <DottedFill flex={0.95}>
            {idDate ? <Ltr weight={400}>{idDate}</Ltr> : ""}
          </DottedFill>
          <StaticLabel>بـ:</StaticLabel>
          <DottedFill flex={0.9}>{order.IdDocumentPlace || ""}</DottedFill>
        </Page1Row>
      </div>

      {/* Bottom-Left Signature Block */}
      <div
        style={{
          marginTop: "13mm",
          alignSelf: "flex-end",
          width: "76mm",
          textAlign: "center",
          fontSize: "15pt",
          lineHeight: 1.55,
        }}
      >
        <div>
          <span style={{ fontWeight: 700 }}>حرر بالشلف، في: </span>
          <span style={{ fontWeight: 400 }}>
            {issueDate ? <Ltr weight={400}>{issueDate}</Ltr> : "..../..../........"}
          </span>
        </div>
        <div style={{ fontWeight: 700, marginTop: "1.5mm" }}>
          {order.SignatoryTitle || "المدير"}
        </div>
      </div>
    </div>
  );
}

// ── Page 2 («ملحق (تابع)») Helpers ───────────────────────────

/** Exact 10-column proportions from official Word XML [27.2, 14.1, 13.4, 13.8, 14.8, 13.2, 13.5, 14.4, 13.7, 44.2] mm */
const GRID_COL_WIDTHS = [
  "14.92%", // Col 1: الوجهات
  "7.73%",  // Col 2: الذهاب من الموقع (تاريخ عمودي)
  "7.35%",  // Col 3: الذهاب من الموقع (ساعة)
  "7.57%",  // Col 4: الوصول إلى الوجهة (تاريخ عمودي)
  "8.12%",  // Col 5: الوصول إلى الوجهة (ساعة)
  "7.24%",  // Col 6: العودة إلى الموقع (تاريخ عمودي)
  "7.41%",  // Col 7: العودة إلى الموقع (ساعة)
  "7.90%",  // Col 8: الوصول إلى الموقع (تاريخ عمودي)
  "7.52%",  // Col 9: الوصول إلى الموقع (ساعة)
  "24.24%", // Col 10: وسيلة النقل
];

const gridCellBase = {
  border: `1px solid ${INK}`,
  padding: "1px 2px",
  textAlign: "center",
  verticalAlign: "middle",
  color: INK,
};

/** Bottom-to-top vertical rotated date matching Word `btLr` cell text direction. */
const VerticalDate = ({ value }) => {
  if (!value) return null;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
      }}
    >
      <span
        dir="ltr"
        style={{
          writingMode: "vertical-rl",
          transform: "rotate(180deg)",
          whiteSpace: "nowrap",
          fontWeight: 400,
          fontSize: "13.5pt",
          lineHeight: 1,
          color: INK,
          unicodeBidi: "isolate",
        }}
      >
        {value}
      </span>
    </div>
  );
};

const Page2Dotted = ({ children, flex = 1, fontSize = "14.5pt" }) => (
  <span
    style={{
      flex,
      borderBottom: `1px dotted ${INK}`,
      minHeight: "1.05em",
      textAlign: "center",
      fontWeight: 400,
      fontSize,
      lineHeight: 1.05,
      padding: "0 3px 1px 3px",
      whiteSpace: "nowrap",
      overflow: "hidden",
    }}
  >
    {children}
  </span>
);

function PageTwo({ order }) {
  const prefill = Boolean(order.PrefillTravelGrid);
  const name = String(order.EmployeeFullName || "").trim();
  const parsedNotes = parseMissionNotes(order.Notes);

  const shortFrom =
    String(order.AnnexShortFrom ?? parsedNotes.annex.from ?? "").trim() ||
    deriveShortPlace(order.DepartureLocation) ||
    "الشلف";
  const shortTo =
    String(order.AnnexShortTo ?? parsedNotes.annex.to ?? "").trim() ||
    deriveShortPlace(order.Destination);
  const attestationCity =
    String(order.AnnexAttestationCity ?? parsedNotes.annex.city ?? "").trim() ||
    "الشلف";

  const depDate = ymd(order.DepartureDate);
  const retDate = ymd(order.ReturnDate);
  const depHHMM = extractPureTime(order.DepartureTime);
  const retHHMM = extractPureTime(order.ReturnTime);

  const rowHeights = ["25mm", "20mm", "20mm"];

  const getRowValues = (idx) => {
    if (!prefill || idx !== 0) return null;
    return {
      from: shortFrom,
      to: shortTo,
      // Pairs of [verticalDate, horizontalHHMM] for the 4 travel stages:
      // 1) الذهاب من الموقع  2) الوصول إلى الوجهة  3) العودة إلى الموقع  4) الوصول إلى الموقع
      pairs: [
        [depDate, depHHMM],
        [depDate, ""],
        [retDate, ""],
        [retDate, retHHMM],
      ],
      transport: order.TransportMode || "",
    };
  };

  return (
    <div
      className="mo-page mission-a4-sheet mission-page-2"
      style={{
        ...basePageStyle,
        padding: "10mm 10mm 10mm 10mm",
        pageBreakAfter: "avoid",
        breakAfter: "avoid",
        pageBreakInside: "avoid",
        breakInside: "avoid",
      }}
    >
      {/* Top Centered Annex Heading */}
      <div
        style={{
          textAlign: "center",
          fontWeight: 700,
          fontSize: "16pt",
          lineHeight: 1.15,
          marginBottom: "2mm",
        }}
      >
        ملحق (تابع)
      </div>

      {/* Full-Width, Full-Height Bordered Outer Frame */}
      <div
        style={{
          width: "100%",
          height: "calc(297mm - 28.5mm)",
          border: `1.5px solid ${INK}`,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Row 0: خانة مخصصة للتأشيرات (1) */}
        <div
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.5mm 3mm 2mm 3mm",
            height: "22mm",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ textAlign: "center", fontWeight: 700, fontSize: "15pt", lineHeight: 1.15 }}>
            خانة مخصصة للتأشيرات (1)
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontWeight: 700,
              fontSize: "15pt",
              lineHeight: 1.15,
              paddingLeft: "26mm",
            }}
          >
            <span>تاريخ ووقت الوصول:</span>
            <span>تاريخ ووقت الخروج:</span>
          </div>
        </div>

        {/* Row 1: التسبيق المالي */}
        <div
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.5mm 3mm 2mm 3mm",
            fontSize: "14.5pt",
            lineHeight: 1.25,
            display: "flex",
            flexDirection: "column",
            gap: "2.2mm",
          }}
        >
          <div>
            <div>تسبيق محصل عند الذهاب – حصل على المبلغ:</div>
            <div style={{ borderBottom: `1px dotted ${INK}`, height: "3.2mm", width: "100%" }} />
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: "4px" }}>
            <span style={{ whiteSpace: "nowrap" }}>
              بعنوان أن تسبيق تبعا لكشف الحساب رقم:
            </span>
            <Page2Dotted flex={1} />
            <span style={{ whiteSpace: "nowrap" }}>لهذا اليوم.</span>
            <Page2Dotted flex={0.95} />
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: "4px", width: "56%" }}>
            <span style={{ whiteSpace: "nowrap" }}>بـ:</span>
            <Page2Dotted flex={1} />
            <span style={{ whiteSpace: "nowrap" }}>في:</span>
            <Page2Dotted flex={1} />
          </div>
        </div>

        {/* Row 2: تنفيذ التنقل Bar */}
        <div
          style={{
            borderBottom: `1px solid ${INK}`,
            textAlign: "center",
            fontWeight: 700,
            fontSize: "15pt",
            lineHeight: 1.15,
            padding: "0.8mm 0",
          }}
        >
          تنفيذ التنقل
        </div>

        {/* Rows 3–7: 10-Column Travel Execution Grid */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
            color: INK,
          }}
        >
          <colgroup>
            {GRID_COL_WIDTHS.map((w, idx) => (
              <col key={idx} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr style={{ height: "7.5mm" }}>
              <th
                rowSpan={2}
                style={{
                  ...gridCellBase,
                  borderTop: "none",
                  borderRight: "none",
                  fontWeight: 700,
                  fontSize: "15pt",
                }}
              >
                الوجهات
              </th>
              <th
                colSpan={8}
                style={{
                  ...gridCellBase,
                  borderTop: "none",
                  fontWeight: 700,
                  fontSize: "15pt",
                }}
              >
                التواريخ - الساعات
              </th>
              <th
                rowSpan={2}
                style={{
                  ...gridCellBase,
                  borderTop: "none",
                  borderLeft: "none",
                  fontWeight: 700,
                  fontSize: "15pt",
                }}
              >
                وسيلة النقل
              </th>
            </tr>
            <tr style={{ height: "11mm" }}>
              {[
                "الذهاب من الموقع",
                "الوصول إلى الوجهة",
                "العودة إلى الموقع",
                "الوصول إلى الموقع",
              ].map((subHeader) => (
                <th
                  key={subHeader}
                  colSpan={2}
                  style={{
                    ...gridCellBase,
                    fontWeight: 700,
                    fontSize: "14pt",
                    lineHeight: 1.05,
                    padding: "1px 3px",
                  }}
                >
                  {subHeader}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2].map((rowIdx) => {
              const rv = getRowValues(rowIdx);
              return (
                <tr key={rowIdx} style={{ height: rowHeights[rowIdx] }}>
                  {/* Col 1: الوجهات (من / إلى) */}
                  <td
                    style={{
                      ...gridCellBase,
                      borderRight: "none",
                      textAlign: "right",
                      verticalAlign: "middle",
                      padding: "1.5mm 2mm",
                      fontSize: "13.5pt",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: "3px",
                        marginBottom: "2mm",
                      }}
                    >
                      <span style={{ whiteSpace: "nowrap" }}>من:</span>
                      <span
                        style={{
                          flex: 1,
                          borderBottom: rv?.from ? "none" : `1px dotted ${INK}`,
                          fontWeight: 400,
                          lineHeight: 1.05,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                        }}
                      >
                        {rv?.from || ""}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: "3px" }}>
                      <span style={{ whiteSpace: "nowrap" }}>إلى:</span>
                      <span
                        style={{
                          flex: 1,
                          borderBottom: rv?.to ? "none" : `1px dotted ${INK}`,
                          fontWeight: 400,
                          lineHeight: 1.05,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                        }}
                      >
                        {rv?.to || ""}
                      </span>
                    </div>
                  </td>

                  {/* Cols 2–9: 4 pairs of [Vertical Date, Horizontal Pure HH:MM] */}
                  {[0, 1, 2, 3].map((pairIdx) => {
                    const dateVal = rv?.pairs?.[pairIdx]?.[0] || "";
                    const timeVal = rv?.pairs?.[pairIdx]?.[1] || "";
                    return (
                      <React.Fragment key={pairIdx}>
                        <td style={{ ...gridCellBase, padding: "1px 0" }}>
                          <VerticalDate value={dateVal} />
                        </td>
                        <td
                          style={{
                            ...gridCellBase,
                            fontSize: "13.5pt",
                            fontWeight: 400,
                          }}
                        >
                          {timeVal ? <Ltr weight={400}>{timeVal}</Ltr> : ""}
                        </td>
                      </React.Fragment>
                    );
                  })}

                  {/* Col 10: وسيلة النقل */}
                  <td
                    style={{
                      ...gridCellBase,
                      borderLeft: "none",
                      fontSize: "14.5pt",
                      fontWeight: 400,
                    }}
                  >
                    {rv?.transport || ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Row 8: مجموع مدة التنقل */}
        <div
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.2mm 3mm",
            fontSize: "14.5pt",
            display: "flex",
            alignItems: "baseline",
            gap: "5px",
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>مجموع مدة التنقل:</span>
          <Page2Dotted flex={1.1} />
          <span style={{ whiteSpace: "nowrap" }}>أيام:</span>
          <Page2Dotted flex={0.9} />
          <span style={{ whiteSpace: "nowrap" }}>ساعات:</span>
          <Page2Dotted flex={1.1} />
        </div>

        {/* Row 9: عدد الليالي في ضيافة المصلحة المستقبلة */}
        <div
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.2mm 3mm",
            fontSize: "14.5pt",
            display: "flex",
            alignItems: "baseline",
            gap: "5px",
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>
            عدد الليالي في ضيافة المصلحة المستقبلة:
          </span>
          <Page2Dotted flex={1} />
        </div>

        {/* Row 10: Flex-Fill Bottom Cell — Attestations, Signatures & Pinned Footnotes */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            padding: "2mm 3mm 2mm 3mm",
            minHeight: 0,
          }}
        >
          {/* Side-by-Side Attestations */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "8mm",
              fontSize: "14.5pt",
              lineHeight: 1.35,
            }}
          >
            {/* Right Column: Employee Attestation (2) */}
            <div style={{ flex: 1.15, display: "flex", flexDirection: "column", gap: "1.2mm" }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: "4px" }}>
                <span style={{ whiteSpace: "nowrap" }}>
                  ـ إن <sup style={{ fontSize: "9.5pt" }}>(2)</sup> السيد/السيدة:
                </span>
                <Page2Dotted flex={1}>{prefill ? name : ""}</Page2Dotted>
              </div>
              <div style={{ paddingRight: "3mm" }}>يشهد بصحة البيانات المسجلة أعلاه</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "4px", marginTop: "0.8mm" }}>
                <span style={{ whiteSpace: "nowrap" }}>بـ:</span>
                <Page2Dotted flex={0.9}>{prefill ? attestationCity : ""}</Page2Dotted>
                <span style={{ whiteSpace: "nowrap" }}>في:</span>
                <Page2Dotted flex={1.1} />
              </div>
              <div style={{ textAlign: "center", marginTop: "4.5mm", fontSize: "14.5pt" }}>
                الإمضاء
              </div>
            </div>

            {/* Left Column: Host Authority Attestation (3) */}
            <div style={{ flex: 0.95, display: "flex", flexDirection: "column", gap: "1.2mm" }}>
              <div>
                ـ يثبت <sup style={{ fontSize: "9.5pt" }}>(3)</sup> حقيقة الخدمة وصحة
              </div>
              <div style={{ paddingRight: "4mm" }}>المعلومات المسجلة أعلاه</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "4px", marginTop: "0.8mm" }}>
                <span style={{ whiteSpace: "nowrap" }}>حرر بـ:</span>
                <Page2Dotted flex={0.9} />
                <span style={{ whiteSpace: "nowrap" }}>في:</span>
                <Page2Dotted flex={1.1} />
              </div>
              <div style={{ textAlign: "center", marginTop: "4.5mm", fontSize: "14.5pt" }}>
                الإمضاء
              </div>
            </div>
          </div>

          {/* Bottom-Right Footnotes Pinned Under Dashed Line */}
          <div
            style={{
              marginTop: "auto",
              fontSize: "12pt",
              lineHeight: 1.22,
              textAlign: "right",
            }}
          >
            <div style={{ fontFamily: "monospace", fontSize: "10pt", letterSpacing: "0.5px" }}>
              ------------------------
            </div>
            <div>
              <span style={{ fontWeight: 700 }}>(1):</span> الهيئة أو المصلحة المستقبلة.
            </div>
            <div>
              <span style={{ fontWeight: 700 }}>(2):</span> اسم ولقب المأمور بالمهمة.
            </div>
            <div>
              <span style={{ fontWeight: 700 }}>(3):</span> رئيس المصلحة أو الهيئة المستقبلة.
            </div>
            <div style={{ fontSize: "11pt" }}>(تشطب البيانات غير المفيدة)</div>
            <div>
              <span style={{ fontWeight: 700 }}>ملاحظة:</span> يجب على كل إدارة أو مؤسسة أو هيئة ملء
              الخانة المناسبة.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders Page 1, Page 2, or Both stacked (`viewMode`: 'both' | 'page1' | 'page2').
 * When printing (`viewMode` omitted / `'both'`), renders strictly 2 A4 sheets.
 */
export default function MissionOrderDocument({
  order = {},
  pageGap = 0,
  showShadow = false,
  viewMode = "both",
}) {
  const previewCardStyle = showShadow
    ? {
        boxShadow: "0 10px 28px rgba(15, 23, 42, 0.13)",
        border: "1px solid #cbd5e1",
        background: "#ffffff",
      }
    : null;

  const showPage1 = viewMode === "both" || viewMode === "page1";
  const showPage2 = viewMode === "both" || viewMode === "page2";

  return (
    <div
      className="mission-order-document"
      dir="rtl"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: pageGap,
        color: INK,
      }}
    >
      {showPage1 && (
        <div className="mission-sheet-wrapper" style={previewCardStyle}>
          <PageOne order={order} />
        </div>
      )}
      {showPage2 && (
        <div className="mission-sheet-wrapper" style={previewCardStyle}>
          <PageTwo order={order} />
        </div>
      )}
    </div>
  );
}
