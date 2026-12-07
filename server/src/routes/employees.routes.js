// ============================================================
// Employees Routes — /api/employees
// ============================================================
const express = require("express");
const EmployeesService = require("../services/EmployeesService");
const CareerHistoryService = require("../services/CareerHistoryService");
const DegreeHistoryService = require("../services/DegreeHistoryService");
const EmployeeStatesService = require("../services/EmployeeStatesService");
const { authenticate, hasPermission, hasAnyPermission } = require("../middleware/auth");
const { PERMISSIONS } = require("../config/constants");

const router = express.Router();

// File routes moved to server.js before express.json

const ExportService = require("../services/ExportService");
const specialCasesRoutes = require("./specialCases.routes");

router.use(authenticate);

// Mount nested special-cases routes under /api/employees/:id/special-cases
router.use("/:id/special-cases", specialCasesRoutes);

/**
 * GET /api/employees/export
 * Export employees to Excel
 */
router.get("/export", hasPermission(PERMISSIONS.EXPORT), async (req, res, next) => {
  try {
    await ExportService.exportEmployeesToExcel(res, req.user);
  } catch (error) {
    next(error);
  }
});


/**
 * GET /api/employees/search?q=&province=&directorate=
 * Lightweight autocomplete lookup — strict DTO, max 15 results.
 * MUST be registered before /:id so "search" is not parsed as an id.
 */
router.get("/search", async (req, res, next) => {
  try {
    const { q, province, directorate } = req.query;
    const data = await EmployeesService.search(req.user, q || "", province || "", directorate || "");
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const EmployeesController = require("../controllers/employees.controller");

/**
 * GET /api/employees
 * Fetches employees with server-side pagination and Geographic RBAC
 */
router.get("/", EmployeesController.getAll);

/**
 * GET /api/employees/:id/summary
 * Fetches a lightweight profile summary (Profile DTO) — no arrays.
 */
router.get("/:id/summary", async (req, res) => {
  const employee = await EmployeesService.getSummary(Number(req.params.id), req.user);
  res.json({ success: true, data: employee });
});

/**
 * GET /api/employees/:id
 * Fetches a single employee (respecting geographic boundaries)
 */
router.get("/:id", async (req, res) => {
  const employee = await EmployeesService.getById(Number(req.params.id), req.user);
  res.json({ success: true, data: employee });
});

/**
 * POST /api/employees
 * Creates a new employee
 */
router.post("/", hasPermission(PERMISSIONS.ADD), async (req, res) => {
  const employee = await EmployeesService.create(req.body, req.user);
  res.status(201).json({ success: true, data: employee });
});

/**
 * PUT /api/employees/:id
 * Updates an employee
 */
router.put("/:id", hasPermission(PERMISSIONS.EDIT), async (req, res) => {
  const employee = await EmployeesService.update(Number(req.params.id), req.body, req.user);
  res.json({ success: true, data: employee });
});

/**
 * POST /api/employees/:id/image
 * Uploads a profile image for an employee
 */
const uploadImage = require("../middleware/uploadImage");
const ApiError = require("../utils/ApiError");

const verifyEmployeeImageAccess = async (req, _res, next) => {
  const employeeId = Number(req.params.id);
  if (!Number.isInteger(employeeId) || employeeId <= 0) {
    throw ApiError.badRequest("معرف الموظف غير صالح.");
  }
  await EmployeesService.getById(employeeId, req.user);
  next();
};

const handleProfileImageUpload = async (req, res) => {
  const result = await EmployeesService.uploadProfileImage(Number(req.params.id), req.file, req.user);
  res.json({ success: true, data: result });
};

router.post(
  "/:id/image",
  hasPermission(PERMISSIONS.EDIT),
  verifyEmployeeImageAccess,
  uploadImage.single("profileImage"),
  handleProfileImageUpload
);

router.put(
  "/:id/image",
  hasPermission(PERMISSIONS.EDIT),
  verifyEmployeeImageAccess,
  uploadImage.single("profileImage"),
  handleProfileImageUpload
);

/**
 * DELETE /api/employees/:id/image
 * Removes the employee's profile image and reverts to default avatar
 */
router.delete(
  "/:id/image",
  hasPermission(PERMISSIONS.EDIT),
  async (req, res) => {
    const employeeId = Number(req.params.id);
    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      throw ApiError.badRequest("معرف الموظف غير صالح.");
    }
    const result = await EmployeesService.deleteProfileImage(employeeId, req.user);
    res.json({ success: true, data: result });
  }
);

/**
 * DELETE /api/employees/:id
 * Deletes an employee
 */
router.delete("/:id", hasPermission(PERMISSIONS.DELETE), async (req, res) => {
  const result = await EmployeesService.delete(Number(req.params.id), req.user);
  res.json({ success: true, ...result });
});

/**
 * GET /api/employees/:id/career-history
 * Fetches both rank & position histories, ordered by InstallDate desc
 */
router.get("/:id/career-history", async (req, res) => {
  const data = await CareerHistoryService.get(Number(req.params.id), req.user);
  res.json({ success: true, data });
});

/**
 * POST /api/employees/:id/rank-history
 */
router.post("/:id/rank-history", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res) => {
  const record = await CareerHistoryService.createRank(Number(req.params.id), req.body, req.user);
  res.status(201).json({ success: true, data: record });
});

/**
 * PUT /api/employees/:id/rank-history/:recordId
 */
router.put("/:id/rank-history/:recordId", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res) => {
  const record = await CareerHistoryService.updateRank(
    Number(req.params.id),
    Number(req.params.recordId),
    req.body,
    req.user
  );
  res.json({ success: true, data: record });
});

