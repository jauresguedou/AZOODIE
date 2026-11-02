jest.mock("../config/database", () => ({
    query: jest.fn(),
}));

jest.mock("../utils/withTransaction", () =>
    jest.fn(async (pool, operation) => operation(mockClient))
);

const pool = require("../config/database");
const withTransaction = require("../utils/withTransaction");
const {
    getAdminMarketplaceOffers,
    moderateMarketplaceOffer,
} = require("../models/admin-marketplace-model");

const mockClient = { query: jest.fn() };

describe("admin marketplace model", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test("filters offers by search, offer status, and stock status", async () => {
        pool.query
            .mockResolvedValueOnce({ rows: [{ total: 26 }] })
            .mockResolvedValueOnce({ rows: [{ offer_id: 7 }] });

        const result = await getAdminMarketplaceOffers({
            search: " ciment ",
            status: "paused",
            stockStatus: "limited",
            page: 2,
        });

        expect(result).toMatchObject({
            offers: [{ offer_id: 7 }],
            total: 26,
            page: 2,
            pageCount: 2,
            pageSize: 25,
        });
        const [countQuery, countValues] = pool.query.mock.calls[0];
        expect(countQuery).toContain("m.name ILIKE $1");
        expect(countQuery).toContain("s.business_name ILIKE $1");
        expect(countQuery).toContain("o.offer_status = $2");
        expect(countQuery).toContain("o.stock_status = $3");
        expect(countValues).toEqual(["%ciment%", "paused", "limited"]);
        expect(pool.query.mock.calls[1][1]).toEqual([
            "%ciment%",
            "paused",
            "limited",
            25,
            25,
        ]);
    });

    test("pauses an active offer and records the reason in the audit log", async () => {
        mockClient.query
            .mockResolvedValueOnce({
                rows: [{ id: 8, offer_status: "active", supplier_suspended: false }],
            })
            .mockResolvedValueOnce({ rowCount: 1 })
            .mockResolvedValueOnce({ rowCount: 1 });

        await expect(
            moderateMarketplaceOffer(8, 3, "pause", "Misleading price")
        ).resolves.toEqual({ status: "updated" });

        expect(withTransaction).toHaveBeenCalledWith(pool, expect.any(Function));
        expect(mockClient.query.mock.calls[1][1]).toEqual(["paused", 8]);
        expect(mockClient.query.mock.calls[2][0]).toContain(
            "INSERT INTO admin_marketplace_moderation_log"
        );
        expect(mockClient.query.mock.calls[2][1]).toEqual([
            8,
            3,
            "pause",
            "Misleading price",
        ]);
    });

    test("does not reactivate an offer while its supplier account is suspended", async () => {
        mockClient.query.mockResolvedValueOnce({
            rows: [{ id: 8, offer_status: "paused", supplier_suspended: true }],
        });

        await expect(
            moderateMarketplaceOffer(8, 3, "reactivate", null)
        ).resolves.toEqual({ status: "supplier_suspended" });
        expect(mockClient.query).toHaveBeenCalledTimes(1);
    });

    test.each([
        [[], { status: "not_found" }],
        [[{ id: 8, offer_status: "expired", supplier_suspended: false }], { status: "expired" }],
        [[{ id: 8, offer_status: "paused", supplier_suspended: false }], { status: "unchanged" }],
    ])("does not update offers in invalid states", async (rows, expected) => {
        mockClient.query.mockResolvedValueOnce({ rows });

        await expect(
            moderateMarketplaceOffer(8, 3, "pause", "Reason")
        ).resolves.toEqual(expected);
        expect(mockClient.query).toHaveBeenCalledTimes(1);
    });

    test("rejects unsupported actions", async () => {
        await expect(
            moderateMarketplaceOffer(8, 3, "delete", null)
        ).rejects.toThrow("Action de modération d’offre invalide.");
        expect(withTransaction).not.toHaveBeenCalled();
    });
});
