import React from "react";
import DocumentQrBadge from "./DocumentQrBadge";
import {
  formatOfficialDateYMD,
  getOfficialGenderPhrasing,
  generateOfficialRefCode,
} from "./officialDocumentUtils";

/**
 * Pure inline bidi isolator for numbers, decree codes, references, and YYYY/MM/DD dates.
 * Uses display:inline + textIndent:0 + inherited serif font so digits NEVER shift or collide
 * with adjacent Arabic words inside justified paragraphs.
 */
const BidiSpan = ({ children, bold = true }) => (
  <span
    dir="ltr"
    style={{
      display: "inline",
      direction: "ltr",
      unicodeBidi: "isolate",
      whiteSpace: "nowrap",
      textIndent: "0",
      fontFamily: "inherit",
      fontWeight: bold ? 700 : 400,
      color: "#000000",
    }}
  >
    {children}
  </span>
);

const DecreeNumber = ({ year, number }) => (
  <span
    dir="rtl"
    style={{
      display: "inline",
      unicodeBidi: "isolate",
      whiteSpace: "nowrap",
      textIndent: "0",
      fontFamily: "inherit",
      fontWeight: 400,
      color: "#000000",
    }}
  >
    <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{year}</span>
    {"\u200F-\u200F"}
    <span dir="ltr" style={{ unicodeBidi: "isolate" }}>{number}</span>
  </span>
);

export function formatExpDecimal(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  const rounded = Math.round(num * 100) / 100;
  if (Math.round(rounded * 100) % 10 === 0) {
    return rounded.toFixed(1);
  }
  return rounded.toFixed(2);
}

export function padExpYears(years) {
  const n = Math.max(0, Number(years) || 0);
  if (Number.isInteger(n) && n > 0 && n < 10) {
    return String(n).padStart(2, "0");
  }
  return String(n);
}

export function getArabicYearsLabel(years) {
  const n = Number(years) || 0;
  if (Number.isInteger(n) && n >= 3 && n <= 10) {
    return "سنوات";
  }
  return "سنة";
}

/**
 * Computes both prior experience allowance (if any) and current institution allowance
 * with clean dot-decimal formatting and zero comma corruption.
 */
export function computeDetailedExperienceAllowance({
  years = 0,
  instRate = 1.4,
  priorYears = 0,
  priorRate = 0.7,
  extraPercent = 0,
}) {
  const cleanInstYears = Math.max(0, Number(years) || 0);
  const cleanInstRate = Math.max(0, Number(instRate) || 1.4);
  const cleanPriorYears = Math.max(0, Number(priorYears) || 0);
  const cleanPriorRate = Math.max(0, Number(priorRate) || 0.7);
  const cleanLegacyExtra = Math.max(0, Number(extraPercent) || 0);

  const instAmount = Math.round(cleanInstYears * cleanInstRate * 100) / 100;
  const priorAmount =
    cleanPriorYears > 0
      ? Math.round(cleanPriorYears * cleanPriorRate * 100) / 100
      : cleanLegacyExtra;

  const hasPrior = cleanPriorYears > 0 || priorAmount > 0;
  const totalAmount = Math.round((instAmount + priorAmount) * 100) / 100;

  const instYearsStr = padExpYears(cleanInstYears);
  const instYearsUnit = getArabicYearsLabel(cleanInstYears);
  const instRateStr = formatExpDecimal(cleanInstRate);
  const instAmountStr = formatExpDecimal(instAmount);

  const priorYearsStr = padExpYears(cleanPriorYears);
  const priorYearsUnit = getArabicYearsLabel(cleanPriorYears);
  const priorRateStr = formatExpDecimal(cleanPriorRate);
  const priorAmountStr = formatExpDecimal(priorAmount);

  const totalAmountStr = formatExpDecimal(totalAmount);

  const summaryText = hasPrior
    ? cleanPriorYears > 0
      ? `السابقة: ${priorYearsStr} ${priorYearsUnit} × ${priorRateStr} % = ${priorAmountStr} % | بالمؤسسة: ${instYearsStr} ${instYearsUnit} × ${instRateStr} % = ${instAmountStr} % | الإجمالي: ${totalAmountStr} %`
      : `السابقة: ${priorAmountStr} % | بالمؤسسة: ${instYearsStr} ${instYearsUnit} × ${instRateStr} % = ${instAmountStr} % | الإجمالي: ${totalAmountStr} %`
    : `${instYearsStr} ${instYearsUnit} × ${instRateStr} % = ${instAmountStr} %`;

  return {
    instYears: cleanInstYears,
    instYearsStr,
    instYearsUnit,
    instRateStr,
    instAmount,
    instAmountStr,
    hasPrior,
    hasPriorYears: cleanPriorYears > 0,
    priorYears: cleanPriorYears,
    priorYearsStr,
    priorYearsUnit,
    priorRateStr,
    priorAmount,
    priorAmountStr,
    totalAmount,
    totalAmountStr,
    totalYears: cleanInstYears + cleanPriorYears,
    summaryText,
  };
}

