
const express = require("express");

const router = express.Router({
    mergeParams: true
});

const { askMatch } = require("../controllers/aiController");

const {
    authenticateToken
} = require("../middleware/authMiddleware");

// Ask questions about a match
router.post("/", authenticateToken, askMatch);

module.exports = router;
