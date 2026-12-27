
const pool = require("../config/db");
const groq = require("../config/groq");

// Ask questions about the live match
const askMatch = async (req, res) => {
    try {
        const matchId = req.params.id;
        const { question } = req.body;

        // Validate question
        if (!question || typeof question !== "string" || !question.trim()) {
            return res.status(400).json({
                message: "Please enter a question."
            });
        }

        if (question.length > 500) {
            return res.status(400).json({
                message: "Question cannot exceed 500 characters."
            });
        }

        // Get match details
        const [matches] = await pool.execute(
            `SELECT id, team1, team2, venue, match_format, status
             FROM matches
             WHERE id = ?`,
            [matchId]
        );

        if (matches.length === 0) {
            return res.status(404).json({
                message: "Match not found."
            });
        }

        // Get innings statistics
        const [statistics] = await pool.execute(
            `SELECT
                innings,
                COUNT(*) AS deliveries,
                SUM(total_runs) AS total_runs,
                SUM(is_wicket) AS wickets
             FROM balls
             WHERE match_id = ?
             GROUP BY innings`,
            [matchId]
        );

        // Get latest 12 deliveries
        const [recentBalls] = await pool.execute(
            `SELECT
                seq,
                innings,
                over_number,
                ball_number,
                batter,
                bowler,
                batter_runs,
                extra_runs,
                total_runs,
                is_wicket,
                commentary
             FROM balls
             WHERE match_id = ?
             ORDER BY seq DESC
             LIMIT 12`,
            [matchId]
        );

        recentBalls.reverse();

        // Prepare match context
        const matchContext = {
            match: matches[0],
            statistics,
            recentBalls
        };

        // Ask Groq AI
        const response = await groq.chat.completions.create({
            model: "openai/gpt-oss-120b",

            messages: [
                {
                    role: "system",
                    content: `
You are Krikbuzz Live, an expert cricket assistant.

Rules:
1. Answer using only the provided match data.
2. Never invent scores, wickets, player statistics or match events.
3. If the requested information is unavailable, clearly say so.
4. Explain cricket-related questions in simple language.
5. Keep answers short and useful.
6. Do not assume missing data means zero.
                    `
                },
                {
                    role: "user",
                    content: `
MATCH DATA:
${JSON.stringify(matchContext)}

USER QUESTION:
${question.trim()}
                    `
                }
            ],

            temperature: 0.3,
            max_tokens: 300
        });

        const answer = response.choices?.[0]?.message?.content;

        if (!answer) {
            return res.status(502).json({
                message: "AI returned an empty response."
            });
        }

        return res.status(200).json({
            answer
        });

    } catch (error) {

        console.error("Ask Match Error:", error);

        // Return useful error categories without exposing API secrets
        if (error.status === 401) {
            return res.status(502).json({
                message: "AI authentication failed. Check the Groq API key."
            });
        }

        if (error.status === 429) {
            return res.status(503).json({
                message: "AI request limit reached. Please try again later."
            });
        }

        if (error.status === 400 || error.status === 404) {
            return res.status(502).json({
                message: "The selected AI model is unavailable or the request is invalid."
            });
        }

        return res.status(500).json({
            message: "Failed to generate AI answer."
        });
    }
};

module.exports = {
    askMatch
};
