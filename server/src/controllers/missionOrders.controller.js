// ============================================================
// MissionOrders Controller — /api/mission-orders
// ============================================================
const MissionOrdersService = require("../services/MissionOrdersService");

async function list(req, res) {
  const result = await MissionOrdersService.getAll(req.user, req.query || {});
  res.json({ success: true, ...result });
}

async function nextNumber(req, res) {
  const result = await MissionOrdersService.getNextNumber(req.query.year, req.user);
  res.json({ success: true, data: result });
}

async function getOne(req, res) {
  const record = await MissionOrdersService.getById(req.params.id, req.user);
  res.json({ success: true, data: record });
}

async function create(req, res) {
  const record = await MissionOrdersService.create(req.body || {}, req.user);
  res.status(201).json({ success: true, data: record });
}

async function update(req, res) {
  const record = await MissionOrdersService.update(req.params.id, req.body || {}, req.user);
  res.json({ success: true, data: record });
}

async function remove(req, res) {
  const result = await MissionOrdersService.delete(req.params.id, req.user);
  res.json({ success: true, data: result });
}

module.exports = { list, nextNumber, getOne, create, update, remove };
