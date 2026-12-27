
import React, { useEffect, useState } from "react";

const PredictionForm = ({
    matchId,
    token,
    nextOver,
    predictionResult
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [bucket, setBucket] = useState("");
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

    useEffect(() => {
        setBucket("");
        setMessage("");
        setSubmitted(false);
    }, [matchId, nextOver]);

    useEffect(() => {
        if (
            predictionResult &&
            Number(predictionResult.actual_runs) >= 0
        ) {
            setMessage(
                `${predictionResult.message} Actual runs: ${predictionResult.actual_runs}.`
            );
        }
    }, [predictionResult]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!bucket) {
            setMessage("Please select a prediction.");
            return;
        }

        setLoading(true);
        setMessage("");

        try {
            const response = await fetch(
                `${API}/api/matches/${matchId}/predictions`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        innings: 1,
                        over: nextOver,
                        bucket
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setMessage(data.message || "Prediction failed.");
            } else {
                setSubmitted(true);
                setMessage(
                    "🎯 Prediction submitted! Wait for the over to finish."
                );
            }

        } catch (error) {
            console.error(error);
            setMessage("Unable to submit prediction. Try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            background: "#172338",
            border: "1px solid #29415f",
            borderRadius: "14px",
            margin: "15px 0",
            overflow: "hidden",
            color: "white"
        }}>
            <div
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    padding: "17px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    cursor: "pointer"
                }}
            >
                <strong>🎯 Predict the Next Over</strong>
                <span style={{ color: "#22c55e", fontSize: "20px" }}>
                    {isOpen ? "⌃" : "⌄"}
                </span>
            </div>

            {isOpen && (
                <div style={{
                    padding: "0 17px 17px",
                    borderTop: "1px solid #29415f"
                }}>
                    <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        margin: "17px 0"
                    }}>
                        <span style={{ color: "#94a3b8" }}>
                            Upcoming Over
                        </span>
                        <strong style={{
                            color: "#22c55e",
                            fontSize: "20px"
                        }}>
                            Over {nextOver + 1}
                        </strong>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <label style={{
                            display: "block",
                            marginBottom: "9px",
                            fontSize: "14px"
                        }}>
                            Predict total runs
                        </label>

                        <select
                            value={bucket}
                            disabled={submitted || loading}
                            onChange={(e) => setBucket(e.target.value)}
                            style={{
                                width: "100%",
                                padding: "13px",
                                borderRadius: "9px",
                                border: "1px solid #475569",
                                background: "#263750",
                                color: "white",
                                fontSize: "15px"
                            }}
                        >
                            <option value="">Choose your prediction</option>
                            <option value="0-5">0–5 Runs</option>
                            <option value="6-10">6–10 Runs</option>
                            <option value="11+">11+ Runs</option>
                        </select>

                        <button
                            type="submit"
                            disabled={loading || !bucket || submitted}
                            style={{
                                width: "100%",
                                marginTop: "14px",
                                padding: "13px",
                                background: "#16a34a",
                                color: "white",
                                border: "none",
                                borderRadius: "9px",
                                fontWeight: "bold",
                                cursor: "pointer",
                                opacity: loading || !bucket || submitted ? 0.6 : 1
                            }}
                        >
                            {loading
                                ? "Submitting..."
                                : submitted
                                ? "Prediction Submitted"
                                : "Submit Prediction"}
                        </button>
                    </form>

                    {message && (
                        <div style={{
                            background: message.includes("Correct")
                                ? "#14532d" : "#263750",
                            padding: "12px",
                            borderRadius: "8px",
                            marginTop: "13px",
                            fontSize: "13px",
                            color: message.includes("Correct")
                                ? "#86efac" : "#e2e8f0"
                        }}>
                            {message}
                        </div>
                    )}

                    <p style={{
                        color: "#94a3b8",
                        fontSize: "12px",
                        marginBottom: 0
                    }}>
                        Earn 10 points for a correct prediction.
                    </p>
                </div>
            )}
        </div>
    );
};

export default PredictionForm;
