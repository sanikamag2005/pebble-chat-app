const jwt = require('jsonwebtoken');
module.exports = (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  try {
    req.userId = String(jwt.verify(token, process.env.JWT_SECRET).id);
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
};
