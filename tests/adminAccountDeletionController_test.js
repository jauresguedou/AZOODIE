jest.mock("../models/account-deletion-model", () => ({
    getAccountDeletionRequestsForAdmin: jest.fn(),
    reviewAccountDeletionRequest: jest.fn(),
}));

const fs = require("fs");
const path = require("path");
const ejs = require("ejs");
const {
    getAccountDeletionRequestsForAdmin,
    reviewAccountDeletionRequest,
} = require("../models/account-deletion-model");
const {
    showAdminAccountDeletionRequests,
    reviewAdminAccountDeletionRequest,
} = require("../controllers/adminAccountDeletionController");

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

describe("admin account deletion request controller", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test("normalizes the requested status filter and renders requests", async () => {
        getAccountDeletionRequestsForAdmin.mockResolvedValue([]);
        const response = makeResponse();

        await showAdminAccountDeletionRequests({
            query: { status: "pending" },
        }, response);

        expect(getAccountDeletionRequestsForAdmin).toHaveBeenCalledWith("pending");
        expect(response.view).toBe("admin/account-deletion-requests");
        expect(response.locals.requests).toEqual([]);
    });

    test("requires a note before a request can be completed or declined", async () => {
        const response = makeResponse();

        await reviewAdminAccountDeletionRequest({
            params: { id: "4" },
            body: { status: "completed", notes: " " },
            session: { userId: 3 },
        }, response);

        expect(response.statusCode).toBe(400);
        expect(response.message).toMatch(/note de traitement/i);
        expect(reviewAccountDeletionRequest).not.toHaveBeenCalled();
    });

    test("records a review decision without claiming automatic deletion", async () => {
        reviewAccountDeletionRequest.mockResolvedValue({ status: "updated" });
        const response = makeResponse();

        await reviewAdminAccountDeletionRequest({
            params: { id: "4" },
            body: { status: "completed", notes: "Manual request processing completed" },
            session: { userId: 3 },
        }, response);

        expect(reviewAccountDeletionRequest).toHaveBeenCalledWith(
            4,
            3,
            "completed",
            "Manual request processing completed"
        );
        expect(response.redirectPath).toBe(
            "/admin/account-deletion-requests?result=completed"
        );
    });

    test("renders the admin review form with CSRF and manual-processing guidance", () => {
        const template = fs.readFileSync(
            path.join(__dirname, "..", "views", "admin", "account-deletion-requests.ejs"),
            "utf8"
        );
        const html = ejs.render(template, {
            requests: [{
                id: 4,
                user_id: 12,
                status: "pending",
                requested_at: "2026-10-01T10:00:00Z",
                requester_name: "Client",
                requester_email: "client@example.test",
                requester_role: "client",
            }],
            selectedStatus: "pending",
            notice: null,
            noticeType: "success",
            adminAccountModerationCsrfToken: "b".repeat(64),
        });

        expect(html).toContain('action="/admin/account-deletion-requests/4/review"');
        expect(html).toContain('name="_csrf" value="' + "b".repeat(64) + '"');
        expect(html.replace(/\s+/g, " ")).toContain(
            "Cette interface n’efface aucun compte ni aucune donnée."
        );
    });
});
