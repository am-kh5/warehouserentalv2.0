// src/controllers/message.controller.js
import User from "../models/user.model.js";
import Message from "../models/message.model.js";
import Inquiry from "../models/inquiry.model.js";
import cloudinary from "../lib/cloudinary.js";

/**
 * Return all other users for sidebar (no password)
 */
export const getUsersForSideBar = async (req, res) => {
  try {
    const loggedinuserid = req.user._id;

    // Get distinct sender IDs
    const senders = await Message.find({ receiverId: loggedinuserid }).distinct("senderId");

    // Get distinct receiver IDs
    const receivers = await Message.find({ senderId: loggedinuserid }).distinct("receiverId");

    // Merge and remove self
    const messageUsers = [...new Set([...senders, ...receivers])].filter(
      id => id.toString() !== loggedinuserid.toString()
    );

    // Get owners of posts you’ve inquired about
    const inquiryOwners = await Inquiry.find({ userId: loggedinuserid }).distinct("ownerId");

    // Combine both sets of user IDs
    const combinedUserIds = [...new Set([...messageUsers, ...inquiryOwners])];

    // Fetch user details
    const users = await User.find({ _id: { $in: combinedUserIds } })
      .select("-password");

    res.status(200).json(users);
  } catch (error) {
    console.error("error in get users for sidebar", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};



/**
 * Get conversation between logged user and a specific user
 */
export const getMessages = async (req, res) => {
  try {
    const { id: userToChatId } = req.params;
    const myId = req.user._id;
    const messages = await Message.find({
      $or: [
        { senderId: myId, receiverId: userToChatId },
        { senderId: userToChatId, receiverId: myId }
      ]
    }).sort({ createdAt: 1 });
    res.status(200).json(messages);
  } catch (error) {
    console.error("error in get messages", error.message);
    res.status(500).json({ message: "Error in get messages" });
  }
};

/**
 * Send message (optional image). Saves to DB and returns saved message.
 */
export const sendMessage = async (req, res) => {
  try {
    const { text, image } = req.body;
    const { id: receiverId } = req.params;
    const senderId = req.user._id;

    let imageUrl;
    if (image) {
      // if image is already a remote URL, skip upload; else upload base64/dataURL to Cloudinary
      if (!/^https?:\/\//.test(image)) {
        const uploadResponse = await cloudinary.uploader.upload(image);
        imageUrl = uploadResponse.secure_url;
      } else {
        imageUrl = image;
      }
    }

    const newMessage = new Message({
      senderId,
      receiverId,
      text,
      image: imageUrl
    });

    const saved = await newMessage.save();
    res.status(201).json(saved);
  } catch (error) {
    console.error("error in send messages", error.message);
    res.status(500).json({ message: "Error in send message" });
  }
};

/**
 * Edit a message by messageId. Only sender can edit.
 */
export const editMessage = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const { text } = req.body;
    const userId = req.user._id;

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found" });

    if (message.senderId.toString() !== userId.toString()) {
      return res.status(403).json({ message: "You can't edit this message" });
    }

    message.text = text ?? message.text;
    message.edited = true;
    const updated = await message.save();
    res.status(200).json(updated);
  } catch (error) {
    console.error("error in edit message", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
};

/**
 * Delete a message by messageId. Only sender can delete.
 */
export const deleteMessage = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const userId = req.user._id;

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found" });

    if (message.senderId.toString() !== userId.toString()) {
      return res.status(403).json({ message: "You can't delete this message" });
    }

    await Message.findByIdAndDelete(messageId);
    res.status(200).json({ message: "Message deleted", messageId });
  } catch (error) {
    console.error("error in delete message", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
};

/**
 * React to a message. Toggles same reaction by same user.
 */
export const reactToMessage = async (req, res) => {
  try {
    const { id: messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user._id;

    if (!emoji) return res.status(400).json({ message: "Emoji is required" });

    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found" });

    const existingIndex = message.reactions.findIndex(
      (r) => r.userId.toString() === userId.toString() && r.emoji === emoji
    );

    if (existingIndex !== -1) {
      // remove reaction
      message.reactions.splice(existingIndex, 1);
    } else {
      // add reaction
      message.reactions.push({ userId, emoji });
    }

    const updated = await message.save();
    res.status(200).json(updated);
  } catch (error) {
    console.error("error in react to message", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
};