/**
 * DELETE /api/employees/:id/rank-history/:recordId
 */
router.delete("/:id/rank-history/:recordId", hasPermission(PERMISSIONS.DELETE), async (req, res) => {
  const result = await CareerHistoryService.deleteRank(
    Number(req.params.id),
    Number(req.params.recordId),
    req.user
  );
  res.json({ success: true, ...result });
});

/**
 * POST /api/employees/:id/position-history
 */
router.post("/:id/position-history", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res) => {
  const record = await CareerHistoryService.createPosition(Number(req.params.id), req.body, req.user);
  res.status(201).json({ success: true, data: record });
});

/**
 * PUT /api/employees/:id/position-history/:recordId
 */
router.put("/:id/position-history/:recordId", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res) => {
  const record = await CareerHistoryService.updatePosition(
    Number(req.params.id),
    Number(req.params.recordId),
    req.body,
    req.user
  );
  res.json({ success: true, data: record });
});

/**
 * DELETE /api/employees/:id/position-history/:recordId
 */
router.delete("/:id/position-history/:recordId", hasPermission(PERMISSIONS.DELETE), async (req, res) => {
  const result = await CareerHistoryService.deletePosition(
    Number(req.params.id),
    Number(req.params.recordId),
    req.user
  );
  res.json({ success: true, ...result });
});

/**
 * GET /api/employees/:id/degrees
 * Fetches degree history for an employee
 */
router.get("/:id/degrees", async (req, res) => {
  const data = await DegreeHistoryService.getByEmployee(Number(req.params.id), req.user);
  res.json({ success: true, data });
});

/**
 * POST /api/employees/:id/degrees
 */
router.post("/:id/degrees", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res) => {
  const record = await DegreeHistoryService.create(Number(req.params.id), req.body, req.user);
  res.status(201).json({ success: true, data: record });
});

/**
 * PUT /api/employees/:id/degrees/:degreeId
 */
router.put("/:id/degrees/:degreeId", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res) => {
  const record = await DegreeHistoryService.update(
    Number(req.params.id),
    Number(req.params.degreeId),
    req.body,
    req.user
  );
  res.json({ success: true, data: record });
});

/**
 * DELETE /api/employees/:id/degrees/:degreeId
 */
router.delete("/:id/degrees/:degreeId", hasPermission(PERMISSIONS.DELETE), async (req, res) => {
  const result = await DegreeHistoryService.delete(
    Number(req.params.id),
    Number(req.params.degreeId),
    req.user
  );
  res.json({ success: true, ...result });
});

/**
 * PUT /api/employees/:id/states/:stateId
 * Updates or resumes an employee state record scoped to an employee.
 */
router.put("/:id/states/:stateId", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res, next) => {
  try {
    const employeeId = Number(req.params.id);
    const stateId = Number(req.params.stateId);
    const existing = await EmployeeStatesService.getById(stateId, req.user);
    if (existing.EmployeesId !== employeeId) {
      throw ApiError.forbidden("سجل الإجازة لا ينتمي لهذا الموظف.");
    }
    const state = await EmployeeStatesService.update(stateId, req.body, req.user);
    res.json({ success: true, data: state });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/employees/:id/states/:stateId/resume
 * Resumes an employee leave record early or on time.
 */
router.put("/:id/states/:stateId/resume", hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.EDIT), async (req, res, next) => {
  try {
    const employeeId = Number(req.params.id);
    const stateId = Number(req.params.stateId);
    const existing = await EmployeeStatesService.getById(stateId, req.user);
    if (existing.EmployeesId !== employeeId) {
      throw ApiError.forbidden("سجل الإجازة لا ينتمي لهذا الموظف.");
    }
    const result = await EmployeeStatesService.resumeLeaveEarly(stateId, req.body, req.user);
    res.json({
      success: true,
      data: result.data || result,
      breakdown: result.breakdown || [],
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

