jest.mock("bcrypt", () => ({
    compare: jest.fn(),
}));

jest.mock("../models/user-model", () => ({
    findUserByEmail: jest.fn(),
}));

const bcrypt = require("bcrypt");
const { findUserByEmail } = require("../models/user-model");
const { login, showLoginForm } = require("../controllers/authController");

describe("suspended account login", () => {
    let response;

    beforeEach(() => {
        jest.clearAllMocks();
        response = {
            statusCode: 200,
            status(code) {
                this.statusCode = code;
                return this;
            },
            render(view, locals) {
                this.view = view;
                this.locals = locals;
                return this;
            },
        };
        findUserByEmail.mockResolvedValue({
            id: 8,
            name: "Suspended User",
            email: "suspended@example.test",
            password_hash: "hash",
            email_verified: true,
            is_suspended: true,
        });
        bcrypt.compare.mockResolvedValue(true);
    });

    test("rejects a suspended account after verifying its password", async () => {
        const req = {
            body: { email: "suspended@example.test", password: "password" },
            session: {},
        };

        await login(req, response);

        expect(response.statusCode).toBe(403);
        expect(response.view).toBe("auth/login");
        expect(response.locals.errors[0].msg).toMatch(/compte est suspendu/i);
        expect(req.session.userId).toBeUndefined();
    });

    test("explains a session revoked by account suspension", () => {
        showLoginForm({ query: { account: "suspended" } }, response);

        expect(response.view).toBe("auth/login");
        expect(response.locals.errors[0].msg).toMatch(/compte est suspendu/i);
    });
});
