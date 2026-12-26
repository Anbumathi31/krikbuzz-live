const express = require("express");
const router = express.Router();

const {
    getAllMatches,
    createMatch,
    getMatchBalls, createPrediction, getLeaderboard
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

router.post(
    "/:id/predictions",
    authenticateToken,
    createPrediction
);

router.get("/:id/balls", getMatchBalls);

router.get("/:id/leaderboard", getLeaderboard);

module.exports = router;