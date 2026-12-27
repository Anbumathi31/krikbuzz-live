
import React, { useEffect, useState, useRef } from "react";
import PredictionForm from "./PredictionForm";
import Leaderboard from "./Leaderboard";

const MatchList = ({ token }) => {
    const [matches, setMatches] = useState([]);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [balls, setBalls] = useState([]);
    const [liveStatus, setLiveStatus] = useState("Disconnected");
    const [predictionResult, setPredictionResult] = useState(null);

    const [newMatch, setNewMatch] = useState({
        team1: "",
        team2: "",
        venue: "",
        match_format: "T20"
    });

    const socketRef = useRef(null);
    const lastSeqRef = useRef(0);
    const reconnectTimerRef = useRef(null);
    const ballFeedRef = useRef(null);

    const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

    // Check logged-in user's role
    let user = {};
    try {
        user = JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
        user = {};
    }

    const isAdmin = user.role === "admin";

    // Score calculations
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

    // Group deliveries by over
    const overSummaries = Object.values(
        balls.reduce((groups, ball) => {
            const overNumber = Number(ball.over_number);

            if (!groups[overNumber]) {
                groups[overNumber] = {
                    over: overNumber,
                    deliveries: [],
                    runs: 0,
                    wickets: 0
                };
            }

            groups[overNumber].deliveries.push(ball);
            groups[overNumber].runs += Number(ball.total_runs || 0);

            if (
                Number(ball.is_wicket) === 1 ||
                ball.is_wicket === true
            ) {
                groups[overNumber].wickets += 1;
            }

            return groups;
        }, {})
    ).sort((a, b) => b.over - a.over);

    const authHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
    };

    const fetchMatches = async () => {
        try {
            const response = await fetch(`${API}/api/matches`);
            const data = await response.json();
            setMatches(data.matches || []);
        } catch (error) {
            console.log("Match loading error:", error);
        }
    };

    // Admin: create match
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
                alert(data.message || "Could not create match");
                return;
            }

            alert("Match created successfully!");

            setNewMatch({
                team1: "",
                team2: "",
                venue: "",
                match_format: "T20"
            });

            fetchMatches();
        } catch (error) {
            alert("Server connection failed");
        }
    };

    // Admin: start or end match
    const handleMatchAction = async (matchId, action) => {
        try {
            const response = await fetch(
                `${API}/api/matches/${matchId}/${action}`,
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

            alert(data.message || `Match ${action}ed`);
            await fetchMatches();

            if (selectedMatch?.id === matchId) {
                setSelectedMatch(previous => ({
                    ...previous,
                    status: action === "start" ? "live" : "completed"
                }));
            }
        } catch (error) {
            alert("Server connection failed");
        }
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
        fetchMatches();
    }, []);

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

                setBalls(previous => [...previous, message.ball]);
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

    // Select match and load previous deliveries
    const handleMatchClick = async (match) => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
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

    const handleBack = () => {
        if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
        }

        if (socketRef.current) {
            socketRef.current.onclose = null;
            socketRef.current.close();
        }

        setSelectedMatch(null);
        setBalls([]);
        setPredictionResult(null);
        lastSeqRef.current = 0;
        setLiveStatus("Disconnected");
        fetchMatches();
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
                    <h1 style={{ margin: 0, fontSize: "25px" }}>
                        🏏 Krikbuzz <span style={{ color: "#22c55e" }}>Live</span>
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

                <div style={{ display: "flex", gap: "8px" }}>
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
                    <h2>Live Matches</h2>

                    <p style={{ color: "#94a3b8", fontSize: "13px" }}>
                        Select a match to enter the live match centre.
                    </p>

                    {/* ADMIN ONLY: CREATE MATCH */}
                    {isAdmin && (
                        <details style={dropdownStyle}>
                            <summary style={summaryStyle}>
                                ➕ Create New Match
                            </summary>

                            <form onSubmit={handleCreateMatch}
                                style={{
                                    display: "grid",
                                    gap: "10px",
                                    marginTop: "15px"
                                }}>

                                <input
                                    required
                                    placeholder="Team 1"
                                    value={newMatch.team1}
                                    onChange={e => setNewMatch({
                                        ...newMatch,
                                        team1: e.target.value
                                    })}
                                    style={inputStyle}
                                />

                                <input
                                    required
                                    placeholder="Team 2"
                                    value={newMatch.team2}
                                    onChange={e => setNewMatch({
                                        ...newMatch,
                                        team2: e.target.value
                                    })}
                                    style={inputStyle}
                                />

                                <input
                                    required
                                    placeholder="Venue"
                                    value={newMatch.venue}
                                    onChange={e => setNewMatch({
                                        ...newMatch,
                                        venue: e.target.value
                                    })}
                                    style={inputStyle}
                                />

                                <select
                                    value={newMatch.match_format}
                                    onChange={e => setNewMatch({
                                        ...newMatch,
                                        match_format: e.target.value
                                    })}
                                    style={inputStyle}
                                >
                                    <option value="T20">T20</option>
                                    <option value="ODI">ODI</option>
                                    <option value="Test">Test</option>
                                </select>

                                <button type="submit" style={adminButtonStyle}>
                                    Create Match
                                </button>
                            </form>
                        </details>
                    )}

                    {matches.map(match => (
                        <div key={match.id} style={cardStyle}>
                            <div
                                onClick={() => handleMatchClick(match)}
                                style={{ cursor: "pointer" }}
                            >
                                <span style={{
                                    color: "#94a3b8",
                                    fontSize: "12px"
                                }}>
                                    {match.match_format}
                                </span>

                                <h3>{match.team1} vs {match.team2}</h3>

                                <p style={{
                                    color: "#94a3b8",
                                    fontSize: "13px"
                                }}>
                                    📍 {match.venue}
                                </p>

                                <span style={{
                                    color: match.status === "live"
                                        ? "#22c55e"
                                        : match.status === "completed"
                                        ? "#94a3b8" : "#facc15"
                                }}>
                                    ● {match.status || "upcoming"} — View Match →
                                </span>
                            </div>

                            {/* ADMIN ONLY: START / END */}
                            {isAdmin && (
                                <div style={{
                                    display: "flex",
                                    gap: "8px",
                                    marginTop: "12px"
                                }}>
                                    {match.status === "upcoming" && (
                                        <button
                                            onClick={() => handleMatchAction(match.id, "start")}
                                            style={adminButtonStyle}
                                        >
                                            Start Match
                                        </button>
                                    )}

                                    {match.status === "live" && (
                                        <button
                                            onClick={() => handleMatchAction(match.id, "end")}
                                            style={{
                                                ...adminButtonStyle,
                                                background: "#dc2626"
                                            }}
                                        >
                                            End Match
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}

                    {matches.length === 0 && (
                        <p>No matches available.</p>
                    )}
                </>
            )}

            {/* SELECTED MATCH */}
            {selectedMatch && (
                <>
                    <div style={{
                        background: "linear-gradient(145deg, #162b46, #101a2d)",
                        border: "1px solid #29415f",
                        borderRadius: "18px",
                        padding: "22px 16px",
                        textAlign: "center",
                        marginBottom: "18px"
                    }}>
                        <span style={{
                            color: selectedMatch.status === "live"
                                ? "#22c55e" : "#facc15",
                            fontSize: "12px"
                        }}>
                            ● {(selectedMatch.status || "MATCH").toUpperCase()}
                        </span>

                        <h2 style={{ fontSize: "19px", margin: "15px 0" }}>
                            {selectedMatch.team1} vs {selectedMatch.team2}
                        </h2>

                        <h1 style={{
                            fontSize: "clamp(42px, 10vw, 58px)",
                            margin: "12px 0",
                            fontWeight: "800"
                        }}>
                            {totalRuns}/{totalWickets}
                        </h1>

                        <p style={{ fontWeight: "700", fontSize: "16px" }}>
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
                                <p style={{ color: "#cbd5e1", fontSize: "11px" }}>
                                    RUN RATE
                                </p>
                                <h3>{currentRunRate}</h3>
                            </div>

                            <div style={{
                                background: "#24364e",
                                borderRadius: "10px",
                                padding: "12px"
                            }}>
                                <p style={{ color: "#cbd5e1", fontSize: "11px" }}>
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

                        {/* ADMIN ONLY: END MATCH */}
                        {isAdmin && selectedMatch.status === "live" && (
                            <button
                                onClick={() => handleMatchAction(selectedMatch.id, "end")}
                                style={{
                                    ...adminButtonStyle,
                                    background: "#dc2626",
                                    marginTop: "15px"
                                }}
                            >
                                End Match
                            </button>
                        )}
                    </div>

                    {/* OVER SUMMARY */}
                    <section style={dropdownStyle}>
                        <h2 style={{ fontSize: "19px", marginTop: 0 }}>
                            📊 Over Summary
                        </h2>

                        {overSummaries.length === 0 && (
                            <p style={{ color: "#94a3b8" }}>
                                No deliveries available yet.
                            </p>
                        )}

                        {overSummaries.map(over => (
                            <div key={over.over} style={{
                                borderBottom: "1px solid #334155",
                                padding: "13px 0"
                            }}>
                                <div style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    marginBottom: "10px"
                                }}>
                                    <strong>Over {over.over + 1}</strong>

                                    <strong>
                                        {over.runs} runs
                                        {over.wickets > 0 &&
                                            ` • ${over.wickets} wicket(s)`}
                                    </strong>
                                </div>

                                <div style={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    gap: "8px"
                                }}>
                                    {over.deliveries.map((ball, index) => {
                                        const wicket =
                                            Number(ball.is_wicket) === 1 ||
                                            ball.is_wicket === true;

                                        const runs = Number(ball.total_runs || 0);

                                        return (
                                            <span
                                                key={ball.id || ball.seq || index}
                                                style={{
                                                    width: "36px",
                                                    height: "36px",
                                                    borderRadius: "50%",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    fontWeight: "bold",
                                                    background: wicket
                                                        ? "#dc2626"
                                                        : runs === 4
                                                        ? "#15803d"
                                                        : runs === 6
                                                        ? "#7c3aed"
                                                        : "#334155"
                                                }}
                                                title={ball.commentary || ""}
                                            >
                                                {wicket ? "W" : runs}
                                            </span>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </section>

                    {/* PREDICTIONS */}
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

                    {/* BALL BY BALL */}
                    <section>
                        <h2 style={{ fontSize: "19px" }}>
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
                            {[...balls].reverse().map((ball, index) => {
                                const wicket =
                                    Number(ball.is_wicket) === 1 ||
                                    ball.is_wicket === true;

                                return (
                                    <div
                                        key={ball.id || ball.seq || index}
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
                                            background: wicket
                                                ? "#7f1d1d"
                                                : Number(ball.total_runs) >= 4
                                                ? "#14532d" : "#263750",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            fontWeight: "bold"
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
                        </div>
                    </section>
                </>
            )}
        </div>
    );
};

const inputStyle = {
    padding: "11px",
    borderRadius: "8px",
    border: "1px solid #475569",
    background: "#0b1220",
    color: "#ffffff"
};

const adminButtonStyle = {
    background: "#16a34a",
    color: "#ffffff",
    border: "none",
    padding: "10px 14px",
    borderRadius: "8px",
    cursor: "pointer",
    fontWeight: "bold"
};

export default MatchList;
