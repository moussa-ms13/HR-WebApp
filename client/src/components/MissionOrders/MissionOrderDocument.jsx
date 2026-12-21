import React from "react";
import DocumentQrBadge from "../OfficialDocuments/DocumentQrBadge";
import { formatOfficialDateYMD } from "../OfficialDocuments/officialDocumentUtils";
import {
  extractPureTime,
  suggestAnnexDestination,
  buildMissionDaysList,
  parseMissionNotes,
  MAX_TRAVEL_GRID_DAYS,
} from "./missionOrderUtils";

/**
 * MissionOrderDocument — «أمر بمهمة / Ordre de Mission»
 * 100% Word- & Physical-Print-faithful 2-page A4 duplex template:
 *   - Offline local font: 'Sakkal Majalla' (15pt Bold static labels, 15pt Regular filled values)
 *   - Exact A4 geometry: 210mm × 297mm, Page 1 padding 13mm 10mm 10mm 10mm, Page 2 padding 10mm
 *   - Inline baseline dot leaders (.mo-dot-leader): dots sit strictly on the same baseline to the
 *     right and left of filled text — NEVER underlining text values.
 *   - Page 2 («ملحق (تابع)»): per-day travel rows, vertically merged «وسيلة النقل» column (rowSpan),
 *     support for both «داخل ولاية الشلف» and «من / إلى» destination modes, and permanently blank
 *     dotted «بـ: ........ في: ........» attestation lines.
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
 * Inline baseline dot-leader segment (.mo-dot-leader).
 * Empty flex item inside `align-items: baseline` aligns its 1px dotted bottom border
 * directly onto the Arabic script baseline without underlining adjacent text.
 */
const DotLeader = ({
  flex = 1,
  basis = null,
  minWidth = "8px",
  margin = "0 3px",
}) => (
  <span
    className="mo-dot-leader"
    aria-hidden="true"
    style={{
      flex: `${flex} 1 ${basis || minWidth}`,
      minWidth,
      height: 0,
      borderBottom: `1px dotted ${INK}`,
      margin,
      alignSelf: "baseline",
    }}
  />
);

/** Dynamic filled value rendered in Sakkal Majalla Regular (400) with ZERO underline. */
const ValueText = ({ children, fontSize = "15pt" }) => (
  <span
    className="mo-inline-value"
    style={{
      fontWeight: 400,
      fontSize,
      lineHeight: 1.12,
      color: INK,
      whiteSpace: "nowrap",
      borderBottom: "none",
      textDecoration: "none",
    }}
  >
    {children}
  </span>
);

/**
 * Inline baseline dotted field:
 * - When `hasValue` is true: `[.mo-dot-leader] [value (no underline)] [.mo-dot-leader]`
 * - When `hasValue` is false: single continuous `[.mo-dot-leader]`
 */
const InlineDottedField = ({
  hasValue,
  children,
  leadFlex = 1,
  trailFlex = 1,
  minDotWidth = "8px",
  emptyMinWidth = "14mm",
  dotMargin = "0 3px",
  fontSize = "15pt",
}) => {
  if (!hasValue) {
    return (
      <DotLeader
        flex={leadFlex + trailFlex}
        minWidth={emptyMinWidth}
        margin={dotMargin}
      />
    );
  }
  return (
    <>
      <DotLeader flex={leadFlex} minWidth={minDotWidth} margin={dotMargin} />
      <ValueText fontSize={fontSize}>{children}</ValueText>
      <DotLeader flex={trailFlex} minWidth={minDotWidth} margin={dotMargin} />
    </>
  );
};

const StaticLabel = ({ children, style = null }) => (
  <span
    style={{
      fontWeight: 700,
      fontSize: "15pt",
      lineHeight: 1.15,
      whiteSpace: "nowrap",
      color: INK,
      ...style,
    }}
  >
    {children}
  </span>
);

