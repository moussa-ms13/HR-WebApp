import React from "react";
import DocumentQrBadge from "../OfficialDocuments/DocumentQrBadge";
import { formatOfficialDateYMD } from "../OfficialDocuments/officialDocumentUtils";

/**
 * MissionOrderDocument — «أمر بمهمة / Ordre de Mission»
 * Pixel-faithful 2-page A4 duplex document:
 *   Page 1 (الوجه الأول): the mission order itself.
 *   Page 2 (الوجه الثاني): «ملحق (تابع)» visas / advance / travel execution grid / attestations.
 * Pure #000 ink, RTL, print-color-adjust exact. Each sheet is exactly 210mm × 297mm.
 */

const INK = "#000000";
const ARABIC_FONT = "'Traditional Arabic', 'Amiri', 'Times New Roman', serif";
const LATIN_SERIF = "'Times New Roman', Times, Georgia, serif";
const DOTS = "..............................";

const sheetStyle = {
  position: "relative",
  width: "210mm",
  height: "297mm",
  boxSizing: "border-box",
  overflow: "hidden",
  background: "#ffffff",
  color: INK,
  fontFamily: ARABIC_FONT,
  direction: "rtl",
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact",
  display: "flex",
  flexDirection: "column",
};

/** LTR-isolated token (dates, numbers, codes) with no bidi collisions. */
const Ltr = ({ children, bold = false }) => (
  <span
    dir="ltr"
    style={{ unicodeBidi: "isolate", whiteSpace: "nowrap", display: "inline", fontWeight: bold ? 700 : "inherit" }}
  >
    {children}
  </span>
);

const ymd = (value) => {
  const out = formatOfficialDateYMD(value, "");
  return out || "";
};

/** Label (bold) + dotted underlined value that stretches to fill the row. */
const FieldLine = ({ label, children, minWidth = 0 }) => (
  <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", flex: 1, minWidth }}>
    <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{label}</span>
    <span
      style={{
        flex: 1,
        borderBottom: `1px dotted ${INK}`,
        textAlign: "center",
        paddingBottom: "1px",
        minHeight: "1.4em",
        lineHeight: 1.35,
      }}
    >
      {children}
    </span>
  </div>
);

const Row = ({ children, style }) => (
  <div style={{ display: "flex", alignItems: "flex-end", gap: "14px", ...style }}>{children}</div>
);

