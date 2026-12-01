// ============================================================
// CareerHistoryService — Rank promotions & higher position history
// One-to-many career tracking per employee, with Geographic RBAC
// and audit logging (mirrors EmployeesService patterns).
// ============================================================
const prisma = require("../config/database");
const ApiError = require("../utils/ApiError");
const SystemRecordService = require("./SystemRecordService");
const CacheService = require("./CacheService");
const { ROLES, getAllowedProvinces } = require("../config/constants");

class CareerHistoryService {
  // ──────────────────────────────────────────────
  // Shared helpers
  // ──────────────────────────────────────────────

  /**
   * Syncs Employees.JobTitleId with the latest rank promotion record.
   */
  static async _syncEmployeeRank(employeeId) {
    const latestRank = await prisma.rankHistory.findFirst({
      where: { EmployeesId: employeeId, RankId: { not: null } },
      orderBy: [{ InstallDate: "desc" }, { Id: "desc" }],
      select: { RankId: true },
    });

    if (latestRank && latestRank.RankId) {
      await prisma.employees.update({
        where: { Id: employeeId },
        data: {
          JobTitleId: latestRank.RankId,
          UpdateDate: new Date(),
        },
      });
    }
  }

  /**
   * Syncs Employees.AssignedPosition & PositionDate with the latest active higher position
   * (excluding internal secondment archive records containing <!-- ORIGIN:).
   */
  static async _syncEmployeePosition(employeeId) {
    const emp = await prisma.employees.findUnique({
      where: { Id: employeeId },
      select: {
        EmployeeStatus: true,
        CorpsType: true,
        JobTitle: { select: { EmploymentCategory: true } },
      },
    });

    const isContractual =
      emp?.EmployeeStatus === "متعاقد" ||
      emp?.CorpsType === "متعاقد" ||
      (emp?.JobTitle?.EmploymentCategory || "").includes("متعاقد");

    if (isContractual) {
      await prisma.employees.update({
        where: { Id: employeeId },
        data: {
          AssignedPosition: "",
          PositionDate: null,
          UpdateDate: new Date(),
        },
      });
      return;
    }

    const activePositions = await prisma.positionHistory.findMany({
      where: {
        EmployeesId: employeeId,
        EndDate: null,
      },
      orderBy: [{ InstallDate: "desc" }, { Id: "desc" }],
      select: { PositionName: true, InstallDate: true, Reference: true },
    });

    const latestActive = activePositions.find(
      (p) => !p.Reference || !p.Reference.includes("<!-- ORIGIN:")
    );

    await prisma.employees.update({
      where: { Id: employeeId },
      data: {
        AssignedPosition: latestActive ? latestActive.PositionName : "",
        PositionDate: latestActive ? latestActive.InstallDate : null,
        UpdateDate: new Date(),
      },
    });
  }

  /**
   * Verifies the employee exists and the requesting user
   * has geographic access to their province.
   */
  static async assertEmployeeAccess(employeeId, requestingUser) {
    const employee = await prisma.employees.findUnique({
      where: { Id: employeeId },
      select: {
        Id: true,
        Name: true,
        LastName: true,
        Province: true,
        EmployeeStatus: true,
        CorpsType: true,
        JobTitle: { select: { EmploymentCategory: true } },
      },
    });
    if (!employee) throw ApiError.notFound(`Employee ${employeeId} not found.`);

    if (requestingUser.role !== ROLES.ADMIN) {
      const allowedProvinces = getAllowedProvinces(requestingUser);
      if (!allowedProvinces.includes(employee.Province)) {
        throw ApiError.forbidden("You do not have geographic access to this employee.");
      }
    }
    return employee;
  }

  /** Fetches a rank history record owned by the given employee. */
  static async getRankRecord(employeeId, recordId) {
    const record = await prisma.rankHistory.findFirst({
      where: { Id: recordId, EmployeesId: employeeId },
    });
    if (!record) throw ApiError.notFound(`Rank history record ${recordId} not found.`);
    return record;
  }

  /** Fetches a position history record owned by the given employee. */
  static async getPositionRecord(employeeId, recordId) {
    const record = await prisma.positionHistory.findFirst({
      where: { Id: recordId, EmployeesId: employeeId },
    });
    if (!record) throw ApiError.notFound(`Position history record ${recordId} not found.`);
    return {
      ...record,
      Reference: record.Reference ? record.Reference.replace(/\s*<!--\s*ORIGIN:[\s\S]*?-->/g, "").trim() : record.Reference,
    };
  }

