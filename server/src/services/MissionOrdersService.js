// ============================================================
// MissionOrdersService — «أمر بمهمة / Ordre de Mission»
// CRUD + strict 3-day immutability lock on IssueDate (server clock)
// ============================================================
const prisma = require("../config/database");
const ApiError = require("../utils/ApiError");
const SystemRecordService = require("./SystemRecordService");
const { ROLES, PERMISSIONS, getAllowedProvinces } = require("../config/constants");
const {
  sanitizePagination,
  buildTokenizedSearch,
  resolveGeographicFilter,
  buildDirectorateCondition,
} = require("../utils/queryBuilder");

const LOCK_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const ISSUE_DATE_LOCK_MESSAGE = "لا يمكن تعديل تاريخ إنشاء الوثيقة بعد مرور 3 أيام على إنشائها.";
const DEFAULT_ISSUER = "المدير الجهوي للأملاك الوطنية بالشلف";
const DEFAULT_DEPARTURE = "المديرية الجهوية للأملاك الوطنية بالشلف";
const ALLOWED_SIGNATORIES = ["المدير", "المدير الفرعي"];

const EMPLOYEE_SELECT = {
  Id: true,
  Name: true,
  LastName: true,
  Gender: true,
  Province: true,
  Directorate: true,
  AssignedPosition: true,
  EmployeeStatus: true,
  JobTitle: { select: { Id: true, RankName: true } },
};

// ── Helpers ──────────────────────────────────────────────────

function cleanStr(value, maxLen) {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return maxLen ? s.slice(0, maxLen) : s;
}

/** Parses "YYYY-MM-DD" (or any date-like) into a UTC-midnight Date for SQL DATE columns. */
function parseDateOnly(value) {
  if (value === undefined || value === null || value === "") return null;
  const str = String(value).trim();
  const m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  let d;
  if (m) {
    d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  } else {
    const tmp = new Date(str);
    if (isNaN(tmp.getTime())) return null;
    d = new Date(Date.UTC(tmp.getFullYear(), tmp.getMonth(), tmp.getDate()));
  }
  if (isNaN(d.getTime()) || d.getUTCFullYear() < 1900) return null;
  return d;
}

