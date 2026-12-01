// ============================================================
// DegreeHistoryService — Degree progression tracking (الدرجات)
// Auto-syncs Employees.Degree with newest degree level.
// ============================================================
const prisma = require("../config/database");
const ApiError = require("../utils/ApiError");
const SystemRecordService = require("./SystemRecordService");
const cacheService = require("./CacheService");
const { ROLES, getAllowedProvinces } = require("../config/constants");

class DegreeHistoryService {
  static async _assertAccess(employeeId, requestingUser) {
    const employee = await prisma.employees.findUnique({
      where: { Id: employeeId },
      select: {
        Id: true,
        Name: true,
        LastName: true,
        Province: true,
        JobTitle: { select: { Id: true, RankName: true, EmploymentCategory: true } },
      },
    });
    if (!employee) throw ApiError.notFound(`Employee ${employeeId} not found.`);

    if (requestingUser.role !== ROLES.ADMIN) {
      const allowed = getAllowedProvinces(requestingUser);
      if (!allowed.includes(employee.Province)) {
        throw ApiError.forbidden("You do not have geographic access to this employee.");
      }
    }
    return employee;
  }

  static async _syncEmployeeDegree(employeeId, tx = prisma) {
    const latest = await tx.degreeHistory.findFirst({
      where: { EmployeesId: employeeId },
      orderBy: [{ EffectiveDate: "desc" }, { DegreeLevel: "desc" }, { Id: "desc" }],
      select: { DegreeLevel: true, EffectiveDate: true },
    });

    if (latest) {
      await tx.employees.update({
        where: { Id: employeeId },
        data: {
          Degree: latest.DegreeLevel,
          LastDegreeDate: latest.EffectiveDate,
          UpdateDate: new Date(),
        },
      });
    } else {
      await tx.employees.update({
        where: { Id: employeeId },
        data: {
          Degree: 0,
          UpdateDate: new Date(),
        },
      });
    }
  }

  static async getByEmployee(employeeId, requestingUser) {
    await this._assertAccess(employeeId, requestingUser);

    const records = await prisma.degreeHistory.findMany({
      where: { EmployeesId: employeeId },
      select: {
        Id: true,
        EmployeesId: true,
        DegreeLevel: true,
        PromotionDuration: true,
        EffectiveDate: true,
        ReferenceDoc: true,
        Notes: true,
      },
      orderBy: { EffectiveDate: "desc" },
    });

    return records.map((record) => ({
      ...record,
      Pace: record.PromotionDuration,
    }));
  }

