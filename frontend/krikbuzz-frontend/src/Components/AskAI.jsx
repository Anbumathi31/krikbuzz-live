
import React, { useState } from "react";

const AskAI = ({ matchId, token }) => {

    const [question, setQuestion] = useState("");
    const [answer, setAnswer] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleAsk = async (e) => {
        e.preventDefault();

        if (!question.trim()) return;

        setLoading(true);
        setAnswer("");
        setError("");

        try {
            const response = await fetch(
                `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/matches/${matchId}/ask`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        question: question.trim()
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Failed to get AI answer");
            }

            setAnswer(data.answer);

        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            minHeight: "100vh",
            background: "#0f172a",
            color: "white",
            padding: "25px 18px 90px"
        }}>

            <h2>🤖 Ask the Match AI</h2>

            <p style={{ color: "#94a3b8" }}>
                Ask anything about the ongoing cricket match.
            </p>

            <form onSubmit={handleAsk}>

                <textarea
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Example: How many runs have been scored?"
                    maxLength={500}
                    rows={4}
                    style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "14px",
                        borderRadius: "10px",
                        border: "1px solid #334155",
                        background: "#1e293b",
                        color: "white",
                        fontSize: "15px",
                        resize: "vertical"
                    }}
                />

                <button
                    type="submit"
                    disabled={loading || !question.trim()}
                    style={{
                        width: "100%",
                        marginTop: "12px",
                        padding: "13px",
                        border: "none",
                        borderRadius: "10px",
                        background: "#2563eb",
                        color: "white",
                        fontWeight: "bold",
                        cursor: "pointer"
                    }}
                >
                    {loading ? "Thinking..." : "Ask AI"}
                </button>

            </form>

            {error && (
                <p style={{ color: "#f87171", marginTop: "20px" }}>
                    {error}
                </p>
            )}

            {answer && (
                <div style={{
                    marginTop: "22px",
                    padding: "18px",
                    borderRadius: "12px",
                    background: "#1e293b",
                    border: "1px solid #334155"
                }}>
                    <h3>🤖 AI Answer</h3>
                    <p style={{
                        lineHeight: "1.6",
                        whiteSpace: "pre-wrap"
                    }}>
                        {answer}
                    </p>
                </div>
            )}

        </div>
    );
};

export default AskAI;
