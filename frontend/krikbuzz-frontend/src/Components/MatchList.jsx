import React, { useEffect, useState, useRef } from "react";
import PredictionForm from "./PredictionForm";
import Leaderboard from "./Leaderboard";
import LiveScoreboard from "./LiveScoreboard";
import FanChat from "./FanChat";

const MatchList = ({ token }) => {
    const [matches, setMatches] = useState([]);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [balls, setBalls] = useState([]);
    const [liveStatus, setLiveStatus] = useState("Disconnected");
    const [predictionResult, setPredictionResult] = useState(null);

    const socketRef = useRef(null);
    const lastSeqRef = useRef(0);
    const reconnectTimerRef = useRef(null);
    const ballFeedRef = useRef(null);

    const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

    // Scoreboard calculations
    const totalRuns = balls.reduce(
        (total, ball) => total + Number(ball.total_runs || 0), 0
    );

    const totalWickets = balls.filter(
        ball => Number(ball.is_wicket) === 1 || ball.is_wicket === true
    ).length;

    const legalBalls = balls.filter(
        ball => Number(ball.extra_runs || 0) === 0
    ).length;

    const overs = Math.floor(legalBalls / 6);
    const remainingBalls = legalBalls % 6;

    const currentRunRate = legalBalls > 0
        ? ((totalRuns * 6) / legalBalls).toFixed(2)
        : "0.00";

    const lastBall = balls.length ? balls[balls.length - 1] : null;

    const nextOver = lastBall
        ? Number(lastBall.over_number) + 1
        : 0;

    // Logout
    const handleLogout = () => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
            socketRef.current = null;
        }

        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.reload();
    };

    // Fetch matches
    useEffect(() => {
        fetch(`${API}/api/matches`)
            .then(response => response.json())
            .then(data => setMatches(data.matches || []))
            .catch(error => console.log(error));
    }, []);

    // Scroll to newest delivery
    useEffect(() => {
        if (ballFeedRef.current) {
            ballFeedRef.current.scrollTop = 0;
        }
    }, [balls]);

    // WebSocket connection
    const connectWebSocket = (matchId) => {
        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
            socketRef.current = null;
        }

        const wsURL = API.replace(/^http/, "ws");

        const socket = new WebSocket(
            `${wsURL}/ws?matchId=${matchId}&since=${lastSeqRef.current}`
        );

        socketRef.current = socket;

        socket.onopen = () => {
            setLiveStatus("Connected");

            socket.send(JSON.stringify({
                type: "authenticate",
                token
            }));
        };

        socket.onmessage = (event) => {
            const message = JSON.parse(event.data);

            if (message.type === "ball") {
                const incomingSeq = Number(message.seq);

                if (incomingSeq <= lastSeqRef.current) return;

                lastSeqRef.current = incomingSeq;

                setBalls(previousBalls => [
                    ...previousBalls,
                    message.ball
                ]);
            }

            if (message.type === "prediction_result") {
                setPredictionResult(message.result);
            }

            if (message.type === "authentication_error") {
                console.error(message.message);
            }
        };

        socket.onclose = () => {
            setLiveStatus("Disconnected");

            reconnectTimerRef.current = setTimeout(() => {
                connectWebSocket(matchId);
            }, 3000);
        };

        socket.onerror = (error) => {
            console.log("WebSocket error:", error);
            setLiveStatus("Connection error");
        };
    };

    // Select match
    const handleMatchClick = async (match) => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
            socketRef.current = null;
        }

        setSelectedMatch(match);
        setLiveStatus("Connecting...");
        setPredictionResult(null);
        lastSeqRef.current = 0;
        setBalls([]);

        try {
            const response = await fetch(
                `${API}/api/matches/${match.id}/balls`
            );

            const data = await response.json();
            const fetchedBalls = data.balls || [];

            setBalls(fetchedBalls);

            const lastSeq = fetchedBalls.length
                ? Math.max(...fetchedBalls.map(ball => Number(ball.seq)))
                : 0;

            lastSeqRef.current = lastSeq;

            connectWebSocket(match.id);

        } catch (error) {
            console.log(error);
            setLiveStatus("Connection error");
        }
    };

    // Back to match list
    const handleBack = () => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
            socketRef.current = null;
        }

        setSelectedMatch(null);
        setBalls([]);
        setPredictionResult(null);
        lastSeqRef.current = 0;
        setLiveStatus("Disconnected");
    };

    // Cleanup
    useEffect(() => {
        return () => {
            if (reconnectTimerRef.current) {
                clearTimeout(reconnectTimerRef.current);
            }

            if (socketRef.current) {
                socketRef.current.onclose = null;
                socketRef.current.close();
            }
        };
    }, []);

    // Styles
    const cardStyle = {
        background: "#172338",
        border: "1px solid #263750",
        borderRadius: "14px",
        padding: "16px",
        marginBottom: "12px",
        color: "#ffffff"
    };

    const dropdownStyle = {
        background: "#172338",
        border: "1px solid #475569",
        borderRadius: "12px",
        padding: "15px",
        marginBottom: "15px",
        color: "#ffffff"
    };

    const summaryStyle = {
        cursor: "pointer",
        fontSize: "17px",
        fontWeight: "bold",
        color: "#ffffff"
    };

    return (
        <div style={{
            minHeight: "100vh",
            background: "#0b1220",
            color: "#ffffff",
            padding: "18px 16px 100px",
            fontFamily: "Arial, sans-serif",
            boxSizing: "border-box"
        }}>

            {/* HEADER */}
            <header style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "25px"
            }}>
                <div>
                    <h1 style={{
                        margin: 0,
                        fontSize: "25px",
                        color: "#ffffff"
                    }}>
                        🏏 Krikbuzz
                        <span style={{ color: "#22c55e" }}> Live</span>
                    </h1>

                    <p style={{
                        color: "#94a3b8",
                        fontSize: "11px",
                        letterSpacing: "1px",
                        margin: "5px 0 0"
                    }}>
                        YOUR LIVE CRICKET CENTRE
                    </p>
                </div>

                <div style={{
                    display: "flex",
                    gap: "8px",
                    alignItems: "center"
                }}>
                    {selectedMatch && (
                        <button onClick={handleBack} style={{
                            background: "#1e293b",
                            color: "#ffffff",
                            border: "1px solid #334155",
                            padding: "9px 12px",
                            borderRadius: "8px",
                            cursor: "pointer"
                        }}>
                            ← Matches
                        </button>
                    )}

                    <button onClick={handleLogout} style={{
                        background: "#dc2626",
                        color: "#ffffff",
                        border: "none",
                        padding: "9px 12px",
                        borderRadius: "8px",
                        cursor: "pointer",
                        fontWeight: "bold"
                    }}>
                        Logout
                    </button>
                </div>
            </header>

            {/* MATCH LIST */}
            {!selectedMatch && (
                <>
                    <h2 style={{ color: "#ffffff" }}>Live Matches</h2>

                    <p style={{
                        color: "#94a3b8",
                        fontSize: "13px"
                    }}>
                        Select a match to enter the live match centre.
                    </p>

                    {matches.map(match => (
                        <div
                            key={match.id}
                            onClick={() => handleMatchClick(match)}
                            style={{
                                ...cardStyle,
                                cursor: "pointer"
                            }}
                        >
                            <span style={{
                                color: "#94a3b8",
                                fontSize: "12px"
                            }}>
                                {match.match_format}
                            </span>

                            <h3 style={{ color: "#ffffff" }}>
                                {match.team1} vs {match.team2}
                            </h3>

                            <p style={{
                                color: "#94a3b8",
                                fontSize: "13px"
                            }}>
                                📍 {match.venue}
                            </p>

                            <span style={{ color: "#22c55e" }}>
                                View Match →
                            </span>
                        </div>
                    ))}

                    {matches.length === 0 && (
                        <p style={{ color: "#ffffff" }}>
                            No matches available.
                        </p>
                    )}
                </>
            )}

            {/* SELECTED MATCH */}
            {selectedMatch && (
                <>
                    {/* MAIN SCOREBOARD */}
                    <div style={{
                        background: "linear-gradient(145deg, #162b46, #101a2d)",
                        border: "1px solid #29415f",
                        borderRadius: "18px",
                        padding: "22px 16px",
                        textAlign: "center",
                        marginBottom: "18px",
                        color: "#ffffff"
                    }}>
                        <span style={{
                            color: "#22c55e",
                            fontSize: "12px"
                        }}>
                            ● LIVE MATCH
                        </span>

                        <h2 style={{
                            fontSize: "19px",
                            margin: "15px 0",
                            color: "#ffffff"
                        }}>
                            {selectedMatch.team1} vs {selectedMatch.team2}
                        </h2>

                        <h1 style={{
                            fontSize: "clamp(42px, 10vw, 58px)",
                            margin: "12px 0",
                            color: "#ffffff",
                            fontWeight: "800"
                        }}>
                            {totalRuns}/{totalWickets}
                        </h1>

                        <p style={{
                            color: "#ffffff",
                            fontWeight: "700",
                            fontSize: "16px"
                        }}>
                            Overs {overs}.{remainingBalls}
                        </p>

                        <div style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "10px",
                            marginTop: "20px"
                        }}>
                            <div style={{
                                background: "#24364e",
                                borderRadius: "10px",
                                padding: "12px"
                            }}>
                                <p style={{
                                    color: "#cbd5e1",
                                    fontSize: "11px"
                                }}>
                                    RUN RATE
                                </p>

                                <h3 style={{ color: "#ffffff" }}>
                                    {currentRunRate}
                                </h3>
                            </div>

                            <div style={{
                                background: "#24364e",
                                borderRadius: "10px",
                                padding: "12px"
                            }}>
                                <p style={{
                                    color: "#cbd5e1",
                                    fontSize: "11px"
                                }}>
                                    CONNECTION
                                </p>

                                <h3 style={{
                                    fontSize: "14px",
                                    color: liveStatus === "Connected"
                                        ? "#4ade80" : "#facc15"
                                }}>
                                    {liveStatus}
                                </h3>
                            </div>
                        </div>
                    </div>

                    {/* MATCH PREDICTIONS */}
                    <details style={dropdownStyle}>
                        <summary style={summaryStyle}>
                            🎯 Match Predictions
                        </summary>

                        <div style={{ marginTop: "15px" }}>
                            <PredictionForm
                                matchId={selectedMatch.id}
                                token={token}
                                nextOver={nextOver}
                                predictionResult={predictionResult}
                            />
                        </div>
                    </details>

                    {/* LEADERBOARD */}
                    <details style={dropdownStyle}>
                        <summary style={summaryStyle}>
                            🏆 Leaderboard
                        </summary>

                        <div style={{ marginTop: "15px" }}>
                            <Leaderboard matchId={selectedMatch.id} />
                        </div>
                    </details>

                    {/* OVER SUMMARY */}
                    <LiveScoreboard balls={balls} />

                    {/* BALL BY BALL */}
                    <section style={{ marginTop: "22px" }}>
                        <h2 style={{
                            fontSize: "19px",
                            color: "#ffffff"
                        }}>
                            🏏 Ball by Ball
                        </h2>

                        <div
                            ref={ballFeedRef}
                            style={{
                                maxHeight: "400px",
                                overflowY: "auto",
                                paddingRight: "3px"
                            }}
                        >
                            {[...balls].reverse().map(ball => (
                                <div
                                    key={ball.id || ball.seq}
                                    style={{
                                        ...cardStyle,
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "13px"
                                    }}
                                >
                                    <div style={{
                                        minWidth: "43px",
                                        height: "43px",
                                        borderRadius: "50%",
                                        background: ball.is_wicket
                                            ? "#7f1d1d"
                                            : Number(ball.total_runs) >= 4
                                            ? "#14532d" : "#263750",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontWeight: "bold",
                                        color: "#ffffff"
                                    }}>
                                        {ball.is_wicket ? "W" : ball.total_runs}
                                    </div>

                                    <div style={{ flex: 1 }}>
                                        <strong style={{
                                            fontSize: "13px",
                                            color: "#ffffff"
                                        }}>
                                            Over {Number(ball.over_number) + 1}.
                                            {ball.ball_number}
                                        </strong>

                                        <p style={{
                                            margin: "5px 0 0",
                                            color: "#cbd5e1",
                                            fontSize: "13px"
                                        }}>
                                            {ball.commentary}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* MATCH-SPECIFIC FAN CHAT */}
                    <section style={{ marginTop: "25px" }}>
                        <FanChat
                            key={selectedMatch.id}
                            matchId={selectedMatch.id}
                            token={token}
                        />
                    </section>
                </>
            )}
        </div>
    );
};

export default MatchList;