const svc = require('../services/notificationService');
exports.list = async (req, res) => res.json(await svc.notificationsFor(req.user));
