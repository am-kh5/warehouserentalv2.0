 import express from "express";
  const router = express.Router();
import { createPost,viewPosts,editPost,deletePost, getMyPosts} from "../controllers/post.controller.js";

router.post("/post-create", createPost);
router.get("/home",viewPosts);
router.put("/user/post-edit/:id", editPost); 
router.delete("/user/post-delete/:id", deletePost); 
router.get("/user/myposts", getMyPosts); 

//thinking of an app name  .... 


export default router ; 


