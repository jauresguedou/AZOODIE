jest.mock("bcrypt", () => ({
    compare: jest.fn(),
}));

jest.mock("../models/user-model", () => ({
    getUserPasswordHash: jest.fn(),
}));

jest.mock("../models/account-deletion-model", () => ({
    getLatestAccountDeletionRequest: jest.fn(),
    createAccountDeletionRequest: jest.fn(),
    cancelAccountDeletionRequest: jest.fn(),
}));

const fs = require("fs");
const path = require("path");
const ejs = require("ejs");
const bcrypt = require("bcrypt");
const { getUserPasswordHash } = require("../models/user-model");
const {
    getLatestAccountDeletionRequest,
    createAccountDeletionRequest,
    cancelAccountDeletionRequest,
} = require("../models/account-deletion-model");
const {
    showAccountDeletionPage,
    submitAccountDeletionRequest,
    cancelAccountDeletion,
} = require("../controllers/accountDeletionController");

function makeResponse() {
    return {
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
        send(message) {
            this.message = message;
            return this;
        },
        redirect(path) {
            this.redirectPath = path;
            return this;
        },
    };
}

describe("account deletion request controller", () => {
    const request = {
        session: { userId: 12, accountDeletionCsrfToken: "a".repeat(64) },
        query: {},
    };

    beforeEach(() => {
        jest.clearAllMocks();
        getLatestAccountDeletionRequest.mockResolvedValue(null);
    });

    test("renders the account deletion request page", async () => {
        const response = makeResponse();

        await showAccountDeletionPage(request, response);

        expect(response.view).toBe("account/deletion");
        expect(response.locals.accountDeletionCsrfToken).toBe("a".repeat(64));
    });

    test("requires confirmation and a current password", async () => {
        const response = makeResponse();

        await submitAccountDeletionRequest(
            { ...request, body: { confirmation: "yes" } },
            response
        );

        expect(response.statusCode).toBe(400);
        expect(response.locals.notice).toMatch(/mot de passe actuel/i);
        expect(getUserPasswordHash).not.toHaveBeenCalled();
    });

    test("does not create a request when the current password is wrong", async () => {
        getUserPasswordHash.mockResolvedValue("hash");
        bcrypt.compare.mockResolvedValue(false);
        const response = makeResponse();

        await submitAccountDeletionRequest({
            ...request,
            body: { confirmation: "yes", currentPassword: "wrong" },
        }, response);

        expect(response.statusCode).toBe(403);
        expect(createAccountDeletionRequest).not.toHaveBeenCalled();
    });

    test("requires password confirmation and redirects after a successful request", async () => {
        getUserPasswordHash.mockResolvedValue("hash");
        bcrypt.compare.mockResolvedValue(true);
        createAccountDeletionRequest.mockResolvedValue({ status: "created" });
        const response = makeResponse();

        await submitAccountDeletionRequest({
            ...request,
            body: { confirmation: "yes", currentPassword: "current-password" },
        }, response);

        expect(bcrypt.compare).toHaveBeenCalledWith("current-password", "hash");
        expect(createAccountDeletionRequest).toHaveBeenCalledWith(12);
        expect(response.redirectPath).toBe("/profile/account-deletion?result=submitted");
    });

    test("cancels only the requested account's active request", async () => {
        cancelAccountDeletionRequest.mockResolvedValue({ status: "cancelled" });
        const response = makeResponse();

        await cancelAccountDeletion({
            ...request,
            params: { id: "7" },
        }, response);

        expect(cancelAccountDeletionRequest).toHaveBeenCalledWith(12, 7);
        expect(response.redirectPath).toBe("/profile/account-deletion?result=cancelled");
    });

    test("renders the user form with its security token and manual-processing notice", () => {
        const template = fs.readFileSync(
            path.join(__dirname, "..", "views", "account", "deletion.ejs"),
            "utf8"
        );
        const html = ejs.render(template, {
            deletionRequest: null,
            notice: null,
            noticeType: "success",
            accountDeletionCsrfToken: "a".repeat(64),
            supportEmail: "",
        });

        expect(html).toContain('action="/profile/account-deletion"');
        expect(html).toContain('name="_csrf" value="' + "a".repeat(64) + '"');
        expect(html).toContain("ne supprime pas automatiquement");
        expect(html).toContain('name="currentPassword"');
    });
});
