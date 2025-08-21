import { genrateToken } from "../lib/utils.js";
import bcrypt from "bcryptjs";
import User from "../models/user.model.js";
import cloudinary from "../lib/cloudinary.js"; 
export const signup = async (req, res) => {
  const { fullName, email, password } = req.body;
  if (!fullName || !email || !password) {
    return res.status(400).json({ message: "Please fill all fields" });
  }
  try {
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters long" });
    }
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: "User already exists" });
    }
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(password, salt);
    const newUser = new User({ fullName, email, password: hashed });

    genrateToken(newUser._id, res);
    await newUser.save();

    return res.status(201).json({
      _id: newUser._id,
      fullName: newUser.fullName,
      email: newUser.email,
      profilePicture: newUser.profilePicture,
      accountType: newUser.accountType,
    });
  } catch (error) {
    return res.status(500).json({ message: "Server error", error: error.message });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Please fill all fields" });
  }
  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.password);
    if (!isPasswordCorrect) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    genrateToken(user._id, res);
    return res.status(200).json({
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      profilePicture: user.profilePicture, // <-- align with schema
      accountType: user.accountType,
    });
  } catch (error) {
    console.log("error", error.message);
    return res.status(500).json({ message: "Internal server error" });
  }
};
export const logout =(req,res) => {
    try {
        res.cookie("jwt","",{maxAge:0});
        res.status(201).json({message:"logged out successfully "})
    } catch (error) {
        console.log("error in log out xontroller " ,error.message)
    }
};
export const updateProfile = async (req, res) => {
    try {
        const { fullName, email, profilePicture } = req.body;
        const userId = req.user._id;
        if (!profilePicture ) {
            return res.status(400).json({ message: "Profile picture required " });
        }
        const uploadResponse = await cloudinary.uploader.upload(profilePicture)
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            {
                fullName,
                email,
                profilePicture: uploadResponse.secure_url
            },
            { new: true }
        ).select("-password");
        res.status(200).json({
            _id: updatedUser._id,
            fullName: updatedUser.fullName,
            email: updatedUser.email,
            profilePicture: updatedUser.profilePicture,
            accountType: updatedUser.accountType
        });
    } catch (error) {
        console.log("error in update profile controller", error.message);
        res.status(500).json({ message: "Internal server error" });
        
    }
};
export const checkAuth = (req, res) => {
    try {
        const user = req.user;
        if (!user) {
            return res.status(401).json({ message: "Unauthorized" });
        }
        res.status(200).json({
            _id: user._id,
            fullName: user.fullName,
            email: user.email,
            profilePicture: user.profilePicture,
            accountType: user.accountType
        });
    } catch (error) {
        console.log("error in check auth controller", error.message);
        res.status(500).json({ message: "Internal server error" });
    }
}

