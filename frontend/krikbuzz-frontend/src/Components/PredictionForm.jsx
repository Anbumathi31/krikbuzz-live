import React, { useState } from "react";

const PredictionForm = ({ matchId, token }) => {
  const [innings, setInnings] = useState("1");
  const [over, setOver] = useState("");
  const [bucket, setBucket] = useState("0-5");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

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
            innings: Number(innings),
            over: Number(over),
            bucket
          })
        }
      );

      const data = await response.json();

      setMessage(data.message);

    } catch (error) {
      console.log(error);
      setMessage("Something went wrong");
    }
  };

  return (
    <div>
      <h2>Make Your Prediction</h2>

      <form onSubmit={handleSubmit}>
        <label>Innings:</label>
        <select
          value={innings}
          onChange={(e) => setInnings(e.target.value)}
        >
          <option value="1">1st Innings</option>
          <option value="2">2nd Innings</option>
        </select>

        <br />

        <label>Over Number:</label>
        <input
          type="number"
          min="0"
          value={over}
          onChange={(e) => setOver(e.target.value)}
          required
        />

        <br />

        <label>Predicted Runs:</label>
        <select
          value={bucket}
          onChange={(e) => setBucket(e.target.value)}
        >
          <option value="0-5">0–5 Runs</option>
          <option value="6-10">6–10 Runs</option>
          <option value="11+">11+ Runs</option>
        </select>

        <br />

        <button type="submit">Submit Prediction</button>
      </form>

      <p>{message}</p>
    </div>
  );
};

export default PredictionForm;