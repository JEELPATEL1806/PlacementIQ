const jwt = require('jsonwebtoken');

// Reads "Authorization: Bearer <token>" and sets req.userId
module.exports = (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in' });
  try {
    req.userId = jwt.verify(token, process.env.JWT_SECRET).id;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Session expired, please log in again' });
  }
};
