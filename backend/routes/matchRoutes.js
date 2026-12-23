const express = require("express");
const router = express.Router();

const {
    getAllMatches,
    createMatch,
    getMatchBalls
} = require("../controllers/matchController");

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

router.get("/:id/balls", getMatchBalls);

module.exports = router;