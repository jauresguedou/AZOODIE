const pool = require("../config/database");
const withTransaction = require("../utils/withTransaction");

const PAGE_SIZE = 25;

async function getAdminAccounts({ search = "", role = "", status = "", page = 1 } = {}) {
    const normalizedSearch = typeof search === "string"
        ? search.trim().slice(0, 100)
        : "";
    const normalizedRole = ["client", "professional", "supplier", "admin"].includes(role)
        ? role
        : "";
    const normalizedStatus = ["active", "suspended"].includes(status)
        ? status
        : "";
    const normalizedPage = Number.isSafeInteger(page) && page > 0 ? page : 1;
    const filters = [];
    const values = [];

    if (normalizedSearch) {
        values.push(`%${normalizedSearch}%`);
        filters.push(`(u.name ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
    }

    if (normalizedRole) {
        values.push(normalizedRole);
        filters.push(`u.role = $${values.length}`);
    }

    if (normalizedStatus === "active") {
        filters.push("u.is_suspended IS NOT TRUE");
    } else if (normalizedStatus === "suspended") {
        filters.push("u.is_suspended IS TRUE");
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
    const countResult = await pool.query(
        `SELECT COUNT(*)::int AS total FROM users u ${whereClause}`,
        values
    );
    const total = countResult.rows[0].total;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const currentPage = Math.min(normalizedPage, pageCount);
    const offset = (currentPage - 1) * PAGE_SIZE;
    const listValues = [...values, PAGE_SIZE, offset];

    const result = await pool.query(
        `
        SELECT
            u.id,
            u.name,
            u.email,
            u.role,
            u.email_verified,
            u.is_suspended,
            u.suspended_at,
            u.suspension_reason,
            u.created_at,
            last_action.action AS last_moderation_action,
            last_action.created_at AS last_moderation_at,
            moderator.name AS moderator_name
        FROM users u
        LEFT JOIN LATERAL (
            SELECT action, admin_id, created_at
            FROM admin_account_moderation_log
            WHERE user_id = u.id
            ORDER BY created_at DESC, id DESC
            LIMIT 1
        ) last_action ON TRUE
        LEFT JOIN users moderator ON moderator.id = last_action.admin_id
        ${whereClause}
        ORDER BY u.created_at DESC NULLS LAST, u.id DESC
        LIMIT $${listValues.length - 1}
        OFFSET $${listValues.length}
        `,
        listValues
    );

    return {
        accounts: result.rows,
        total,
        page: currentPage,
        pageCount,
        pageSize: PAGE_SIZE,
    };
}

async function moderateAccount(userId, adminId, action, reason) {
    if (!["suspend", "reactivate"].includes(action)) {
        throw new Error("Action de modération invalide.");
    }

    return withTransaction(pool, async (client) => {
        const accountResult = await client.query(
            "SELECT id, role, is_suspended FROM users WHERE id = $1 FOR UPDATE",
            [userId]
        );
        const account = accountResult.rows[0];

        if (!account) {
            return { status: "not_found" };
        }

        if (account.role === "admin") {
            return { status: "protected_account" };
        }

        if (Boolean(account.is_suspended) === (action === "suspend")) {
            return { status: "unchanged" };
        }

        await client.query(
            `
            UPDATE users
            SET is_suspended = $1,
                suspended_at = CASE WHEN $1 THEN NOW() ELSE NULL END,
                suspended_by = CASE WHEN $1 THEN $2 ELSE NULL END,
                suspension_reason = CASE WHEN $1 THEN $3 ELSE NULL END
            WHERE id = $4
            `,
            [action === "suspend", adminId, reason, userId]
        );

        await client.query(
            `
            INSERT INTO admin_account_moderation_log (user_id, admin_id, action, reason)
            VALUES ($1, $2, $3, $4)
            `,
            [userId, adminId, action, reason]
        );

        return { status: "updated" };
    });
}

module.exports = {
    getAdminAccounts,
    moderateAccount,
};
