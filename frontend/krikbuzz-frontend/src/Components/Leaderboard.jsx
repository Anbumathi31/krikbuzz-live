
import React, { useEffect, useState } from "react";

const API_BASE_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000";

const Leaderboard = ({ matchId }) => {
    const [players, setPlayers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        let isMounted = true;

        const fetchLeaderboard = async () => {
            try {
                const response = await fetch(
                    `${API_BASE_URL}/api/matches/${matchId}/leaderboard`,
                    { cache: "no-store" }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.message || "Failed to fetch leaderboard"
                    );
                }

                if (isMounted) {
                    setPlayers(data.leaderboard || []);
                    setError("");
                }

            } catch (err) {
                console.error("Leaderboard error:", err);

                if (isMounted) {
                    setError("Unable to load leaderboard");
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        setLoading(true);
        fetchLeaderboard();

        const interval = setInterval(fetchLeaderboard, 3000);

        return () => {
            isMounted = false;
            clearInterval(interval);
        };

    }, [matchId, isOpen]);

    return (
        <div style={{
            width: "100%",
            maxWidth: "500px",
            margin: "15px auto",
            boxSizing: "border-box",
            border: "1px solid #29415f",
            borderRadius: "12px",
            overflow: "hidden",
            background: "#172338",
            color: "white"
        }}>

            <button
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    width: "100%",
                    padding: "16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    backgroundColor: "#111827",
                    color: "white",
                    border: "none",
                    fontSize: "16px",
                    fontWeight: "bold",
                    cursor: "pointer"
                }}
            >
                🏆 Match Leaderboard
                <span>{isOpen ? "▲" : "▼"}</span>
            </button>

            {isOpen && (
                <div style={{ padding: "15px" }}>

                    {loading && players.length === 0 ? (
                        <p>Loading leaderboard...</p>
                    ) : error && players.length === 0 ? (
                        <p style={{ color: "#f87171" }}>{error}</p>
                    ) : players.length === 0 ? (
                        <p>No players yet. Be the first to make a prediction!</p>
                    ) : (
                        players.map((player, index) => (
                            <div
                                key={player.user_id}
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    padding: "12px",
                                    marginBottom: "8px",
                                    backgroundColor: "#263750",
                                    borderRadius: "8px",
                                    gap: "10px"
                                }}
                            >
                                <strong>
                                    {index === 0 ? "🥇" :
                                     index === 1 ? "🥈" :
                                     index === 2 ? "🥉" :
                                     `#${index + 1}`}{" "}
                                    {player.name}
                                </strong>

                                <strong style={{ color: "#4ade80" }}>
                                    {player.total_points} pts
                                </strong>
                            </div>
                        ))
                    )}

                </div>
            )}
        </div>
    );
};

export default Leaderboard;
