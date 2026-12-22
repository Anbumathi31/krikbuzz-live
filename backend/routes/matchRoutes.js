const express = require("express");
const router = express.Router();

const { getAllMatches, createMatch } = require("../controllers/matchController");

const {
    authenticateToken,
    authorizeRole
} = require("../middleware/authMiddleware");

router.get("/", getAllMatches);

router.post(
    "/",
    authenticateToken,
    authorizeRole("admin"),
    createMatch
);

module.exports = router;