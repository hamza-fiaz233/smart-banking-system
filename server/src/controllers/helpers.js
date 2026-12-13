/** Procedures that report failure through their OUT parameter: hard failures (FAILED/ERROR) -> HTTP 400,
 *  business outcomes (REJECTED, NOT ELIGIBLE, already recorded) -> HTTP 200 with success:false. */
const sendProc = (res, r) => {
  const { hardFail, ...body } = r;
  if (hardFail) return res.status(400).json({ ...body, success: false, error: { message: r.message, code: 'OPERATION_FAILED' } });
  return res.json(body);
};
module.exports = { sendProc };
