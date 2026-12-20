const router = require('express').Router();
const multer = require('multer');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const auth = require('../middleware/auth');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
router.use(auth);

// Only real images: extension comes from the type, never from the file name,
// and the file's first bytes must match an image format (magic bytes).
const TYPES = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
  'image/gif': '.gif', 'image/heic': '.heic', 'image/heif': '.heif',
};
const dir = path.join(__dirname, '../../uploads');
fs.mkdirSync(dir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: dir,
    filename: (_r, f, cb) => cb(null, crypto.randomBytes(16).toString('hex') + TYPES[f.mimetype]),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_r, f, cb) => cb(TYPES[f.mimetype] ? null : new Error('Only images are allowed'), !!TYPES[f.mimetype]),
});

function looksLikeImage(file) {
  const b = Buffer.alloc(16);
  const fd = fs.openSync(file.path, 'r');
  const n = fs.readSync(fd, b, 0, 16, 0);
  fs.closeSync(fd);
  if (n < 12) return false;
  const ascii = (s, e) => b.toString('ascii', s, e);
  return (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)              // jpeg
    || (b[0] === 0x89 && ascii(1, 4) === 'PNG')                          // png
    || ascii(0, 4) === 'GIF8'                                            // gif
    || (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP')               // webp
    || (ascii(4, 8) === 'ftyp' && /heic|heix|hevc|mif1|msf1/.test(ascii(8, 12))); // heic/heif
}

router.post('/upload', (req, res) => {
  upload.single('image')(req, res, (err) => {
    if (err) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400)
        .json({ error: tooBig ? 'Photo is too large (max 5 MB)' : 'Only images are allowed' });
    }
    if (!req.file) return res.status(400).json({ error: 'No file' });
    if (!looksLikeImage(req.file)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'That file is not a real image' });
    }
    res.json({ url: '/uploads/' + req.file.filename });
  });
});

async function memberConv(req, res) {
  if (!mongoose.isValidObjectId(req.params.conversationId)) {
    res.status(403).json({ error: 'Not a member' });
    return null;
  }
  const conv = await Conversation.findOne({ _id: req.params.conversationId, members: req.userId });
  if (!conv) res.status(403).json({ error: 'Not a member' });
  return conv;
}

router.get('/:conversationId/search', async (req, res) => {
  const conv = await memberConv(req, res);
  if (!conv) return;
  const raw = typeof req.query.q === 'string' ? req.query.q : '';
  const q = raw.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!q) return res.json([]);
  res.json(await Message.find({ conversation: conv._id, deleted: { $ne: true }, text: new RegExp(q, 'i') })
    .sort({ createdAt: -1, _id: -1 }).limit(50).populate('sender', 'name'));
});

// GET /api/messages/:conversationId?before=<ISO date>&beforeId=<_id>&limit=20 (newest first)
// beforeId breaks ties so messages sent in the same millisecond are not skipped.
router.get('/:conversationId', async (req, res) => {
  const conv = await memberConv(req, res);
  if (!conv) return;
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
  let filter = { conversation: conv._id };
  if (req.query.before) {
    const before = new Date(req.query.before);
    if (Number.isNaN(before.getTime())) return res.status(400).json({ error: 'Invalid date' });
    const older = [{ createdAt: { $lt: before } }];
    if (mongoose.isValidObjectId(req.query.beforeId || ''))
      older.push({ createdAt: before, _id: { $lt: req.query.beforeId } });
    filter = { conversation: conv._id, $or: older };
  }
  const msgs = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).populate('sender', 'name avatar');
  res.json(msgs);
});

module.exports = router;
