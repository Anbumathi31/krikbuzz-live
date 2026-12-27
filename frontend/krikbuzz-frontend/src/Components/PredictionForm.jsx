
import React, { useState } from "react";

const PredictionForm = ({ matchId, token, nextOver }) => {

    const [isOpen, setIsOpen] = useState(false);
    const [bucket, setBucket] = useState("");
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);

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
                `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/matches/${matchId}/predictions`,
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
                setMessage(data.message || "Prediction failed");
            } else {
                setMessage(data.message || "Prediction submitted successfully!");
            }

        } catch (error) {
            console.log(error);
            setMessage("Something went wrong");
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

            {/* Collapsible header */}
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

                <strong>
                    🎯 Predict the Next Over
                </strong>

                <span style={{
                    color: "#22c55e",
                    fontSize: "20px"
                }}>
                    {isOpen ? "⌃" : "⌄"}
                </span>

            </div>

            {/* Expandable prediction section */}
            {isOpen && (

                <div style={{
                    padding: "0 17px 17px",
                    borderTop: "1px solid #29415f"
                }}>

                    <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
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
                            disabled={loading || !bucket}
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
                                opacity: loading || !bucket ? 0.6 : 1
                            }}
                        >
                            {loading ? "Submitting..." : "Submit Prediction"}
                        </button>

                    </form>

                    {message && (
                        <p style={{
                            color: message.toLowerCase().includes("success")
                                ? "#4ade80" : "#f87171",
                            fontSize: "13px",
                            marginTop: "12px"
                        }}>
                            {message}
                        </p>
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
