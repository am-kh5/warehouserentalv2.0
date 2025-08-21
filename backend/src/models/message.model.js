// src/models/message.model.js
import mongoose from "mongoose";

const reactionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  emoji: { type: String, required: true }
}, { _id: false });

const messageSchema = new mongoose.Schema({
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  receiverId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  text: { type: String, default: "" },
  image: { type: String, default: "" },
  edited: { type: Boolean, default: false },
  reactions: { type: [reactionSchema], default: [] }
}, { timestamps: true });

const Message = mongoose.model("Message", messageSchema);
export default Message;
// This model defines the structure of a message in the chat application.