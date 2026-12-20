const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');

const push = require('../push');

const MAX_TEXT = 4000;
const cleanText = (t) => (typeof t === 'string' ? t.trim().slice(0, MAX_TEXT) : '');
// Only photos this server uploaded may be attached to a message.
const cleanImage = (i) =>
  (typeof i === 'string' && /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp|gif|heic|heif)$/.test(i) ? i : undefined);
const validId = (i) => typeof i === 'string' && mongoose.isValidObjectId(i);
const safeAck = (ack) => (typeof ack === 'function' ? ack : () => {});

module.exports = (io) => {
  // Recompute sent/delivered/seen from who has received/read it, tell the sender.
  // Status is written with updateOne so it never overwrites seenBy/deliveredTo
  // changes made at the same moment on another device.
  async function refresh(msg, members) {
    const need = members.map(String).filter((m) => m !== String(msg.sender));
    const del = new Set(msg.deliveredTo.map(String));
    const seen = new Set(msg.seenBy.map(String));
    let status = 'sent';
    if (need.every((m) => seen.has(m))) status = 'seen';
    else if (need.every((m) => del.has(m))) status = 'delivered';
    if (status !== msg.status) {
      msg.status = status;
      await Message.updateOne({ _id: msg._id }, { $set: { status } });
      io.to(`user:${msg.sender}`).emit('message:status', {
        messageId: msg._id, conversationId: msg.conversation, status,
      });
    }
  }

  const isOnline = async (uid) => (await io.in(`user:${uid}`).fetchSockets()).length > 0;

  // JWT is sent on connection in handshake.auth
  io.use((socket, next) => {
    try {
      socket.userId = String(jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET).id);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const uid = socket.userId;
    try {
      if (!(await User.exists({ _id: uid }))) return socket.disconnect(true);
      socket.join(`user:${uid}`);

      const convs = await Conversation.find({ members: uid });
      convs.forEach((c) => socket.join(`conv:${c._id}`));

      await User.findByIdAndUpdate(uid, { isOnline: true });
      socket.broadcast.emit('presence', { userId: uid, isOnline: true });

      // anything sent while I was offline is now "delivered"
      const pending = await Message.find({
        conversation: { $in: convs.map((c) => c._id) },
        sender: { $ne: uid }, deliveredTo: { $ne: uid },
      });
      for (const m of pending) {
        await Message.updateOne({ _id: m._id }, { $addToSet: { deliveredTo: uid } });
        if (!m.deliveredTo.map(String).includes(uid)) m.deliveredTo.push(uid);
        const conv = convs.find((c) => String(c._id) === String(m.conversation));
        if (conv) await refresh(m, conv.members);
      }
    } catch (e) { console.error('Socket connect failed', e.message); }

    socket.on('message:send', async (payload, ack) => {
      ack = safeAck(ack);
      try {
        const { conversationId } = payload || {};
        const text = cleanText(payload?.text);
        const image = cleanImage(payload?.image);
        if (!text && !image) return ack({ error: 'Empty message' });
        if (!validId(conversationId)) return ack({ error: 'Not a member' });
        const conv = await Conversation.findOne({ _id: conversationId, members: uid });
        if (!conv) return ack({ error: 'Not a member' });

        const msg = await Message.create({
          conversation: conv._id, sender: uid, text: text || undefined, image,
          seenBy: [uid], deliveredTo: [uid],
        });
        const others = conv.members.filter((m) => String(m) !== uid);
        for (const m of others) if (await isOnline(m)) msg.deliveredTo.push(m);
        await msg.save();
        await refresh(msg, conv.members);

        const inc = {};
        others.forEach((m) => (inc[`unread.${m}`] = 1));
        await Conversation.updateOne({ _id: conv._id }, { $set: { lastMessage: msg._id }, $inc: inc });

        await msg.populate('sender', 'name avatar');
        io.to(`conv:${conv._id}`).emit('message:new', msg);
        ack({ ok: true });
        push(others, conv, msg).catch((e) => console.error('Push failed', e.message));
      } catch (e) {
        console.error(e);
        ack({ error: 'Failed to send' });
      }
    });

    // only the sender can edit or delete their own message
    const change = async (messageId, update, ack, after) => {
      ack = safeAck(ack);
      try {
        if (!validId(messageId)) return ack({ error: 'Not allowed' });
        const msg = await Message.findOne({ _id: messageId, sender: uid, deleted: false });
        if (!msg || !(await Conversation.exists({ _id: msg.conversation, members: uid })))
          return ack({ error: 'Not allowed' });
        const updated = await Message.findByIdAndUpdate(
          msg._id, update, { new: true }).populate('sender', 'name avatar');
        if (after) after(msg);
        io.to(`conv:${updated.conversation}`).emit('message:updated', updated);
        ack({ ok: true });
      } catch (e) { console.error(e); ack({ error: 'Failed' }); }
    };
    socket.on('message:edit', (payload, ack) => {
      const text = cleanText(payload?.text);
      if (!text) return safeAck(ack)({ error: 'Empty message' });
      change(payload?.messageId, { $set: { text, edited: true } }, ack);
    });
    socket.on('message:delete', (payload, ack) =>
      change(payload?.messageId, { $set: { deleted: true }, $unset: { text: '', image: '' } }, ack, (msg) => {
        // also remove the photo file, so its old link stops working
        const img = cleanImage(msg.image);
        if (img) fs.unlink(path.join(__dirname, '../../uploads', path.basename(img)), () => {});
      }));

    // I opened a chat: mark messages as seen and clear my unread count
    socket.on('message:seen', async (payload) => {
      try {
        const conversationId = payload?.conversationId;
        if (!validId(conversationId)) return;
        const conv = await Conversation.findOne({ _id: conversationId, members: uid });
        if (!conv) return;
        await Conversation.updateOne({ _id: conv._id }, { $set: { [`unread.${uid}`]: 0 } });
        const msgs = await Message.find({ conversation: conv._id, sender: { $ne: uid }, seenBy: { $ne: uid } });
        for (const m of msgs) {
          await Message.updateOne({ _id: m._id }, { $addToSet: { seenBy: uid, deliveredTo: uid } });
          if (!m.seenBy.map(String).includes(uid)) m.seenBy.push(uid);
          if (!m.deliveredTo.map(String).includes(uid)) m.deliveredTo.push(uid);
          await refresh(m, conv.members);
        }
      } catch (e) { console.error('message:seen failed', e.message); }
    });

    socket.on('typing', (payload) => {
      const conversationId = payload?.conversationId;
      // only members (sockets joined to the room) may send typing into a chat
      if (!validId(conversationId) || !socket.rooms.has(`conv:${conversationId}`)) return;
      socket.to(`conv:${conversationId}`).emit('typing', {
        conversationId, userId: uid, isTyping: !!payload.isTyping,
      });
    });

    socket.on('disconnect', async () => {
      try {
        if (await isOnline(uid)) return; // still connected on another device
        const lastSeen = new Date();
        await User.findByIdAndUpdate(uid, { isOnline: false, lastSeen });
        socket.broadcast.emit('presence', { userId: uid, isOnline: false, lastSeen });
      } catch (e) { console.error('disconnect failed', e.message); }
    });
  });
};
