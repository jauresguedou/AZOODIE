
const { getCoverageSummary, getAdminDashboardSummary } = require("../models/admin-model");
const {
    getAdminAccounts,
    moderateAccount,
} = require("../models/admin-account-model");
const {
    getAdminMarketplaceOffers,
    moderateMarketplaceOffer,
} = require("../models/admin-marketplace-model");

const {
    getVerificationRequestsForAdmin,
    getVerificationDocumentsForAdmin,
    reviewVerificationRequest,
} = require("../models/supplier-verification-model");

const { createSupplierVerificationDocumentUrl } = require("../utils/supplierVerificationDocumentUrl");

async function showAdminDashboard(req, res) {
    const summary = await getAdminDashboardSummary();

    res.render("admin/dashboard", {
        title: "Administration - AZÔÔDIÉ",
        summary,
    })
}

async function showCoverageDashboard(req, res) {
    const zones = await getCoverageSummary();

    res.render("admin/coverage", {
        title: "Couverture géographique — AZÔÔDIÉ",
        zones,
    });
}

async function showAdminAccounts(req, res) {
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const role = typeof req.query.role === "string" ? req.query.role : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const requestedPage = Number.parseInt(req.query.page, 10);
    const result = await getAdminAccounts({
        search,
        role,
        status,
        page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    });

    const notices = {
        suspended: "Le compte a été suspendu. Ses sessions actives seront bloquées dès leur prochaine requête.",
        reactivated: "Le compte a été réactivé.",
        unchanged: "Aucune modification effectuée : le compte est déjà dans cet état.",
        protected: "Les comptes administrateurs ne peuvent pas être modérés ici.",
        missing: "Compte introuvable.",
    };
    const resultCode = typeof req.query.result === "string" &&
        Object.prototype.hasOwnProperty.call(notices, req.query.result)
        ? req.query.result
        : "";

    res.render("admin/accounts", {
        title: "Modération des comptes — AZÔÔDIÉ",
        ...result,
        filters: { search, role, status },
        notice: notices[resultCode] || null,
        noticeType: resultCode === "suspended" ? "warning" : "success",
    });
}

async function moderateAdminAccount(req, res) {
    const accountId = Number(req.params.id);
    const action = req.body.action;
    const reason = typeof req.body.reason === "string"
        ? req.body.reason.trim()
        : "";

    if (!Number.isSafeInteger(accountId) || accountId < 1) {
        return res.status(400).send("Identifiant de compte invalide.");
    }

    if (!["suspend", "reactivate"].includes(action)) {
        return res.status(400).send("Action de modération invalide.");
    }

    if (action === "suspend" && (!reason || reason.length > 1000)) {
        return res.status(400).send("Un motif de suspension (1 à 1 000 caractères) est obligatoire.");
    }

    const result = await moderateAccount(
        accountId,
        req.session.userId,
        action,
        action === "suspend" ? reason : null
    );

    const statusByResult = {
        updated: action === "suspend" ? "suspended" : "reactivated",
        unchanged: "unchanged",
        protected_account: "protected",
        not_found: "missing",
    };
    const notice = statusByResult[result.status];

    if (!notice) {
        throw new Error("Résultat de modération de compte inattendu.");
    }

    return res.redirect(`/admin/accounts?result=${notice}`);
}

async function showAdminMarketplace(req, res) {
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const status = typeof req.query.status === "string" ? req.query.status : "";
    const stockStatus = typeof req.query.stockStatus === "string" ? req.query.stockStatus : "";
    const requestedPage = Number.parseInt(req.query.page, 10);
    const result = await getAdminMarketplaceOffers({
        search,
        status,
        stockStatus,
        page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
    });

    const notices = {
        paused: "L’offre a été mise en pause et n’est plus visible sur le Marché.",
        reactivated: "L’offre a été réactivée.",
        unchanged: "Aucune modification effectuée : l’offre est déjà dans cet état.",
        missing: "Offre introuvable.",
        expired: "Une offre expirée ne peut pas être réactivée.",
        supplier_suspended: "Le compte fournisseur est suspendu. Réactivez d’abord le compte.",
    };
    const resultCode = typeof req.query.result === "string" &&
        Object.prototype.hasOwnProperty.call(notices, req.query.result)
        ? req.query.result
        : "";

    res.render("admin/marketplace", {
        title: "Gestion du Marché — AZÔÔDIÉ",
        ...result,
        filters: { search, status, stockStatus },
        notice: notices[resultCode] || null,
        noticeType: ["paused", "expired", "supplier_suspended"].includes(resultCode)
            ? "warning"
            : "success",
    });
}

