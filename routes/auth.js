const express = require('express');
const jwt = require('jsonwebtoken');
const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body;

  if(username === 'enstock' && password === '325uF3R3NWjPe') {
    const user = { id: 1, username: 'enstock'};
    const token = jwt.sign(user, process.env.JWT_SECRET, {expiresIn:'1h'});
    res.json({ token });
  } else {
    res.status(401).json({ message: 'Invalid credentials '});
  }
});

module.exports = router;