// index.js
import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { connectDB } from "./lib/db.js";
import http from "http";
import { Server as IOServer } from "socket.io";
import jwt from "jsonwebtoken";
import User from "./models/user.model.js";
import Message from "./models/message.model.js";
import cloudinary from "./lib/cloudinary.js";
import cors from 'cors';

dotenv.config();

const app = express();
app.use(express.json());
app.use(cookieParser());

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:3000";


app.use(cors({
  origin: FRONTEND_ORIGIN,
  credentials: true
}));
  

// routes (keep as before)
import authRoutes from "./routes/auth.route.js";
import profileRoutes from "./routes/profile.route.js";
import adminRoutes from "./routes/admin.route.js";
import postRoutes from "./routes/post.route.js";
import interestRoutes from "./routes/interest.route.js";
import reviewRoutes from "./routes/review.route.js";
import inquiryRoutes from "./routes/inquiry.route.js";
import historyRoutes from "./routes/history.route.js";
import postViewRoutes from "./routes/postview.route.js";
import messageRoutes from "./routes/message.route.js";
import { protectRoute } from "./middleware/auth.middleware.js";

const port = process.env.PORT || 5000;

app.use("/api/auth", authRoutes);
app.use("/api", protectRoute, profileRoutes);
app.use("/api", protectRoute, adminRoutes);
app.use("/api", protectRoute, postRoutes);
app.use("/api", protectRoute, interestRoutes);
app.use("/api", protectRoute, reviewRoutes);
app.use("/api", protectRoute, inquiryRoutes);
app.use("/api", protectRoute, historyRoutes);
app.use("/api", protectRoute, postViewRoutes);
app.use("/api/message", protectRoute, messageRoutes);

// create http server & attach socket.io
const server = http.createServer(app);
const io = new IOServer(server, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || "*",
    credentials: true
  }
});

/**
 * Helper: parse cookie header into object
 * (simple parser - works for "jwt=TOKEN; other=..." format)
 */
const parseCookies = (cookieHeader = "") =>
  Object.fromEntries(
    cookieHeader
      .split(";")
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => {
        const idx = c.indexOf("=");
        return [c.substring(0, idx), c.substring(idx + 1)];
      })
  );

/**
 * Socket auth middleware: read cookie 'jwt' or ?token=...
 * jwt payload contains { userId } per your genrateToken
 */
io.use(async (socket, next) => {
  try {
    const rawCookie = socket.handshake.headers.cookie || "";
    const cookies = parseCookies(rawCookie);
    let token = cookies.jwt || socket.handshake.query?.token;

    if (!token) return next(new Error("Authentication error: token missing"));

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.userId) return next(new Error("Authentication error: invalid token"));

    const user = await User.findById(decoded.userId).select("-password");
    if (!user) return next(new Error("Authentication error: user not found"));

    socket.user = user;
    return next();
  } catch (err) {
    console.error("socket auth error:", err.message);
    return next(new Error("Authentication error"));
  }
});

// Keep map of online sockets (userId -> Set(socketId))
const onlineUsers = new Map();

io.on("connection", (socket) => {
  const userId = socket.user._id.toString();

  // add socket to online set
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
  onlineUsers.get(userId).add(socket.id);

  // join personal room for direct emits
  socket.join(`user_${userId}`);

  // optional: broadcast presence change
  socket.broadcast.emit("user_online", { userId });

  // handle send_message (from client)
  socket.on("send_message", async (payload) => {
    // payload: { to, text, image? }
    try {
      const { to, text, image } = payload;
      let imageUrl;

      if (image) {
        if (!/^https?:\/\//.test(image)) {
          const uploadResponse = await cloudinary.uploader.upload(image);
          imageUrl = uploadResponse.secure_url;
        } else {
          imageUrl = image;
        }
      }

      const newMessage = new Message({
        senderId: socket.user._id,
        receiverId: to,
        text,
        image: imageUrl
      });

      const saved = await newMessage.save();

      // emit ack to sender
      socket.emit("message_sent", saved);
      // emit to receiver room
      io.to(`user_${to}`).emit("receive_message", saved);
    } catch (err) {
      console.error("socket send_message error", err.message);
      socket.emit("error_sending_message", { message: "Could not send message" });
    }
  });

  // handle edit_message
  socket.on("edit_message", async ({ messageId, text }) => {
    try {
      const msg = await Message.findById(messageId);
      if (!msg) return socket.emit("error", { message: "Message not found" });
      if (msg.senderId.toString() !== socket.user._id.toString()) {
        return socket.emit("error", { message: "Not authorized to edit this message" });
      }
      msg.text = text ?? msg.text;
      msg.edited = true;
      const updated = await msg.save();
      io.to(`user_${updated.senderId}`).emit("message_edited", updated);
      io.to(`user_${updated.receiverId}`).emit("message_edited", updated);
    } catch (err) {
      console.error("socket edit_message error", err.message);
    }
  });

  // handle delete_message
  socket.on("delete_message", async ({ messageId }) => {
    try {
      const msg = await Message.findById(messageId);
      if (!msg) return socket.emit("error", { message: "Message not found" });
      if (msg.senderId.toString() !== socket.user._id.toString()) {
        return socket.emit("error", { message: "Not authorized to delete this message" });
      }
      await Message.findByIdAndDelete(messageId);
      io.to(`user_${msg.senderId}`).emit("message_deleted", { messageId });
      io.to(`user_${msg.receiverId}`).emit("message_deleted", { messageId });
    } catch (err) {
      console.error("socket delete_message error", err.message);
    }
  });

  // handle react_message
  socket.on("react_message", async ({ messageId, emoji }) => {
    try {
      const msg = await Message.findById(messageId);
      if (!msg) return socket.emit("error", { message: "Message not found" });
      const userIdStr = socket.user._id.toString();

      const existingIndex = msg.reactions.findIndex(
        (r) => r.userId.toString() === userIdStr && r.emoji === emoji
      );

      if (existingIndex !== -1) {
        msg.reactions.splice(existingIndex, 1);
      } else {
        msg.reactions.push({ userId: socket.user._id, emoji });
      }

      const updated = await msg.save();
      io.to(`user_${msg.senderId}`).emit("message_reacted", updated);
      io.to(`user_${msg.receiverId}`).emit("message_reacted", updated);
    } catch (err) {
      console.error("socket react_message error", err.message);
    }
  });

  // typing indicator
  socket.on("typing", ({ to, isTyping }) => {
    io.to(`user_${to}`).emit("typing", { from: userId, isTyping });
  });

  // disconnect cleanup
  socket.on("disconnect", () => {
    const set = onlineUsers.get(userId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        onlineUsers.delete(userId);
        socket.broadcast.emit("user_offline", { userId });
      }
    }
  });
});

// start server
server.listen(port, () => {
  console.log(`Server running on ${port}`);
  connectDB();
});
