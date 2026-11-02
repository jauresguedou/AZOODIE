jest.mock("../config/database", () => ({
    query: jest.fn(),
}));

const pool = require("../config/database");
const { getActiveOffers } = require("../models/material-model");

describe("public marketplace visibility", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        pool.query.mockResolvedValue({ rows: [] });
    });

    test("hides offers from suspended supplier accounts", async () => {
        await getActiveOffers();

        const query = pool.query.mock.calls[0][0];
        expect(query).toContain("JOIN users u ON u.id = s.user_id");
        expect(query).toContain("o.offer_status = 'active'");
        expect(query).toContain("u.is_suspended IS NOT TRUE");
        expect(pool.query.mock.calls[0][1]).toEqual([]);
    });

    test("preserves active-offer search and location filters", async () => {
        await getActiveOffers({
            search: "cement",
            department: "Littoral",
            commune: "Cotonou",
        });

        const [query, values] = pool.query.mock.calls[0];
        expect(query).toContain("m.name ILIKE $1");
        expect(query).toContain("s.department ILIKE $2");
        expect(query).toContain("s.commune ILIKE $3");
        expect(query).toContain("u.is_suspended IS NOT TRUE");
        expect(values).toEqual(["%cement%", "Littoral", "Cotonou"]);
    });
});
