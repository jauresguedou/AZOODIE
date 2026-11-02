const express = require("express");
const adminRoute = require("./adminRoute");
const constructionProjectRoute = require("./constructionProjectRoute");
const announcementRoute = require("./announcementRoute");
const apiRoute = require("./apiRoute");
const authRoute = require("./authRoute");
const favoriteRoute = require("./favoriteRoute");
const legalRoute = require("./legalRoute");
const professionalRoute = require("./professionalRoute");
const profileRoute = require("./profileRoute");
const requestRoute = require("./requestRoute");
const searchRoute = require("./searchRoute");
const supplierRoute  = require("./supplierRoute");

const router = express.Router();

router.use("/", announcementRoute);
router.use("/professionals", professionalRoute);
router.use("/supplier", supplierRoute);
router.use("/search", searchRoute);
router.use("/requests", requestRoute);
router.use("/favorites", favoriteRoute);
router.use("/", legalRoute);
router.use("/", authRoute);
router.use("/api", apiRoute);
router.use("/admin", adminRoute);
router.use("/chantiers", constructionProjectRoute);
router.use("/profile", profileRoute);

module.exports = router;