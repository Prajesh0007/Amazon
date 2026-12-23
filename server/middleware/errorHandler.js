const { ZodError } = require('zod');
const env = require('../config/env');

const notFound = (req, res) => {
  res.status(404).json({ message: 'That address does not exist.' });
};

// Express recognises an error handler by its four arguments, so `next` has to stay.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return res.end();

  if (err instanceof ZodError) {
    const fields = err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
    return res.status(400).json({ message: fields[0]?.message || 'Check the form and try again.', fields });
  }
  if (err.name === 'CastError') return res.status(400).json({ message: 'That id is not valid.' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: 'Some of the details are missing or not valid.' });
  if (err.code === 11000) return res.status(409).json({ message: 'That already exists.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'The request body is not valid JSON.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'The request is too large.' });

  const status = err.status || 500;
  // 503 is the planned answer while the database is away, and the connection failure is already logged once.
  if (status >= 500 && status !== 503) console.error('[error]', req.method, req.path, err);

  // Unexpected errors can contain hostnames, paths or queries, so they stay in the server log.
  const body = { message: status >= 500 && !err.status ? 'Something went wrong on our side. Try again in a moment.' : err.message };
  if (err.details) body.details = err.details;
  if (!env.isProduction && status >= 500) body.debug = err.message;
  return res.status(status).json(body);
};

module.exports = { errorHandler, notFound };
