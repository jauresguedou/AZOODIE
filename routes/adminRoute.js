const express = require("express");
const router = express.Router();

const {
    showAdminDashboard,
    showCoverageDashboard,
    showAdminAccounts,
    moderateAdminAccount,
    showAdminMarketplace,
    moderateAdminMarketplaceOffer,
    showSupplierVerifications,
    reviewSupplierVerification,
    showSupplierVerificationDocument,
} = require("../controllers/adminController");

const { requireAdmin } = require("../middleware/auth");
const {
    showAdminAccountDeletionRequests,
    reviewAdminAccountDeletionRequest,
} = require("../controllers/adminAccountDeletionController");

const {
    ensureAdminSupplierVerificationCsrfToken,
    verifyAdminSupplierVerificationCsrf,
} = require("../middleware/adminSupplierVerificationCsrf");
const {
    ensureAdminAccountModerationCsrfToken,
    verifyAdminAccountModerationCsrf,
} = require("../middleware/adminAccountModerationCsrf");
router.get("/", requireAdmin, showAdminDashboard);
router.get("/coverage", requireAdmin, showCoverageDashboard);
router.get(
    "/account-deletion-requests",
    requireAdmin,
    ensureAdminAccountModerationCsrfToken,
    showAdminAccountDeletionRequests
);
router.post(
    "/account-deletion-requests/:id/review",
    requireAdmin,
    verifyAdminAccountModerationCsrf,
    reviewAdminAccountDeletionRequest
);
router.get(
    "/accounts",
    requireAdmin,
    ensureAdminAccountModerationCsrfToken,
    showAdminAccounts
);
router.post(
    "/accounts/:id/moderate",
    requireAdmin,
    verifyAdminAccountModerationCsrf,
    moderateAdminAccount
);
router.get(
    "/marketplace",
    requireAdmin,
    ensureAdminAccountModerationCsrfToken,
    showAdminMarketplace
);
router.post(
    "/marketplace/offers/:id/moderate",
    requireAdmin,
    verifyAdminAccountModerationCsrf,
    moderateAdminMarketplaceOffer
);

router.get(
    "/supplier-verifications",
    requireAdmin,
    ensureAdminSupplierVerificationCsrfToken,
    showSupplierVerifications
);

router.post(
    "/supplier-verifications/:id/review",
    requireAdmin,
    verifyAdminSupplierVerificationCsrf,
    reviewSupplierVerification
);

router.get(
    "/supplier-verifications/:id/documents/:documentId",
    requireAdmin,
    showSupplierVerificationDocument
);

module.exports = router;