  static async create(employeeId, data, requestingUser) {
    const employee = await this._assertAccess(employeeId, requestingUser);

    if (data.DegreeLevel == null || data.DegreeLevel === "") {
      throw ApiError.badRequest("الدرجة أو سنوات الخبرة مطلوبة.");
    }
    const degreeLevelNum = Number(data.DegreeLevel);
    if (isNaN(degreeLevelNum) || degreeLevelNum < 0 || degreeLevelNum > 45) {
      throw ApiError.badRequest("قيمة الدرجة أو سنوات الخبرة غير صالحة (يجب أن تكون بين 0 و 45).");
    }
    if (!data.EffectiveDate) {
      throw ApiError.badRequest("تاريخ السريان مطلوب.");
    }

    const pace = String(data.PromotionDuration || data.Pace || "").trim();
    const truncatedPace = pace.slice(0, 50);

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.degreeHistory.create({
        data: {
          EmployeesId: employeeId,
          DegreeLevel: degreeLevelNum,
          PromotionDuration: truncatedPace,
          EffectiveDate: new Date(data.EffectiveDate),
          ReferenceDoc: data.ReferenceDoc || "",
          Notes: data.Notes || null,
        },
      });
      await this._syncEmployeeDegree(employeeId, tx);
      return created;
    });
    await cacheService.invalidateEmployeeEcosystem({ employeeId });

    const empCategory = employee.JobTitle?.EmploymentCategory || "";
    const isContractual = empCategory.includes("متعاقد") || pace.includes("%");

    if (isContractual) {
      const percentage = pace.includes("%")
        ? (pace.includes("=") ? pace.split("=").pop().trim() : pace)
        : `${(degreeLevelNum * 1.4).toFixed(1)}%`;

      await SystemRecordService.log({
        userFullName: requestingUser.fullName,
        title: "إضافة تعويض خبرة مهنية",
        description: `تمت إضافة تعويض خبرة مهنية (${degreeLevelNum} سنة - ${percentage}) للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
        usersId: requestingUser.id,
        employeesId: employeeId,
        ipAddress: requestingUser.ipAddress,
      });
    } else {
      await SystemRecordService.log({
        userFullName: requestingUser.fullName,
        title: "إضافة درجة جديدة",
        description: `تمت إضافة الدرجة ${record.DegreeLevel} للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
        usersId: requestingUser.id,
        employeesId: employeeId,
        ipAddress: requestingUser.ipAddress,
      });
    }

    return {
      ...record,
      Pace: record.PromotionDuration,
    };
  }

  static async update(arg1, arg2, data, requestingUser) {
    let employeeId = arg1 ? Number(arg1) : null;
    let degreeId = Number(arg2);

    let existing = employeeId
      ? await prisma.degreeHistory.findFirst({ where: { Id: degreeId, EmployeesId: employeeId } })
      : await prisma.degreeHistory.findUnique({ where: { Id: degreeId } });

    if (!existing && employeeId) {
      // Handle reversed args in case called as (degreeId, employeeId, data, user)
      const reversed = await prisma.degreeHistory.findFirst({
        where: { Id: employeeId, EmployeesId: degreeId },
      });
      if (reversed) {
        degreeId = Number(arg1);
        employeeId = Number(arg2);
        existing = reversed;
      }
    }

    if (!existing) {
      throw ApiError.notFound(`سجل الدرجة أو تعويض الخبرة غير موجود.`);
    }
    employeeId = existing.EmployeesId;

    const employee = await this._assertAccess(employeeId, requestingUser);

    const updatedData = {};
    if (data.DegreeLevel != null && data.DegreeLevel !== "") {
      const degreeLevelNum = Number(data.DegreeLevel);
      if (isNaN(degreeLevelNum) || degreeLevelNum < 0 || degreeLevelNum > 45) {
        throw ApiError.badRequest("قيمة الدرجة أو سنوات الخبرة غير صالحة (يجب أن تكون بين 0 و 45).");
      }
      updatedData.DegreeLevel = degreeLevelNum;
    }

    if (data.EffectiveDate) {
      updatedData.EffectiveDate = new Date(data.EffectiveDate);
    }

    if (data.PromotionDuration !== undefined || data.Pace !== undefined) {
      const pace = String(data.PromotionDuration || data.Pace || "").trim();
      updatedData.PromotionDuration = pace.slice(0, 50);
    }

    if (data.ReferenceDoc !== undefined) {
      updatedData.ReferenceDoc = data.ReferenceDoc || "";
    }

    if (data.Notes !== undefined) {
      updatedData.Notes = data.Notes || null;
    }

    const record = await prisma.$transaction(async (tx) => {
      const updated = await tx.degreeHistory.update({
        where: { Id: degreeId },
        data: updatedData,
      });
      await this._syncEmployeeDegree(employeeId, tx);
      return updated;
    });
    await cacheService.invalidateEmployeeEcosystem({ employeeId });

    const empCategory = employee.JobTitle?.EmploymentCategory || "";
    const isContractual = empCategory.includes("متعاقد") || (record.PromotionDuration && record.PromotionDuration.includes("%"));

    if (isContractual) {
      const percentage = record.PromotionDuration && record.PromotionDuration.includes("%")
        ? (record.PromotionDuration.includes("=") ? record.PromotionDuration.split("=").pop().trim() : record.PromotionDuration)
        : `${(record.DegreeLevel * 1.4).toFixed(1)}%`;

      await SystemRecordService.log({
        userFullName: requestingUser.fullName,
        title: "تعديل تعويض خبرة مهنية",
        description: `تم تعديل تعويض خبرة مهنية (${record.DegreeLevel} سنة - ${percentage}) للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
        usersId: requestingUser.id,
        employeesId: employeeId,
        ipAddress: requestingUser.ipAddress,
      });
    } else {
      await SystemRecordService.log({
        userFullName: requestingUser.fullName,
        title: "تعديل درجة",
        description: `تم تعديل الدرجة ${record.DegreeLevel} للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
        usersId: requestingUser.id,
        employeesId: employeeId,
        ipAddress: requestingUser.ipAddress,
      });
    }

    return {
      ...record,
      Pace: record.PromotionDuration,
    };
  }

  static async delete(employeeId, degreeId, requestingUser) {
    const existing = employeeId
      ? await prisma.degreeHistory.findFirst({ where: { Id: degreeId, EmployeesId: employeeId } })
      : await prisma.degreeHistory.findUnique({ where: { Id: degreeId } });
    if (!existing) throw ApiError.notFound(`Degree record ${degreeId} not found.`);

    const resolvedEmployeeId = existing.EmployeesId;
    const employee = await this._assertAccess(resolvedEmployeeId, requestingUser);

    await prisma.$transaction(async (tx) => {
      await tx.degreeHistory.delete({ where: { Id: degreeId } });
      await this._syncEmployeeDegree(resolvedEmployeeId, tx);
    });
    await cacheService.invalidateEmployeeEcosystem({ employeeId: resolvedEmployeeId });

    const empCategory = employee.JobTitle?.EmploymentCategory || "";
    const isContractual = empCategory.includes("متعاقد") || (existing.PromotionDuration && existing.PromotionDuration.includes("%"));

    if (isContractual) {
      await SystemRecordService.log({
        userFullName: requestingUser.fullName,
        title: "حذف تعويض خبرة مهنية",
        description: `تم حذف تعويض خبرة مهنية (${existing.DegreeLevel} سنة) من سجل الموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
        usersId: requestingUser.id,
        employeesId: resolvedEmployeeId,
        ipAddress: requestingUser.ipAddress,
      });
    } else {
      await SystemRecordService.log({
        userFullName: requestingUser.fullName,
        title: "حذف سجل درجة",
        description: `تم حذف الدرجة ${existing.DegreeLevel} من سجل الموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
        usersId: requestingUser.id,
        employeesId: resolvedEmployeeId,
        ipAddress: requestingUser.ipAddress,
      });
    }

    return { message: "تم حذف السجل بنجاح." };
  }
}

module.exports = DegreeHistoryService;
