// ============================================================
// MissionOrders Routes — /api/mission-orders («أوامر بمهمة»)
// Strict granular RBAC:
//   - GET:    Admin || checkBoxMissionOrders
//   - POST:   Admin || (checkBoxMissionOrders && checkBoxAdd)
//   - PUT:    Admin || (checkBoxMissionOrders && checkBoxEdit)
//   - DELETE: Admin || (checkBoxMissionOrders && checkBoxDelete)
// ============================================================
const express = require("express");
const { authenticate } = require("../middleware/auth");
const { ROLES, PERMISSIONS } = require("../config/constants");
const ApiError = require("../utils/ApiError");
const controller = require("../controllers/missionOrders.controller");

const router = express.Router();

router.use(authenticate);

const validateId = (req, _res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw ApiError.badRequest("معرّف أمر المهمة غير صالح.");
  next();
};

function hasMissionOrdersFlag(user) {
  if (!user) return false;
  if (user.role === ROLES.ADMIN) return true;
  return Boolean(
    user.permissions?.[PERMISSIONS.MISSION_ORDERS] === true ||
      user.checkBoxMissionOrders === true
  );
}

const requireViewAccess = (req, _res, next) => {
  if (hasMissionOrdersFlag(req.user)) return next();
  throw ApiError.forbidden("ليس لديك صلاحية الوصول إلى أوامر بمهمة.");
};

const requireCreateAccess = (req, _res, next) => {
  if (req.user?.role === ROLES.ADMIN) return next();
  if (hasMissionOrdersFlag(req.user) && req.user?.permissions?.[PERMISSIONS.ADD] === true) {
    return next();
  }
  throw ApiError.forbidden("ليس لديك صلاحية إنشاء أمر بمهمة.");
};

const requireUpdateAccess = (req, _res, next) => {
  if (req.user?.role === ROLES.ADMIN) return next();
  if (hasMissionOrdersFlag(req.user) && req.user?.permissions?.[PERMISSIONS.EDIT] === true) {
    return next();
  }
  throw ApiError.forbidden("ليس لديك صلاحية تعديل أمر بمهمة.");
};

const requireDeleteAccess = (req, _res, next) => {
  if (req.user?.role === ROLES.ADMIN) return next();
  if (hasMissionOrdersFlag(req.user) && req.user?.permissions?.[PERMISSIONS.DELETE] === true) {
    return next();
  }
  throw ApiError.forbidden("ليس لديك صلاحية حذف أمر بمهمة.");
};

router.get("/", requireViewAccess, controller.list);
router.get("/next-number", requireViewAccess, controller.nextNumber);
router.get("/:id", requireViewAccess, validateId, controller.getOne);
router.post("/", requireCreateAccess, controller.create);
router.put("/:id", requireUpdateAccess, validateId, controller.update);
router.delete("/:id", requireDeleteAccess, validateId, controller.remove);

module.exports = router;
