import React, { useState } from "react";
import MatchList from "./components/MatchList";
import Login from "./components/Login";

function App() {
  const [token, setToken] = useState(
    localStorage.getItem("token")
  );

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
          <button onClick={handleLogout}>Logout</button>
          <MatchList token={token} />
        </>
      )}
    </div>
  );
}

export default App;