const Page1Row = ({ children }) => (
  <div
    className="mo-field-row"
    style={{
      display: "flex",
      alignItems: "baseline",
      width: "100%",
    }}
  >
    {children}
  </div>
);

/**
 * Top-right diagonal Algerian flag ribbon — exact Word XML geometry from «العبراوي عمر.docx»:
 * 50.82° slope, Green (#00B050) = 3.00mm, White gap (#FFFFFF) = 2.94mm, Red (#FF0000) = 3.39mm,
 * exiting the right A4 edge cleanly at y = 49.95mm (level with the «الرقم:» line), ZERO strokes.
 */
const FlagRibbon = () => (
  <svg
    className="mo-flag-ribbon"
    viewBox="0 0 60 60"
    width="60mm"
    height="60mm"
    stroke="none"
    strokeWidth="0"
    aria-hidden="true"
    style={{
      position: "absolute",
      top: 0,
      right: 0,
      width: "60mm",
      height: "60mm",
      pointerEvents: "none",
      zIndex: 2,
      overflow: "visible",
      stroke: "none",
      strokeWidth: 0,
      border: "none",
      outline: "none",
      boxShadow: "none",
      WebkitPrintColorAdjust: "exact",
      printColorAdjust: "exact",
    }}
  >
    {/* Exact Word XML stripes: 50.82 deg slope, Green=3.00mm, White gap=2.94mm, Red=3.39mm */}
    <polygon
      points="27.46,0 31.33,0 60,35.18 60,39.93"
      fill="#00B050"
      stroke="none"
      strokeWidth="0"
      style={{
        stroke: "none",
        strokeWidth: 0,
        border: "none",
        outline: "none",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    />
    <polygon
      points="23.67,0 27.46,0 60,39.93 60,44.58"
      fill="#FFFFFF"
      stroke="none"
      strokeWidth="0"
      style={{
        stroke: "none",
        strokeWidth: 0,
        border: "none",
        outline: "none",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    />
    <polygon
      points="19.29,0 23.67,0 60,44.58 60,49.95"
      fill="#FF0000"
      stroke="none"
      strokeWidth="0"
      style={{
        stroke: "none",
        strokeWidth: 0,
        border: "none",
        outline: "none",
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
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
  const orderNum = String(order.OrderNumber || "").trim();
  const issuer = String(order.IssuerTitle || "").trim();
  const name = String(order.EmployeeFullName || "").trim();
  const rank = String(order.EmployeeRankSnapshot || "").trim();
  const unit = String(order.EmployeeUnitSnapshot || "").trim();
  const depLoc = String(order.DepartureLocation || "").trim();
  const dest = String(order.Destination || "").trim();
  const subject = String(order.MissionSubject || "").trim();
  const transport = String(order.TransportMode || "").trim();
  const depDate = ymd(order.DepartureDate);
  const retDate = ymd(order.ReturnDate);
  const issueDate = ymd(order.IssueDate);
  const idDoc = String(order.IdDocument || "").trim();
  const idDate = ymd(order.IdDocumentDate);
  const idPlace = String(order.IdDocumentPlace || "").trim();
  const depTime = String(order.DepartureTime || "").trim();
  const retTime = String(order.ReturnTime || "").trim();

  return (
    <div
      className="mo-page mission-a4-sheet mission-page-1"
      style={{
        ...basePageStyle,
        padding: "7mm 10mm 10mm 10mm",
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
            lineHeight: 1.18,
            textDecoration: "underline",
            textUnderlineOffset: "3px",
            marginTop: "0.4mm",
          }}
        >
          République Algérienne Démocratique et Populaire
        </div>
      </div>

      {/* Right Ministry Hierarchy (finishing ~49.8mm from top, level with ribbon exit at 49.95mm) + Left QR Badge */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginTop: "2.5mm",
          position: "relative",
          zIndex: 1,
        }}
      >
        <div
          style={{
            fontWeight: 700,
            fontSize: "15pt",
            lineHeight: 1.25,
            paddingRight: "4mm",
          }}
        >
          <div style={{ paddingRight: "13mm" }}>وزارة المالية</div>
          <div style={{ paddingRight: "6mm" }}>المديرية العامة للأملاك الوطنية</div>
          <div>المديرية الجهوية للأملاك الوطنية بالشلف</div>
          <div
            className="mo-field-row"
            style={{ display: "flex", alignItems: "baseline", width: "100%" }}
          >
            <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>الرقم:</span>
            <InlineDottedField
              hasValue={Boolean(orderNum)}
              leadFlex={1}
              trailFlex={1}
              minDotWidth="4mm"
              emptyMinWidth="18mm"
              dotMargin="0 2px"
            >
              <Ltr weight={400}>{orderNum}</Ltr>
            </InlineDottedField>
            <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>/م.ج.أ.و.ش/</span>
            <span style={{ fontWeight: 400, whiteSpace: "nowrap" }}>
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
      <div style={{ textAlign: "center", marginTop: "6mm", marginBottom: "8mm" }}>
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

      {/* Page 1 Form Rows (15pt Bold Static Labels + Inline Baseline Dots + 15pt Regular Values) */}
      <div style={{ display: "flex", flexDirection: "column", gap: "5.4mm" }}>
        {/* 1. إن السيد(ة) */}
        <Page1Row>
          <StaticLabel>إن السيد(ة):</StaticLabel>
          <InlineDottedField hasValue={Boolean(issuer)}>{issuer}</InlineDottedField>
        </Page1Row>

        {/* 2. يأمر السيد(ة) */}
        <Page1Row>
          <StaticLabel>يأمر السيد(ة):</StaticLabel>
          <InlineDottedField hasValue={Boolean(name)}>{name}</InlineDottedField>
        </Page1Row>

        {/* 3. المنصب + التابع(ة) */}
        <Page1Row>
          <StaticLabel>المنصب:</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(rank)}
            leadFlex={1}
            trailFlex={1}
            minDotWidth="6px"
          >
            {rank}
          </InlineDottedField>
          <StaticLabel style={{ marginRight: "4px" }}>التابع (ة):</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(unit)}
            leadFlex={1.1}
            trailFlex={1.1}
            minDotWidth="6px"
          >
            {unit}
          </InlineDottedField>
        </Page1Row>

        {/* 4. بالذهاب في مهمة من + إلى */}
        <Page1Row>
          <StaticLabel>بالذهاب في مهمة من:</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(depLoc)}
            leadFlex={0.35}
            trailFlex={0.35}
            minDotWidth="4px"
            dotMargin="0 2px"
          >
            {depLoc}
          </InlineDottedField>
          <StaticLabel style={{ marginRight: "4px" }}>إلى:</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(dest)}
            leadFlex={1.3}
            trailFlex={1.3}
            minDotWidth="8px"
          >
            {dest}
          </InlineDottedField>
        </Page1Row>

        {/* 5. الموضوع الكامل للمهمة */}
        <Page1Row>
          <StaticLabel>الموضوع الكامل للمهمة:</StaticLabel>
          <InlineDottedField hasValue={Boolean(subject)}>{subject}</InlineDottedField>
        </Page1Row>

        {/* 6. وسائل النقل */}
        <Page1Row>
          <StaticLabel>وسائل النقل:</StaticLabel>
          <InlineDottedField hasValue={Boolean(transport)}>
            {transport}
          </InlineDottedField>
        </Page1Row>

        {/* 7. تاريخ الذهاب */}
        <Page1Row>
          <StaticLabel>تاريخ الذهاب:</StaticLabel>
          {depDate && depTime ? (
            <>
              <DotLeader flex={1.1} />
              <ValueText>
                <Ltr weight={400}>{depDate}</Ltr>
              </ValueText>
              <DotLeader flex={0.75} />
              <ValueText>{depTime}</ValueText>
              <DotLeader flex={1.1} />
            </>
          ) : (
            <InlineDottedField hasValue={Boolean(depDate || depTime)}>
              {depDate ? <Ltr weight={400}>{depDate}</Ltr> : depTime}
            </InlineDottedField>
          )}
        </Page1Row>

        {/* 8. تاريخ الرجوع */}
        <Page1Row>
          <StaticLabel>تاريخ الرجوع:</StaticLabel>
          {retDate && retTime ? (
            <>
              <DotLeader flex={1.1} />
              <ValueText>
                <Ltr weight={400}>{retDate}</Ltr>
              </ValueText>
              <DotLeader flex={0.75} />
              <ValueText>{retTime}</ValueText>
              <DotLeader flex={1.1} />
            </>
          ) : (
            <InlineDottedField hasValue={Boolean(retDate || retTime)}>
              {retDate ? <Ltr weight={400}>{retDate}</Ltr> : retTime}
            </InlineDottedField>
          )}
        </Page1Row>

        {/* 9. يرجى من السلطات... [dots] [Regular Name] [short dots] [BOLD في أداء مهمته(ها)] [dots] */}
        <Page1Row>
          <StaticLabel>
            يرجى من السلطات المدنية والعسكرية أن تسهل للسيد (ة):
          </StaticLabel>
          {name ? (
            <>
              <DotLeader flex={0.85} basis="16mm" minWidth="6px" />
              <ValueText>{name}</ValueText>
              <DotLeader flex={0.55} basis="10mm" minWidth="6px" />
              <StaticLabel>في أداء مهمته(ها)</StaticLabel>
              <DotLeader flex={1.5} basis="18mm" minWidth="6px" />
            </>
          ) : (
            <>
              <DotLeader flex={1.3} basis="18mm" minWidth="12mm" />
              <StaticLabel>في أداء مهمته(ها)</StaticLabel>
              <DotLeader flex={0.8} basis="14mm" minWidth="10mm" />
            </>
          )}
        </Page1Row>

        {/* 10. وثيقة الهوية + المسلمة في + بـ */}
        <Page1Row>
          <StaticLabel>وثيقة الهوية:</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(idDoc)}
            leadFlex={1.15}
            trailFlex={1.15}
          >
            {idDoc}
          </InlineDottedField>
          <StaticLabel style={{ marginRight: "4px" }}>المسلمة في:</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(idDate)}
            leadFlex={0.95}
            trailFlex={0.95}
          >
            <Ltr weight={400}>{idDate}</Ltr>
          </InlineDottedField>
          <StaticLabel style={{ marginRight: "4px" }}>بـ:</StaticLabel>
          <InlineDottedField
            hasValue={Boolean(idPlace)}
            leadFlex={0.9}
            trailFlex={0.9}
          >
            {idPlace}
          </InlineDottedField>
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
  "24.24%", // Col 10: وسيلة النقل (مدمجة عمودياً على كامل الأسطر)
];

