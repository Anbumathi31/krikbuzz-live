
import React, { useEffect, useState, useRef } from "react";
import PredictionForm from "./PredictionForm";
import Leaderboard from "./Leaderboard";
import LiveScoreboard from "./LiveScoreboard";

const MatchList = ({ token }) => {
    const [matches, setMatches] = useState([]);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [balls, setBalls] = useState([]);
    const [liveStatus, setLiveStatus] = useState("Disconnected");
    const [predictionResult, setPredictionResult] = useState(null);

    const [showCreate, setShowCreate] = useState(false);
    const [team1, setTeam1] = useState("");
    const [team2, setTeam2] = useState("");
    const [venue, setVenue] = useState("");
    const [format, setFormat] = useState("T20");
    const [actionMessage, setActionMessage] = useState("");
    const [busy, setBusy] = useState(false);

    const socketRef = useRef(null);
    const lastSeqRef = useRef(0);
    const reconnectTimerRef = useRef(null);
    const ballFeedRef = useRef(null);

    const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

    // Temporary admin UI visibility for demo
    const isAdmin = true;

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

    const authHeaders = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
    };

    const fetchMatches = async () => {
        try {
            const response = await fetch(`${API}/api/matches`);
            const data = await response.json();
            setMatches(data.matches || []);

            if (selectedMatch) {
                const updated = (data.matches || []).find(
                    match => String(match.id) === String(selectedMatch.id)
                );
                if (updated) setSelectedMatch(updated);
            }
        } catch (error) {
            console.error("Match fetch error:", error);
        }
    };

    useEffect(() => {
        fetchMatches();
    }, []);

    useEffect(() => {
        if (ballFeedRef.current) {
            ballFeedRef.current.scrollTop = 0;
        }
    }, [balls]);

    const handleCreateMatch = async (e) => {
        e.preventDefault();
        setBusy(true);
        setActionMessage("");

        try {
            const response = await fetch(`${API}/api/matches`, {
                method: "POST",
                headers: authHeaders,
                body: JSON.stringify({
                    team1,
                    team2,
                    venue,
                    match_format: format
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Could not create match");
            }

            setActionMessage(`Match created successfully! ID: ${data.matchId}`);
            setTeam1("");
            setTeam2("");
            setVenue("");
            setShowCreate(false);
            await fetchMatches();

        } catch (error) {
            setActionMessage(error.message);
        } finally {
            setBusy(false);
        }
    };

    const handleMatchAction = async (match, action) => {
        if (!window.confirm(
            `${action === "start" ? "Start" : "End"} ${match.team1} vs ${match.team2}?`
        )) return;

        setBusy(true);
        setActionMessage("");

        try {
            const response = await fetch(
                `${API}/api/matches/${match.id}/${action}`,
                {
                    method: "POST",
                    headers: authHeaders
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Action failed");
            }

            setActionMessage(data.message);
            await fetchMatches();

        } catch (error) {
            setActionMessage(error.message);
        } finally {
            setBusy(false);
        }
    };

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
        };

        socket.onclose = () => {
            setLiveStatus("Disconnected");
            reconnectTimerRef.current = setTimeout(
                () => connectWebSocket(matchId), 3000
            );
        };

        socket.onerror = () => setLiveStatus("Connection error");
    };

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

            lastSeqRef.current = fetchedBalls.length
                ? Math.max(...fetchedBalls.map(ball => Number(ball.seq)))
                : 0;

            connectWebSocket(match.id);

        } catch (error) {
            console.error(error);
            setLiveStatus("Connection error");
        }
    };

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

    const inputStyle = {
        display: "block",
        width: "100%",
        boxSizing: "border-box",
        padding: "12px",
        marginBottom: "10px",
        borderRadius: "8px",
        border: "1px solid #475569",
        background: "#0b1220",
        color: "#ffffff"
    };

    const buttonStyle = {
        display: "block",
        width: "100%",
        padding: "11px",
        border: "none",
        borderRadius: "8px",
        background: "#2563eb",
        color: "#ffffff",
        fontWeight: "bold",
        cursor: "pointer",
        marginTop: "8px"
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
                    <h1 style={{ margin: 0, color: "#fff" }}>
                        🏏 Krikbuzz <span style={{ color: "#22c55e" }}>Live</span>
                    </h1>
                    <p style={{ color: "#94a3b8", fontSize: "11px" }}>
                        YOUR LIVE CRICKET CENTRE
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                    {selectedMatch && (
                        <button onClick={handleBack} style={buttonStyle}>
                            ← Matches
                        </button>
                    )}
                    <button onClick={handleLogout} style={{
                        ...buttonStyle,
                        background: "#dc2626",
                        marginTop: 0
                    }}>
                        Logout
                    </button>
                </div>
            </header>

            {actionMessage && (
                <div style={{
                    ...cardStyle,
                    borderColor: "#22c55e"
                }}>
                    {actionMessage}
                </div>
            )}

            {!selectedMatch && (
                <>
                    <h2 style={{ color: "#fff" }}>Matches</h2>

                    <button
                        onClick={() => setShowCreate(!showCreate)}
                        style={{
                            ...buttonStyle,
                            background: "#16a34a",
                            marginBottom: "15px"
                        }}
                    >
                        + Create New Match
                    </button>

                    {showCreate && (
                        <form onSubmit={handleCreateMatch} style={cardStyle}>
                            <h3>Create Match</h3>

                            <input
                                placeholder="Team 1"
                                value={team1}
                                onChange={e => setTeam1(e.target.value)}
                                required
                                style={inputStyle}
                            />

                            <input
                                placeholder="Team 2"
                                value={team2}
                                onChange={e => setTeam2(e.target.value)}
                                required
                                style={inputStyle}
                            />

                            <input
                                placeholder="Venue"
                                value={venue}
                                onChange={e => setVenue(e.target.value)}
                                style={inputStyle}
                            />

                            <select
                                value={format}
                                onChange={e => setFormat(e.target.value)}
                                style={inputStyle}
                            >
                                <option value="T20">T20</option>
                                <option value="ODI">ODI</option>
                                <option value="Test">Test</option>
                            </select>

                            <button disabled={busy} style={buttonStyle}>
                                {busy ? "Creating..." : "Create Match"}
                            </button>
                        </form>
                    )}

                    {matches.map(match => (
                        <div key={match.id} style={cardStyle}>
                            <span style={{ color: "#94a3b8" }}>
                                {match.match_format}
                            </span>

                            <h3>{match.team1} vs {match.team2}</h3>

                            <p style={{ color: "#94a3b8" }}>
                                📍 {match.venue || "Venue not specified"}
                            </p>

                            <p style={{
                                color: match.status === "live"
                                    ? "#22c55e"
                                    : match.status === "completed"
                                    ? "#94a3b8" : "#facc15",
                                fontWeight: "bold"
                            }}>
                                {String(match.status || "upcoming").toUpperCase()}
                            </p>

                            <button
                                onClick={() => handleMatchClick(match)}
                                style={buttonStyle}
                            >
                                View Match →
                            </button>

                            {match.status === "upcoming" && (
                                <button
                                    disabled={busy}
                                    onClick={() => handleMatchAction(match, "start")}
                                    style={{
                                        ...buttonStyle,
                                        background: "#16a34a"
                                    }}
                                >
                                    ▶ Start Match
                                </button>
                            )}

                            {match.status === "live" && (
                                <button
                                    disabled={busy}
                                    onClick={() => handleMatchAction(match, "end")}
                                    style={{
                                        ...buttonStyle,
                                        background: "#dc2626"
                                    }}
                                >
                                    ■ End Match
                                </button>
                            )}
                        </div>
                    ))}

                    {matches.length === 0 && <p>No matches available.</p>}
                </>
            )}

            {selectedMatch && (
                <>
                    <div style={{
                        ...cardStyle,
                        background: "linear-gradient(145deg, #162b46, #101a2d)",
                        textAlign: "center",
                        padding: "22px 16px"
                    }}>
                        <span style={{
                            color: selectedMatch.status === "live"
                                ? "#22c55e" : "#facc15"
                        }}>
                            ● {String(selectedMatch.status).toUpperCase()}
                        </span>

                        <h2>{selectedMatch.team1} vs {selectedMatch.team2}</h2>

                        <h1 style={{
                            fontSize: "clamp(42px, 10vw, 58px)",
                            color: "#ffffff"
                        }}>
                            {totalRuns}/{totalWickets}
                        </h1>

                        <p>Overs {overs}.{remainingBalls}</p>
                        <p>Run Rate: {currentRunRate}</p>
                        <p>{liveStatus}</p>

                        {selectedMatch.status === "live" && (
                            <button
                                disabled={busy}
                                onClick={() => handleMatchAction(selectedMatch, "end")}
                                style={{
                                    ...buttonStyle,
                                    background: "#dc2626"
                                }}
                            >
                                End Match
                            </button>
                        )}
                    </div>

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

                    <details style={dropdownStyle}>
                        <summary style={summaryStyle}>
                            🏆 Leaderboard
                        </summary>
                        <div style={{ marginTop: "15px" }}>
                            <Leaderboard matchId={selectedMatch.id} />
                        </div>
                    </details>

                    <LiveScoreboard balls={balls} />

                    <section>
                        <h2>🏏 Ball by Ball</h2>

                        <div
                            ref={ballFeedRef}
                            style={{
                                maxHeight: "400px",
                                overflowY: "auto"
                            }}
                        >
                            {[...balls].reverse().map(ball => (
                                <div key={ball.id || ball.seq} style={{
                                    ...cardStyle,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "13px"
                                }}>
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
                                        fontWeight: "bold"
                                    }}>
                                        {ball.is_wicket ? "W" : ball.total_runs}
                                    </div>

                                    <div>
                                        <strong>
                                            Over {Number(ball.over_number) + 1}.{ball.ball_number}
                                        </strong>
                                        <p style={{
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
                </>
            )}
        </div>
    );
};

export default MatchList;
