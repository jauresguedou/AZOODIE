jest.mock("../config/database", () => ({
    query: jest.fn(),
}));

const fs = require("fs");
const path = require("path");
const ejs = require("ejs");
const pool = require("../config/database");
const {
    getAdminDashboardSummary,
    getCoverageSummary,
} = require("../models/admin-model");

describe("admin dashboard", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test("summarizes each operational area from its source tables", async () => {
        const summary = {
            total_accounts: 10,
            clients_count: 4,
            professionals_count: 3,
            suppliers_count: 3,
            unverified_email_accounts: 2,
            new_accounts_30_days: 1,
            suspended_accounts_count: 1,
            professional_profiles_count: 3,
            available_professionals_count: 2,
            unverified_professionals_count: 1,
            supplier_profiles_count: 3,
            verified_suppliers_count: 1,
            unverified_suppliers_count: 2,
            requests_count: 5,
            open_requests_count: 2,
            materials_count: 8,
            offers_count: 6,
            active_offers_count: 4,
            suspended_supplier_offers_count: 1,
            paused_offers_count: 1,
            out_of_stock_offers_count: 1,
            published_announcements_count: 2,
            draft_announcements_count: 1,
            demo_announcements_count: 1,
            announcement_likes_count: 3,
            announcement_comments_count: 2,
            reviews_count: 2,
            average_review_rating: "4.5",
            favorites_count: 3,
            portfolio_posts_count: 2,
            projects_count: 4,
            in_progress_projects_count: 1,
            planning_projects_count: 1,
            paused_projects_count: 1,
            completed_projects_count: 1,
            cancelled_projects_count: 0,
            daily_reports_count: 3,
            pending_project_invitations_count: 1,
            pending_supplier_verifications: 2,
        };
        pool.query.mockResolvedValueOnce({ rows: [summary] });

        await expect(getAdminDashboardSummary()).resolves.toEqual(summary);

        const query = pool.query.mock.calls[0][0];
        [
            "FROM users",
            "FROM professionals",
            "FROM suppliers",
            "FROM requests",
            "FROM supplier_offers",
            "FROM announcements",
            "FROM reviews",
            "FROM favorites",
            "FROM construction_projects",
            "FROM construction_daily_reports",
            "FROM construction_project_members",
            "FROM supplier_verification_requests",
        ].forEach((table) => expect(query).toContain(table));
    });

    test("renders operational metrics and links without missing summary values", () => {
        const template = fs.readFileSync(
            path.join(__dirname, "..", "views", "admin", "dashboard.ejs"),
            "utf8"
        );
        const summary = Object.fromEntries([
            "total_accounts",
            "new_accounts_30_days",
            "suspended_accounts_count",
            "open_requests_count",
            "requests_count",
            "active_offers_count",
            "suspended_supplier_offers_count",
            "offers_count",
            "out_of_stock_offers_count",
            "in_progress_projects_count",
            "projects_count",
            "clients_count",
            "professionals_count",
            "professional_profiles_count",
            "available_professionals_count",
            "unverified_professionals_count",
            "suppliers_count",
            "supplier_profiles_count",
            "verified_suppliers_count",
            "unverified_suppliers_count",
            "pending_supplier_verifications",
            "unverified_email_accounts",
            "materials_count",
            "paused_offers_count",
            "published_announcements_count",
            "draft_announcements_count",
            "demo_announcements_count",
            "announcement_comments_count",
            "announcement_likes_count",
            "reviews_count",
            "favorites_count",
            "portfolio_posts_count",
            "planning_projects_count",
            "paused_projects_count",
            "completed_projects_count",
            "cancelled_projects_count",
            "daily_reports_count",
            "pending_project_invitations_count",
        ].map((key) => [key, 0]));
        summary.average_review_rating = 0;

        const html = ejs.render(template, { summary });

        expect(html).toContain("Comptes & confiance");
        expect(html).toContain("Demandes & Marché");
        expect(html).toContain("Communauté & réputation");
        expect(html).toContain("Chantiers & suivi");
        expect(html).toContain('href="/admin/supplier-verifications"');
        expect(html).toContain('href="/admin/accounts"');
        expect(html).toContain('href="/admin/marketplace"');
        expect(html).toContain('href="/admin/coverage"');
        expect(html).not.toContain("NaN");
    });

    test("matches nearby coverage by trade and professional service radius", async () => {
        pool.query.mockResolvedValueOnce({ rows: [] });

        await expect(getCoverageSummary()).resolves.toEqual([]);

        const query = pool.query.mock.calls[0][0];
        expect(query).toContain("p.trade_category = r.category");
        expect(query).toContain("p.availability_status = 'available'");
        expect(query).toContain("p.service_radius_km");
        expect(query).toContain("matching_request.category = r.category");
    });
});
