const svc = require('../services/authService');
exports.login = async (req, res) => res.json(await svc.login(req.body.username, req.body.password));
exports.me = async (req, res) => res.json({ user: await svc.me(req.user) });
