const {
    getAccountDeletionRequestsForAdmin,
    reviewAccountDeletionRequest,
} = require("../models/account-deletion-model");

const VALID_STATUSES = new Set([
    "pending",
    "in_review",
    "completed",
    "declined",
    "cancelled",
]);

async function showAdminAccountDeletionRequests(req, res) {
    const status = typeof req.query.status === "string" &&
        VALID_STATUSES.has(req.query.status)
        ? req.query.status
        : "";
    const requests = await getAccountDeletionRequestsForAdmin(status);
    const notices = {
        in_review: "La demande est maintenant en cours d’examen.",
        completed: "La demande a été marquée comme traitée. Le compte n’a pas été supprimé automatiquement.",
        declined: "La demande a été refusée.",
        missing: "Demande introuvable.",
        already_reviewed: "Cette demande n’est plus active.",
        already_in_review: "Cette demande est déjà en cours d’examen.",
        self_review: "Un administrateur ne peut pas traiter sa propre demande.",
    };
    const resultCode = typeof req.query.result === "string" &&
        Object.prototype.hasOwnProperty.call(notices, req.query.result)
        ? req.query.result
        : "";

    return res.render("admin/account-deletion-requests", {
        title: "Demandes de suppression — AZÔÔDIÉ",
        requests,
        selectedStatus: status,
        notice: notices[resultCode] || null,
        noticeType: resultCode === "declined" ? "warning" : "success",
    });
}

async function reviewAdminAccountDeletionRequest(req, res) {
    const requestId = Number(req.params.id);
    const status = req.body.status;
    const notes = typeof req.body.notes === "string"
        ? req.body.notes.trim()
        : "";

    if (!Number.isSafeInteger(requestId) || requestId < 1) {
        return res.status(400).send("Identifiant de demande invalide.");
    }

    if (!["in_review", "completed", "declined"].includes(status)) {
        return res.status(400).send("Décision de demande invalide.");
    }

    if (notes.length > 2000 || (status !== "in_review" && !notes)) {
        return res.status(400).send(
            "Une note de traitement (1 à 2 000 caractères) est obligatoire pour cette décision."
        );
    }

    const result = await reviewAccountDeletionRequest(
        requestId,
        req.session.userId,
        status,
        notes || null
    );

    const resultCode = {
        updated: status,
        not_found: "missing",
        already_reviewed: "already_reviewed",
        already_in_review: "already_in_review",
        self_review: "self_review",
    }[result.status];

    if (!resultCode) {
        throw new Error("Résultat de traitement de demande inattendu.");
    }

    return res.redirect(`/admin/account-deletion-requests?result=${resultCode}`);
}

module.exports = {
    showAdminAccountDeletionRequests,
    reviewAdminAccountDeletionRequest,
};
