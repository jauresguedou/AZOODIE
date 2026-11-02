const {
    ensureAccountDeletionCsrfToken,
    verifyAccountDeletionCsrf,
} = require("../middleware/accountDeletionCsrf");

function makeResponse() {
    return {
        locals: {},
        statusCode: 200,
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

describe("account deletion CSRF protection", () => {
    test("creates a strong session token and exposes it to the view", () => {
        const req = { session: {} };
        const res = makeResponse();
        const next = jest.fn();

        ensureAccountDeletionCsrfToken(req, res, next);

        expect(req.session.accountDeletionCsrfToken).toMatch(/^[a-f0-9]{64}$/);
        expect(res.locals.accountDeletionCsrfToken).toBe(
            req.session.accountDeletionCsrfToken
        );
        expect(next).toHaveBeenCalledTimes(1);
    });

    test.each([
        [undefined, "a".repeat(64)],
        ["b".repeat(64), "a".repeat(64)],
    ])("rejects missing or forged tokens", (received, expected) => {
        const req = {
            session: { accountDeletionCsrfToken: expected },
            body: received ? { _csrf: received } : {},
        };
        const res = makeResponse();
        const next = jest.fn();

        verifyAccountDeletionCsrf(req, res, next);

        expect(res.statusCode).toBe(403);
        expect(next).not.toHaveBeenCalled();
    });

    test("accepts a matching token", () => {
        const token = "a".repeat(64);
        const req = {
            session: { accountDeletionCsrfToken: token },
            body: { _csrf: token },
        };
        const next = jest.fn();

        verifyAccountDeletionCsrf(req, makeResponse(), next);

        expect(next).toHaveBeenCalledTimes(1);
    });
});
