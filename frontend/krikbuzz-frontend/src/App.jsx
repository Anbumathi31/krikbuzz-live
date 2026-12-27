
import React, { useState } from "react";

import MatchList from "./components/MatchList";
import Login from "./components/Login";
import FanChat from "./Components/FanChat";
import AskAI from "./Components/AskAI";

function App() {

    const [token, setToken] = useState(
        localStorage.getItem("token")
    );

    const [activeTab, setActiveTab] = useState("home");

    const handleLogin = (newToken) => {
        setToken(newToken);
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        setToken(null);
    };

    return (
        <div>

            {!token ? (

                <Login onLogin={handleLogin} />

            ) : (

                <>

                    <div>

                        {activeTab === "home" && (
                            <MatchList token={token} />
                        )}

                        {activeTab === "chat" && (
                            <FanChat matchId={1} token={token} />
                        )}

                        {activeTab === "ask" && (
                            <AskAI matchId={1} token={token} />
                        )}

                    </div>

                    <nav style={{
                        position: "fixed",
                        bottom: 0,
                        left: 0,
                        width: "100%",
                        display: "flex",
                        justifyContent: "space-around",
                        padding: "14px 0",
                        backgroundColor: "#111827",
                        color: "white",
                        zIndex: 1000
                    }}>

                        <button onClick={() => setActiveTab("home")}>
                            🏏 Home
                        </button>

                        <button onClick={() => setActiveTab("chat")}>
                            💬 Chat
                        </button>

                        <button onClick={() => setActiveTab("ask")}>
                            🤖 Ask AI
                        </button>

                    </nav>

                </>

            )}

        </div>
    );
}

export default App;
