const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const pub = (u) => ({ id: u._id, name: u.name, email: u.email, avatar: u.avatar });
const isStr = (v) => typeof v === 'string';
const normEmail = (v) => (isStr(v) ? v.trim().toLowerCase() : '');
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Compared against when the email does not exist, so login timing does not
// reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

router.post('/register', async (req, res) => {
  const { name, password } = req.body || {};
  const email = normEmail(req.body?.email);
  if (!isStr(name) || !name.trim() || name.trim().length > 60 || !EMAIL_RX.test(email) || email.length > 254
      || !isStr(password) || password.length < 6 || password.length > 100)
    return res.status(400).json({ error: 'Name, a valid email and a 6+ character password are required' });
  if (await User.findOne({ email }))
    return res.status(409).json({ error: 'Email already registered' });
  try {
    const user = await User.create({ name: name.trim(), email, password: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: sign(user), user: pub(user) });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Email already registered' });
    throw e;
  }
});

router.post('/login', async (req, res) => {
  const email = normEmail(req.body?.email);
  const password = isStr(req.body?.password) ? req.body.password : '';
  if (!email || !password || password.length > 100)
    return res.status(400).json({ error: 'Email and password are required' });
  const user = await User.findOne({ email });
  const ok = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(user), user: pub(user) });
});

module.exports = router;
