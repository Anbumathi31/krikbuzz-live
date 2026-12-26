
import React, { useEffect, useState } from "react";

const Leaderboard = ({ matchId }) => {

    const [players, setPlayers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {

        if (!isOpen) return;

        const fetchLeaderboard = async () => {
            try {

                const response = await fetch(
                    `http://localhost:5000/api/matches/${matchId}/leaderboard`,
                    {
                        cache: "no-store"
                    }
                );

                if (!response.ok) {
                    throw new Error("Failed to fetch leaderboard");
                }

                const data = await response.json();

                setPlayers(data.leaderboard);

            } catch (error) {
                console.log("Leaderboard error:", error);
            } finally {
                setLoading(false);
            }
        };

        // Fetch immediately when dropdown opens
        fetchLeaderboard();

        // Automatically refresh every 3 seconds
        const interval = setInterval(fetchLeaderboard, 3000);

        return () => clearInterval(interval);

    }, [matchId, isOpen]);

    return (
        <div style={{
            width: "100%",
            maxWidth: "500px",
            margin: "15px auto",
            boxSizing: "border-box",
            border: "1px solid #ddd",
            borderRadius: "12px",
            overflow: "hidden"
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

                    {loading ? (
                        <p>Loading leaderboard...</p>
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
                                    backgroundColor: "#f3f4f6",
                                    borderRadius: "8px",
                                    gap: "10px"
                                }}
                            >

                                <strong>
                                    #{index + 1} {player.name}
                                </strong>

                                <strong>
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
