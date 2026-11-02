jest.mock("../models/admin-marketplace-model", () => ({
    getAdminMarketplaceOffers: jest.fn(),
    moderateMarketplaceOffer: jest.fn(),
}));

const fs = require("fs");
const path = require("path");
const ejs = require("ejs");
const {
    getAdminMarketplaceOffers,
    moderateMarketplaceOffer,
} = require("../models/admin-marketplace-model");
const {
    showAdminMarketplace,
    moderateAdminMarketplaceOffer,
} = require("../controllers/adminController");

describe("admin marketplace controller", () => {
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
            redirect(url) {
                this.redirectUrl = url;
                return this;
            },
        };
    });

    test("normalizes offer filters and renders marketplace results", async () => {
        getAdminMarketplaceOffers.mockResolvedValue({
            offers: [],
            total: 0,
            page: 1,
            pageCount: 1,
        });

        await showAdminMarketplace({
            query: {
                search: " ciment ",
                status: "paused",
                stockStatus: "limited",
                page: "2",
            },
        }, response);

        expect(getAdminMarketplaceOffers).toHaveBeenCalledWith({
            search: "ciment",
            status: "paused",
            stockStatus: "limited",
            page: 2,
        });
        expect(response.view).toBe("admin/marketplace");
    });

    test("requires a reason to pause an offer", async () => {
        await moderateAdminMarketplaceOffer({
            params: { id: "8" },
            body: { action: "pause", reason: " " },
            session: { userId: 3 },
        }, response);

        expect(response.statusCode).toBe(400);
        expect(response.message).toMatch(/motif de mise en pause/i);
        expect(moderateMarketplaceOffer).not.toHaveBeenCalled();
    });

    test("records the admin and reason when pausing an offer", async () => {
        moderateMarketplaceOffer.mockResolvedValue({ status: "updated" });

        await moderateAdminMarketplaceOffer({
            params: { id: "8" },
            body: { action: "pause", reason: "  Misleading listing  " },
            session: { userId: 3 },
        }, response);

        expect(moderateMarketplaceOffer).toHaveBeenCalledWith(
            8,
            3,
            "pause",
            "Misleading listing"
        );
        expect(response.redirectUrl).toBe("/admin/marketplace?result=paused");
    });

    test("renders pause and reactivation forms with the admin CSRF token", () => {
        const template = fs.readFileSync(
            path.join(__dirname, "..", "views", "admin", "marketplace.ejs"),
            "utf8"
        );
        const html = ejs.render(template, {
            offers: [{
                offer_id: 8,
                offer_status: "active",
                stock_status: "available",
                stock_quantity: 4,
                price_fcfa: 1200,
                created_at: "2026-10-01T10:00:00Z",
                material_name: "Ciment",
                material_category: "Ciment",
                material_specification: "Sac 50 kg",
                material_unit: "sac",
                business_name: "Supplier SARL",
                supplier_verified: true,
                supplier_user_name: "Supplier",
                supplier_email: "supplier@example.test",
                supplier_suspended: false,
            }, {
                offer_id: 9,
                offer_status: "paused",
                stock_status: "limited",
                stock_quantity: null,
                price_fcfa: 2500,
                created_at: "2026-10-01T10:00:00Z",
                material_name: "Fer",
                material_category: "Acier",
                material_specification: "8 mm",
                material_unit: "barre",
                business_name: "Supplier SARL",
                supplier_verified: false,
                supplier_user_name: "Supplier",
                supplier_email: "supplier@example.test",
                supplier_suspended: false,
            }],
            total: 2,
            page: 1,
            pageCount: 1,
            filters: { search: "", status: "", stockStatus: "" },
            notice: null,
            noticeType: "success",
            adminAccountModerationCsrfToken: "a".repeat(64),
        });

        expect(html).toContain('action="/admin/marketplace/offers/8/moderate"');
        expect(html).toContain('action="/admin/marketplace/offers/9/moderate"');
        expect(html).toContain('name="action" value="pause"');
        expect(html).toContain('name="action" value="reactivate"');
        expect(html).toContain('name="_csrf" value="' + "a".repeat(64) + '"');
        expect(html).toContain('name="reason"');
    });
});
