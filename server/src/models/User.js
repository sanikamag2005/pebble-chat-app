const { Schema, model } = require('mongoose');
module.exports = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true },
  avatar: String,
  isOnline: { type: Boolean, default: false },
  lastSeen: Date,
  pushToken: String,
}, { timestamps: true }));
