const jwt = require('jsonwebtoken');
require('dotenv').config();

const verifyToken = (req, res, next) => {
  let token = req.headers['authorization'];
  console.log("Authorization header:", token); // Log para verificar

  if (!token) {
    return res.status(403).json({ message: 'No token provided' });
  }

  // Si el token tiene el prefijo "Bearer ", lo eliminamos
  if (token.startsWith('Bearer ')) {
    token = token.slice(7, token.length).trim();
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      console.error("JWT verification error:", err);
      return res.status(401).json({ message: 'Failed to authenticate token' });
    }
    req.user = decoded;
    next();
  });
};

module.exports = verifyToken;
