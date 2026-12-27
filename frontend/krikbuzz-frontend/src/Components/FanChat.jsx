
import React, { useEffect, useState, useRef } from "react";

const API_BASE_URL = "https://krikbuzz-live-0x2b.onrender.com";
const WS_BASE_URL = API_BASE_URL.replace(/^https/, "wss");

const FanChat = ({ matchId, token }) => {
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState("");
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);

    const socketRef = useRef(null);
    const messagesEndRef = useRef(null);

    // Load only the selected match's messages
    useEffect(() => {
        let active = true;

        setMessages([]);
        setError("");

        const fetchMessages = async () => {
            try {
                const response = await fetch(
                    `${API_BASE_URL}/api/matches/${matchId}/chat`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.message || "Could not load messages");
                }

                if (active) {
                    setMessages(data.messages || []);
                }

            } catch (error) {
                if (active) setError(error.message);
            }
        };

        fetchMessages();

        return () => {
            active = false;
        };
    }, [matchId, token]);

    // Match-specific WebSocket
    useEffect(() => {
        const socket = new WebSocket(
            `${WS_BASE_URL}/ws?matchId=${matchId}&since=0`
        );

        socketRef.current = socket;

        socket.onopen = () => {
            socket.send(JSON.stringify({
                type: "authenticate",
                token
            }));
        };

        socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (
                    data.type === "chat" &&
                    String(data.matchId) === String(matchId) &&
                    data.message
                ) {
                    setMessages(previous => {
                        const exists = previous.some(
                            message => String(message.id) === String(data.message.id)
                        );

                        return exists
                            ? previous
                            : [...previous, data.message];
                    });
                }
            } catch (error) {
                console.error("Chat WebSocket error:", error);
            }
        };

        socket.onerror = (error) => {
            console.error("Chat socket error:", error);
        };

        return () => {
            socket.close();

            if (socketRef.current === socket) {
                socketRef.current = null;
            }
        };
    }, [matchId, token]);

    // Scroll to latest message
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth"
        });
    }, [messages]);

    // Send message
    const handleSendMessage = async (e) => {
        e.preventDefault();

        const messageText = newMessage.trim();

        if (!messageText || sending) return;

        setSending(true);
        setError("");

        try {
            const response = await fetch(
                `${API_BASE_URL}/api/matches/${matchId}/chat`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        text: messageText
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Failed to send message");
            }

            const sentMessage = data.chat || data.message;

            if (sentMessage) {
                setMessages(previous => {
                    const exists = previous.some(
                        message => String(message.id) === String(sentMessage.id)
                    );

                    return exists
                        ? previous
                        : [...previous, sentMessage];
                });
            }

            setNewMessage("");

        } catch (error) {
            setError(error.message);
        } finally {
            setSending(false);
        }
    };

    return (
        <div style={{
            width: "100%",
            maxWidth: "600px",
            margin: "auto",
            height: "500px",
            display: "flex",
            flexDirection: "column",
            border: "1px solid #334155",
            borderRadius: "12px",
            overflow: "hidden",
            background: "#0f172a"
        }}>

            <div style={{
                background: "#1e3a5f",
                color: "white",
                padding: "15px"
            }}>
                <h2 style={{ margin: 0 }}>💬 Match Fan Chat</h2>
                <p style={{ margin: "5px 0 0", color: "#bfdbfe" }}>
                    Match ID: {matchId} · Discuss this match with other fans
                </p>
            </div>

            <div style={{
                flex: 1,
                padding: "15px",
                overflowY: "auto",
                background: "#111827"
            }}>
                {messages.length === 0 && (
                    <p style={{
                        textAlign: "center",
                        color: "#94a3b8"
                    }}>
                        No messages yet. Start the conversation!
                    </p>
                )}

                {messages.map(message => (
                    <div key={message.id} style={{
                        background: "#1e293b",
                        padding: "10px 12px",
                        marginBottom: "10px",
                        borderRadius: "8px",
                        color: "white"
                    }}>
                        <strong style={{ color: "#60a5fa" }}>
                            {message.name}
                        </strong>

                        <p style={{
                            margin: "5px 0",
                            overflowWrap: "anywhere"
                        }}>
                            {message.message}
                        </p>
                    </div>
                ))}

                <div ref={messagesEndRef} />
            </div>

            {error && (
                <p style={{
                    color: "#fca5a5",
                    background: "#450a0a",
                    margin: 0,
                    padding: "8px"
                }}>
                    {error}
                </p>
            )}

            <form onSubmit={handleSendMessage} style={{
                display: "flex",
                padding: "12px",
                gap: "8px",
                background: "#1e293b"
            }}>
                <input
                    type="text"
                    placeholder="Type your message..."
                    value={newMessage}
                    maxLength={500}
                    onChange={e => setNewMessage(e.target.value)}
                    style={{
                        flex: 1,
                        minWidth: 0,
                        padding: "12px",
                        borderRadius: "8px",
                        border: "1px solid #475569",
                        background: "#0f172a",
                        color: "white"
                    }}
                />

                <button
                    type="submit"
                    disabled={sending || !newMessage.trim()}
                    style={{
                        padding: "10px 16px",
                        background: "#2563eb",
                        color: "white",
                        border: "none",
                        borderRadius: "8px",
                        cursor: "pointer"
                    }}>
                    {sending ? "..." : "Send"}
                </button>
            </form>
        </div>
    );
};

export default FanChat;
