const pool = require("../config/database");

async function getCoverageSummary() {
    const result = await pool.query(`
        WITH request_zones AS (
            SELECT
                ROUND(lat::numeric, 1) AS zone_lat,
                ROUND(lng::numeric, 1) AS zone_lng,
                category,
                COUNT(*) AS request_count
            FROM requests
            WHERE status = 'open'
            GROUP BY ROUND(lat::numeric, 1), ROUND(lng::numeric, 1), category
        )
        SELECT
            r.zone_lat,
            r.zone_lng,
            r.category,
            r.request_count,
            COUNT(DISTINCT p.id)::int AS professional_count
        FROM request_zones r
        LEFT JOIN professionals p
            ON p.availability_status = 'available'
            AND p.trade_category = r.category
            AND EXISTS (
                SELECT 1
                FROM requests matching_request
                WHERE matching_request.status = 'open'
                    AND matching_request.category = r.category
                    AND ROUND(matching_request.lat::numeric, 1) = r.zone_lat
                    AND ROUND(matching_request.lng::numeric, 1) = r.zone_lng
                    AND 6371 * ACOS(LEAST(1.0, GREATEST(-1.0,
                        COS(RADIANS(matching_request.lat::double precision))
                        * COS(RADIANS(p.base_lat::double precision))
                        * COS(RADIANS(p.base_lng::double precision - matching_request.lng::double precision))
                        + SIN(RADIANS(matching_request.lat::double precision))
                        * SIN(RADIANS(p.base_lat::double precision))
                    ))) <= COALESCE(p.service_radius_km, 15)
            )
        GROUP BY r.zone_lat, r.zone_lng, r.category, r.request_count
        ORDER BY (
            r.request_count::float / GREATEST(COUNT(DISTINCT p.id), 1)
        ) DESC
    `);

    return result.rows;
}

async function getAdminDashboardSummary() {
    const result = await pool.query(`
        WITH account_metrics AS (
            SELECT
                COUNT(*) FILTER (WHERE role IN ('client', 'professional', 'supplier'))::int AS total_accounts,
                COUNT(*) FILTER (WHERE role = 'client')::int AS clients_count,
                COUNT(*) FILTER (WHERE role = 'professional')::int AS professionals_count,
                COUNT(*) FILTER (WHERE role = 'supplier')::int AS suppliers_count,
                COUNT(*) FILTER (
                    WHERE role IN ('client', 'professional', 'supplier')
                        AND email_verified IS NOT TRUE
                )::int AS unverified_email_accounts,
                COUNT(*) FILTER (
                    WHERE role IN ('client', 'professional', 'supplier')
                        AND created_at >= NOW() - INTERVAL '30 days'
                )::int AS new_accounts_30_days,
                COUNT(*) FILTER (
                    WHERE role IN ('client', 'professional', 'supplier')
                        AND is_suspended IS TRUE
                )::int AS suspended_accounts_count
            FROM users
        ),
        professional_metrics AS (
            SELECT
                COUNT(*)::int AS professional_profiles_count,
                COUNT(*) FILTER (WHERE availability_status = 'available')::int AS available_professionals_count,
                COUNT(*) FILTER (WHERE verified IS NOT TRUE)::int AS unverified_professionals_count
            FROM professionals
        ),
        supplier_metrics AS (
            SELECT
                COUNT(*)::int AS supplier_profiles_count,
                COUNT(*) FILTER (WHERE verified IS TRUE)::int AS verified_suppliers_count,
                COUNT(*) FILTER (WHERE verified IS NOT TRUE)::int AS unverified_suppliers_count
            FROM suppliers
        ),
        request_metrics AS (
            SELECT
                COUNT(*)::int AS requests_count,
                COUNT(*) FILTER (WHERE status = 'open')::int AS open_requests_count
            FROM requests
        ),
        marketplace_metrics AS (
            SELECT
                (SELECT COUNT(*)::int FROM materials) AS materials_count,
                COUNT(o.id)::int AS offers_count,
                COUNT(o.id) FILTER (
                    WHERE o.offer_status = 'active'
                        AND u.is_suspended IS NOT TRUE
                )::int AS active_offers_count,
                COUNT(o.id) FILTER (
                    WHERE o.offer_status = 'active'
                        AND u.is_suspended IS TRUE
                )::int AS suspended_supplier_offers_count,
                COUNT(o.id) FILTER (WHERE o.offer_status = 'paused')::int AS paused_offers_count,
                COUNT(o.id) FILTER (WHERE o.stock_status = 'out_of_stock')::int AS out_of_stock_offers_count
            FROM supplier_offers o
            JOIN suppliers s ON s.id = o.supplier_id
            JOIN users u ON u.id = s.user_id
        ),
        community_metrics AS (
            SELECT
                (SELECT COUNT(*)::int FROM announcements WHERE status = 'published' AND is_demo IS FALSE) AS published_announcements_count,
                (SELECT COUNT(*)::int FROM announcements WHERE status = 'draft' AND is_demo IS FALSE) AS draft_announcements_count,
                (SELECT COUNT(*)::int FROM announcements WHERE is_demo IS TRUE) AS demo_announcements_count,
                (SELECT COUNT(*)::int FROM announcement_likes) AS announcement_likes_count,
                (SELECT COUNT(*)::int FROM announcement_comments) AS announcement_comments_count,
                (SELECT COUNT(*)::int FROM reviews) AS reviews_count,
                (SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) FROM reviews) AS average_review_rating,
                (SELECT COUNT(*)::int FROM favorites) AS favorites_count,
                (SELECT COUNT(*)::int FROM professional_portfolio_posts) AS portfolio_posts_count
        ),
        project_metrics AS (
            SELECT
                COUNT(*)::int AS projects_count,
                COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress_projects_count,
                COUNT(*) FILTER (WHERE status = 'planning')::int AS planning_projects_count,
                COUNT(*) FILTER (WHERE status = 'paused')::int AS paused_projects_count,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_projects_count,
                COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_projects_count,
                (SELECT COUNT(*)::int FROM construction_daily_reports) AS daily_reports_count,
                (
                    SELECT COUNT(*)::int
                    FROM construction_project_members
                    WHERE invitation_status = 'pending'
                ) AS pending_project_invitations_count
            FROM construction_projects
        )
        SELECT *
        FROM account_metrics
        CROSS JOIN professional_metrics
        CROSS JOIN supplier_metrics
        CROSS JOIN request_metrics
        CROSS JOIN marketplace_metrics
        CROSS JOIN community_metrics
        CROSS JOIN project_metrics
        CROSS JOIN (
            SELECT COUNT(*)::int AS pending_supplier_verifications
            FROM supplier_verification_requests
            WHERE status = 'pending'
        ) verification_metrics
    `);

    return result.rows[0];
}

module.exports = {
    getCoverageSummary,
    getAdminDashboardSummary,
};