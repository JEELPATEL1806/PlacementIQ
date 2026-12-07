module.exports = (err, req, res, next) => {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';
  if (err.code === 'LIMIT_FILE_SIZE') { status = 400; message = `File is too large (max ${process.env.MAX_UPLOAD_MB || 5} MB)`; }
  if (err.name === 'ValidationError') status = 400;
  if (err.name === 'CastError') { status = 400; message = 'Invalid id'; }
  if (status === 500) { console.error(err); message = 'Internal server error'; }
  res.status(status).json({ error: message, ...(err.code && typeof err.code === 'string' && err.code.startsWith('gemini') ? { code: err.code } : {}) });
};
