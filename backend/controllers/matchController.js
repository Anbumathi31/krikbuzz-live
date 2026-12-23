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

module.exports = { getAllMatches , createMatch, getMatchBalls};