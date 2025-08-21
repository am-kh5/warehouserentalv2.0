import jwt from "jsonwebtoken";
const isProd = process.env.NODE_ENV === "production";
export const genrateToken = (userId,res) => {
const token =jwt.sign({ userId }, process.env.JWT_SECRET, {expiresIn: "7d"});
res.cookie("jwt", token, {
maxAge:7 * 24 * 60 * 60 * 1000, 
httpOnly: true,
sameSite: isProd ? "none" : "lax",
secure : process.env.NODE_ENV !== "development" 
});
return token;
};