/** Corner diagonal Algerian flag ribbon (Red inner / White middle / Green outer) pinned to top-right corner of Page 1 — strictly zero strokes/borders. */
const FlagRibbon = () => (
  <svg
    className="mission-flag-ribbon"
    width="42mm"
    height="42mm"
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    stroke="none"
    strokeWidth={0}
    style={{
      position: "absolute",
      top: 0,
      right: 0,
      zIndex: 0,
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
  const name = order.EmployeeFullName || "";
  const depDate = ymd(order.DepartureDate);
  const retDate = ymd(order.ReturnDate);
  const issueDate = ymd(order.IssueDate);
  const idDate = ymd(order.IdDocumentDate);

  return (
    <div
      className="mission-a4-sheet mission-page-1"
      style={{
        ...sheetStyle,
        padding: "12mm 17mm 14mm 17mm",
        fontSize: "13.5pt",
        pageBreakAfter: "always",
        breakAfter: "page",
        pageBreakInside: "avoid",
        breakInside: "avoid",
      }}
    >
      <FlagRibbon />

      {/* Republic header */}
      <div style={{ textAlign: "center", position: "relative", zIndex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: "15pt", lineHeight: 1.5 }}>الجمهورية الجزائرية الديمقراطية الشعبية</div>
        <div
          dir="ltr"
          style={{ fontFamily: LATIN_SERIF, fontSize: "11.5pt", textDecoration: "underline", textUnderlineOffset: "2px", lineHeight: 1.6 }}
        >
          République Algérienne Démocratique et Populaire
        </div>
      </div>

      {/* Ministry hierarchy (right) + QR (left) */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: "5mm", position: "relative", zIndex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: "12.5pt", lineHeight: 1.75 }}>
          <div>وزارة المالية</div>
          <div>المديرية العامة للأملاك الوطنية</div>
          <div>المديرية الجهوية للأملاك الوطنية بالشلف</div>
          <div>
            الرقم:{" "}
            <Ltr bold>{order.OrderNumber || "........"}</Ltr>
            {" "}/م.ج.أ.و.ش/{" "}
            <Ltr bold>{order.OrderYear || "......"}</Ltr>
          </div>
        </div>
        <DocumentQrBadge payload={buildMissionOrderQrPayload(order)} referenceCode={order.VerificationCode || ""} size={80} />
      </div>

      {/* Title */}
      <div style={{ textAlign: "center", marginTop: "5mm", marginBottom: "8mm" }}>
        <div style={{ fontWeight: 700, fontSize: "32pt", lineHeight: 1.15, letterSpacing: 0 }}>أمـــر بمهـمـــة</div>
        <div
          dir="ltr"
          style={{
            display: "inline-block",
            fontFamily: LATIN_SERIF,
            fontWeight: 700,
            fontSize: "23pt",
            lineHeight: 1.2,
            borderBottom: `2.5px solid ${INK}`,
            paddingBottom: "1px",
          }}
        >
          Ordre de Mission
        </div>
      </div>

      {/* Body */}
      <div style={{ display: "flex", flexDirection: "column", gap: "6.2mm" }}>
        <Row><FieldLine label="إن السيد(ة):">{order.IssuerTitle}</FieldLine></Row>
        <Row><FieldLine label="يأمر السيد(ة):">{name}</FieldLine></Row>
        <Row>
          <FieldLine label="المنصب:">{order.EmployeeRankSnapshot}</FieldLine>
          <FieldLine label="التابع (ة):">{order.EmployeeUnitSnapshot}</FieldLine>
        </Row>
        <Row>
          <FieldLine label="بالذهاب في مهمة من:">{order.DepartureLocation}</FieldLine>
          <FieldLine label="إلى:">{order.Destination}</FieldLine>
        </Row>
        <Row><FieldLine label="الموضوع الكامل للمهمة:">{order.MissionSubject}</FieldLine></Row>
        <Row><FieldLine label="وسائل النقل:">{order.TransportMode}</FieldLine></Row>
        <Row>
          <FieldLine label="تاريخ الذهاب:">
            {depDate ? <Ltr>{depDate}</Ltr> : ""}
            {order.DepartureTime ? <>{"   "}<span style={{ marginRight: "10mm" }}>{order.DepartureTime}</span></> : null}
          </FieldLine>
        </Row>
        <Row>
          <FieldLine label="تاريخ الرجوع:">
            {retDate ? <Ltr>{retDate}</Ltr> : ""}
            {order.ReturnTime ? <>{"   "}<span style={{ marginRight: "10mm" }}>{order.ReturnTime}</span></> : null}
          </FieldLine>
        </Row>
        <Row>
          <FieldLine label="يرجى من السلطات المدنية والعسكرية أن تسهل للسيد (ة):">
            {name ? `${name} في أداء مهمته(ها)` : ""}
          </FieldLine>
        </Row>
        <Row>
          <FieldLine label="وثيقة الهوية:">{order.IdDocument || ""}</FieldLine>
          <FieldLine label="المسلمة في:">{idDate ? <Ltr>{idDate}</Ltr> : ""}</FieldLine>
          <FieldLine label="بـ:">{order.IdDocumentPlace || ""}</FieldLine>
        </Row>
      </div>

      {/* Signature (bottom-left) */}
      <div style={{ marginTop: "12mm", alignSelf: "flex-end", width: "78mm", textAlign: "center", fontWeight: 700, fontSize: "13.5pt", lineHeight: 1.9 }}>
        <div>
          حرر بالشلف، في:{" "}
          {issueDate ? <Ltr>{issueDate}</Ltr> : "......../......../........"}
        </div>
        <div>{order.SignatoryTitle || "المدير"}</div>
      </div>
    </div>
  );
}

const cell = {
  border: `1px solid ${INK}`,
  padding: "2px 3px",
  textAlign: "center",
  verticalAlign: "middle",
  color: INK,
};

const Dotted = ({ children, flex = 1 }) => (
  <span style={{ flex, borderBottom: `1px dotted ${INK}`, minHeight: "1.3em", textAlign: "center", lineHeight: 1.3 }}>
    {children}
  </span>
);

const sectionBorder = { borderBottom: `1px solid ${INK}` };

function PageTwo({ order }) {
  const prefill = Boolean(order.PrefillTravelGrid);
  const name = order.EmployeeFullName || "";
  const rows = [0, 1, 2];

  const rowData = (idx) => {
    if (!prefill || idx !== 0) return null;
    return {
      from: order.DepartureLocation || "",
      to: order.Destination || "",
      cells: [ymd(order.DepartureDate), order.DepartureTime || "", "", "", ymd(order.ReturnDate), order.ReturnTime || "", "", ""],
      transport: order.TransportMode || "",
    };
  };

  return (
    <div
      className="mission-a4-sheet mission-page-2"
      style={{
        ...sheetStyle,
        padding: "11mm 13mm 11mm 13mm",
        fontSize: "11.5pt",
        pageBreakAfter: "avoid",
        breakAfter: "avoid",
        pageBreakInside: "avoid",
        breakInside: "avoid",
      }}
    >
      <div style={{ textAlign: "center", fontWeight: 700, fontSize: "14pt", marginBottom: "3mm" }}>ملحق (تابع)</div>

      <div style={{ flex: 1, border: `1.5px solid ${INK}`, display: "flex", flexDirection: "column", minHeight: 0 }}>
        {/* 1. Visas */}
        <div style={{ ...sectionBorder, padding: "2mm 3mm 0 3mm", height: "36mm", display: "flex", flexDirection: "column" }}>
          <div style={{ textAlign: "center", fontWeight: 700, fontSize: "12pt" }}>خانة مخصصة للتأشيرات (1)</div>
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginTop: "2.5mm" }}>
            <span>تاريخ ووقت الوصول:</span>
            <span>تاريخ ووقت الخروج:</span>
          </div>
        </div>

        {/* 2. Financial advance */}
        <div style={{ ...sectionBorder, padding: "2mm 3mm 2.5mm 3mm", display: "flex", flexDirection: "column", gap: "3.2mm" }}>
          <div style={{ display: "flex", gap: "4px", alignItems: "flex-end" }}>
            <span style={{ whiteSpace: "nowrap" }}>تسبيق محصل عند الذهاب – حصل على المبلغ:</span>
            <Dotted />
          </div>
          <div style={{ display: "flex", gap: "4px", alignItems: "flex-end" }}>
            <span style={{ whiteSpace: "nowrap" }}>بعنوان أن تسبيق تبعا لكشف الحساب رقم:</span>
            <Dotted />
            <span style={{ whiteSpace: "nowrap" }}>لهذا اليوم.</span>
            <Dotted flex={0.6} />
          </div>
          <div style={{ display: "flex", gap: "4px", alignItems: "flex-end" }}>
            <span>بـ:</span>
            <Dotted />
            <span>في:</span>
            <Dotted />
          </div>
        </div>

        {/* 3. Travel execution */}
        <div style={{ ...sectionBorder, textAlign: "center", fontWeight: 700, fontSize: "12pt", padding: "1mm 0" }}>تنفيذ التنقل</div>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: "10.5pt", color: INK }}>
          <colgroup>
            <col style={{ width: "21%" }} />
            {Array.from({ length: 8 }).map((_, i) => (
              <col key={i} style={{ width: "8.25%" }} />
            ))}
            <col style={{ width: "13%" }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2} style={{ ...cell, borderRight: "none", fontWeight: 700 }}>الوجهات</th>
              <th colSpan={8} style={{ ...cell, borderTop: "none", fontWeight: 700 }}>التواريخ - الساعات</th>
              <th rowSpan={2} style={{ ...cell, borderLeft: "none", borderTop: "none", fontWeight: 700 }}>وسيلة النقل</th>
            </tr>
            <tr>
              {["الذهاب من الموقع", "الوصول إلى الوجهة", "العودة إلى الموقع", "الوصول إلى الموقع"].map((h) => (
                <th key={h} colSpan={2} style={{ ...cell, fontWeight: 700, lineHeight: 1.25 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((idx) => {
              const d = rowData(idx);
              return (
                <tr key={idx} style={{ height: "15mm" }}>
                  <td style={{ ...cell, borderRight: "none", textAlign: "right", fontSize: "10pt", lineHeight: 1.7 }}>
                    <div style={{ display: "flex", gap: "3px" }}>
                      <span>من:</span>
                      <Dotted>{d?.from || ""}</Dotted>
                    </div>
                    <div style={{ display: "flex", gap: "3px" }}>
                      <span>إلى:</span>
                      <Dotted>{d?.to || ""}</Dotted>
                    </div>
                  </td>
                  {Array.from({ length: 8 }).map((_, c) => (
                    <td key={c} style={{ ...cell, fontSize: "9pt" }}>
                      {d?.cells?.[c] ? <Ltr>{d.cells[c]}</Ltr> : ""}
                    </td>
                  ))}
                  <td style={{ ...cell, borderLeft: "none", fontSize: "9.5pt" }}>{d?.transport || ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* 4. Totals */}
        <div style={{ ...sectionBorder, padding: "2mm 3mm", display: "flex", gap: "4px", alignItems: "flex-end" }}>
          <span style={{ whiteSpace: "nowrap" }}>مجموع مدة التنقل:</span>
          <Dotted />
          <span>أيام:</span>
          <Dotted />
          <span>ساعات:</span>
          <Dotted />
        </div>
        <div style={{ ...sectionBorder, padding: "2mm 3mm", display: "flex", gap: "4px", alignItems: "flex-end" }}>
          <span style={{ whiteSpace: "nowrap" }}>عدد الليالي في ضيافة المصلحة المستقبلة:</span>
          <Dotted />
        </div>

        {/* 5. Attestations */}
        <div style={{ display: "flex", padding: "3mm 3mm 0 3mm", gap: "8mm", lineHeight: 1.9 }}>
          <div style={{ flex: 1.15, display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", gap: "4px", alignItems: "flex-end" }}>
              <span style={{ whiteSpace: "nowrap" }}>إن <sup>(2)</sup> السيد/السيدة:</span>
              <Dotted>{prefill ? name : ""}</Dotted>
            </div>
            <div>يشهد بصحة البيانات المسجلة أعلاه</div>
            <div style={{ display: "flex", gap: "4px", alignItems: "flex-end" }}>
              <span>بـ:</span>
              <Dotted />
              <span>في:</span>
              <Dotted />
            </div>
            <div style={{ textAlign: "center", marginTop: "6mm", fontWeight: 700 }}>الإمضاء</div>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <div>يثبت <sup>(3)</sup> حقيقة الخدمة وصحة المعلومات المسجلة أعلاه</div>
            <div style={{ display: "flex", gap: "4px", alignItems: "flex-end", marginTop: "1.9em" }}>
              <span>حرر بـ:</span>
              <Dotted />
              <span>في:</span>
              <Dotted />
            </div>
            <div style={{ textAlign: "center", marginTop: "6mm", fontWeight: 700 }}>الإمضاء</div>
          </div>
        </div>

        {/* 6. Footnotes */}
        <div style={{ marginTop: "auto", padding: "0 3mm 2.5mm 3mm", fontSize: "9.5pt", lineHeight: 1.6 }}>
          <div style={{ width: "48mm", borderTop: `1px dashed ${INK}`, marginBottom: "1.5mm" }} />
          <div>(1): الهيئة أو المصلحة المستقبلة.</div>
          <div>(2): إسم ولقب المأمور بالمهمة.</div>
          <div>(3): رئيس المصلحة أو الهيئة المستقبلة.</div>
          <div>(تشطب البيانات غير المفيدة)</div>
          <div><span style={{ fontWeight: 700 }}>ملاحظة:</span> يجب على كل إدارة أو مؤسسة أو هيئة ملء الخانة المناسبة.</div>
        </div>
      </div>
    </div>
  );
}

export default function MissionOrderDocument({ order = {}, pageGap = 0, showShadow = false }) {
  const previewCardStyle = showShadow
    ? { boxShadow: "0 6px 24px rgba(15, 23, 42, 0.12)", border: "1px solid #cbd5e1" }
    : null;

  return (
    <div
      className="mission-order-document"
      dir="rtl"
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: pageGap, color: INK }}
    >
      <div className="mission-sheet-wrapper" style={previewCardStyle}>
        <PageOne order={order} />
      </div>
      <div className="mission-sheet-wrapper" style={previewCardStyle}>
        <PageTwo order={order} />
      </div>
    </div>
  );
}

export { DOTS };