  // ──────────────────────────────────────────────
  // READ — Both histories ordered by InstallDate desc
  // ──────────────────────────────────────────────
  static async get(employeeId, requestingUser) {
    await this.assertEmployeeAccess(employeeId, requestingUser);

    const [ranks, positions] = await Promise.all([
      prisma.rankHistory.findMany({
        where: { EmployeesId: employeeId },
        select: {
          Id: true,
          EmployeesId: true,
          RankId: true,
          RankName: true,
          InstallDate: true,
          Reference: true,
          Notes: true,
        },
        orderBy: { InstallDate: "desc" },
      }),
      prisma.positionHistory.findMany({
        where: { EmployeesId: employeeId },
        select: {
          Id: true,
          EmployeesId: true,
          PositionName: true,
          InstallDate: true,
          EndDate: true,
          Reference: true,
        },
        orderBy: { InstallDate: "desc" },
      }),
    ]);

    const cleanedPositions = positions.map((p) => ({
      ...p,
      Reference: p.Reference ? p.Reference.replace(/\s*<!--\s*ORIGIN:[\s\S]*?-->/g, "").trim() : p.Reference,
    }));

    return { ranks, positions: cleanedPositions };
  }

  // ──────────────────────────────────────────────
  // RANK HISTORY — CRUD
  // ──────────────────────────────────────────────

  /** Resolves the denormalized rank name snapshot from JobTitles. */
  static async resolveRankName(rankId, fallbackName) {
    if (!rankId) return fallbackName || "";
    const jobTitle = await prisma.jobTitles.findUnique({ where: { Id: Number(rankId) } });
    if (!jobTitle) throw ApiError.badRequest(`الرتبة المحددة غير موجودة في النظام.`);
    return jobTitle.RankName;
  }

