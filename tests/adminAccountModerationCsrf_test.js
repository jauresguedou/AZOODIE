const {
    ensureAdminAccountModerationCsrfToken,
    verifyAdminAccountModerationCsrf,
} = require("../middleware/adminAccountModerationCsrf");

function makeResponse() {
    return {
        locals: {},
        statusCode: 200,
        message: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        send(message) {
            this.message = message;
            return this;
        },
    };
}

describe("admin account moderation CSRF", () => {
    test("creates a strong session token and exposes it to the view", () => {
        const req = { session: {} };
        const res = makeResponse();
        const next = jest.fn();

        ensureAdminAccountModerationCsrfToken(req, res, next);

        expect(req.session.adminAccountModerationCsrfToken).toMatch(/^[a-f0-9]{64}$/);
        expect(res.locals.adminAccountModerationCsrfToken).toBe(
            req.session.adminAccountModerationCsrfToken
        );
        expect(next).toHaveBeenCalledTimes(1);
    });

    test.each([
        [undefined, "a".repeat(64)],
        ["b".repeat(64), "a".repeat(64)],
    ])("rejects missing or forged tokens", (received, expected) => {
        const req = {
            session: { adminAccountModerationCsrfToken: expected },
            body: received ? { _csrf: received } : {},
        };
        const res = makeResponse();
        const next = jest.fn();

        verifyAdminAccountModerationCsrf(req, res, next);

        expect(res.statusCode).toBe(403);
        expect(next).not.toHaveBeenCalled();
    });

    test("accepts a matching token", () => {
        const token = "a".repeat(64);
        const req = {
            session: { adminAccountModerationCsrfToken: token },
            body: { _csrf: token },
        };
        const res = makeResponse();
        const next = jest.fn();

        verifyAdminAccountModerationCsrf(req, res, next);

        expect(next).toHaveBeenCalledTimes(1);
    });
});
