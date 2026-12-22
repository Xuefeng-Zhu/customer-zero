# Customer Zero privacy policy

Effective December 22, 2026

Contact the developer, [Xuefeng Zhu](https://www.linkedin.com/in/xuefeng-zhu-a2120a58/)

Customer Zero is a Forge app for Jira Cloud. It helps software teams check whether a code change reproduces a previously resolved problem. Use only synthetic or carefully redacted examples. Keep names, contact information, account IDs, credentials, production logs and other sensitive content out of cases and reports. The app checks for some common patterns but cannot identify all personal information.

## Information and purpose

- The built-in sample uses synthetic cases. Sample edits stay in the page unless you export them.
- When you load a live suite or use an app tool, Forge provides user and installation context. Customer Zero queries Jira with the invoking user's permissions. It reads issue keys, project, status, labels and descriptions of matching resolved issues to identify the reviewed cases and extract the title, rule, input and expected output.
- When you submit a report, Customer Zero compares the suite version, revision and observed values against the current Jira cases. It stores the suite and report in Atlassian Forge storage. A key derived from the account identifier, project and suite contents separates users and versions. The stored key is pseudonymous. The app does not place the raw account identifier in the report or storage key.
- The app uses this information to return a user’s own matching report and recalculate its verdict. It does not edit Jira issues, sell information or use it for advertising.

## Retention and control

Saved reports and cases may remain in Forge for longer than 24 hours. A new submission replaces the latest report for that user and identical suite. Older suites can remain stored when issues change or become inaccessible. The app does not automatically expire those versions. Losing permission to view an issue can prevent a matching report from being displayed without deleting the stored data. Atlassian controls its platform logs, backups and storage lifecycle, including retention following uninstallation.

Your organization controls the original Jira issues and access permissions. Contact your site administrator about corrections to Jira records. For requests regarding access, correction or deletion of Customer Zero data, contact the developer above with the site and project details needed to identify the request. Do not send secrets or raw customer records. Identity or site authorization may need verification.

## Local files and external clients

Exports and downloaded runner files are under your control. The sample runner works locally. Review any adapter you choose to run, since it executes with your local permissions. Delete local copies when you no longer need them.

The Forge app does not configure a separate developer-hosted backend. If an administrator enables external MCP tools and a user authorizes a client, that client can receive case data and results, and can submit reports on the user's behalf. The client may store inputs and outputs under its own policies. Only authorize clients approved for your data. You can remove a grant in [Atlassian connected apps](https://id.atlassian.com/manage-profile/apps). Site administrators can disable external tool access. Revocation does not erase copies already exported or sent to a client.

Atlassian processes platform data under its applicable terms and [privacy policy](https://www.atlassian.com/legal/privacy-policy). This policy may be updated here as the app changes.
