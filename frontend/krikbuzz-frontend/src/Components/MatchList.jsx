
import React, { useEffect, useState, useRef } from "react";
import PredictionForm from "./PredictionForm";
import Leaderboard from "./Leaderboard";

const MatchList = ({ token }) => {

    const [matches, setMatches] = useState([]);
    const [selectedMatch, setSelectedMatch] = useState(null);
    const [balls, setBalls] = useState([]);

    const [liveStatus, setLiveStatus] = useState("Disconnected");

    const socketRef = useRef(null);
    const lastSeqRef = useRef(0);
    const reconnectTimerRef = useRef(null);
    const ballFeedRef = useRef(null);

    // Scoreboard calculations
    const totalRuns = balls.reduce(
        (total, ball) => total + Number(ball.total_runs),
        0
    );

    const totalWickets = balls.filter(
        (ball) => Number(ball.is_wicket) === 1
    ).length;

    const legalBalls = balls.filter(
        (ball) => Number(ball.extra_runs) === 0
    ).length;

    const overs = Math.floor(legalBalls / 6);
    const remainingBalls = legalBalls % 6;

    const currentRunRate = legalBalls > 0
        ? ((totalRuns * 6) / legalBalls).toFixed(2)
        : "0.00";

    // Calculate the next over automatically
    const lastBall = balls.length > 0
        ? balls[balls.length - 1]
        : null;

    const nextOver = lastBall
        ? Number(lastBall.over_number) + 1
        : 0;

    // Fetch available matches
    useEffect(() => {

        fetch("http://localhost:5000/api/matches")
            .then((response) => response.json())
            .then((data) => {
                setMatches(data.matches);
            })
            .catch((error) => {
                console.log(error);
            });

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
            socketRef.current = null;
        }

        const socket = new WebSocket(
            `ws://localhost:5000/ws?matchId=${matchId}&since=${lastSeqRef.current}`
        );

        socketRef.current = socket;

        socket.onopen = () => {
            setLiveStatus("Connected");
            console.log("WebSocket connected");
        };

        socket.onmessage = (event) => {

            const message = JSON.parse(event.data);

            if (message.type === "ball") {

                const incomingSeq = Number(message.seq);

                if (incomingSeq <= lastSeqRef.current) return;

                lastSeqRef.current = incomingSeq;

                setBalls((previousBalls) => [
                    ...previousBalls,
                    message.ball
                ]);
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

    // Select a match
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

        lastSeqRef.current = 0;
        setBalls([]);

        try {

            const response = await fetch(
                `http://localhost:5000/api/matches/${match.id}/balls`
            );

            const data = await response.json();

            setBalls(data.balls);

            const lastSeq = data.balls.length > 0
                ? Math.max(
                    ...data.balls.map((ball) => Number(ball.seq))
                )
                : 0;

            lastSeqRef.current = lastSeq;

            console.log("Latest sequence:", lastSeq);

            connectWebSocket(match.id);

        } catch (error) {
            console.log(error);
        }
    };

    return (

        <div>

            <h1>Krikbuzz Live</h1>

            <h2>Available Matches</h2>

            <p>Live Status: {liveStatus}</p>

            {/* Scoreboard */}
            <div style={{
                position: "sticky",
                top: "0px",
                zIndex: 100,
                backgroundColor: "#111827",
                color: "white",
                width: "100%",
                boxSizing: "border-box",
                textAlign: "center",
                padding: "20px",
                borderRadius: "10px"
            }}>

                <h2 style={{ color: "white" }}>
                    {selectedMatch?.team1} vs {selectedMatch?.team2}
                </h2>

                <p style={{ color: "white" }}>
                    Status: {selectedMatch?.status?.toUpperCase()}
                </p>

                <h1 style={{
                    color: "white",
                    fontSize: "clamp(32px, 6vw, 48px)",
                    margin: "12px 0"
                }}>
                    {totalRuns}/{totalWickets}
                </h1>

                <p style={{ color: "white" }}>
                    Overs: {overs}.{remainingBalls}
                </p>

                <p style={{ color: "white" }}>
                    Run Rate: {currentRunRate}
                </p>

            </div>

            {/* Match List */}
            {!selectedMatch && matches.map((match) => (

                <div
                    key={match.id}
                    onClick={() => handleMatchClick(match)}
                    style={{
                        border: "1px solid black",
                        padding: "10px",
                        margin: "10px",
                        cursor: "pointer"
                    }}
                >

                    <h3>{match.team1} vs {match.team2}</h3>
                    <p>{match.venue}</p>
                    <p>{match.match_format}</p>
                    <p>{match.status}</p>

                </div>

            ))}

            {/* Prediction Form */}
            {selectedMatch && (

                <PredictionForm
                    matchId={selectedMatch.id}
                    token={token}
                    nextOver={nextOver}
                />

            )}

            {selectedMatch && (
    <Leaderboard matchId={selectedMatch.id} />
)}


            {/* Ball Feed */}
            {selectedMatch && (

                <div>

                    <h2>
                        {selectedMatch.team1} vs {selectedMatch.team2}
                    </h2>

                    <h3>Ball by Ball</h3>

                    <div
    ref={ballFeedRef}
    className="ball-feed"
    style={{
        border: "1px solid #ddd",
        borderRadius: "10px",
        padding: "10px"
    }}
>

                        {[...balls].reverse().map((ball) => (

                            <div
                                key={ball.id}
                                style={{
                                    padding: "12px",
                                    margin: "8px auto",
                                    maxWidth: "600px",
                                    backgroundColor: "#f3f4f6",
                                    borderRadius: "8px",
                                    textAlign: "left",
                                    boxSizing: "border-box"
                                }}
                            >

                                <strong>
                                    {ball.over_number}.{ball.ball_number}
                                </strong>

                                {" - "}

                                {ball.commentary}

                            </div>

                        ))}

                    </div>

                </div>

            )}


        </div>
    );
};

export default MatchList;
