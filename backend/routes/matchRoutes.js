const express = require("express");
const router = express.Router();

const { getAllMatches } = require("../controllers/matchController");

router.get("/", getAllMatches);

module.exports = router;