  static async createRank(employeeId, data, requestingUser) {
    const employee = await this.assertEmployeeAccess(employeeId, requestingUser);

    if (!data.InstallDate) {
      throw ApiError.badRequest("تاريخ تثبيت الرتبة مطلوب.");
    }

    const rankId = data.RankId ? Number(data.RankId) : null;
    const rankName = await this.resolveRankName(rankId, (data.RankName || "").trim());

    const record = await prisma.rankHistory.create({
      data: {
        EmployeesId: employeeId,
        RankId: rankId,
        RankName: rankName,
        InstallDate: new Date(data.InstallDate),
        Reference: data.Reference || "",
        Notes: data.Notes || "",
      },
    });

    await this._syncEmployeeRank(employeeId);
    await CacheService.invalidateEmployeeEcosystem({ employeeId });

    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "إضافة ترقية في الرتبة",
      description: `تمت إضافة رتبة '${record.RankName}' للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      employeesId: employeeId,
      ipAddress: requestingUser.ipAddress,
    });

    return record;
  }

  static async updateRank(employeeId, recordId, data, requestingUser) {
    const employee = await this.assertEmployeeAccess(employeeId, requestingUser);
    const existing = await this.getRankRecord(employeeId, recordId);

    let rankId = existing.RankId;
    let rankName = existing.RankName;

    if (data.RankId !== undefined) {
      rankId = data.RankId ? Number(data.RankId) : null;
      rankName = await this.resolveRankName(rankId, data.RankName);
    } else if (data.RankName !== undefined) {
      rankName = (data.RankName || "").trim();
    }

    const record = await prisma.rankHistory.update({
      where: { Id: recordId },
      data: {
        RankId: rankId,
        RankName: rankName,
        InstallDate: data.InstallDate ? new Date(data.InstallDate) : existing.InstallDate,
        Reference: data.Reference ?? existing.Reference,
        Notes: data.Notes ?? existing.Notes,
      },
    });

    await this._syncEmployeeRank(employeeId);
    await CacheService.invalidateEmployeeEcosystem({ employeeId });

    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "تعديل سجل الترقية",
      description: `تم تعديل رتبة '${record.RankName}' للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      employeesId: employeeId,
      ipAddress: requestingUser.ipAddress,
    });

    return record;
  }

  static async deleteRank(employeeId, recordId, requestingUser) {
    const employee = await this.assertEmployeeAccess(employeeId, requestingUser);
    const existing = await this.getRankRecord(employeeId, recordId);

    await prisma.rankHistory.delete({ where: { Id: recordId } });

    await this._syncEmployeeRank(employeeId);
    await CacheService.invalidateEmployeeEcosystem({ employeeId });

    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "حذف سجل الترقية",
      description: `تم حذف رتبة '${existing.RankName}' من سجل الموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      employeesId: employeeId,
      ipAddress: requestingUser.ipAddress,
    });

    return { message: "تم حذف السجل بنجاح." };
  }

  // ──────────────────────────────────────────────
  // POSITION HISTORY — CRUD
  // ──────────────────────────────────────────────

  static async createPosition(employeeId, data, requestingUser) {
    const employee = await this.assertEmployeeAccess(employeeId, requestingUser);

    const isContractual =
      employee.EmployeeStatus === "متعاقد" ||
      employee.CorpsType === "متعاقد" ||
      (employee.JobTitle?.EmploymentCategory || "").includes("متعاقد");
    if (isContractual) {
      throw ApiError.badRequest("لا يمكن إسناد منصب عالي لعون متعاقد.");
    }

    if (!data.PositionName || !data.PositionName.trim()) {
      throw ApiError.badRequest("اسم المنصب مطلوب.");
    }
    if (!data.InstallDate) {
      throw ApiError.badRequest("تاريخ تولي المنصب مطلوب.");
    }

    const installDate = new Date(data.InstallDate);
    const endDate = data.EndDate ? new Date(data.EndDate) : null;
    if (endDate && endDate < installDate) {
      throw ApiError.badRequest("لا يمكن أن يكون تاريخ الانتهاء قبل تاريخ التولي.");
    }

    const record = await prisma.positionHistory.create({
      data: {
        EmployeesId: employeeId,
        PositionName: data.PositionName.trim(),
        InstallDate: installDate,
        EndDate: endDate,
        Reference: data.Reference || "",
      },
    });

    await this._syncEmployeePosition(employeeId);
    await CacheService.invalidateEmployeeEcosystem({ employeeId });

    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "إضافة منصب عليا",
      description: `تمت إضافة منصب '${record.PositionName}' للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      employeesId: employeeId,
      ipAddress: requestingUser.ipAddress,
    });

    return record;
  }

  static async updatePosition(employeeId, recordId, data, requestingUser) {
    const employee = await this.assertEmployeeAccess(employeeId, requestingUser);
    const existing = await this.getPositionRecord(employeeId, recordId);

    const installDate = data.InstallDate ? new Date(data.InstallDate) : existing.InstallDate;
    let endDate = existing.EndDate;
    if (data.EndDate !== undefined) {
      endDate = data.EndDate ? new Date(data.EndDate) : null;
    }
    if (endDate && endDate < installDate) {
      throw ApiError.badRequest("لا يمكن أن يكون تاريخ الانتهاء قبل تاريخ التولي.");
    }

    const record = await prisma.positionHistory.update({
      where: { Id: recordId },
      data: {
        PositionName: data.PositionName !== undefined ? data.PositionName.trim() : existing.PositionName,
        InstallDate: installDate,
        EndDate: endDate,
        Reference: data.Reference ?? existing.Reference,
      },
    });

    await this._syncEmployeePosition(employeeId);
    await CacheService.invalidateEmployeeEcosystem({ employeeId });

    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "تعديل سجل المنصب",
      description: `تم تعديل منصب '${record.PositionName}' للموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      employeesId: employeeId,
      ipAddress: requestingUser.ipAddress,
    });

    return record;
  }

  static async deletePosition(employeeId, recordId, requestingUser) {
    const employee = await this.assertEmployeeAccess(employeeId, requestingUser);
    const existing = await this.getPositionRecord(employeeId, recordId);

    await prisma.positionHistory.delete({ where: { Id: recordId } });

    await this._syncEmployeePosition(employeeId);
    await CacheService.invalidateEmployeeEcosystem({ employeeId });

    await SystemRecordService.log({
      userFullName: requestingUser.fullName,
      title: "حذف سجل المنصب",
      description: `تم حذف منصب '${existing.PositionName}' من سجل الموظف '${employee.LastName} ${employee.Name}' بواسطة '${requestingUser.userName}'.`,
      usersId: requestingUser.id,
      employeesId: employeeId,
      ipAddress: requestingUser.ipAddress,
    });

    return { message: "تم حذف السجل بنجاح." };
  }
}

module.exports = CareerHistoryService;
