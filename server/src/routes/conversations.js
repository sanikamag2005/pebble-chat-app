const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
router.use(auth);

const populate = (q) =>
  q.populate('members', 'name avatar isOnline lastSeen')
   .populate({ path: 'lastMessage', populate: { path: 'sender', select: 'name' } });

const shape = (c, uid) => {
  const o = c.toObject();
  o.members = (o.members || []).filter(Boolean); // a deleted user populates as null
  delete o.directKey;
  o.unread = (c.unread && c.unread.get(String(uid))) || 0;
  return o;
};

const validIds = (ids) =>
  Array.isArray(ids) && ids.length <= 100 && ids.every((i) => typeof i === 'string' && mongoose.isValidObjectId(i));

// every id must be a real, existing user (no ghost members)
async function allExist(ids) {
  return (await User.countDocuments({ _id: { $in: ids } })) === new Set(ids).size;
}

// join members' sockets to the new room and tell them
async function announce(req, conv) {
  const io = req.app.get('io');
  for (const m of conv.members) {
    const id = m._id || m;
    io.in(`user:${id}`).socketsJoin(`conv:${conv._id}`);
    io.to(`user:${id}`).emit('conversation:new', { id: conv._id });
  }
}

router.get('/', async (req, res) => {
  const list = await populate(
    Conversation.find({ members: req.userId }).sort({ updatedAt: -1 })
  );
  res.json(list.map((c) => shape(c, req.userId)));
});

router.post('/direct', async (req, res) => {
  const { userId } = req.body || {};
  if (typeof userId !== 'string' || !mongoose.isValidObjectId(userId) || userId === req.userId)
    return res.status(400).json({ error: 'Invalid user' });
  if (!(await User.exists({ _id: userId }))) return res.status(404).json({ error: 'User not found' });
  const directKey = [req.userId, userId].sort().join('_');
  let conv = await Conversation.findOne({
    isGroup: false, members: { $all: [req.userId, userId], $size: 2 },
  });
  if (!conv) {
    try {
      conv = await Conversation.create({ members: [req.userId, userId], directKey });
      await announce(req, conv);
    } catch (e) {
      if (e.code !== 11000) throw e; // the other person created it at the same moment
      conv = await Conversation.findOne({ directKey });
    }
  }
  conv = await populate(Conversation.findById(conv._id));
  res.json(shape(conv, req.userId));
});

router.post('/group', async (req, res) => {
  const { name, memberIds = [] } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80
      || !validIds(memberIds) || memberIds.length < 1)
    return res.status(400).json({ error: 'Group name and at least one member are required' });
  const members = [...new Set([req.userId, ...memberIds])];
  if (!(await allExist(members))) return res.status(400).json({ error: 'Some members do not exist' });
  let conv = await Conversation.create({ isGroup: true, name: name.trim(), members, admins: [req.userId] });
  await announce(req, conv);
  conv = await populate(Conversation.findById(conv._id));
  res.status(201).json(shape(conv, req.userId));
});

router.post('/:id/members', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Group not found' });
  const conv = await Conversation.findById(req.params.id);
  if (!conv || !conv.isGroup) return res.status(404).json({ error: 'Group not found' });
  if (!conv.admins.map(String).includes(req.userId))
    return res.status(403).json({ error: 'Only admins can add members' });
  const userIds = req.body?.userIds;
  if (!validIds(userIds) || userIds.length < 1)
    return res.status(400).json({ error: 'No members given' });
  if (!(await allExist(userIds))) return res.status(400).json({ error: 'Some members do not exist' });
  await Conversation.updateOne({ _id: conv._id }, { $addToSet: { members: { $each: userIds } } });
  const updated = await populate(Conversation.findById(conv._id));
  await announce(req, updated);
  res.json(shape(updated, req.userId));
});

module.exports = router;
