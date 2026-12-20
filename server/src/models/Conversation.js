const { Schema, model } = require('mongoose');
const id = { type: Schema.Types.ObjectId, ref: 'User' };
module.exports = model('Conversation', new Schema({
  isGroup: { type: Boolean, default: false },
  name: { type: String, trim: true, maxlength: 80 },
  avatar: String,
  members: [id],
  admins: [id],
  // For 1-to-1 chats: "smallerId_largerId". Unique+sparse stops two identical
  // direct chats being created when both people tap at the same moment.
  directKey: { type: String, unique: true, sparse: true },
  lastMessage: { type: Schema.Types.ObjectId, ref: 'Message' },
  unread: { type: Map, of: Number, default: {} },
}, { timestamps: true }));
