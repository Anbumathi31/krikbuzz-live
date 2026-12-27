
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
            background: "#172338",
            border: "1px solid #29415f",
            borderRadius: "14px",
            padding: "16px",
            marginBottom: "20px",
            color: "white"
        }}>
            <h2 style={{ fontSize: "19px", marginTop: 0 }}>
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
                        padding: "13px 0",
                        borderBottom: "1px solid #334155"
                    }}>
                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: "12px"
                        }}>
                            <strong>Over {Number(overNumber) + 1}</strong>
                            <strong style={{ color: "#22c55e" }}>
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
                                        width: "35px",
                                        height: "35px",
                                        borderRadius: "50%",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontWeight: "bold",
                                        fontSize: "13px",
                                        background: wicket
                                            ? "#991b1b"
                                            : total === 6
                                            ? "#7c3aed"
                                            : total === 4
                                            ? "#166534"
                                            : "#263750"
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
                <p style={{ color: "#94a3b8" }}>
                    Waiting for deliveries...
                </p>
            )}
        </div>
    );
};

export default LiveScoreboard;