function dateKey(d) {
  if (!d) return "";
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

function computeLockInfo(createdAt) {
  const created = createdAt ? new Date(createdAt).getTime() : Date.now();
  const elapsed = Math.max(0, Date.now() - created);
  return {
    isIssueDateLocked: elapsed > LOCK_WINDOW_MS,
    daysSinceCreation: Math.floor(elapsed / (24 * 60 * 60 * 1000)),
    issueDateLockedAt: new Date(created + LOCK_WINDOW_MS).toISOString(),
  };
}

function withLock(record) {
  if (!record) return record;
  return { ...record, ...computeLockInfo(record.CreatedAt) };
}

function assertMissionOrdersPermission(user, action = "view") {
  if (!user) throw ApiError.unauthorized();
  if (user.role === ROLES.ADMIN) return;

  const hasModule = Boolean(
    user.permissions?.[PERMISSIONS.MISSION_ORDERS] === true ||
      user.checkBoxMissionOrders === true
  );

  if (action === "view") {
    if (!hasModule) throw ApiError.forbidden("ليس لديك صلاحية الوصول إلى أوامر بمهمة.");
    return;
  }
  if (action === "create") {
    if (!hasModule || user.permissions?.[PERMISSIONS.ADD] !== true) {
      throw ApiError.forbidden("ليس لديك صلاحية إنشاء أمر بمهمة.");
    }
    return;
  }
  if (action === "update") {
    if (!hasModule || user.permissions?.[PERMISSIONS.EDIT] !== true) {
      throw ApiError.forbidden("ليس لديك صلاحية تعديل أمر بمهمة.");
    }
    return;
  }
  if (action === "delete") {
    if (!hasModule || user.permissions?.[PERMISSIONS.DELETE] !== true) {
      throw ApiError.forbidden("ليس لديك صلاحية حذف أمر بمهمة.");
    }
  }
}

function assertProvinceAccess(province, user) {
  if (!province || user?.role === ROLES.ADMIN) return;
  const allowed = getAllowedProvinces(user);
  if (!allowed.includes(String(province).trim())) {
    throw ApiError.forbidden("لا تملك صلاحية الوصول إلى موظفي هذه الولاية.");
  }
}

function fullName(emp) {
  return [emp?.LastName, emp?.Name].map((s) => String(s || "").trim()).filter(Boolean).join(" ");
}

function defaultUnitSnapshot(emp) {
  const dir = String(emp?.Directorate || "").trim();
  if (!dir || dir === "المديرية الجهوية للأملاك الوطنية" || dir === "المديرية الجهوية للاملاك الوطنية") {
    return "المديرية الجهوية للأملاك الوطنية بالشلف";
  }
  return dir;
}

async function suggestNextNumber(year) {
  const rows = await prisma.missionOrders.findMany({
    where: { OrderYear: year },
    select: { OrderNumber: true },
  });
  let max = 0;
  for (const r of rows) {
    const n = parseInt(String(r.OrderNumber).replace(/[^\d]/g, ""), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return String(max + 1);
}

async function generateVerificationCode(year, orderNumber, employeeId, excludeId = null) {
  const digits = String(orderNumber).replace(/[^\d]/g, "") || "0";
  const base = `MO-${year}-${digits.padStart(4, "0")}-EMP${employeeId}`;
  let candidate = base;
  for (let i = 2; i < 200; i += 1) {
    const clash = await prisma.missionOrders.findFirst({
      where: { VerificationCode: candidate, ...(excludeId ? { NOT: { Id: excludeId } } : {}) },
      select: { Id: true },
    });
    if (!clash) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${Date.now()}`;
}

/** Validates + normalizes editable payload fields. `partial` = only validate provided keys (update). */
function buildPayload(body, { partial = false } = {}) {
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);

  const strFields = {
    IssuerTitle: 250,
    EmployeeRankSnapshot: 250,
    EmployeeUnitSnapshot: 250,
    DepartureLocation: 250,
    Destination: 300,
    MissionSubject: 500,
    TransportMode: 150,
    DepartureTime: 50,
    ReturnTime: 50,
    IdDocument: 150,
    IdDocumentPlace: 150,
    Notes: 500,
  };
  for (const [key, len] of Object.entries(strFields)) {
    if (!partial || has(key)) data[key] = cleanStr(body[key], len);
  }

  for (const key of ["DepartureDate", "ReturnDate", "IssueDate", "IdDocumentDate"]) {
    if (!partial || has(key)) {
      const raw = body[key];
      const parsed = parseDateOnly(raw);
      if (raw && !parsed) throw ApiError.badRequest(`صيغة التاريخ غير صالحة (${key}).`);
      data[key] = parsed;
    }
  }

  if (!partial || has("SignatoryTitle")) {
    const sig = cleanStr(body.SignatoryTitle, 100) || "المدير";
    data.SignatoryTitle = ALLOWED_SIGNATORIES.includes(sig) ? sig : "المدير";
  }
  if (!partial || has("PrefillTravelGrid")) {
    data.PrefillTravelGrid = body.PrefillTravelGrid === true || body.PrefillTravelGrid === "true" || body.PrefillTravelGrid === 1;
  }
  if (!partial || has("OrderNumber")) {
    data.OrderNumber = cleanStr(body.OrderNumber, 50);
  }

  // Required (on create; on update only if key present and emptied)
  const required = { Destination: "الوجهة", DepartureDate: "تاريخ الذهاب", ReturnDate: "تاريخ الرجوع", IssueDate: "تاريخ إنشاء الوثيقة" };
  for (const [key, label] of Object.entries(required)) {
    if ((!partial || has(key)) && !data[key]) {
      throw ApiError.badRequest(`الحقل «${label}» مطلوب.`);
    }
  }

  // Non-nullable string columns fall back to their DB defaults
  if (has("IssuerTitle") || !partial) data.IssuerTitle = data.IssuerTitle || DEFAULT_ISSUER;
  if (has("DepartureLocation") || !partial) data.DepartureLocation = data.DepartureLocation || DEFAULT_DEPARTURE;
  if (has("MissionSubject") || !partial) data.MissionSubject = data.MissionSubject || "مهمة إدارية";
  if (has("TransportMode") || !partial) data.TransportMode = data.TransportMode || "سيارة إدارية";

  return data;
}

function assertDateOrder(departure, ret) {
  if (departure && ret && ret.getTime() < departure.getTime()) {
    throw ApiError.badRequest("تاريخ الرجوع يجب أن يكون مساوياً أو لاحقاً لتاريخ الذهاب.");
  }
}

function describe(order, emp) {
  return `أمر بمهمة رقم ${order.OrderNumber}/${order.OrderYear} للموظف ${fullName(emp)} إلى ${order.Destination} (${dateKey(order.DepartureDate)} ← ${dateKey(order.ReturnDate)})`;
}

// ── Service ─────────────────────────────────────────────────

class MissionOrdersService {
  static async getAll(user, query = {}) {
    assertMissionOrdersPermission(user, "view");
    const { safePage, safeLimit, skip } = sanitizePagination(query.page, query.limit, 100);
    const { provinceFilter, isForbidden } = resolveGeographicFilter(user, query.province || "");
    if (isForbidden) {
      return { data: [], meta: { total: 0, page: safePage, limit: safeLimit, totalPages: 0, years: [] } };
    }

    const dirCondition = buildDirectorateCondition(query.directorate || "");
    const employeeFilter = { Province: provinceFilter, ...(dirCondition ? { AND: [dirCondition] } : {}) };

    const where = { Employee: employeeFilter };
    const AND = [];
    const year = parseInt(query.year, 10);
    if (Number.isFinite(year) && year > 1900) where.OrderYear = year;
    const empId = parseInt(query.employeeId, 10);
    if (Number.isFinite(empId) && empId > 0) where.EmployeeId = empId;
    if (query.transport && String(query.transport).trim()) where.TransportMode = String(query.transport).trim();

    const tokenSearch = buildTokenizedSearch(String(query.search || "").slice(0, 120), (token) => [
      { Employee: { LastName: { contains: token } } },
      { Employee: { Name: { contains: token } } },
      { OrderNumber: { contains: token } },
      { Destination: { contains: token } },
      { MissionSubject: { contains: token } },
      { VerificationCode: { contains: token } },
    ]);
    if (tokenSearch) AND.push(...tokenSearch.AND);
    if (AND.length) where.AND = AND;

    const [rows, total, yearRows] = await Promise.all([
      prisma.missionOrders.findMany({
        where,
        orderBy: [{ OrderYear: "desc" }, { CreatedAt: "desc" }, { Id: "desc" }],
        skip,
        take: safeLimit,
        include: { Employee: { select: EMPLOYEE_SELECT } },
      }),
      prisma.missionOrders.count({ where }),
      prisma.missionOrders.groupBy({ by: ["OrderYear"], where: { Employee: { Province: provinceFilter } } }),
    ]);

    return {
      data: rows.map(withLock),
      meta: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
        years: yearRows.map((y) => y.OrderYear).sort((a, b) => b - a),
      },
    };
  }

  static async getNextNumber(yearInput, user = null) {
    if (user) assertMissionOrdersPermission(user, "view");
    const year = parseInt(yearInput, 10) || new Date().getFullYear();
    return { year, nextNumber: await suggestNextNumber(year) };
  }

  static async getById(id, user) {
    assertMissionOrdersPermission(user, "view");
    const record = await prisma.missionOrders.findUnique({
      where: { Id: Number(id) },
      include: { Employee: { select: EMPLOYEE_SELECT } },
    });
    if (!record) throw ApiError.notFound("أمر المهمة غير موجود.");
    assertProvinceAccess(record.Employee?.Province, user);
    return withLock(record);
  }

  static async create(body, user) {
    assertMissionOrdersPermission(user, "create");
    const employeeId = parseInt(body.EmployeeId, 10);
    if (!Number.isFinite(employeeId) || employeeId <= 0) {
      throw ApiError.badRequest("الحقل «الموظف المعني» مطلوب.");
    }
    const employee = await prisma.employees.findUnique({ where: { Id: employeeId }, select: EMPLOYEE_SELECT });
    if (!employee) throw ApiError.notFound("الموظف غير موجود.");
    assertProvinceAccess(employee.Province, user);

    const data = buildPayload(body);
    assertDateOrder(data.DepartureDate, data.ReturnDate);

    const year = parseInt(body.OrderYear, 10) || data.IssueDate.getUTCFullYear() || new Date().getFullYear();
    const orderNumber = data.OrderNumber || (await suggestNextNumber(year));
    const verificationCode = await generateVerificationCode(year, orderNumber, employeeId);

    const created = await prisma.missionOrders.create({
      data: {
        ...data,
        EmployeeId: employeeId,
        OrderNumber: orderNumber,
        OrderYear: year,
        VerificationCode: verificationCode,
        EmployeeRankSnapshot: data.EmployeeRankSnapshot || employee.JobTitle?.RankName || null,
        EmployeeUnitSnapshot: data.EmployeeUnitSnapshot || defaultUnitSnapshot(employee),
        CreatedBy: cleanStr(user?.fullName || user?.userName, 150),
        CreatedAt: new Date(),
      },
      include: { Employee: { select: EMPLOYEE_SELECT } },
    });

    SystemRecordService.log({
      userFullName: user?.fullName,
      title: "إصدار أمر بمهمة",
      description: describe(created, employee),
      usersId: user?.id,
      employeesId: employeeId,
      ipAddress: user?.ipAddress,
    });

    return withLock(created);
  }

  static async update(id, body, user) {
    assertMissionOrdersPermission(user, "update");
    const orderId = Number(id);
    const existing = await prisma.missionOrders.findUnique({
      where: { Id: orderId },
      include: { Employee: { select: EMPLOYEE_SELECT } },
    });
    if (!existing) throw ApiError.notFound("أمر المهمة غير موجود.");
    assertProvinceAccess(existing.Employee?.Province, user);

    const data = buildPayload(body, { partial: true });

    // ── STRICT 3-DAY LOCK (server clock vs persisted CreatedAt) ──
    const { isIssueDateLocked } = computeLockInfo(existing.CreatedAt);
    if (Object.prototype.hasOwnProperty.call(data, "IssueDate")) {
      const changed = dateKey(data.IssueDate) !== dateKey(existing.IssueDate);
      if (changed && isIssueDateLocked) {
        throw ApiError.forbidden(ISSUE_DATE_LOCK_MESSAGE);
      }
      if (!changed) delete data.IssueDate;
    }

    assertDateOrder(data.DepartureDate || existing.DepartureDate, data.ReturnDate || existing.ReturnDate);

    // Employee is immutable on an issued order; OrderYear follows explicit input only
    const nextYear = parseInt(body.OrderYear, 10);
    if (Number.isFinite(nextYear) && nextYear > 1900) data.OrderYear = nextYear;
    if (Object.prototype.hasOwnProperty.call(data, "OrderNumber") && !data.OrderNumber) delete data.OrderNumber;

    const numberChanged = data.OrderNumber && data.OrderNumber !== existing.OrderNumber;
    const yearChanged = data.OrderYear && data.OrderYear !== existing.OrderYear;
    if (numberChanged || yearChanged) {
      data.VerificationCode = await generateVerificationCode(
        data.OrderYear || existing.OrderYear,
        data.OrderNumber || existing.OrderNumber,
        existing.EmployeeId,
        orderId
      );
    }

    const updated = await prisma.missionOrders.update({
      where: { Id: orderId },
      data: { ...data, UpdatedAt: new Date() },
      include: { Employee: { select: EMPLOYEE_SELECT } },
    });

    SystemRecordService.log({
      userFullName: user?.fullName,
      title: "تعديل أمر بمهمة",
      description: describe(updated, updated.Employee),
      usersId: user?.id,
      employeesId: updated.EmployeeId,
      ipAddress: user?.ipAddress,
    });

    return withLock(updated);
  }

  static async delete(id, user) {
    assertMissionOrdersPermission(user, "delete");
    const orderId = Number(id);
    const existing = await prisma.missionOrders.findUnique({
      where: { Id: orderId },
      include: { Employee: { select: EMPLOYEE_SELECT } },
    });
    if (!existing) throw ApiError.notFound("أمر المهمة غير موجود.");
    assertProvinceAccess(existing.Employee?.Province, user);

    await prisma.missionOrders.delete({ where: { Id: orderId } });

    SystemRecordService.log({
      userFullName: user?.fullName,
      title: "حذف أمر بمهمة",
      description: describe(existing, existing.Employee),
      usersId: user?.id,
      employeesId: existing.EmployeeId,
      ipAddress: user?.ipAddress,
    });

    return { Id: orderId };
  }
}

MissionOrdersService.ISSUE_DATE_LOCK_MESSAGE = ISSUE_DATE_LOCK_MESSAGE;
MissionOrdersService.LOCK_WINDOW_MS = LOCK_WINDOW_MS;

module.exports = MissionOrdersService;
