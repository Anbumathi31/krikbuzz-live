
import React, { useEffect, useState, useRef } from "react";

const FanChat = ({ matchId, token }) => {
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState("");

    const socketRef = useRef(null);
    const messagesEndRef = useRef(null);
    

    useEffect(() => {
    const fetchMessages = async () => {
        try {
            const response = await fetch(
                `http://localhost:5000/api/matches/${matchId}/chat`,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const data = await response.json();

            if (response.ok) {
                setMessages(data.messages);
            }

        } catch (error) {
            console.error("Failed to fetch chat messages:", error);
        }
    };

    fetchMessages();
}, [matchId, token]);

useEffect(() => {
    const socket = new WebSocket(
        `ws://localhost:5000/?matchId=${matchId}&since=0`
    );

    socketRef.current = socket;

    socket.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.type === "chat") {
            setMessages((prev) => {
                const alreadyExists = prev.some(
                    (message) => message.id === data.message.id
                );

                if (alreadyExists) return prev;

                return [...prev, data.message];
            });
        }
    };

    socket.onerror = (error) => {
        console.error("Chat WebSocket error:", error);
    };

    return () => {
        socket.close();
    };
}, [matchId]);

useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
        behavior: "smooth"
    });
}, [messages]);


const handleSendMessage = async (e) => {
    e.preventDefault();

    if (!newMessage.trim()) return;

    try {
        const response = await fetch(
            `http://localhost:5000/api/matches/${matchId}/chat`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    text: newMessage
                })
            }
        );

        const data = await response.json();

        if (response.ok) {
    setMessages((prev) => {
        const alreadyExists = prev.some(
            (message) => message.id === data.chat.id
        );

        if (alreadyExists) return prev;

        return [...prev, data.chat];
    });

    setNewMessage("");
}
else {
            alert(data.message || "Failed to send message");
        }

    } catch (error) {
        console.error("Chat sending error:", error);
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

                <button type="submit">
                    Send
                </button>
            </form>

        </div>
    );
};

export default FanChat;
