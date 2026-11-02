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
    getAdminAccounts,
    moderateAccount,
} = require("../models/admin-account-model");

const mockClient = { query: jest.fn() };

describe("admin account moderation model", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test("filters account listings safely and paginates results", async () => {
        pool.query
            .mockResolvedValueOnce({ rows: [{ total: 26 }] })
            .mockResolvedValueOnce({ rows: [{ id: 8, name: "Client" }] });

        const result = await getAdminAccounts({
            search: "client@example.test",
            role: "client",
            status: "suspended",
            page: 2,
        });

        expect(result).toMatchObject({
            accounts: [{ id: 8 }],
            total: 26,
            page: 2,
            pageCount: 2,
            pageSize: 25,
        });
        expect(pool.query.mock.calls[0][0]).toContain("u.name ILIKE $1 OR u.email ILIKE $1");
        expect(pool.query.mock.calls[0][0]).toContain("u.role = $2");
        expect(pool.query.mock.calls[0][0]).toContain("u.is_suspended IS TRUE");
        expect(pool.query.mock.calls[0][1]).toEqual([
            "%client@example.test%",
            "client",
        ]);
        expect(pool.query.mock.calls[1][1]).toEqual([
            "%client@example.test%",
            "client",
            25,
            25,
        ]);
    });

    test("suspends an eligible account and records the administrative action", async () => {
        mockClient.query
            .mockResolvedValueOnce({
                rows: [{ id: 12, role: "client", is_suspended: false }],
            })
            .mockResolvedValueOnce({ rowCount: 1 })
            .mockResolvedValueOnce({ rowCount: 1 });

        await expect(
            moderateAccount(12, 3, "suspend", "Abuse report reviewed")
        ).resolves.toEqual({ status: "updated" });

        expect(withTransaction).toHaveBeenCalledWith(pool, expect.any(Function));
        expect(mockClient.query.mock.calls[1][0]).toContain("SET is_suspended = $1");
        expect(mockClient.query.mock.calls[1][1]).toEqual([
            true,
            3,
            "Abuse report reviewed",
            12,
        ]);
        expect(mockClient.query.mock.calls[2][0]).toContain(
            "INSERT INTO admin_account_moderation_log"
        );
        expect(mockClient.query.mock.calls[2][1]).toEqual([
            12,
            3,
            "suspend",
            "Abuse report reviewed",
        ]);
    });

    test.each([
        [[], { status: "not_found" }],
        [[{ id: 3, role: "admin", is_suspended: false }], { status: "protected_account" }],
        [[{ id: 4, role: "client", is_suspended: true }], { status: "unchanged" }],
    ])("does not mutate accounts when moderation is not permitted", async (rows, expected) => {
        mockClient.query.mockResolvedValueOnce({ rows });

        await expect(
            moderateAccount(5, 3, "suspend", "Reason")
        ).resolves.toEqual(expected);

        expect(mockClient.query).toHaveBeenCalledTimes(1);
    });

    test("rejects unknown moderation actions", async () => {
        await expect(moderateAccount(5, 3, "delete", null)).rejects.toThrow(
            "Action de modération invalide."
        );
        expect(withTransaction).not.toHaveBeenCalled();
    });
});
