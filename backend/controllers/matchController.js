const pool = require("../config/db");

const getAllMatches = async (req, res) => {
    try {
        const [matches] = await pool.execute(
            "SELECT * FROM matches"
        );

        res.status(200).json({
            matches: matches
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to fetch matches"
        });
    }
};

const createMatch = async (req, res) => {
    try {
        const { team1, team2, venue, match_format, status } = req.body;

        if (!team1 || !team2 || !match_format) {
            return res.status(400).json({
                message: "Team names and match format are required"
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO matches
            (team1, team2, venue, match_format, status)
            VALUES (?, ?, ?, ?, ?)`,
            [
                team1,
                team2,
                venue || null,
                match_format,
                status || "upcoming"
            ]
        );

        res.status(201).json({
            message: "Match created successfully",
            matchId: result.insertId
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to create match"
        });
    }
};

const getMatchBalls = async (req, res) => {
    try {
        const matchId = req.params.id;
        const since = Number(req.query.since) || 0;

        const [balls] = await pool.execute(
            `SELECT * FROM balls
             WHERE match_id = ? AND seq > ?
             ORDER BY seq ASC`,
            [matchId, since]
        );

        res.status(200).json({
            balls: balls
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to fetch match balls"
        });
    }
};

const createPrediction = async (req, res) => {
    try {
        const matchId = req.params.id;
        const userId = req.user.id;

        const { innings, over, bucket } = req.body;

        if (!innings || over === undefined || !bucket) {
            return res.status(400).json({
                message: "All fields are required"
            });
        }

        const allowedBuckets = ["0-5", "6-10", "11+"];

        if (!allowedBuckets.includes(bucket)) {
            return res.status(400).json({
                message: "Invalid prediction bucket"
            });
        }

        if (![1, 2].includes(Number(innings)) ||
            !Number.isInteger(Number(over)) ||
            Number(over) < 0) {
            return res.status(400).json({
                message: "Invalid innings or over"
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO predictions
            (user_id, match_id, innings, over_number, bucket)
            VALUES (?, ?, ?, ?, ?)`,
            [userId, matchId, innings, over, bucket]
        );

        res.status(201).json({
            message: "Prediction submitted successfully",
            predictionId: result.insertId
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "You have already predicted for this over"
            });
        }

        console.error(error);

        res.status(500).json({
            message: "Failed to submit prediction"
        });
    }
};


const getLeaderboard = async (req, res) => {
    try {
        const matchId = req.params.id;

        const [leaderboard] = await pool.execute(
            `SELECT
                u.id AS user_id,
                u.name,
                COALESCE(SUM(p.points), 0) AS total_points
             FROM predictions p
             JOIN users u ON p.user_id = u.id
             WHERE p.match_id = ?
             GROUP BY u.id, u.name
             ORDER BY total_points DESC, u.name ASC`,
            [matchId]
        );

        res.status(200).json({
            leaderboard
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Failed to fetch leaderboard"
        });
    }
};


module.exports = { getAllMatches , createMatch, getMatchBalls, createPrediction, getLeaderboard};