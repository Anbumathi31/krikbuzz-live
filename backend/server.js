
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");

const { WebSocketServer } = require("ws");

const pool = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const matchRoutes = require("./routes/matchRoutes");
const chatRoutes = require("./routes/chatRoutes");
const aiRoutes = require("./routes/aiRoutes");

const app = express();

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Middlewares
app.use(cors());
app.use(express.json());

// Broadcast live ball to connected clients
function broadcastBall(matchId, ball) {

    wss.clients.forEach((client) => {

        if (
            client.readyState === 1 &&
            client.matchId === String(matchId)
        ) {

            client.send(JSON.stringify({
                type: "ball",
                matchId,
                seq: ball.seq,
                ball
            }));

        }

    });

}

// Evaluate predictions after an over
async function evaluatePredictions(matchId, innings, overNumber) {

    const connection = await pool.getConnection();

    try {

        await connection.beginTransaction();

        const [balls] = await connection.execute(
            `SELECT total_runs
             FROM balls
             WHERE match_id = ?
             AND innings = ?
             AND over_number = ?`,
            [matchId, innings, overNumber]
        );

        const actualRuns = balls.reduce(
            (total, ball) => total + Number(ball.total_runs),
            0
        );

        const [predictions] = await connection.execute(
            `SELECT id, bucket
             FROM predictions
             WHERE match_id = ?
             AND innings = ?
             AND over_number = ?
             AND evaluated = FALSE
             FOR UPDATE`,
            [matchId, innings, overNumber]
        );

        for (const prediction of predictions) {

            const [minRuns, maxRuns] =
                prediction.bucket === "0-5"
                    ? [0, 5]
                    : prediction.bucket === "6-10"
                    ? [6, 10]
                    : [11, Infinity];

            const isCorrect =
                actualRuns >= minRuns &&
                actualRuns <= maxRuns;

            const points = isCorrect ? 10 : 0;

            await connection.execute(
                `UPDATE predictions
                 SET points = ?, evaluated = TRUE
                 WHERE id = ?`,
                [points, prediction.id]
            );

        }

        await connection.commit();

        console.log(
            `Predictions evaluated for over ${overNumber + 1}. Actual runs: ${actualRuns}`
        );

    } catch (error) {

        await connection.rollback();

        console.error("Prediction evaluation error:", error);

    } finally {

        connection.release();

    }

}

// Save ball in database and broadcast it
async function saveAndBroadcastBall(ball) {

    try {

        const [result] = await pool.execute(
            `INSERT INTO balls
            (
                match_id,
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
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                ball.match_id,
                ball.seq,
                ball.innings,
                ball.over_number,
                ball.ball_number,
                ball.batter,
                ball.bowler,
                ball.batter_runs,
                ball.extra_runs,
                ball.total_runs,
                ball.is_wicket,
                ball.commentary
            ]
        );

        const newBall = {
            id: result.insertId,
            ...ball
        };

        if (Number(ball.ball_number) === 6) {

            await evaluatePredictions(
                ball.match_id,
                ball.innings,
                ball.over_number
            );

        }

        broadcastBall(ball.match_id, newBall);

        console.log("New ball saved and broadcast:", ball.seq);

        return true;

    } catch (error) {

        console.error("Ball save error:", error);

        return false;

    }

}

// Demo match simulator
async function startDemoSimulator() {

    const matchId = 1;

    const [rows] = await pool.execute(
        "SELECT MAX(seq) AS lastSeq FROM balls WHERE match_id = ?",
        [matchId]
    );

    let seq = Number(rows[0].lastSeq) || 0;

    console.log("Demo simulator started!");

    async function generateNextBall() {

        const nextSeq = seq + 1;

        const batterRuns = [0, 1, 2, 4, 6][
            Math.floor(Math.random() * 5)
        ];

        const ball = {
            match_id: matchId,
            seq: nextSeq,
            innings: 1,
            over_number: Math.floor((nextSeq - 1) / 6),
            ball_number: ((nextSeq - 1) % 6) + 1,
            batter: "Virat Kohli",
            bowler: "Pat Cummins",
            batter_runs: batterRuns,
            extra_runs: 0,
            total_runs: batterRuns,
            is_wicket: false,
            commentary: `Kohli scores ${batterRuns} runs!`
        };

        const success = await saveAndBroadcastBall(ball);

        if (success) {
            seq = nextSeq;
        }

        setTimeout(generateNextBall, 3000);

    }

    setTimeout(generateNextBall, 3000);

}

// WebSocket connection
wss.on("connection", async (ws, req) => {

    const url = new URL(req.url, "http://localhost");

    const matchId = url.searchParams.get("matchId");
    const since = Number(url.searchParams.get("since")) || 0;

    ws.matchId = matchId;

    console.log(`Client connected to match ${matchId}`);
    console.log(`Last received ball: ${since}`);

    try {

        const [balls] = await pool.execute(
            `SELECT *
             FROM balls
             WHERE match_id = ?
             AND seq > ?
             ORDER BY seq ASC`,
            [matchId, since]
        );

        balls.forEach((ball) => {

            ws.send(JSON.stringify({
                type: "ball",
                seq: ball.seq,
                ball
            }));

        });

        ws.send(JSON.stringify({
            type: "connected",
            matchId,
            since,
            message: "Missed balls recovered successfully"
        }));

    } catch (error) {

        console.error("WebSocket recovery error:", error);

        ws.send(JSON.stringify({
            type: "error",
            message: "Failed to recover missed balls"
        }));

    }

});

// Broadcast fan chat
function broadcastChat(matchId, message) {

    wss.clients.forEach((client) => {

        if (
            client.readyState === 1 &&
            client.matchId === String(matchId)
        ) {

            client.send(JSON.stringify({
                type: "chat",
                matchId,
                message
            }));

        }

    });

}

app.set("broadcastChat", broadcastChat);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);

app.use("/api/matches/:id/chat", chatRoutes);
app.use("/api/matches/:id/ask", aiRoutes);

// Health check
app.get("/api/health", (req, res) => {

    res.json({
        status: "ok"
    });

});

// Start server
const PORT = process.env.PORT || 5000;

async function startServer() {

    try {

        const connection = await pool.getConnection();

        console.log("MySQL Connected Successfully!");

        connection.release();

        await startDemoSimulator();

        server.listen(PORT, () => {
            console.log(`Krikbuzz server running on port ${PORT}`);
        });

    } catch (error) {

        console.error("Database Connection Failed:", error.message);

        process.exit(1);

    }

}

startServer();
