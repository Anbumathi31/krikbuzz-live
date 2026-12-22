
const express = require("express");
const router = express.Router();

const { signup, login } = require("../controllers/authController");
const {authenticateToken, authorizeRole } = require("../middleware/authMiddleware");


router.post("/signup", signup);
router.post("/login", login);


// Protected route
router.get("/me", authenticateToken, (req, res) => {
    res.status(200).json({
        message: "Authentication successful",
        user: req.user
    });
});

router.get(
    "/admin-test",
    authenticateToken,
    authorizeRole("admin"),
    (req, res) => {
        res.status(200).json({
            message: "Welcome Admin!"
        });
    }
);

module.exports = router;

