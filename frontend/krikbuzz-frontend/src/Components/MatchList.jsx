
import React, { useEffect, useState, useRef } from "react";
import PredictionForm from "./PredictionForm";
import Leaderboard from "./Leaderboard";

const MatchList = ({ token }) => {
    const [matches, setMatches] = useState([]);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [balls, setBalls] = useState([]);
    const [liveStatus, setLiveStatus] = useState("Connecting...");
    const [predictionResult, setPredictionResult] = useState(null);
    const [newMatch, setNewMatch] = useState({
        team1: "", team2: "", venue: "", match_format: "T20"
    });

    const socketRef = useRef(null);
    const reconnectTimerRef = useRef(null);
    const lastSeqRef = useRef(0);

    const API = import.meta.env.VITE_API_URL || "http://localhost:5000";
    const authToken = token || localStorage.getItem("token");

    // User role
    const getRole = () => {
        try {
            const user = JSON.parse(localStorage.getItem("user") || "{}");
            if (user.role) return String(user.role).toLowerCase();

            if (authToken) {
                const payload = JSON.parse(
                    atob(authToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))
                );
                return String(payload.role || payload.user?.role || "").toLowerCase();
            }
        } catch (error) {
            console.log(error);
        }
        return "";
    };

    const isAdmin = getRole() === "admin";

    const authHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
    };

    // Scoreboard
    const totalRuns = balls.reduce(
        (sum, ball) => sum + Number(ball.total_runs || 0), 0
    );

    const totalWickets = balls.filter(
        ball => Number(ball.is_wicket) === 1 || ball.is_wicket === true
    ).length;

    const legalBalls = balls.filter(
        ball => Number(ball.extra_runs || 0) === 0
    ).length;

    const overs = Math.floor(legalBalls / 6);
    const remainingBalls = legalBalls % 6;

    const runRate = legalBalls
        ? ((totalRuns * 6) / legalBalls).toFixed(2)
        : "0.00";

    const nextOver = Math.floor(legalBalls / 6);

    // Over summaries
    const overSummaries = Object.values(
        balls.reduce((groups, ball) => {
            const number = Number(ball.over_number);

            if (!groups[number]) {
                groups[number] = {
                    over: number,
                    deliveries: [],
                    runs: 0,
                    wickets: 0
                };
            }

            groups[number].deliveries.push(ball);
            groups[number].runs += Number(ball.total_runs || 0);

            if (
                Number(ball.is_wicket) === 1 ||
                ball.is_wicket === true
            ) {
                groups[number].wickets++;
            }

            return groups;
        }, {})
    ).sort((a, b) => b.over - a.over);

    // Fetch matches
    const fetchMatches = async () => {
        try {
            const response = await fetch(`${API}/api/matches`);
            const data = await response.json();
            setMatches(data.matches || []);
        } catch (error) {
            console.error("Match loading:", error);
        }
    };

    useEffect(() => {
        fetchMatches();
    }, []);

    // Fetch balls from database
    const refreshBalls = async (matchId) => {
        try {
            const response = await fetch(
                `${API}/api/matches/${matchId}/balls`
            );

            const data = await response.json();

            if (!response.ok) {
                console.error("Ball API:", data);
                return;
            }

            const incoming = data.balls || [];

            setBalls(previous => {
                const map = new Map();

                [...previous, ...incoming].forEach(ball => {
                    const key = ball.seq ?? ball.id;
                    if (key !== undefined && key !== null) {
                        map.set(String(key), ball);
                    }
                });

                return [...map.values()].sort(
                    (a, b) => Number(a.seq || 0) - Number(b.seq || 0)
                );
            });

            incoming.forEach(ball => {
                lastSeqRef.current = Math.max(
                    lastSeqRef.current,
                    Number(ball.seq || 0)
                );
            });
        } catch (error) {
            console.error("Ball refresh:", error);
        }
    };

    // Create match - admin
    const handleCreateMatch = async (e) => {
        e.preventDefault();

        try {
            const response = await fetch(`${API}/api/matches`, {
                method: "POST",
                headers: authHeaders,
                body: JSON.stringify(newMatch)
            });

            const data = await response.json();

            if (!response.ok) {
                alert(data.message || "Create match failed");
                return;
            }

            alert("Match created!");
            setNewMatch({
                team1: "", team2: "", venue: "", match_format: "T20"
            });
            fetchMatches();
        } catch (error) {
            alert("Server connection failed");
        }
    };

    // Start/end match - admin
    const handleMatchAction = async (id, action) => {
        try {
            const response = await fetch(
                `${API}/api/matches/${id}/${action}`,
                {
                    method: "POST",
                    headers: authHeaders
                }
            );

            const data = await response.json();

            if (!response.ok) {
                alert(data.message || "Action failed");
                return;
            }

            alert(data.message || "Match updated");
            await fetchMatches();

            if (selectedMatch?.id === id) {
                setSelectedMatch(previous => ({
                    ...previous,
                    status: action === "start" ? "live" : "completed"
                }));
            }
        } catch (error) {
            alert("Server connection failed");
        }
    };

    // WebSocket
    const connectWebSocket = (matchId) => {
        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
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
                token: authToken
            }));
        };

        socket.onmessage = (event) => {
            try {
                const message = JSON.parse(event.data);

                if (message.type === "ball") {
                    const ball = message.ball;
                    const seq = Number(message.seq);

                    if (seq <= lastSeqRef.current) return;

                    lastSeqRef.current = seq;

                    setBalls(previous => {
                        const exists = previous.some(
                            item => Number(item.seq) === seq
                        );

                        if (exists) return previous;

                        return [...previous, ball].sort(
                            (a, b) => Number(a.seq || 0) - Number(b.seq || 0)
                        );
                    });
                }

                if (message.type === "prediction_result") {
                    setPredictionResult(message.result);
                }

                if (message.type === "authentication_error") {
                    console.error(message.message);
                }
            } catch (error) {
                console.error("WebSocket message:", error);
            }
        };

        socket.onclose = () => {
            setLiveStatus("Disconnected");

            if (socketRef.current === socket) {
                reconnectTimerRef.current = setTimeout(
                    () => connectWebSocket(matchId), 3000
                );
            }
        };

        socket.onerror = () => {
            setLiveStatus("Connection error");
        };
    };

    // Select match
    const handleMatchClick = async (match) => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
            socketRef.current = null;
        }

        setSelectedMatch(match);
        setBalls([]);
        setPredictionResult(null);
        setLiveStatus("Connecting...");
        lastSeqRef.current = 0;

        await refreshBalls(match.id);
        connectWebSocket(match.id);
    };

    // Poll database every 2 seconds
    useEffect(() => {
        if (!selectedMatch) return;

        const matchId = selectedMatch.id;

        refreshBalls(matchId);

        const interval = setInterval(() => {
            refreshBalls(matchId);
        }, 2000);

        return () => clearInterval(interval);
    }, [selectedMatch?.id]);

    // Back
    const handleBack = () => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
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
        fetchMatches();
    };

    // Logout
    const handleLogout = () => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
        }

        localStorage.removeItem("token");
        localStorage.removeItem("user");
        window.location.reload();
    };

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

    const cardStyle = {
        background: "#172338",
        border: "1px solid #334155",
        borderRadius: "14px",
        padding: "16px",
        marginBottom: "12px",
        color: "#ffffff"
    };

    const buttonStyle = {
        background: "#16a34a",
        color: "white",
        border: "none",
        padding: "10px 14px",
        borderRadius: "8px",
        cursor: "pointer",
        fontWeight: "bold"
    };

    const inputStyle = {
        width: "100%",
        boxSizing: "border-box",
        padding: "11px",
        borderRadius: "8px",
        border: "1px solid #475569",
        background: "#0b1220",
        color: "white"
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

            <header style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "25px"
            }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: "25px" }}>
                        🏏 Krikbuzz <span style={{ color: "#22c55e" }}>Live</span>
                    </h1>
                    <p style={{ color: "#94a3b8", fontSize: "11px" }}>
                        YOUR LIVE CRICKET CENTRE
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                    {selectedMatch && (
                        <button onClick={handleBack} style={{
                            ...buttonStyle,
                            background: "#334155"
                        }}>
                            ← Matches
                        </button>
                    )}

                    <button onClick={handleLogout} style={{
                        ...buttonStyle,
                        background: "#dc2626"
                    }}>
                        Logout
                    </button>
                </div>
            </header>

            {!selectedMatch && (
                <>
                    <h2>Live Matches</h2>

                    {isAdmin && (
                        <details style={cardStyle}>
                            <summary style={{ cursor: "pointer", fontWeight: "bold" }}>
                                ➕ Create New Match
                            </summary>

                            <form onSubmit={handleCreateMatch}
                                style={{
                                    display: "grid",
                                    gap: "10px",
                                    marginTop: "15px"
                                }}>
                                <input required placeholder="Team 1"
                                    style={inputStyle}
                                    value={newMatch.team1}
                                    onChange={e => setNewMatch({
                                        ...newMatch, team1: e.target.value
                                    })} />

                                <input required placeholder="Team 2"
                                    style={inputStyle}
                                    value={newMatch.team2}
                                    onChange={e => setNewMatch({
                                        ...newMatch, team2: e.target.value
                                    })} />

                                <input required placeholder="Venue"
                                    style={inputStyle}
                                    value={newMatch.venue}
                                    onChange={e => setNewMatch({
                                        ...newMatch, venue: e.target.value
                                    })} />

                                <select style={inputStyle}
                                    value={newMatch.match_format}
                                    onChange={e => setNewMatch({
                                        ...newMatch, match_format: e.target.value
                                    })}>
                                    <option value="T20">T20</option>
                                    <option value="ODI">ODI</option>
                                    <option value="Test">Test</option>
                                </select>

                                <button type="submit" style={buttonStyle}>
                                    Create Match
                                </button>
                            </form>
                        </details>
                    )}

                    {matches.map(match => (
                        <div key={match.id} style={cardStyle}>
                            <div
                                onClick={() => handleMatchClick(match)}
                                style={{ cursor: "pointer" }}>
                                <span style={{ color: "#94a3b8" }}>
                                    {match.match_format}
                                </span>

                                <h3>{match.team1} vs {match.team2}</h3>
                                <p style={{ color: "#94a3b8" }}>
                                    📍 {match.venue}
                                </p>

                                <span style={{
                                    color: match.status === "live"
                                        ? "#4ade80" : "#facc15"
                                }}>
                                    ● {match.status} — View Match →
                                </span>
                            </div>

                            {isAdmin && (
                                <div style={{
                                    display: "flex",
                                    gap: "8px",
                                    marginTop: "12px"
                                }}>
                                    {match.status === "upcoming" && (
                                        <button
                                            style={buttonStyle}
                                            onClick={() =>
                                                handleMatchAction(match.id, "start")
                                            }>
                                            Start Match
                                        </button>
                                    )}

                                    {match.status === "live" && (
                                        <button
                                            style={{
                                                ...buttonStyle,
                                                background: "#dc2626"
                                            }}
                                            onClick={() =>
                                                handleMatchAction(match.id, "end")
                                            }>
                                            End Match
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </>
            )}

            {selectedMatch && (
                <>
                    {/* SCOREBOARD */}
                    <div style={{
                        background: "linear-gradient(135deg, #173b68, #172554)",
                        border: "2px solid #3b82f6",
                        borderRadius: "18px",
                        padding: "25px 16px",
                        textAlign: "center",
                        marginBottom: "18px",
                        boxShadow: "0 8px 25px rgba(37,99,235,0.2)"
                    }}>
                        <span style={{
                            color: "#86efac",
                            fontSize: "13px",
                            fontWeight: "bold"
                        }}>
                            ● {(selectedMatch.status || "MATCH").toUpperCase()}
                        </span>

                        <h2 style={{ fontSize: "20px", margin: "15px 0" }}>
                            {selectedMatch.team1} vs {selectedMatch.team2}
                        </h2>

                        <h1 style={{
                            fontSize: "clamp(48px, 12vw, 64px)",
                            margin: "12px 0",
                            color: "#ffffff",
                            fontWeight: "900",
                            textShadow: "0 2px 12px rgba(255,255,255,0.2)"
                        }}>
                            {totalRuns}/{totalWickets}
                        </h1>

                        <p style={{
                            fontSize: "18px",
                            color: "#ffffff",
                            fontWeight: "bold"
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
                                background: "#263f68",
                                borderRadius: "10px",
                                padding: "12px"
                            }}>
                                <p style={{ color: "#dbeafe", fontSize: "11px" }}>
                                    RUN RATE
                                </p>
                                <h3 style={{ color: "#ffffff" }}>{runRate}</h3>
                            </div>

                            <div style={{
                                background: "#263f68",
                                borderRadius: "10px",
                                padding: "12px"
                            }}>
                                <p style={{ color: "#dbeafe", fontSize: "11px" }}>
                                    CONNECTION
                                </p>
                                <h3 style={{
                                    color: liveStatus === "Connected"
                                        ? "#4ade80" : "#facc15",
                                    fontSize: "14px"
                                }}>
                                    {liveStatus}
                                </h3>
                            </div>
                        </div>

                        {isAdmin && selectedMatch.status === "live" && (
                            <button
                                onClick={() =>
                                    handleMatchAction(selectedMatch.id, "end")
                                }
                                style={{
                                    ...buttonStyle,
                                    background: "#dc2626",
                                    marginTop: "15px"
                                }}>
                                End Match
                            </button>
                        )}
                    </div>

                    {/* OVER SUMMARY */}
                    <section style={cardStyle}>
                        <h2 style={{ fontSize: "19px", marginTop: 0 }}>
                            📊 Over Summary
                        </h2>

                        {overSummaries.length === 0 && (
                            <p style={{ color: "#cbd5e1" }}>
                                Waiting for deliveries...
                            </p>
                        )}

                        {overSummaries.map(over => (
                            <div key={over.over} style={{
                                padding: "14px 0",
                                borderBottom: "1px solid #475569"
                            }}>
                                <div style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginBottom: "12px"
                                }}>
                                    <strong>Over {over.over + 1}</strong>
                                    <strong>
                                        {over.runs} runs • {over.wickets} wickets
                                    </strong>
                                </div>

                                <div style={{
                                    display: "flex",
                                    gap: "9px",
                                    flexWrap: "wrap"
                                }}>
                                    {over.deliveries.map((ball, index) => {
                                        const wicket =
                                            Number(ball.is_wicket) === 1 ||
                                            ball.is_wicket === true;

                                        const runs = Number(ball.total_runs || 0);

                                        return (
                                            <span
                                                key={ball.id || ball.seq || index}
                                                title={ball.commentary || ""}
                                                style={{
                                                    width: "38px",
                                                    height: "38px",
                                                    borderRadius: "50%",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    fontWeight: "bold",
                                                    color: "#ffffff",
                                                    background: wicket
                                                        ? "#dc2626"
                                                        : runs === 6
                                                        ? "#7c3aed"
                                                        : runs === 4
                                                        ? "#15803d"
                                                        : "#334155"
                                                }}>
                                                {wicket ? "W" : runs}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </section>

                    {/* PREDICTIONS */}
                    <details style={cardStyle}>
                        <summary style={{ cursor: "pointer", fontWeight: "bold" }}>
                            🎯 Match Predictions
                        </summary>

                        <div style={{ marginTop: "15px" }}>
                            <PredictionForm
                                matchId={selectedMatch.id}
                                token={authToken}
                                nextOver={nextOver}
                                predictionResult={predictionResult}
                            />
                        </div>
                    </details>

                    {/* LEADERBOARD */}
                    <details style={cardStyle}>
                        <summary style={{ cursor: "pointer", fontWeight: "bold" }}>
                            🏆 Leaderboard
                        </summary>

                        <div style={{ marginTop: "15px" }}>
                            <Leaderboard matchId={selectedMatch.id} />
                        </div>
                    </details>

                    {/* BALL BY BALL */}
                    <section>
                        <h2 style={{ fontSize: "19px" }}>
                            🏏 Ball by Ball
                        </h2>

                        {balls.length === 0 && (
                            <p style={{ color: "#cbd5e1" }}>
                                Waiting for the first delivery...
                            </p>
                        )}

                        {[...balls].reverse().map((ball, index) => {
                            const wicket =
                                Number(ball.is_wicket) === 1 ||
                                ball.is_wicket === true;

                            return (
                                <div key={ball.id || ball.seq || index}
                                    style={{
                                        ...cardStyle,
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "13px"
                                    }}>
                                    <div style={{
                                        minWidth: "43px",
                                        height: "43px",
                                        borderRadius: "50%",
                                        background: wicket
                                            ? "#991b1b"
                                            : Number(ball.total_runs) >= 4
                                            ? "#166534" : "#334155",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontWeight: "bold",
                                        color: "#ffffff"
                                    }}>
                                        {wicket ? "W" : ball.total_runs}
                                    </div>

                                    <div style={{ flex: 1 }}>
                                        <strong style={{ fontSize: "13px" }}>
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
                            );
                        })}
                    </section>
                </>
            )}
        </div>
    );
};

export default MatchList;
