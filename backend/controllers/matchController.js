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

module.exports = { getAllMatches };