function formatDocDateYMD(dateInput) {
  return formatOfficialDateYMD(dateInput, "....../....../......");
}

function renderRecitalRow(key, content, style) {
  return (
    <div
      key={key}
      style={{
        ...style,
        display: "flex",
        alignItems: "baseline",
        gap: "5px",
      }}
    >
      <span style={{ flexShrink: 0, fontWeight: 700 }}>-</span>
      <div style={{ flex: 1, textAlign: "justify" }}>{content}</div>
    </div>
  );
}

/**
 * ExperienceDecisionDocument — Official Printable A4 "مقرر تعويض الخبرة المهنية"
 * Pure #000000 ink, YYYY/MM/DD dates, collision-free inline bidi isolation,
 * and clean 2-line vertical stacking when prior experience exists.
 */
export default function ExperienceDecisionDocument({
  employeeId,
  fullName = "",
  gender = "",
  jobTitle = "",
  directorate = "",
  refNumber = "",
  year = new Date().getFullYear(),
  issueDate = "",
  effectiveDate = "",
  years = 0,
  instRate = 1.4,
  priorYears = 0,
  priorRate = 0.7,
  extraPercent = 0,
  targetDirectorTitle = "",
  // 4 Dynamic Career Recitals
  includeTemp = false,
  tempDecNum = "",
  tempDecDate = "",
  tempStartDate = "",
  includeContract = true,
  contractNum = "",
  contractDate = "",
  contractSchedule = "الكامل",
  contractStartDate = "",
  includePrevDecision = false,
  prevDecNum = "",
  prevDecDate = "",
  prevEffectiveDate = "",
  includeNationalService = false,
  nsDecNum = "",
  nsDecDate = "",
}) {
  const g = getOfficialGenderPhrasing(gender);
  const calc = computeDetailedExperienceAllowance({
    years,
    instRate,
    priorYears,
    priorRate,
    extraPercent,
  });

  const activeDynamicCount = [
    includeTemp,
    includeContract,
    includePrevDecision,
    includeNationalService,
  ].filter(Boolean).length;

  const isDense = activeDynamicCount >= 3 || (activeDynamicCount >= 2 && calc.hasPrior);
  const bodyFontSize = isDense ? "13.2pt" : "14pt";
  const bodyLineHeight = isDense ? "1.38" : "1.48";
  const recitalMarginBottom = isDense ? "2.5px" : "4px";

  const displayRefNum = String(refNumber || "").trim() || ".............";
  const displayYear = year || new Date().getFullYear();

  const cleanRefForQr = String(refNumber || "").trim() || "-";
  const qrPayload = [
    "مقرر تعويض الخبرة المهنية",
    `المرجع: ${cleanRefForQr}/م.ج.أ.و.ش/${displayYear}`,
    `الموظف: ${String(fullName || "").trim() || "-"}`,
    `الرتبة: ${String(jobTitle || "").trim() || "-"}`,
    `الأقدمية: ${calc.totalYears} سنة (${calc.totalAmountStr} %)`,
    `تاريخ السريان: ${formatOfficialDateYMD(effectiveDate, "-")}`,
    `تاريخ التحرير: ${formatOfficialDateYMD(issueDate, "-")}`,
  ].join("\n");

  const qrRefCode = generateOfficialRefCode("EX", employeeId, refNumber, displayYear);

  const recitalStyle = {
    margin: `0 0 ${recitalMarginBottom} 0`,
    fontSize: bodyFontSize,
    lineHeight: bodyLineHeight,
    color: "#000000",
  };

  const fixedRecitals = [
    <>
      بمقتضى الأمر رقم <DecreeNumber year="06" number="03" /> المؤرخ في{" "}
      <BidiSpan bold={false}>19</BidiSpan> جمادى الثانية عام{" "}
      <BidiSpan bold={false}>1427</BidiSpan> الموافق{" "}
      <BidiSpan bold={false}>15</BidiSpan> جويلية سنة{" "}
      <BidiSpan bold={false}>2006</BidiSpan> والمتضمن القانون الأساسي العام للوظيفة
      العمومية، المتمم،
    </>,
    <>
      وبمقتضى المرسوم الرئاسي رقم <DecreeNumber year="07" number="304" /> المؤرخ في{" "}
      <BidiSpan bold={false}>17</BidiSpan> رمضان عام{" "}
      <BidiSpan bold={false}>1428</BidiSpan> الموافق{" "}
      <BidiSpan bold={false}>29</BidiSpan> سبتمبر سنة{" "}
      <BidiSpan bold={false}>2007</BidiSpan> الذي يحدد الشبكة الاستدلالية لمرتبات
      الموظفين ونظام دفع رواتبهم، المعدل والمتمم،
    </>,
    <>
      وبمقتضى المرسوم الرئاسي رقم <DecreeNumber year="07" number="308" /> المؤرخ في{" "}
      <BidiSpan bold={false}>17</BidiSpan> رمضان عام{" "}
      <BidiSpan bold={false}>1428</BidiSpan> الموافق{" "}
      <BidiSpan bold={false}>29</BidiSpan> سبتمبر سنة{" "}
      <BidiSpan bold={false}>2007</BidiSpan> الذي يحدد كيفيات توظيف الأعوان المتعاقدين
      وحقوقهم وواجباتهم والعناصر المشكلة لرواتبهم والقواعد المتعلقة بتسييرهم وكذا
      النظام التأديبي المطبق عليهم، المعدل والمتمم،
    </>,
    <>
      وبمقتضى المرسوم التنفيذي رقم <DecreeNumber year="90" number="99" /> المؤرخ في
      أول رمضان عام <BidiSpan bold={false}>1410</BidiSpan> الموافق{" "}
      <BidiSpan bold={false}>27</BidiSpan> مارس سنة{" "}
      <BidiSpan bold={false}>1990</BidiSpan> المتعلق بسلطة التعيين والتسيير الإداري،
      بالنسبة للموظفين وأعوان الإدارة المركزية والولايات والبلديات والمؤسسات العمومية
      ذات الطابع الإداري،
    </>,
    <>
      وبمقتضى المرسوم التنفيذي رقم <DecreeNumber year="21" number="393" /> المؤرخ في{" "}
      <BidiSpan bold={false}>18</BidiSpan> أكتوبر سنة{" "}
      <BidiSpan bold={false}>2021</BidiSpan>، يحدد تنظيم المصالح الخارجية للمديرية
      العامة للأملاك الوطنية وصلاحياتها،
    </>,
  ];

  return (
    <div
      className="official-a4-sheet"
      dir="rtl"
      style={{
        width: "210mm",
        minHeight: "297mm",
        maxHeight: "297mm",
        backgroundColor: "#ffffff",
        color: "#000000",
        padding: isDense ? "9.5mm 14.5mm 9.5mm 14.5mm" : "11.5mm 15.5mm 11.5mm 15.5mm",
        boxSizing: "border-box",
        fontFamily: '"Traditional Arabic", "Amiri", "Times New Roman", serif',
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* ══════════════ HEADER ══════════════ */}
      <div
        style={{
          textAlign: "center",
          fontSize: "15.5pt",
          fontWeight: 700,
          marginBottom: isDense ? "3px" : "5px",
          color: "#000000",
        }}
      >
        الجمهورية الجزائرية الديمقراطية الشعبية
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          direction: "ltr",
          marginBottom: isDense ? "5px" : "8px",
        }}
      >
        {/* TOP LEFT: QR Code */}
        <DocumentQrBadge payload={qrPayload} referenceCode={qrRefCode} size={64} />

        {/* TOP RIGHT: Ministry & Directorate Hierarchy */}
        <div
          dir="rtl"
          style={{
            textAlign: "right",
            fontSize: "13.5pt",
            fontWeight: 700,
            lineHeight: "1.38",
            color: "#000000",
          }}
        >
          <div>وزارة المالية</div>
          <div>المديرية العامة للأملاك الوطنية</div>
          <div>المديرية الجهوية للأملاك الوطنية بالشلف</div>
          <div>المديرية الفرعية للإدارة العامة</div>
          <div style={{ marginTop: "3px", fontSize: "13pt" }}>
            {"رقم: "}
            <BidiSpan>{displayRefNum}</BidiSpan>
            {" / م.ج.أ.و.ش / "}
            <BidiSpan>{displayYear}</BidiSpan>
          </div>
        </div>
      </div>

      {/* ══════════════ CENTER TITLE ══════════════ */}
      <div
        style={{
          textAlign: "center",
          fontSize: "18.5pt",
          fontWeight: 700,
          margin: isDense ? "3px 0 6px" : "5px 0 9px",
          color: "#000000",
        }}
      >
        مقرر تعويض الخبرة المهنية
      </div>

      {/* ══════════════ OPENING AUTHORITY ══════════════ */}
      <div
        style={{
          fontSize: "15pt",
          fontWeight: 700,
          marginBottom: isDense ? "3px" : "5px",
          color: "#000000",
        }}
      >
        إن وزير المالية،
      </div>

      {/* ══════════════ 5 FIXED LEGAL RECITALS ══════════════ */}
      {fixedRecitals.map((content, idx) =>
        renderRecitalRow(`fixed-${idx}`, content, recitalStyle)
      )}

      {/* ══════════════ 4 DYNAMIC CAREER RECITALS ══════════════ */}
      {includeTemp &&
        renderRecitalRow(
          "dyn-temp",
          <>
            {"وبناءً على المقرر رقم "}
            <BidiSpan>{String(tempDecNum || "").trim() || "........"}</BidiSpan>
            {" المؤرخ في "}
            <BidiSpan>{formatDocDateYMD(tempDecDate)}</BidiSpan>
            {` المتضمن توظيف ${g.title}: `}
            <strong>{fullName || "................"}</strong>
            {" بصفة عون مؤقت في منصب شغل "}
            <strong>{jobTitle || "................"}</strong>
            {"، ابتداءً من تاريخ "}
            <BidiSpan>{formatDocDateYMD(tempStartDate)}</BidiSpan>
            {"،"}
          </>,
          recitalStyle
        )}

      {includeContract &&
        renderRecitalRow(
          "dyn-contract",
          <>
            {"وبناءً على عقد عمل رقم "}
            <BidiSpan>{String(contractNum || "").trim() || "........"}</BidiSpan>
            {" المؤرخ في "}
            <BidiSpan>{formatDocDateYMD(contractDate)}</BidiSpan>
            {` المتضمن توظيف ${g.concerned} في منصب شغل `}
            <strong>{jobTitle || "................"}</strong>
            {` غير محدد المدة بالتوقيت ${contractSchedule || "الكامل"}، ابتداءً من تاريخ `}
            <BidiSpan>{formatDocDateYMD(contractStartDate)}</BidiSpan>
            {"،"}
          </>,
          recitalStyle
        )}

      {includePrevDecision &&
        renderRecitalRow(
          "dyn-prev",
          <>
            {"وبناءً على مقرر تعويض الخبرة المهنية رقم "}
            <BidiSpan>{String(prevDecNum || "").trim() || "........"}</BidiSpan>
            {" المؤرخ في "}
            <BidiSpan>{formatDocDateYMD(prevDecDate)}</BidiSpan>
            {` الخاص ${g.concernedWithBi} ابتداءً من `}
            <BidiSpan>{formatDocDateYMD(prevEffectiveDate)}</BidiSpan>
            {"،"}
          </>,
          recitalStyle
        )}

      {includeNationalService &&
        renderRecitalRow(
          "dyn-ns",
          <>
            {"وبناءً على مقرر رقم "}
            <BidiSpan>{String(nsDecNum || "").trim() || "........"}</BidiSpan>
            {" المؤرخ في "}
            <BidiSpan>{formatDocDateYMD(nsDecDate)}</BidiSpan>
            {` المتضمن استفادة ${g.concerned} من تثبيت فترات الخدمة الوطنية والاستبقاء في منصب شغل `}
            <strong>{jobTitle || "................"}</strong>
            {"،"}
          </>,
          recitalStyle
        )}

      {/* ══════════════ PROPOSAL LINE ══════════════ */}
      <div
        style={{
          textAlign: "center",
          fontWeight: 700,
          fontSize: isDense ? "14pt" : "15pt",
          margin: isDense ? "5px 0 5px" : "8px 0 8px",
          color: "#000000",
        }}
      >
        وباقتراح من المدير الفرعي للإدارة العامة، يقرر ما يأتي:
      </div>

      {/* ══════════════ ARTICLE 1 ══════════════ */}
      <div
        style={{
          fontSize: isDense ? "13.4pt" : "14.5pt",
          lineHeight: isDense ? "1.42" : "1.52",
          textAlign: "justify",
          marginBottom: isDense ? "5px" : "8px",
          color: "#000000",
        }}
      >
        <strong>المادة الأولى:</strong> {g.benefits} {g.title}{" "}
        <strong>{fullName || "................"}</strong>، {g.asRole}{" "}
        <strong>{jobTitle || "................"}</strong> لدى{" "}
        <strong>
          {directorate || "المديرية الجهوية للأملاك الوطنية بالشلف"}
        </strong>
        ، من تعويض الخبرة المهنية كما يلي:

        {calc.hasPrior ? (
          <div
            dir="rtl"
            style={{
              marginTop: isDense ? "3px" : "5px",
              paddingRight: "22px",
              fontWeight: 700,
              fontSize: isDense ? "13.4pt" : "14.2pt",
              lineHeight: isDense ? "1.42" : "1.5",
              color: "#000000",
              display: "flex",
              flexDirection: "column",
              gap: "2px",
            }}
          >
            {/* 1. السطر الأول: تعويض الخبرة المهنية السابقة */}
            <div>
              {"- الخبرة المهنية السابقة: "}
              {calc.hasPriorYears ? (
                <>
                  <BidiSpan>{calc.priorYearsStr}</BidiSpan>
                  {` ${calc.priorYearsUnit} × `}
                  <BidiSpan>{calc.priorRateStr}</BidiSpan>
                  {" % = "}
                  <BidiSpan>{calc.priorAmountStr}</BidiSpan>
                  {" %"}
                </>
              ) : (
                <>
                  <BidiSpan>{calc.priorAmountStr}</BidiSpan>
                  {" %"}
                </>
              )}
            </div>

            {/* 2. السطر الثاني مباشرة: التعويض الصادر من مؤسستنا */}
            <div>
              {"- الخبرة المهنية بالمؤسسة: "}
              <BidiSpan>{calc.instYearsStr}</BidiSpan>
              {` ${calc.instYearsUnit} × `}
              <BidiSpan>{calc.instRateStr}</BidiSpan>
              {" % = "}
              <BidiSpan>{calc.instAmountStr}</BidiSpan>
              {" %"}
            </div>

            {/* 3. السطر الثالث: النسبة الإجمالية */}
            <div>
              {"- بنسبة إجمالية قدرها: "}
              <BidiSpan>{calc.totalAmountStr}</BidiSpan>
              {" %"}
            </div>
          </div>
        ) : (
          <div
            dir="rtl"
            style={{
              textAlign: "center",
              fontWeight: 700,
              fontSize: isDense ? "13.8pt" : "14.8pt",
              marginTop: isDense ? "3px" : "5px",
              color: "#000000",
            }}
          >
            {"- "}
            <BidiSpan>{calc.instYearsStr}</BidiSpan>
            {` ${calc.instYearsUnit} × `}
            <BidiSpan>{calc.instRateStr}</BidiSpan>
            {" % = "}
            <BidiSpan>{calc.instAmountStr}</BidiSpan>
            {" %"}
          </div>
        )}
      </div>

      {/* ══════════════ ARTICLE 02 ══════════════ */}
      <div
        style={{
          fontSize: isDense ? "13.4pt" : "14.5pt",
          lineHeight: isDense ? "1.42" : "1.52",
          textAlign: "justify",
          marginBottom: isDense ? "8px" : "14px",
          color: "#000000",
        }}
      >
        <strong>المادة 02:</strong> يكلف السيدان المدير الفرعي للإدارة العامة و
        <strong>
          {targetDirectorTitle || "مدير أملاك الدولة لولاية الشلف"}
        </strong>
        {"، كل حسب اختصاصه، بتنفيذ هذا المقرر الذي يسري مفعوله ابتداءً من "}
        <BidiSpan>{formatDocDateYMD(effectiveDate)}</BidiSpan>
        {"."}
      </div>

      {/* ══════════════ FOOTER / SIGNATURE DATE ══════════════ */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          paddingLeft: "18mm",
          marginTop: isDense ? "6px" : "12px",
        }}
      >
        <div style={{ width: "260px", textAlign: "center" }}>
          <div
            style={{
              fontSize: isDense ? "13.5pt" : "14.2pt",
              fontWeight: 700,
              color: "#000000",
            }}
          >
            {"حرر بالشلف، في "}
            {issueDate ? (
              <BidiSpan>{formatDocDateYMD(issueDate)}</BidiSpan>
            ) : (
              "....../....../......"
            )}
          </div>
          <div style={{ height: isDense ? "11mm" : "17mm" }} />
        </div>
      </div>
    </div>
  );
}
