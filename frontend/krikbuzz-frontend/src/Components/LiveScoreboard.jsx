
import React from "react";

const LiveScoreboard = ({ balls = [] }) => {
    const groupedOvers = {};

    balls.forEach((ball) => {
        const over = Number(ball.over_number);

        if (!groupedOvers[over]) groupedOvers[over] = [];

        groupedOvers[over].push(ball);
    });

    const completedOvers = Object.keys(groupedOvers)
        .sort((a, b) => Number(b) - Number(a));

    return (
        <div style={{
            background: "#0f172a",
            border: "1px solid #475569",
            borderRadius: "14px",
            padding: "18px",
            marginBottom: "20px",
            color: "#ffffff"
        }}>
            <h2 style={{
                fontSize: "20px",
                marginTop: 0,
                color: "#ffffff",
                fontWeight: "800"
            }}>
                🏏 Over Summary
            </h2>

            {completedOvers.map((overNumber) => {
                const overBalls = groupedOvers[overNumber];

                const runs = overBalls.reduce(
                    (sum, ball) => sum + Number(ball.total_runs || 0), 0
                );

                const wickets = overBalls.filter(
                    ball => Number(ball.is_wicket) === 1 ||
                        ball.is_wicket === true
                ).length;

                return (
                    <div key={overNumber} style={{
                        padding: "15px 0",
                        borderBottom: "1px solid #475569"
                    }}>
                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "13px"
                        }}>
                            <strong style={{
                                color: "#f8fafc",
                                fontSize: "16px"
                            }}>
                                Over {Number(overNumber) + 1}
                            </strong>

                            <strong style={{
                                color: "#4ade80",
                                fontSize: "16px"
                            }}>
                                {runs} runs {wickets > 0 && `• ${wickets} W`}
                            </strong>
                        </div>

                        <div style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "9px"
                        }}>
                            {overBalls.map((ball) => {
                                const wicket =
                                    Number(ball.is_wicket) === 1 ||
                                    ball.is_wicket === true;

                                const total = Number(ball.total_runs || 0);

                                return (
                                    <span key={ball.id || ball.seq} style={{
                                        width: "38px",
                                        height: "38px",
                                        borderRadius: "50%",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontWeight: "800",
                                        fontSize: "14px",
                                        color: "#ffffff",
                                        border: "1px solid #64748b",
                                        background: wicket
                                            ? "#dc2626"
                                            : total === 6
                                            ? "#7c3aed"
                                            : total === 4
                                            ? "#15803d"
                                            : "#334155"
                                    }}>
                                        {wicket ? "W" : total}
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                );
            })}

            {balls.length === 0 && (
                <p style={{ color: "#cbd5e1" }}>
                    Waiting for deliveries...
                </p>
            )}
        </div>
    );
};

export default LiveScoreboard;
