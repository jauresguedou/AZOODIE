# AZOODIE

AZOODIE connects people with trusted building and construction professionals.

## Mobile release preparation

The iOS project uses Capacitor and loads the deployed web application. Keep the
production site available over HTTPS and test its authentication, uploads, and
navigation inside the platform web view before submitting a store build.

The `/privacy` and `/support` pages are prepublication drafts. Set `SUPPORT_EMAIL`
to the official support address in the deployment environment. Before store
submission, complete and review the privacy disclosures, retention periods, and
account-deletion process. Users can submit a deletion request at
`/profile/account-deletion`; administrators review requests at
`/admin/account-deletion-requests`. This workflow does not delete accounts or
associated data automatically.

iOS builds require macOS, Xcode, and Apple signing credentials.
