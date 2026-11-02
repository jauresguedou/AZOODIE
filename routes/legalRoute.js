const express = require("express");

const router = express.Router();

router.get("/privacy", (req, res) => {
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.render("legal/privacy", {
        title: "Confidentialité — AZÔÔDIÉ",
        supportEmail: process.env.SUPPORT_EMAIL || "",
    });
});

router.get("/support", (req, res) => {
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.render("legal/support", {
        title: "Assistance — AZÔÔDIÉ",
        supportEmail: process.env.SUPPORT_EMAIL || "",
    });
});

module.exports = router;
