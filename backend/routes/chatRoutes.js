const express = require("express");
const router = express.Router({ mergeParams: true });

const { sendMessage,getMessages } = require("../controllers/chatController");
const { authenticateToken } = require("../middleware/authMiddleware");

router.post("/", authenticateToken, sendMessage);
// Get all messages for a match
router.get("/", authenticateToken, getMessages);

module.exports = router;