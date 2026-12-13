/** validate({ body: schema, query: schema, params: schema }) -> replaces req.* with parsed values */
const validate = (schemas) => (req, _res, next) => {
  try {
    for (const k of ['params', 'query', 'body']) {
      if (schemas[k]) req[k] = schemas[k].parse(req[k] ?? {});
    }
    next();
  } catch (e) { next(e); }
};
module.exports = { validate };
