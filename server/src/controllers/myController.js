const svc = require('../services/customerService');
const common = require('../services/common');
const { sendProc } = require('./helpers');

const cid = (req) => req.customerId;
exports.accounts = async (req, res) => res.json({ items: await svc.listAccounts(cid(req)) });
exports.statement = async (req, res) => {
  await common.assertAccountOwner(req.params.id, cid(req));
  res.json(await common.monthlyStatement(req.params.id, req.query.year, req.query.month));
};
exports.accountTxns = async (req, res) => {
  await common.assertAccountOwner(req.params.id, cid(req));
  res.json(await common.accountTransactions(req.params.id, req.query.page, req.query.pageSize));
};
exports.recent = async (req, res) => res.json({ items: await svc.recentTransactions(cid(req), req.query.limit) });
exports.spending = async (req, res) => res.json({ items: await svc.spending(cid(req)) });
exports.savings = async (req, res) => res.json({ items: await svc.listGoals(cid(req)) });
exports.createGoal = async (req, res) => res.status(201).json(await svc.createGoal(cid(req), req.body));
exports.updateGoal = async (req, res) => res.json(await svc.updateGoal(cid(req), req.params.id, req.body));
exports.cards = async (req, res) => res.json({ items: await svc.listCards(cid(req)) });
exports.beneficiaries = async (req, res) => res.json({ items: await svc.listBeneficiaries(cid(req)) });
exports.addBeneficiary = async (req, res) => res.status(201).json(await svc.addBeneficiary(cid(req), req.body));
exports.deleteBeneficiary = async (req, res) => { await svc.deleteBeneficiary(cid(req), req.params.id); res.status(204).end(); };
exports.transfer = async (req, res) => sendProc(res, await svc.transfer(cid(req), req.body));
exports.loans = async (req, res) => res.json({ items: await svc.listLoans(cid(req)) });
exports.installments = async (req, res) => res.json(await svc.loanInstallments(cid(req), req.params.id));
exports.applyLoan = async (req, res) => sendProc(res, await svc.applyLoan(cid(req), req.body));
exports.payInstallment = async (req, res) =>
  res.json(await svc.payInstallment(cid(req), req.params.id, req.params.no, req.body.account_id));
exports.zakat = async (req, res) => res.json(await svc.zakatOverview(cid(req)));
exports.calcZakat = async (req, res) => sendProc(res, await svc.calculateZakat(cid(req), req.params.accountId));
exports.creditScore = async (req, res) => res.json(await svc.creditScore(cid(req)));
exports.profile = async (req, res) => res.json(await svc.getProfile(cid(req)));
exports.updateProfile = async (req, res) => res.json(await svc.updateProfile(cid(req), req.body));
exports.guardian = async (req, res) => res.json(await svc.zakatGuardian(cid(req)));
