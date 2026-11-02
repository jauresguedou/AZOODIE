
const express = require("express");
const router = express.Router();

const {
    showMyProfile,
    uploadMyPhoto,
    uploadSupplierLogo
} = require("../controllers/clientController");

const {
    requireLogin,
    requireSupplierRole
} = require("../middleware/auth");

const { upload } = require("../config/cloudinary");
const {
    showAccountDeletionPage,
    submitAccountDeletionRequest,
    cancelAccountDeletion,
} = require("../controllers/accountDeletionController");
const {
    ensureAccountDeletionCsrfToken,
    verifyAccountDeletionCsrf,
} = require("../middleware/accountDeletionCsrf");

const {
    uploadSupplierProfilePhoto,
    uploadSupplierLogo: uploadSupplierLogoFile
} = require("../config/supplierProfileUploads");

router.get("/", requireLogin, showMyProfile);
router.get(
    "/account-deletion",
    requireLogin,
    ensureAccountDeletionCsrfToken,
    showAccountDeletionPage
);
router.post(
    "/account-deletion",
    requireLogin,
    verifyAccountDeletionCsrf,
    submitAccountDeletionRequest
);
router.post(
    "/account-deletion/:id/cancel",
    requireLogin,
    verifyAccountDeletionCsrf,
    cancelAccountDeletion
);

// Route existante : conservée pour les autres profils.
router.post("/photo", requireLogin, upload.single("photo"), uploadMyPhoto);

// Nouvelles routes réservées aux fournisseurs.
router.post(
    "/supplier-photo",
    requireLogin,
    requireSupplierRole,
    uploadSupplierProfilePhoto.single("photo"),
    uploadMyPhoto
);

router.post(
    "/supplier-logo",
    requireLogin,
    requireSupplierRole,
    uploadSupplierLogoFile.single("logo"),
    uploadSupplierLogo
);

module.exports = router;
