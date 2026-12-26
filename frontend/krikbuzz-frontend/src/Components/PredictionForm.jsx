
import React, { useState } from "react";

const PredictionForm = ({ matchId, token, nextOver }) => {

    const [bucket, setBucket] = useState("0-5");
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        setLoading(true);
        setMessage("");

        try {
            const response = await fetch(
                `http://localhost:5000/api/matches/${matchId}/predictions`,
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
            width: "100%",
            maxWidth: "500px",
            margin: "20px auto",
            padding: "20px",
            boxSizing: "border-box",
            border: "1px solid #ddd",
            borderRadius: "12px",
            backgroundColor: "white"
        }}>

            <h2 style={{ textAlign: "center" }}>
                Predict the Next Over
            </h2>

            <h3 style={{
                textAlign: "center",
                color: "#16a34a"
            }}>
                Over {nextOver + 1}
            </h3>

            <p style={{ textAlign: "center" }}>
                How many runs will be scored?
            </p>

            <form onSubmit={handleSubmit}>

                <div style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "10px",
                    marginBottom: "20px"
                }}>

                    {["0-5", "6-10", "11+"].map((option) => (

                        <button
                            key={option}
                            type="button"
                            onClick={() => setBucket(option)}
                            style={{
                                flex: "1 1 90px",
                                padding: "14px 8px",
                                borderRadius: "8px",
                                border: bucket === option
                                    ? "2px solid #16a34a"
                                    : "1px solid #ccc",
                                backgroundColor: bucket === option
                                    ? "#dcfce7"
                                    : "white",
                                color: "#111827",
                                fontWeight: "bold",
                                cursor: "pointer"
                            }}
                        >
                            {option} Runs
                        </button>

                    ))}

                </div>

                <button
                    type="submit"
                    disabled={loading}
                    style={{
                        width: "100%",
                        padding: "14px",
                        backgroundColor: "#16a34a",
                        color: "white",
                        border: "none",
                        borderRadius: "8px",
                        fontSize: "16px",
                        fontWeight: "bold",
                        cursor: loading ? "not-allowed" : "pointer"
                    }}
                >
                    {loading ? "Submitting..." : "Submit Prediction"}
                </button>

            </form>

            <p style={{ textAlign: "center" }}>
                {message}
            </p>

        </div>
    );
};

export default PredictionForm;
