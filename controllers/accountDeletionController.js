const bcrypt = require("bcrypt");
const {
    getUserPasswordHash,
} = require("../models/user-model");
const {
    getLatestAccountDeletionRequest,
    createAccountDeletionRequest,
    cancelAccountDeletionRequest,
} = require("../models/account-deletion-model");

const notices = {
    submitted: {
        type: "success",
        message: "Votre demande a été enregistrée. Elle ne supprime pas automatiquement votre compte.",
    },
    already_active: {
        type: "warning",
        message: "Une demande est déjà en attente ou en cours d’examen.",
    },
    cancelled: {
        type: "success",
        message: "Votre demande a été retirée.",
    },
};

async function renderAccountDeletionPage(req, res, options = {}) {
    const deletionRequest = await getLatestAccountDeletionRequest(req.session.userId);
    const result = typeof req.query.result === "string"
        ? notices[req.query.result]
        : null;

    return res.status(options.statusCode || 200).render("account/deletion", {
        title: "Demande de suppression du compte — AZÔÔDIÉ",
        deletionRequest,
        notice: options.error || result?.message || null,
        noticeType: options.error ? "error" : result?.type || "success",
        accountDeletionCsrfToken: req.session.accountDeletionCsrfToken,
        supportEmail: process.env.SUPPORT_EMAIL || "",
    });
}

async function showAccountDeletionPage(req, res) {
    return renderAccountDeletionPage(req, res);
}

async function submitAccountDeletionRequest(req, res) {
    const currentPassword = typeof req.body.currentPassword === "string"
        ? req.body.currentPassword
        : "";

    if (req.body.confirmation !== "yes" || !currentPassword) {
        return renderAccountDeletionPage(req, res, {
            statusCode: 400,
            error: "Confirmez votre demande et saisissez votre mot de passe actuel.",
        });
    }

    const passwordHash = await getUserPasswordHash(req.session.userId);
    if (!passwordHash || !(await bcrypt.compare(currentPassword, passwordHash))) {
        return renderAccountDeletionPage(req, res, {
            statusCode: 403,
            error: "Le mot de passe actuel est incorrect.",
        });
    }

    const result = await createAccountDeletionRequest(req.session.userId);
    if (result.status === "account_not_found") {
        return res.status(404).send("Compte introuvable.");
    }

    const resultCode = result.status === "created" ? "submitted" : "already_active";
    return res.redirect(`/profile/account-deletion?result=${resultCode}`);
}

async function cancelAccountDeletion(req, res) {
    const requestId = Number(req.params.id);
    if (!Number.isSafeInteger(requestId) || requestId < 1) {
        return res.status(400).send("Identifiant de demande invalide.");
    }

    const result = await cancelAccountDeletionRequest(
        req.session.userId,
        requestId
    );
    if (result.status === "not_found") {
        return res.status(404).send("Demande introuvable.");
    }
    if (result.status === "not_active") {
        return res.status(409).send("Cette demande ne peut plus être retirée.");
    }

    return res.redirect("/profile/account-deletion?result=cancelled");
}

module.exports = {
    showAccountDeletionPage,
    submitAccountDeletionRequest,
    cancelAccountDeletion,
};
