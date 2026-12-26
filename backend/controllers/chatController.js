const pool = require("../config/db");

// Send a chat message
const sendMessage = async (req, res) => {
    try {
        const matchId = req.params.id;
        const userId = req.user.id;
        const { text } = req.body;

        if (!text || !text.trim()) {
            return res.status(400).json({
                message: "Message cannot be empty"
            });
        }

        if (text.length > 500) {
            return res.status(400).json({
                message: "Message cannot exceed 500 characters"
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO chat_messages (match_id, user_id, message)
             VALUES (?, ?, ?)`,
            [matchId, userId, text.trim()]
        );

        // Get sender's name
        const [users] = await pool.execute(
            "SELECT name FROM users WHERE id = ?",
            [userId]
        );

        const chat = {
            id: result.insertId,
            match_id: matchId,
            user_id: userId,
            name: users[0].name,
            message: text.trim()
        };

        const broadcastChat = req.app.get("broadcastChat");
        broadcastChat(matchId, chat);

        res.status(201).json({
            message: "Message sent successfully",
            chat
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Failed to send message"
        });
    }
};

// Get chat messages
const getMessages = async (req, res) => {
    try {
        const matchId = req.params.id;

        const [messages] = await pool.execute(
            `SELECT
                c.id,
                c.match_id,
                c.user_id,
                u.name,
                c.message,
                c.created_at
             FROM chat_messages c
             JOIN users u ON c.user_id = u.id
             WHERE c.match_id = ?
             ORDER BY c.id ASC`,
            [matchId]
        );

        res.status(200).json({ messages });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            message: "Failed to fetch chat messages"
        });
    }
};

module.exports = { sendMessage ,getMessages};