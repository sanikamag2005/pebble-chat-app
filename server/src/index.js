require('dotenv').config();
require('express-async-errors');
const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

// Fail fast with a clear message instead of crashing later on first login.
if (!process.env.MONGO_URI) { console.error('MONGO_URI is not set (see server/.env.example)'); process.exit(1); }
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 20 || process.env.JWT_SECRET.startsWith('replace-')) {
  console.error('JWT_SECRET must be set to a long random text (20+ characters)');
  process.exit(1);
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '100kb' }));
// Uploaded photos only; nosniff + sandbox so a spoofed file can never run as a page.
// NOTE: on free hosts (Render) this disk is temporary - photos vanish on restart.
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  },
}));

app.get('/', (_req, res) => res.send('Chat server running'));
app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/conversations', require('./routes/conversations'));
app.use('/api/messages', require('./routes/messages'));

app.use((err, _req, res, _next) => {
  if (err.name === 'CastError' || err.name === 'ValidationError' || err.type === 'entity.parse.failed')
    return res.status(400).json({ error: 'Invalid data' });
  if (err.code === 11000) return res.status(409).json({ error: 'Already exists' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Data too large' });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.set('io', io);
require('./socket')(io);

mongoose
  .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 })
  .then(() => {
    const port = process.env.PORT || 5000; // Render/hosts set PORT themselves
    server.listen(port, '0.0.0.0', () => console.log('Server on port ' + port));
  })
  .catch((e) => { console.error('Mongo error', e.message); process.exit(1); });
