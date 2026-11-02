jest.mock("../config/database", () => ({
    query: jest.fn(),
    connect: jest.fn(),
}));

jest.mock("../utils/withTransaction", () =>
    jest.fn(async (pool, operation) => operation(mockClient))
);

const pool = require("../config/database");
const withTransaction = require("../utils/withTransaction");
const {
    getLatestAccountDeletionRequest,
    createAccountDeletionRequest,
    cancelAccountDeletionRequest,
    getAccountDeletionRequestsForAdmin,
    reviewAccountDeletionRequest,
} = require("../models/account-deletion-model");

const mockClient = { query: jest.fn() };

describe("account deletion request model", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test("loads only the latest request for the signed-in user", async () => {
        pool.query.mockResolvedValueOnce({ rows: [{ id: 8, status: "pending" }] });

        await expect(getLatestAccountDeletionRequest(12)).resolves.toEqual({
            id: 8,
            status: "pending",
        });
        expect(pool.query.mock.calls[0][1]).toEqual([12]);
    });

    test("creates a request once and returns the existing active request on repeats", async () => {
        mockClient.query
            .mockResolvedValueOnce({ rows: [{ id: 12 }] })
            .mockResolvedValueOnce({ rows: [{ id: 9, status: "in_review" }] });

        await expect(createAccountDeletionRequest(12)).resolves.toEqual({
            status: "already_active",
            request: { id: 9, status: "in_review" },
        });
        expect(mockClient.query).toHaveBeenCalledTimes(2);

        mockClient.query
            .mockResolvedValueOnce({ rows: [{ id: 12 }] })
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({
                rows: [{ id: 10, status: "pending" }],
            });

        await expect(createAccountDeletionRequest(12)).resolves.toEqual({
            status: "created",
            request: { id: 10, status: "pending" },
        });
        expect(mockClient.query).toHaveBeenCalledTimes(5);
        expect(mockClient.query.mock.calls[4][0]).toContain(
            "INSERT INTO account_deletion_requests"
        );
        expect(withTransaction).toHaveBeenCalledWith(pool, expect.any(Function));
    });

    test("does not create a request for a missing account", async () => {
        mockClient.query.mockResolvedValueOnce({ rows: [] });

        await expect(createAccountDeletionRequest(12)).resolves.toEqual({
            status: "account_not_found",
        });
        expect(mockClient.query).toHaveBeenCalledTimes(1);
    });

    test("only lets the owner cancel an active request", async () => {
        mockClient.query.mockResolvedValueOnce({
            rows: [{ id: 7, user_id: 12, status: "pending" }],
        }).mockResolvedValueOnce({ rowCount: 1 });

        await expect(cancelAccountDeletionRequest(12, 7)).resolves.toEqual({
            status: "cancelled",
        });
        expect(mockClient.query.mock.calls[1][0]).toContain("status = 'cancelled'");

        mockClient.query.mockResolvedValueOnce({
            rows: [{ id: 7, user_id: 13, status: "pending" }],
        });

        await expect(cancelAccountDeletionRequest(12, 7)).resolves.toEqual({
            status: "not_found",
        });
        expect(mockClient.query).toHaveBeenCalledTimes(3);
    });

    test("filters admin request lists with a parameterized status", async () => {
        pool.query.mockResolvedValueOnce({ rows: [{ id: 4, status: "pending" }] });

        await expect(getAccountDeletionRequestsForAdmin("pending")).resolves.toEqual([
            { id: 4, status: "pending" },
        ]);
        expect(pool.query.mock.calls[0][0]).toContain("WHERE r.status = $1");
        expect(pool.query.mock.calls[0][1]).toEqual(["pending"]);

        pool.query.mockResolvedValueOnce({ rows: [] });
        await getAccountDeletionRequestsForAdmin("pending' OR TRUE --");
        expect(pool.query.mock.calls[1][0]).not.toContain("WHERE r.status = $1");
        expect(pool.query.mock.calls[1][1]).toEqual([]);
    });

    test("prevents administrators from reviewing their own requests", async () => {
        mockClient.query.mockResolvedValueOnce({
            rows: [{ id: 8, user_id: 3, status: "pending" }],
        });

        await expect(
            reviewAccountDeletionRequest(8, 3, "in_review", null)
        ).resolves.toEqual({ status: "self_review" });
        expect(mockClient.query).toHaveBeenCalledTimes(1);
    });

    test("records the decision and review note", async () => {
        mockClient.query
            .mockResolvedValueOnce({
                rows: [{ id: 8, user_id: 12, status: "pending" }],
            })
            .mockResolvedValueOnce({ rowCount: 1 });

        await expect(
            reviewAccountDeletionRequest(8, 3, "completed", "Processed manually")
        ).resolves.toEqual({ status: "updated" });
        expect(mockClient.query.mock.calls[1][1]).toEqual([
            "completed",
            3,
            "Processed manually",
            8,
        ]);
    });

    test("rejects unknown review statuses", async () => {
        await expect(
            reviewAccountDeletionRequest(8, 3, "delete", null)
        ).rejects.toThrow("Statut de demande de suppression invalide.");
        expect(withTransaction).not.toHaveBeenCalled();
    });
});
