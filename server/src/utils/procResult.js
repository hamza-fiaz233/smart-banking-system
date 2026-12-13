/**
 * Classify the text a stored procedure returns through its OUT parameter.
 *   SUCCESS / APPROVED            -> ok
 *   FAILED / ERROR                -> failed (operation did NOT happen, rolled back)   -> HTTP 400
 *   REJECTED / NOT ELIGIBLE / ... -> business outcome, nothing posted                  -> HTTP 200 + success:false
 */
function classify(text) {
  const t = String(text || '').trim();
  const up = t.toUpperCase();
  let kind = 'OTHER';
  if (up.startsWith('SUCCESS')) kind = 'SUCCESS';
  else if (up.startsWith('APPROVED')) kind = 'APPROVED';
  else if (up.startsWith('FAILED')) kind = 'FAILED';
  else if (up.startsWith('ERROR')) kind = 'ERROR';
  else if (up.startsWith('REJECTED')) kind = 'REJECTED';
  else if (up.startsWith('NOT ELIGIBLE')) kind = 'NOT_ELIGIBLE';
  const ok = kind === 'SUCCESS' || kind === 'APPROVED';
  const hardFail = kind === 'FAILED' || kind === 'ERROR';
  // friendly message: strip technical prefixes such as "FAILED (rolled back): "
  const message = t.replace(/^(FAILED|ERROR) \(rolled back\):\s*/i, '').replace(/^(SUCCESS|APPROVED|REJECTED|NOT ELIGIBLE):\s*/i, '');
  return { kind, ok, hardFail, raw: t, message };
}
module.exports = { classify };