async function moderateAdminMarketplaceOffer(req, res) {
    const offerId = Number(req.params.id);
    const action = req.body.action;
    const reason = typeof req.body.reason === "string"
        ? req.body.reason.trim()
        : "";

    if (!Number.isSafeInteger(offerId) || offerId < 1) {
        return res.status(400).send("Identifiant d’offre invalide.");
    }

    if (!["pause", "reactivate"].includes(action)) {
        return res.status(400).send("Action de modération d’offre invalide.");
    }

    if (reason.length > 1000 || (action === "pause" && !reason)) {
        return res.status(400).send("Un motif de mise en pause (1 à 1 000 caractères) est obligatoire.");
    }

    const result = await moderateMarketplaceOffer(
        offerId,
        req.session.userId,
        action,
        reason || null
    );
    const resultCode = {
        updated: action === "pause" ? "paused" : "reactivated",
        unchanged: "unchanged",
        not_found: "missing",
        expired: "expired",
        supplier_suspended: "supplier_suspended",
    }[result.status];

    if (!resultCode) {
        throw new Error("Résultat de modération de l’offre inattendu.");
    }

    return res.redirect(`/admin/marketplace?result=${resultCode}`);
}

async function showSupplierVerifications(req, res) {
    const requests = await getVerificationRequestsForAdmin();

    const requestsWithDocuments = await Promise.all(
        requests.map(async (request) => {
            const documents = await getVerificationDocumentsForAdmin(
                request.id
            );

            return {
                ...request,
                documents: documents.map((document) => ({
                    id: document.id,
                    format: document.format,
                })),
            };
        })
    );

    res.render("admin/supplier-verifications", {
        title: "Vérification des fournisseurs — AZÔÔDIÉ",
        requests: requestsWithDocuments,
    });
}

async function reviewSupplierVerification(req, res) {
    const requestId = Number(req.params.id);
    const adminId = req.session.userId;
    const { status, notes } = req.body;

    if (!Number.isSafeInteger(requestId) || requestId < 1) {
        return res.status(400).send("Identifiant de demande invalide.");
    }

    if (!["approved", "rejected"].includes(status)) {
        return res.status(400).send("Décision de vérification invalide.");
    }

    const result = await reviewVerificationRequest(
        requestId,
        adminId,
        status,
        typeof notes === "string" ? notes.trim().slice(0, 2000) || null : null
    );

    if (result.status === "not_found") {
        return res.status(404).send("Demande introuvable.");
    }

    if (result.status === "already_reviewed") {
        return res.status(409).send("Cette demande a déjà été traitée.");
    }

    return res.redirect("/admin/supplier-verifications");
}

async function showSupplierVerificationDocument(req, res) {
    const requestId = Number(req.params.id);
    const documentId = Number(req.params.documentId);

    if (
        !Number.isSafeInteger(requestId) || requestId < 1 ||
        !Number.isSafeInteger(documentId) || documentId < 1
    ) {
        return res.status(400).send("Identifiant de document invalide.");
    }

    const documents = await getVerificationDocumentsForAdmin(requestId);
    const document = documents.find((item) => Number(item.id) === documentId);

    if (!document) {
        return res.status(404).send("Document introuvable.");
    }

    const url = createSupplierVerificationDocumentUrl({
        publicId: document.public_id,
        format: document.format,
    });

    return res.redirect(url);
}

module.exports = {
    showAdminDashboard,
    showCoverageDashboard,
    showAdminAccounts,
    moderateAdminAccount,
    showAdminMarketplace,
    moderateAdminMarketplaceOffer,
    showSupplierVerifications,
    reviewSupplierVerification,
    showSupplierVerificationDocument,
};
