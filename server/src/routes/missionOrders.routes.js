// ============================================================
// MissionOrders Routes — /api/mission-orders («أوامر بمهمة»)
// ============================================================
const express = require("express");
const { authenticate, hasPermission, hasAnyPermission } = require("../middleware/auth");
const { PERMISSIONS } = require("../config/constants");
const ApiError = require("../utils/ApiError");
const controller = require("../controllers/missionOrders.controller");

const router = express.Router();

router.use(authenticate);

const validateId = (req, _res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw ApiError.badRequest("معرّف أمر المهمة غير صالح.");
  next();
};

router.get("/", hasPermission(PERMISSIONS.EMPLOYEES), controller.list);
router.get("/next-number", hasPermission(PERMISSIONS.EMPLOYEES), controller.nextNumber);
router.get("/:id", hasPermission(PERMISSIONS.EMPLOYEES), validateId, controller.getOne);
router.post("/", hasPermission(PERMISSIONS.EMPLOYEES), hasAnyPermission(PERMISSIONS.ADD, PERMISSIONS.PRINT), controller.create);
router.put("/:id", hasPermission(PERMISSIONS.EMPLOYEES), hasPermission(PERMISSIONS.EDIT), validateId, controller.update);
router.delete("/:id", hasPermission(PERMISSIONS.EMPLOYEES), hasPermission(PERMISSIONS.DELETE), validateId, controller.remove);

module.exports = router;
