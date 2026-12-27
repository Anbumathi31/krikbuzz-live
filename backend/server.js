
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const jwt = require("jsonwebtoken");
const { WebSocketServer } = require("ws");

const pool = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const matchRoutes = require("./routes/matchRoutes");
const chatRoutes = require("./routes/chatRoutes");
const aiRoutes = require("./routes/aiRoutes");

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json());

// Broadcast live balls to match subscribers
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

// Send prediction results only to authenticated owners
function broadcastPredictionResult(matchId, result) {
    wss.clients.forEach((client) => {
        if (
            client.readyState === 1 &&
            client.matchId === String(matchId) &&
            String(client.userId) === String(result.user_id)
        ) {
            client.send(JSON.stringify({
                type: "prediction_result",
                result
            }));
        }
    });
}

// Evaluate predictions after an over is completed
async function evaluatePredictions(matchId, innings, overNumber) {
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [balls] = await connection.execute(
            `SELECT total_runs
             FROM balls
             WHERE match_id = ?
             AND innings = ?
             AND over_number = ?
             ORDER BY ball_number ASC`,
            [matchId, innings, overNumber]
        );

        if (balls.length < 6) {
            await connection.rollback();
            return;
        }

        const actualRuns = balls.reduce(
            (total, ball) => total + Number(ball.total_runs || 0),
            0
        );

        const [predictions] = await connection.execute(
            `SELECT id, user_id, bucket
             FROM predictions
             WHERE match_id = ?
             AND innings = ?
             AND over_number = ?
             AND evaluated = FALSE
             FOR UPDATE`,
            [matchId, innings, overNumber]
        );

        const results = [];

        for (const prediction of predictions) {
            const ranges = {
                "0-5": [0, 5],
                "6-10": [6, 10],
                "11+": [11, Infinity]
            };

            const range = ranges[prediction.bucket];
            if (!range) continue;

            const [minRuns, maxRuns] = range;

            const correct =
                actualRuns >= minRuns &&
                actualRuns <= maxRuns;

            const points = correct ? 10 : 0;

            const [updateResult] = await connection.execute(
                `UPDATE predictions
                 SET points = ?, evaluated = TRUE
                 WHERE id = ? AND evaluated = FALSE`,
                [points, prediction.id]
            );

            if (updateResult.affectedRows === 1) {
                results.push({
                    user_id: prediction.user_id,
                    prediction_id: prediction.id,
                    predicted_bucket: prediction.bucket,
                    actual_runs: actualRuns,
                    correct,
                    points,
                    message: correct
                        ? "🎉 Prediction Correct! +10 points. Great call!"
                        : "Not this time! Better luck with the next over."
                });
            }
        }

        await connection.commit();

        console.log(
            `Match ${matchId}: Over ${Number(overNumber) + 1} evaluated. Runs: ${actualRuns}`
        );

        results.forEach((result) => {
            broadcastPredictionResult(matchId, result);
        });

    } catch (error) {
        await connection.rollback();
        console.error("Prediction evaluation error:", error);

    } finally {
        connection.release();
    }
}

// Save and broadcast ball
async function saveAndBroadcastBall(ball) {
    try {
        const [result] = await pool.execute(
            `INSERT INTO balls
            (
                match_id, seq, innings, over_number, ball_number,
                batter, bowler, batter_runs, extra_runs,
                total_runs, is_wicket, commentary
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

        broadcastBall(ball.match_id, newBall);

        if (Number(ball.ball_number) === 6) {
            await evaluatePredictions(
                ball.match_id,
                ball.innings,
                ball.over_number
            );
        }

        console.log(
            `Match ${ball.match_id}: New ball saved. Sequence: ${ball.seq}`
        );

        return true;

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            console.log(
                `Match ${ball.match_id}: Duplicate sequence detected.`
            );
        } else {
            console.error("Ball save error:", error);
        }

        return false;
    }
}

// Multiple independent match simulators
const activeSimulators = new Map();

function startMatchSimulator(matchId) {
    matchId = Number(matchId);

    if (activeSimulators.has(matchId)) {
        console.log(`Simulator already running for match ${matchId}`);
        return;
    }

    console.log(`Simulator started for match ${matchId}`);

    async function generateNextBall() {
        try {
            if (!activeSimulators.has(matchId)) return;

            const [matches] = await pool.execute(
                "SELECT status FROM matches WHERE id = ?",
                [matchId]
            );

            if (!matches.length || matches[0].status !== "live") {
                stopMatchSimulator(matchId);
                return;
            }

            const [rows] = await pool.execute(
                `SELECT COALESCE(MAX(seq), 0) AS lastSeq
                 FROM balls
                 WHERE match_id = ?`,
                [matchId]
            );

            const nextSeq = Number(rows[0].lastSeq) + 1;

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

            await saveAndBroadcastBall(ball);

        } catch (error) {
            console.error(
                `Simulator error for match ${matchId}:`,
                error.message
            );
        }

        if (activeSimulators.has(matchId)) {
            const timer = setTimeout(generateNextBall, 3000);
            activeSimulators.set(matchId, timer);
        }
    }

    const timer = setTimeout(generateNextBall, 3000);
    activeSimulators.set(matchId, timer);
}

function stopMatchSimulator(matchId) {
    matchId = Number(matchId);

    const timer = activeSimulators.get(matchId);

    if (timer) {
        clearTimeout(timer);
        activeSimulators.delete(matchId);
    }

    console.log(`Simulator stopped for match ${matchId}`);
}

// Make simulator controls available to controllers
app.set("startMatchSimulator", startMatchSimulator);
app.set("stopMatchSimulator", stopMatchSimulator);

// WebSocket connections
wss.on("connection", async (ws, req) => {
    const url = new URL(req.url, "http://localhost");

    const matchId = url.searchParams.get("matchId");
    const since = Number(url.searchParams.get("since")) || 0;

    ws.matchId = matchId;
    ws.userId = null;

    console.log(`Client connected to match ${matchId}`);

    // Authenticate through first WebSocket message
    ws.on("message", (rawMessage) => {
        try {
            const message = JSON.parse(rawMessage.toString());

            if (message.type === "authenticate" && message.token) {
                const decoded = jwt.verify(
                    message.token,
                    process.env.JWT_SECRET
                );

                ws.userId = decoded.id;

                ws.send(JSON.stringify({
                    type: "authenticated",
                    message: "WebSocket authenticated"
                }));
            }

        } catch (error) {
            ws.userId = null;

            ws.send(JSON.stringify({
                type: "authentication_error",
                message: "WebSocket authentication failed"
            }));
        }
    });

    // Recover missed balls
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
    }
});

// Chat broadcasting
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

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches/:id/chat", chatRoutes);
app.use("/api/matches/:id/ask", aiRoutes);

// Health check
app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        const connection = await pool.getConnection();

        console.log("MySQL Connected Successfully!");

        connection.release();

        // Resume matches that were already live
        const [liveMatches] = await pool.execute(
            "SELECT id FROM matches WHERE status = 'live'"
        );

        liveMatches.forEach((match) => {
            startMatchSimulator(match.id);
        });

        server.listen(PORT, () => {
            console.log(`Krikbuzz server running on port ${PORT}`);
        });

    } catch (error) {
    console.error("DATABASE CONNECTION ERROR:", error);
    console.error("Error code:", error.code);
    console.error("Error details:", error.message);
    process.exit(1);
}
}

startServer();
