jest.mock("../models/admin-account-model", () => ({
    getAdminAccounts: jest.fn(),
    moderateAccount: jest.fn(),
}));

const fs = require("fs");
const path = require("path");
const ejs = require("ejs");
const {
    getAdminAccounts,
    moderateAccount,
} = require("../models/admin-account-model");
const {
    showAdminAccounts,
    moderateAdminAccount,
} = require("../controllers/adminController");

describe("admin account moderation controller", () => {
    let response;

    beforeEach(() => {
        jest.clearAllMocks();
        response = {
            statusCode: 200,
            status(code) {
                this.statusCode = code;
                return this;
            },
            send(message) {
                this.message = message;
                return this;
            },
            render(view, locals) {
                this.view = view;
                this.locals = locals;
                return this;
            },
            redirect(path) {
                this.redirectPath = path;
                return this;
            },
        };
    });

    test("normalizes list filters and renders account results", async () => {
        const accounts = { accounts: [], total: 0, page: 1, pageCount: 1 };
        getAdminAccounts.mockResolvedValue(accounts);

        await showAdminAccounts({
            query: { search: "  someone  ", role: "client", status: "active", page: "3" },
        }, response);

        expect(getAdminAccounts).toHaveBeenCalledWith({
            search: "someone",
            role: "client",
            status: "active",
            page: 3,
        });
        expect(response.view).toBe("admin/accounts");
        expect(response.locals.accounts).toEqual([]);
    });

    test("requires a reason before suspending an account", async () => {
        await moderateAdminAccount({
            params: { id: "12" },
            body: { action: "suspend", reason: "   " },
            session: { userId: 3 },
        }, response);

        expect(response.statusCode).toBe(400);
        expect(response.message).toMatch(/motif de suspension/i);
        expect(moderateAccount).not.toHaveBeenCalled();
    });

    test("records the requester's admin ID and returns to the accounts page", async () => {
        moderateAccount.mockResolvedValue({ status: "updated" });

        await moderateAdminAccount({
            params: { id: "12" },
            body: { action: "suspend", reason: "  Abuse report  " },
            session: { userId: 3 },
        }, response);

        expect(moderateAccount).toHaveBeenCalledWith(
            12,
            3,
            "suspend",
            "Abuse report"
        );
        expect(response.redirectPath).toBe("/admin/accounts?result=suspended");
    });

    test("renders filtered accounts with CSRF-protected moderation forms", () => {
        const template = fs.readFileSync(
            path.join(__dirname, "..", "views", "admin", "accounts.ejs"),
            "utf8"
        );
        const html = ejs.render(template, {
            accounts: [{
                id: 12,
                name: "Client",
                email: "client@example.test",
                role: "client",
                email_verified: true,
                is_suspended: false,
                created_at: "2026-10-01T10:00:00Z",
            }],
            total: 1,
            page: 1,
            pageCount: 1,
            filters: { search: "client", role: "client", status: "active" },
            notice: null,
            noticeType: "success",
            adminAccountModerationCsrfToken: "a".repeat(64),
        });

        expect(html).toContain('action="/admin/accounts/12/moderate"');
        expect(html).toContain('name="_csrf" value="' + "a".repeat(64) + '"');
        expect(html).toContain('name="reason"');
        expect(html).toContain("Motif obligatoire");
    });
});
