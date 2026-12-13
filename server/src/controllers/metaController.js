const svc = require('../services/metaService');
exports.categories = async (_q, res) => res.json({ items: await svc.categories() });
exports.accountTypes = async (_q, res) => res.json({ items: await svc.accountTypes() });
exports.branches = async (_q, res) => res.json({ items: await svc.branches() });
exports.loanTypes = async (_q, res) => res.json({ items: svc.loanTypes() });
