jest.mock("../config/database", () => ({
    query: jest.fn(),
}));

const pool = require("../config/database");
const { enforceAccountStatus } = require("../middleware/accountStatus");

describe("account status middleware", () => {
    let req;
    let res;
    let next;

    beforeEach(() => {
        jest.clearAllMocks();
        next = jest.fn();
        req = { session: {} };
        res = {
            clearCookie: jest.fn(),
            redirect: jest.fn(),
        };
    });

    test("does not query the database for anonymous sessions", async () => {
        await enforceAccountStatus(req, res, next);

        expect(next).toHaveBeenCalledWith();
        expect(pool.query).not.toHaveBeenCalled();
    });

    test("allows active accounts", async () => {
        req.session.userId = 12;
        pool.query.mockResolvedValueOnce({ rows: [{ is_suspended: false }] });

        await enforceAccountStatus(req, res, next);

        expect(pool.query).toHaveBeenCalledWith(
            "SELECT is_suspended FROM users WHERE id = $1",
            [12]
        );
        expect(next).toHaveBeenCalledWith();
        expect(req.session.destroy).toBeUndefined();
    });

    test.each([
        [{ is_suspended: true }, "/login?account=suspended"],
        [null, "/login"],
    ])("destroys suspended or deleted account sessions", async (account, redirect) => {
        req.session.userId = 12;
        req.session.destroy = jest.fn((callback) => callback(null));
        pool.query.mockResolvedValueOnce({ rows: account ? [account] : [] });

        await enforceAccountStatus(req, res, next);

        expect(req.session.destroy).toHaveBeenCalled();
        expect(res.clearCookie).toHaveBeenCalledWith("connect.sid");
        expect(res.redirect).toHaveBeenCalledWith(redirect);
        expect(next).not.toHaveBeenCalled();
    });

    test("passes database failures to the error middleware", async () => {
        const error = new Error("database unavailable");
        req.session.userId = 12;
        pool.query.mockRejectedValueOnce(error);

        await enforceAccountStatus(req, res, next);

        expect(next).toHaveBeenCalledWith(error);
    });
});