const gridCellBase = {
  border: `1px solid ${INK}`,
  padding: "1px 2px",
  textAlign: "center",
  verticalAlign: "middle",
  color: INK,
};

/** Bottom-to-top vertical rotated date matching Word `btLr` cell text direction. */
const VerticalDate = ({ value, fontSize = "13.5pt" }) => {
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
          fontSize,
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

function getGridScaleForRowCount(totalRows) {
  if (totalRows <= 3) {
    return { rowHeight: "22mm", vDateSize: "13.5pt", cellFontSize: "13.5pt", emptyGap: "2mm" };
  }
  if (totalRows === 4) {
    return { rowHeight: "18mm", vDateSize: "12.5pt", cellFontSize: "13pt", emptyGap: "1.5mm" };
  }
  if (totalRows === 5) {
    return { rowHeight: "16mm", vDateSize: "12pt", cellFontSize: "12.5pt", emptyGap: "1.2mm" };
  }
  if (totalRows === 6) {
    return { rowHeight: "14.2mm", vDateSize: "11pt", cellFontSize: "12pt", emptyGap: "1mm" };
  }
  return { rowHeight: "12.5mm", vDateSize: "10.5pt", cellFontSize: "11.5pt", emptyGap: "0.8mm" };
}

function PageTwo({ order }) {
  const prefill = Boolean(order.PrefillTravelGrid);
  const name = String(order.EmployeeFullName || "").trim();
  const empProvince = order.Employee?.Province || order.employee?.Province || "";
  const parsedNotes = parseMissionNotes(order.Notes);
  const suggested = suggestAnnexDestination(
    order.DepartureLocation,
    order.Destination,
    empProvince
  );

  const destMode =
    order.AnnexDestMode === "direct" || order.AnnexDestMode === "pair"
      ? order.AnnexDestMode
      : parsedNotes.annex.mode || suggested.mode;

  const directLabel =
    String(order.AnnexDirectLabel ?? parsedNotes.annex.direct ?? "").trim() ||
    suggested.directLabel ||
    "داخل ولاية الشلف";

  const shortFrom =
    String(order.AnnexShortFrom ?? parsedNotes.annex.from ?? "").trim() ||
    suggested.from ||
    "الشلف";

  const shortTo =
    String(order.AnnexShortTo ?? parsedNotes.annex.to ?? "").trim() ||
    suggested.to;

  const depHHMM = extractPureTime(order.DepartureTime);
  const retHHMM = extractPureTime(order.ReturnTime);

  const { days: rawDays } = prefill
    ? buildMissionDaysList(order.DepartureDate, order.ReturnDate, MAX_TRAVEL_GRID_DAYS)
    : { days: [] };

  const fallbackDay = ymd(order.DepartureDate);
  const activeDays = prefill
    ? rawDays.length > 0
      ? rawDays
      : fallbackDay
      ? [fallbackDay]
      : []
    : [];

  // Always render at least 3 rows; scale up cleanly to 4..7 rows for multi-day missions
  const totalRows = Math.max(3, activeDays.length);
  const scale = getGridScaleForRowCount(totalRows);

  const travelRows = Array.from({ length: totalRows }, (_, rowIdx) => {
    const dayDate = rowIdx < activeDays.length ? activeDays[rowIdx] : "";
    if (!dayDate) return null;
    return {
      dayDate,
      // 4 travel stages: [الذهاب من الموقع, الوصول إلى الوجهة, العودة إلى الموقع, الوصول إلى الموقع]
      pairs: [
        [dayDate, depHHMM],
        [dayDate, ""],
        [dayDate, ""],
        [dayDate, retHHMM],
      ],
    };
  });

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
            height: "21.5mm",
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

        {/* Row 1: التسبيق المالي (Inline Baseline Dots) */}
        <div
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.5mm 3mm 2mm 3mm",
            fontSize: "14.5pt",
            lineHeight: 1.25,
            display: "flex",
            flexDirection: "column",
            gap: "2mm",
          }}
        >
          <div className="mo-field-row" style={{ display: "flex", alignItems: "baseline", width: "100%" }}>
            <span style={{ whiteSpace: "nowrap" }}>
              تسبيق محصل عند الذهاب – حصل على المبلغ:
            </span>
            <DotLeader flex={1} />
          </div>
          <div className="mo-field-row" style={{ display: "flex", alignItems: "baseline", width: "100%" }}>
            <span style={{ whiteSpace: "nowrap" }}>
              بعنوان أن تسبيق تبعا لكشف الحساب رقم:
            </span>
            <DotLeader flex={1} />
            <span style={{ whiteSpace: "nowrap" }}>لهذا اليوم.</span>
            <DotLeader flex={0.95} />
          </div>
          <div className="mo-field-row" style={{ display: "flex", alignItems: "baseline", width: "58%" }}>
            <span style={{ whiteSpace: "nowrap" }}>بـ:</span>
            <DotLeader flex={1} />
            <span style={{ whiteSpace: "nowrap" }}>في:</span>
            <DotLeader flex={1} />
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

        {/* Rows 3+: 10-Column Travel Execution Grid */}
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
            <tr style={{ height: "7.8mm" }}>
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
                  padding: "2px 4px",
                  lineHeight: 1.3,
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
            {travelRows.map((rv, rowIdx) => (
              <tr key={rowIdx} style={{ height: scale.rowHeight }}>
                {/* Col 1: الوجهات */}
                <td
                  style={{
                    ...gridCellBase,
                    borderRight: "none",
                    textAlign: rv && destMode === "direct" ? "center" : "right",
                    verticalAlign: "middle",
                    padding: "1mm 2mm",
                    fontSize: scale.cellFontSize,
                  }}
                >
                  {rv ? (
                    destMode === "direct" ? (
                      <div
                        style={{
                          textAlign: "center",
                          fontWeight: 400,
                          lineHeight: 1.18,
                          wordBreak: "keep-all",
                        }}
                      >
                        {directLabel}
                      </div>
                    ) : (
                      <>
                        <div
                          className="mo-field-row"
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            width: "100%",
                            marginBottom: scale.emptyGap,
                          }}
                        >
                          <span style={{ whiteSpace: "nowrap" }}>من:</span>
                          {shortFrom ? (
                            <span
                              style={{
                                marginRight: "3px",
                                fontWeight: 400,
                                lineHeight: 1.1,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                              }}
                            >
                              {shortFrom}
                            </span>
                          ) : (
                            <DotLeader flex={1} minWidth="6px" margin="0 2px" />
                          )}
                        </div>
                        <div
                          className="mo-field-row"
                          style={{ display: "flex", alignItems: "baseline", width: "100%" }}
                        >
                          <span style={{ whiteSpace: "nowrap" }}>إلى:</span>
                          {shortTo ? (
                            <span
                              style={{
                                marginRight: "3px",
                                fontWeight: 400,
                                lineHeight: 1.1,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                              }}
                            >
                              {shortTo}
                            </span>
                          ) : (
                            <DotLeader flex={1} minWidth="6px" margin="0 2px" />
                          )}
                        </div>
                      </>
                    )
                  ) : (
                    <>
                      <div
                        className="mo-field-row"
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          width: "100%",
                          marginBottom: scale.emptyGap,
                        }}
                      >
                        <span style={{ whiteSpace: "nowrap" }}>من:</span>
                        <DotLeader flex={1} minWidth="6px" margin="0 2px" />
                      </div>
                      <div
                        className="mo-field-row"
                        style={{ display: "flex", alignItems: "baseline", width: "100%" }}
                      >
                        <span style={{ whiteSpace: "nowrap" }}>إلى:</span>
                        <DotLeader flex={1} minWidth="6px" margin="0 2px" />
                      </div>
                    </>
                  )}
                </td>

                {/* Cols 2–9: 4 pairs of [Vertical Date, Horizontal Pure HH:MM] */}
                {[0, 1, 2, 3].map((pairIdx) => {
                  const dateVal = rv?.pairs?.[pairIdx]?.[0] || "";
                  const timeVal = rv?.pairs?.[pairIdx]?.[1] || "";
                  return (
                    <React.Fragment key={pairIdx}>
                      <td style={{ ...gridCellBase, padding: "1px 0" }}>
                        <VerticalDate value={dateVal} fontSize={scale.vDateSize} />
                      </td>
                      <td
                        style={{
                          ...gridCellBase,
                          fontSize: scale.cellFontSize,
                          fontWeight: 400,
                        }}
                      >
                        {timeVal ? <Ltr weight={400}>{timeVal}</Ltr> : ""}
                      </td>
                    </React.Fragment>
                  );
                })}

                {/* Col 10: وسيلة النقل — Merged Vertically Across ALL Rows (Row 0 ONLY) */}
                {rowIdx === 0 && (
                  <td
                    rowSpan={totalRows}
                    className="mo-merged-transport-cell"
                    style={{
                      ...gridCellBase,
                      borderLeft: "none",
                      verticalAlign: "middle",
                      textAlign: "center",
                      fontSize: "14.5pt",
                      fontWeight: 400,
                      padding: "2mm",
                    }}
                  >
                    {prefill ? order.TransportMode || "" : ""}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Row 8: مجموع مدة التنقل */}
        <div
          className="mo-field-row"
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.2mm 3mm",
            fontSize: "14.5pt",
            display: "flex",
            alignItems: "baseline",
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>مجموع مدة التنقل:</span>
          <DotLeader flex={1.1} />
          <span style={{ whiteSpace: "nowrap" }}>أيام:</span>
          <DotLeader flex={0.9} />
          <span style={{ whiteSpace: "nowrap" }}>ساعات:</span>
          <DotLeader flex={1.1} />
        </div>

        {/* Row 9: عدد الليالي في ضيافة المصلحة المستقبلة */}
        <div
          className="mo-field-row"
          style={{
            borderBottom: `1px solid ${INK}`,
            padding: "1.2mm 3mm",
            fontSize: "14.5pt",
            display: "flex",
            alignItems: "baseline",
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>
            عدد الليالي في ضيافة المصلحة المستقبلة:
          </span>
          <DotLeader flex={1} />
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
              lineHeight: 1.32,
            }}
          >
            {/* Right Column: Employee Attestation (2) */}
            <div style={{ flex: 1.15, display: "flex", flexDirection: "column", gap: "1.1mm" }}>
              <div
                className="mo-field-row"
                style={{ display: "flex", alignItems: "baseline", width: "100%" }}
              >
                <span style={{ whiteSpace: "nowrap" }}>
                  – إن <sup style={{ fontSize: "9.5pt" }}>(2)</sup> السيد/السيدة:
                </span>
                <InlineDottedField
                  hasValue={Boolean(prefill && name)}
                  fontSize="14.5pt"
                >
                  {prefill ? name : ""}
                </InlineDottedField>
              </div>
              <div style={{ paddingRight: "3mm" }}>يشهد بصحة البيانات المسجلة أعلاه</div>
              {/* ALWAYS BLANK per official standard — never prefill الشلف or any city */}
              <div
                className="mo-field-row"
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  width: "100%",
                  marginTop: "0.8mm",
                }}
              >
                <span style={{ whiteSpace: "nowrap" }}>بـ:</span>
                <DotLeader flex={0.95} />
                <span style={{ whiteSpace: "nowrap" }}>في:</span>
                <DotLeader flex={1.05} />
              </div>
              <div
                style={{
                  textAlign: "center",
                  marginTop: totalRows >= 6 ? "2mm" : "4mm",
                  fontSize: "14.5pt",
                }}
              >
                الإمضاء
              </div>
            </div>

            {/* Left Column: Host Authority Attestation (3) */}
            <div style={{ flex: 0.95, display: "flex", flexDirection: "column", gap: "1.1mm" }}>
              <div>
                – يثبت <sup style={{ fontSize: "9.5pt" }}>(3)</sup> حقيقة الخدمة وصحة
              </div>
              <div style={{ paddingRight: "4mm" }}>المعلومات المسجلة أعلاه</div>
              <div
                className="mo-field-row"
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  width: "100%",
                  marginTop: "0.8mm",
                }}
              >
                <span style={{ whiteSpace: "nowrap" }}>حرر بـ:</span>
                <DotLeader flex={0.95} />
                <span style={{ whiteSpace: "nowrap" }}>في:</span>
                <DotLeader flex={1.05} />
              </div>
              <div
                style={{
                  textAlign: "center",
                  marginTop: totalRows >= 6 ? "2mm" : "4mm",
                  fontSize: "14.5pt",
                }}
              >
                الإمضاء
              </div>
            </div>
          </div>

          {/* Bottom-Right Footnotes Pinned Under Dashed Line */}
          <div
            style={{
              marginTop: "auto",
              fontSize: "12pt",
              lineHeight: 1.2,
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
