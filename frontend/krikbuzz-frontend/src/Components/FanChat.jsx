
import React, { useEffect, useState, useRef } from "react";

const API_BASE_URL = "https://krikbuzz-live-0x2b.onrender.com";
const WS_BASE_URL = API_BASE_URL.replace(/^https/, "wss").replace(/^http/, "ws");

const FanChat = ({ matchId, token }) => {
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState("");
    const [error, setError] = useState("");
    const [sending, setSending] = useState(false);

    const socketRef = useRef(null);
    const messagesEndRef = useRef(null);

    // Fetch previous messages
    useEffect(() => {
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
                    setError(data.message || "Could not load messages");
                    return;
                }

                setMessages(data.messages || []);

            } catch (error) {
                console.error("Failed to fetch chat:", error);
                setError("Unable to connect to chat server");
            }
        };

        fetchMessages();
    }, [matchId, token]);

    // WebSocket connection
    useEffect(() => {
        const socket = new WebSocket(
            `${WS_BASE_URL}/ws?matchId=${matchId}&since=0`
        );

        socketRef.current = socket;

        socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.type === "chat" && data.message) {
                    setMessages((prev) => {
                        const exists = prev.some(
                            (message) => message.id === data.message.id
                        );

                        return exists ? prev : [...prev, data.message];
                    });
                }
            } catch (error) {
                console.error("WebSocket message error:", error);
            }
        };

        socket.onerror = (error) => {
            console.error("Chat WebSocket error:", error);
        };

        return () => {
            socket.close();
        };
    }, [matchId]);

    // Scroll to latest message
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth"
        });
    }, [messages]);

    // Send message
    const handleSendMessage = async (e) => {
        e.preventDefault();

        if (!newMessage.trim() || sending) return;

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
                        text: newMessage.trim()
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setError(data.message || "Failed to send message");
                return;
            }

            const sentMessage = data.chat || data.message;

            if (sentMessage) {
                setMessages((prev) => {
                    const exists = prev.some(
                        (message) => message.id === sentMessage.id
                    );

                    return exists ? prev : [...prev, sentMessage];
                });
            }

            setNewMessage("");

        } catch (error) {
            console.error("Chat sending error:", error);
            setError("Server connection failed");
        } finally {
            setSending(false);
        }
    };

    return (
        <div style={{
            maxWidth: "600px",
            margin: "auto",
            height: "85vh",
            display: "flex",
            flexDirection: "column",
            border: "1px solid #ddd",
            borderRadius: "12px",
            overflow: "hidden"
        }}>

            <div style={{
                backgroundColor: "#111827",
                color: "white",
                padding: "18px"
            }}>
                <h2>💬 Fan Chat</h2>
                <p>Discuss the live match with other fans</p>
            </div>

            <div style={{
                flex: 1,
                padding: "15px",
                overflowY: "auto",
                backgroundColor: "#f3f4f6"
            }}>
                {messages.map((message) => (
                    <div key={message.id} style={{
                        backgroundColor: "white",
                        padding: "10px",
                        marginBottom: "10px",
                        borderRadius: "8px"
                    }}>
                        <strong>{message.name}</strong>
                        <p>{message.message}</p>
                    </div>
                ))}

                <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} style={{
                display: "flex",
                padding: "12px",
                gap: "8px",
                backgroundColor: "white"
            }}>
                <input
                    type="text"
                    placeholder="Type your message..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    style={{
                        flex: 1,
                        padding: "12px",
                        borderRadius: "8px",
                        border: "1px solid #ccc"
                    }}
                />

                <button type="submit" disabled={sending}>
                    {sending ? "Sending..." : "Send"}
                </button>
            </form>

            {error && (
                <p style={{ color: "red", padding: "8px" }}>{error}</p>
            )}
        </div>
    );
};

export default FanChat;
