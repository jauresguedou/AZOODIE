const pool = require("../config/database");

async function enforceAccountStatus(req, res, next) {
    if (!req.session?.userId) {
        return next();
    }

    try {
        const result = await pool.query(
            "SELECT is_suspended FROM users WHERE id = $1",
            [req.session.userId]
        );
        const account = result.rows[0];

        if (account && !account.is_suspended) {
            return next();
        }

        req.session.destroy((error) => {
            if (error) {
                return next(error);
            }

            res.clearCookie("connect.sid");
            return res.redirect(account ? "/login?account=suspended" : "/login");
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { enforceAccountStatus };
