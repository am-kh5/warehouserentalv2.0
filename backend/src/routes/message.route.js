// src/routes/message.route.js
import express from "express";
import { protectRoute } from "../middleware/auth.middleware.js";
import {
  getUsersForSideBar,
  getMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  reactToMessage
} from "../controllers/message.controller.js";

const router = express.Router();

router.get("/users", protectRoute, getUsersForSideBar);
router.get("/:id", protectRoute, getMessages);
router.post("/send/:id", protectRoute, sendMessage);

router.put("/edit/:id", protectRoute, editMessage);        
router.delete("/delete/:id", protectRoute, deleteMessage); 
router.post("/react/:id", protectRoute, reactToMessage);   

export default router;
