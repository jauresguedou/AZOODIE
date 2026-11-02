const { randomBytes, timingSafeEqual } = require("crypto");

function ensureAdminAccountModerationCsrfToken(req, res, next) {
    if (!req.session) {
        return res.status(500).send("Session indisponible.");
    }

    if (!req.session.adminAccountModerationCsrfToken) {
        req.session.adminAccountModerationCsrfToken = randomBytes(32).toString("hex");
    }

    res.locals.adminAccountModerationCsrfToken =
        req.session.adminAccountModerationCsrfToken;
    next();
}

function verifyAdminAccountModerationCsrf(req, res, next) {
    const expected = req.session?.adminAccountModerationCsrfToken;
    const received = req.body?._csrf;

    if (typeof expected !== "string" || typeof received !== "string") {
        return res.status(403).send("Jeton de sécurité invalide. Rechargez la page.");
    }

    const expectedBuffer = Buffer.from(expected, "utf8");
    const receivedBuffer = Buffer.from(received, "utf8");

    if (
        expectedBuffer.length !== receivedBuffer.length ||
        !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
        return res.status(403).send("Jeton de sécurité invalide. Rechargez la page.");
    }

    next();
}

module.exports = {
    ensureAdminAccountModerationCsrfToken,
    verifyAdminAccountModerationCsrf,
};
