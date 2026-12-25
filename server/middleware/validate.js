const { z } = require('zod');

/**
 * Parses parts of the request with zod. Unknown fields are dropped, so nobody can slip in
 * `role`, `price` or `isPaid`. Results go on `req.valid` because Express 5 makes `req.query` read-only.
 */
const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (schemas[part]) req.valid[part] = schemas[part].parse(req[part] ?? {});
  }
  next();
};

/** Somewhere in India. */
const spot = z.object({ lat: z.number().min(6).max(38), lng: z.number().min(68).max(98) });
const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'That id is not valid.');
const text = (min, max, label) =>
  z
    .string({ error: `${label} is missing.` })
    .trim()
    .min(min, min <= 1 ? `${label} is missing.` : `${label} needs at least ${min} characters.`)
    .max(max, `${label} can be at most ${max} characters.`);
const idParam = z.object({ id: objectId });

module.exports = { spot, validate, z, objectId, text, idParam };
