const pool = require("../config/database");
const withTransaction = require("../utils/withTransaction");

const PAGE_SIZE = 25;
const OFFER_STATUSES = ["active", "paused", "expired"];
const STOCK_STATUSES = ["available", "limited", "out_of_stock", "unknown"];

async function getAdminMarketplaceOffers({
    search = "",
    status = "",
    stockStatus = "",
    page = 1,
} = {}) {
    const normalizedSearch = typeof search === "string" ? search.trim().slice(0, 100) : "";
    const normalizedStatus = OFFER_STATUSES.includes(status) ? status : "";
    const normalizedStockStatus = STOCK_STATUSES.includes(stockStatus) ? stockStatus : "";
    const normalizedPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
    const filters = [];
    const values = [];

    if (normalizedSearch) {
        values.push(`%${normalizedSearch}%`);
        filters.push(`(
            m.name ILIKE $${values.length}
            OR m.category ILIKE $${values.length}
            OR COALESCE(m.brand, '') ILIKE $${values.length}
            OR s.business_name ILIKE $${values.length}
            OR u.name ILIKE $${values.length}
            OR u.email ILIKE $${values.length}
        )`);
    }

    if (normalizedStatus) {
        values.push(normalizedStatus);
        filters.push(`o.offer_status = $${values.length}`);
    }

    if (normalizedStockStatus) {
        values.push(normalizedStockStatus);
        filters.push(`o.stock_status = $${values.length}`);
    }

    const joins = `
        FROM supplier_offers o
        JOIN materials m ON m.id = o.material_id
        JOIN suppliers s ON s.id = o.supplier_id
        JOIN users u ON u.id = s.user_id
    `;
    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const countResult = await pool.query(
        `SELECT COUNT(*)::int AS total ${joins} ${whereClause}`,
        values
    );
    const total = countResult.rows[0].total;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const currentPage = Math.min(normalizedPage, pageCount);
    const listValues = [...values, PAGE_SIZE, (currentPage - 1) * PAGE_SIZE];

    const result = await pool.query(
        `
        SELECT
            o.id AS offer_id,
            o.offer_status,
            o.stock_status,
            o.stock_quantity,
            o.price_fcfa,
            o.delivery_available,
            o.created_at,
            o.updated_at,
            m.name AS material_name,
            m.category AS material_category,
            m.brand AS material_brand,
            m.specification AS material_specification,
            m.unit AS material_unit,
            s.id AS supplier_id,
            s.business_name,
            s.verified AS supplier_verified,
            u.id AS user_id,
            u.name AS supplier_user_name,
            u.email AS supplier_email,
            u.is_suspended AS supplier_suspended,
            last_action.action AS last_moderation_action,
            last_action.reason AS last_moderation_reason,
            last_action.created_at AS last_moderation_at,
            moderator.name AS moderator_name
        ${joins}
        LEFT JOIN LATERAL (
            SELECT action, admin_id, reason, created_at
            FROM admin_marketplace_moderation_log
            WHERE offer_id = o.id
            ORDER BY created_at DESC, id DESC
            LIMIT 1
        ) last_action ON TRUE
        LEFT JOIN users moderator ON moderator.id = last_action.admin_id
        ${whereClause}
        ORDER BY
            CASE o.offer_status
                WHEN 'active' THEN 0
                WHEN 'paused' THEN 1
                ELSE 2
            END,
            o.updated_at DESC NULLS LAST,
            o.id DESC
        LIMIT $${listValues.length - 1}
        OFFSET $${listValues.length}
        `,
        listValues
    );

    return {
        offers: result.rows,
        total,
        page: currentPage,
        pageCount,
        pageSize: PAGE_SIZE,
    };
}

async function moderateMarketplaceOffer(offerId, adminId, action, reason) {
    if (!["pause", "reactivate"].includes(action)) {
        throw new Error("Action de modération d’offre invalide.");
    }

    return withTransaction(pool, async (client) => {
        const offerResult = await client.query(
            `
            SELECT o.id, o.offer_status, u.is_suspended AS supplier_suspended
            FROM supplier_offers o
            JOIN suppliers s ON s.id = o.supplier_id
            JOIN users u ON u.id = s.user_id
            WHERE o.id = $1
            FOR UPDATE OF o
            `,
            [offerId]
        );
        const offer = offerResult.rows[0];

        if (!offer) {
            return { status: "not_found" };
        }

        if (offer.offer_status === "expired") {
            return { status: "expired" };
        }

        const expectedStatus = action === "pause" ? "active" : "paused";
        const nextStatus = action === "pause" ? "paused" : "active";

        if (offer.offer_status !== expectedStatus) {
            return { status: "unchanged" };
        }

        if (action === "reactivate" && offer.supplier_suspended) {
            return { status: "supplier_suspended" };
        }

        await client.query(
            "UPDATE supplier_offers SET offer_status = $1, updated_at = NOW() WHERE id = $2",
            [nextStatus, offerId]
        );
        await client.query(
            `
            INSERT INTO admin_marketplace_moderation_log
                (offer_id, admin_id, action, reason)
            VALUES ($1, $2, $3, $4)
            `,
            [offerId, adminId, action, reason]
        );

        return { status: "updated" };
    });
}

module.exports = {
    getAdminMarketplaceOffers,
    moderateMarketplaceOffer,
};
