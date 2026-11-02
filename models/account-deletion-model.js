const pool = require("../config/database");
const withTransaction = require("../utils/withTransaction");

const ACTIVE_STATUSES = ["pending", "in_review"];
const REVIEW_STATUSES = ["in_review", "completed", "declined"];
const ALL_STATUSES = [...REVIEW_STATUSES, "pending", "cancelled"];

async function getLatestAccountDeletionRequest(userId) {
    const result = await pool.query(
        `
        SELECT id, status, requested_at, reviewed_at
        FROM account_deletion_requests
        WHERE user_id = $1
        ORDER BY requested_at DESC, id DESC
        LIMIT 1
        `,
        [userId]
    );

    return result.rows[0] || null;
}

async function createAccountDeletionRequest(userId) {
    return withTransaction(pool, async (client) => {
        const accountResult = await client.query(
            "SELECT id FROM users WHERE id = $1 FOR UPDATE",
            [userId]
        );

        if (!accountResult.rows[0]) {
            return { status: "account_not_found" };
        }

        const activeResult = await client.query(
            `
            SELECT id, status, requested_at, reviewed_at
            FROM account_deletion_requests
            WHERE user_id = $1 AND status = ANY($2::varchar[])
            ORDER BY requested_at DESC, id DESC
            LIMIT 1
            `,
            [userId, ACTIVE_STATUSES]
        );

        if (activeResult.rows[0]) {
            return { status: "already_active", request: activeResult.rows[0] };
        }

        const result = await client.query(
            `
            INSERT INTO account_deletion_requests (user_id)
            VALUES ($1)
            RETURNING id, status, requested_at, reviewed_at
            `,
            [userId]
        );

        return { status: "created", request: result.rows[0] };
    });
}

async function cancelAccountDeletionRequest(userId, requestId) {
    return withTransaction(pool, async (client) => {
        const requestResult = await client.query(
            `
            SELECT id, user_id, status
            FROM account_deletion_requests
            WHERE id = $1
            FOR UPDATE
            `,
            [requestId]
        );
        const request = requestResult.rows[0];

        if (!request || Number(request.user_id) !== Number(userId)) {
            return { status: "not_found" };
        }

        if (!ACTIVE_STATUSES.includes(request.status)) {
            return { status: "not_active" };
        }

        await client.query(
            `
            UPDATE account_deletion_requests
            SET status = 'cancelled', updated_at = NOW()
            WHERE id = $1
            `,
            [requestId]
        );

        return { status: "cancelled" };
    });
}

async function getAccountDeletionRequestsForAdmin(status = "") {
    const normalizedStatus = ALL_STATUSES.includes(status) ? status : "";
    const values = normalizedStatus ? [normalizedStatus] : [];
    const statusFilter = normalizedStatus ? "WHERE r.status = $1" : "";
    const result = await pool.query(
        `
        SELECT
            r.id,
            r.user_id,
            r.status,
            r.requested_at,
            r.reviewed_at,
            r.admin_notes,
            u.name AS requester_name,
            u.email AS requester_email,
            u.role AS requester_role,
            reviewer.name AS reviewer_name
        FROM account_deletion_requests r
        LEFT JOIN users u ON u.id = r.user_id
        LEFT JOIN users reviewer ON reviewer.id = r.reviewed_by
        ${statusFilter}
        ORDER BY
            CASE WHEN r.status = 'pending' THEN 0
                 WHEN r.status = 'in_review' THEN 1
                 ELSE 2 END,
            r.requested_at DESC,
            r.id DESC
        `,
        values
    );

    return result.rows;
}

async function reviewAccountDeletionRequest(requestId, adminId, status, notes) {
    if (!REVIEW_STATUSES.includes(status)) {
        throw new Error("Statut de demande de suppression invalide.");
    }

    return withTransaction(pool, async (client) => {
        const requestResult = await client.query(
            `
            SELECT id, user_id, status
            FROM account_deletion_requests
            WHERE id = $1
            FOR UPDATE
            `,
            [requestId]
        );
        const request = requestResult.rows[0];

        if (!request) {
            return { status: "not_found" };
        }

        if (Number(request.user_id) === Number(adminId)) {
            return { status: "self_review" };
        }

        if (!ACTIVE_STATUSES.includes(request.status)) {
            return { status: "already_reviewed" };
        }

        if (
            status === "in_review" &&
            request.status !== "pending"
        ) {
            return { status: "already_in_review" };
        }

        await client.query(
            `
            UPDATE account_deletion_requests
            SET status = $1,
                reviewed_at = NOW(),
                reviewed_by = $2,
                admin_notes = $3,
                updated_at = NOW()
            WHERE id = $4
            `,
            [status, adminId, notes, requestId]
        );

        return { status: "updated" };
    });
}

module.exports = {
    getLatestAccountDeletionRequest,
    createAccountDeletionRequest,
    cancelAccountDeletionRequest,
    getAccountDeletionRequestsForAdmin,
    reviewAccountDeletionRequest,
};
