# AZOODIE

AZOODIE connects people with trusted building and construction professionals.

## Mobile release preparation

The Android and iOS projects use Capacitor and load the deployed web application.
Keep the production site available over HTTPS and test its authentication, uploads,
and navigation inside both platform web views before submitting a store build.

The `/privacy` and `/support` pages are prepublication drafts. Set `SUPPORT_EMAIL`
to the official support address in the deployment environment. Before store
submission, complete and review the privacy disclosures, retention periods, and
account-deletion process. Users can submit a deletion request at
`/profile/account-deletion`; administrators review requests at
`/admin/account-deletion-requests`. This workflow does not delete accounts or
associated data automatically.

Android builds require the Android SDK and a securely managed release keystore.
iOS builds require macOS, Xcode, and Apple signing credentials.

The GitHub Actions Android artifact downloads as a ZIP archive. Extract it and
install the `app-release.apk` inside; do not try to install the ZIP itself.
The current Android app requires Android 7.0 (API 24) or newer. The cloud build
syncs Capacitor assets before compiling and verifies the APK signature and
required app assets before uploading the artifact.
