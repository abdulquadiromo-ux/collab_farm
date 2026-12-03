# CollabFarm Finance
## As-built product requirements document

**Document status:** Product and capability inventory based on the current frontend source  
**Review date:** 3 December 2026  
**Audience:** Product, design, engineering, operations, implementation partners

## 1. Product summary

CollabFarm Finance is a cooperative-led agricultural funding platform. It connects farmers, cooperatives, investors, administrators and a regulated financial partner through verifiable onboarding, funding requests, staged disbursements, farm activity reporting, harvest and sales records, repayments or distributions, and reviewable audit history.

The product is designed to make the movement and use of funds traceable. Investor interest, formal commitments, confirmed funds, available funds, disbursements and repayments or distributions are distinct states. A commitment is not proof that money has arrived, and a project approval is not a promise of project success or investment return.

This document describes capabilities visible in the current application routes and components. It is an as-built inventory, not a statement that every workflow is production-ready. The frontend combines API-backed flows with local application state and simulated/demo behavior. Where a capability depends on a live service, the document says so rather than assuming a successful backend operation.

## 2. Product goals

1. Let cooperatives present farming projects and request funding with a clear budget, farmer allocations and staged plan.
2. Give investors a way to review eligible projects, risk information, commitments, progress, transactions and distributions.
3. Give farmers a private view of their participation, activities, support and obligations.
4. Give administrators tools to verify users and organisations, review projects and evidence, manage financial controls, investigate issues and report on platform activity.
5. Keep material decisions and financial actions attributable, reviewable and communicated to the affected people.

## 3. Users and permissions

| User | Main needs | Main restrictions |
|---|---|---|
| Farmer | See their profile, cooperative relationship, allocation, activities, payments or inputs, harvest and repayment obligations; submit progress and report issues. | Cannot approve funding, change an approved budget, authorise payments or see another farmer's private details. |
| Cooperative | Complete organisation verification, manage farmers and farms, prepare funding requests, propose allocations, track funding, report activities and harvests, and communicate with investors. | Cannot approve its own funding, change approved terms without review, or treat unconfirmed payments as received. |
| Investor | Review cooperatives and packages, risk and agreements, commit funds through the approved flow, and track project and financial outcomes. | Cannot edit cooperative projects, bypass approval gates or withdraw commitments outside agreed terms. |
| Administrator | Verify users and cooperatives; review applications, documents, milestones and payments; monitor risks; manage complaints, reporting, users and settings. | Cannot silently alter or erase financial history or mark payments received without confirmation. High-risk actions use role separation and additional approval rules where configured. |
| Regulated financial partner | Confirm money received and execute payments through its financial services. | Is an external actor, not a CollabFarm user role. CollabFarm does not represent itself as holding or pooling investor funds. |

## 4. Product scope and primary journeys

### 4.1 Public information and account access

The public site provides a home page, About, How it works, cooperative funding information, investor information and risk disclosures, FAQ, Contact, Terms, Privacy, and complaints information. Visitors can proceed to registration or login.

Authentication and account recovery include role-based registration, login, OTP verification, forgot-password and reset-password flows, and farmer account activation. Cooperative and investor onboarding use multi-step profile wizards with validation, saved step progress, document collection, review and submission. Cooperative onboarding includes organisation details, registration/address evidence and payout details. Investor onboarding supports individual and group profiles with identity or company information and evidence.

### 4.2 Cooperative journey

1. Review dashboard indicators for farmers, funding, progress and alerts.
2. Maintain the cooperative profile and verification information.
3. Add, edit, view or remove farmers; manage farmer identity and consent information; review farms and farm documents. Bulk farmer import is present with verification-dependent gating.
4. Create a funding request/package, enter project information, budget items, funding plan, duration, expected return and cooperative share, and propose farmer allocations.
5. Submit requests for administration review and follow approval or change-request status.
6. View commitments, disbursements and remaining funding. Submit disbursement requests when required conditions allow.
7. Set and report on milestones, submit evidence, view reviewer feedback and resubmit when appropriate.
8. Record inputs and expenses, harvests and sales; follow settlement, repayment or distribution information.
9. Sign or review agreements, read notifications and reports, and use support or complaint flows.

Cooperative screens include Dashboard, Profile, Farmer Directory and Farmer Profile/Form, Farms and Farm Detail, Funding and Create Funding, Funding Detail, Investments, Disbursements, Farming Progress, Milestone Detail, Allocation, Settlements, Record Harvest and Distribution Detail, Contracts, Reports, Notifications, Complaints, Settings, Help and Audit Log.

### 4.3 Investor journey

1. Review portfolio and wallet summaries on the dashboard.
2. Browse cooperatives, farmers at the permitted privacy-preserving level, and funding packages by category and status.
3. Review a package's funding target, farming details, budget/inclusions, participating farmers, location, milestones and risks.
4. Complete the investment flow with eligibility, risk acknowledgement and applicable agreement/signature steps.
5. Track intended, committed, confirmed, available, disbursed and returned/distributed amounts as separate financial measures.
6. Review investments and their detail, wallet activity, transactions, harvest/progress information, distributions and contractual documents.

Investor screens include Dashboard, Cooperatives, Farmer Directory and Farmer View, Wallet, Packages and Package Detail, Invest, Investments and Investment Detail, Distributions, Transactions, Risk Disclosures, Profile, Contracts, Reports, Notifications, Complaints, Settings and Help.

The wallet is a status and accounting view. Funds are held by a regulated financial partner. An initiation or transfer instruction is not proof of receipt.

### 4.4 Farmer journey

Farmers can view their dashboard and profile, allocation and expected support, assigned activities and milestones, input/payment records, harvest and repayment or produce-delivery obligations, and their participation agreement. They can submit activity/progress evidence and report an issue such as delayed support, crop failure or a dispute. Farmer screens include Dashboard, Profile, Allocation, Activities, Inputs and Payments, Harvest and Repayment, Agreement, Report Issue, Complaints, Notifications, Settings and Help.

Farmer records are private. Investors receive only the designated privacy-preserving farmer view, without sensitive identifiers, direct contact details or exact addresses.

### 4.5 Administrator journey

Administrators can review platform metrics and work queues, inspect user and cooperative submissions, preview supported submitted documents, approve/reject/request information where provided, review funding applications and package budgets, inspect farmer and farm records, check agreement status, reconcile receipts, review milestone evidence, approve or reject disbursements, monitor projects, manage risk cases, oversee distributions, review complaints, inspect audit history, manage users and configure system settings.

Administrator screens include Overview, User Verification and User Verification Detail, Cooperative Verification and Detail, Applications and Application Review, Farmers and Farms, Contract Status, Reconciliation, Milestone Queue and Review, Disbursements and Disbursement Review, Monitoring and Project Monitor, Risk Alerts and Risk Case, Distributions/Settlement Management, Audit Logs, Users, System Settings, Account Profile, Reports, Notifications, Complaints and Help.

Document presentation in review screens uses an in-page preview for supported image and PDF URLs, with a separate open-in-new-tab fallback. Human-readable filenames are shown in place of raw document URLs. Browser and server support determine whether a specific file can render inline.

## 5. Functional requirements by capability

### 5.1 Verification and onboarding

- Users can register for supported account types and complete the matching verification profile.
- Onboarding forms validate required fields and provide field-level feedback.
- Cooperative and investor onboarding can save progress and return to the wizard while the profile is editable.
- Submission changes the profile into a review state. Additional-information requests can reopen the relevant onboarding flow.
- Administrators can inspect submitted profile fields and evidence and record decisions or reviewer notes in the available review flows.
- Uploaded documents and verified documents have distinct states where document verification is supported.

### 5.2 Funding requests, budgets and allocations

- Cooperatives can create draft funding packages and submit requests for review.
- Requests can contain a description, category, location, farming cycle, funding amount, expected return, cooperative share, duration, dates, inclusions/budget lines, tranche plan, milestones, risks and farmer allocations where the page supports those fields.
- Budget totals and allocations are subject to reconciliation and allocation checks.
- Administrators can review a request, approve it, reject it or request changes. Material budget changes can require a second reviewer.
- Approved packages can advance through funding and project lifecycle states; investors see only eligible packages.

### 5.3 Investor commitments and financial visibility

The product keeps the following amounts distinct wherever the relevant page exposes them:

1. Intended investment.
2. Formal commitment.
3. Confirmed receipt by the financial partner.
4. Amount available for disbursement.
5. Amount actually disbursed.
6. Amount repaid or distributed.

The investor flow validates the requested amount against package limits and remaining target, requires risk acknowledgement and agreement steps where configured, and updates investment status. Wallet funding is initiated/pending until confirmed by the appropriate reconciliation workflow.

### 5.4 Disbursements and tranche control

- Cooperatives can prepare or request disbursements when their status and package gates allow it.
- Tranches can be locked pending earlier releases, evidence, review, approval and payment authorisation.
- Administrators can review payment details, verify destination and readiness, and record approvals or rejection.
- The app supports maker-checker controls and an additional approver above a configurable threshold. A user cannot provide the second approval to an action they raised or already approved.
- Confirmation dialogs display key payment information before sensitive actions where implemented.
- A tranche or milestone approval alone does not mean that payment has been made.

### 5.5 Project monitoring and evidence

- Cooperatives can submit milestone evidence and progress reports, including documents and supporting photos or location points where available.
- Administrators can review evidence, approve completion or return it for changes, and record reviewer notes.
- Project monitoring supports status changes such as pausing or resuming new disbursements and provides a place to document the reason.
- Risk cases support separate review categories, responses, evidence and outcomes. Missed deadlines or crop failure are not treated as proof of fraud.

### 5.6 Harvest, sales, repayment and distribution

- Cooperative workflows record harvest and sales information and associated evidence.
- Receipt confirmation is separated from recording a sale and belongs to reconciliation.
- Settlement and distribution screens expose calculations and payment status where the underlying records are available.
- Investor distribution views distinguish amount due, paid and outstanding, and can surface disputes.
- Payment status and references are recorded to help prevent double payment.

### 5.7 Agreements and contracts

The application supports contract listing, status and detail views and signing flows for the three agreement relationships:

- Agreement A: Investor Funding Agreement.
- Agreement B: Cooperative Funding and Accountability Agreement.
- Agreement C: Farmer Participation Agreement.

Agreement records are versioned and include signature status and dates where present. Missing mandatory agreements can block dependent funding steps. Agreement terms such as funding model, liability, return basis, loss allocation and recovery remain configurable and must not be presented as a guaranteed return.

### 5.8 Complaints and communications

- Users can submit complaints with a description and supporting information, follow status and review updates, and use complaint detail to view actions and outcomes.
- Administrators can triage complaints, assign or update review status, request responses, record actions and resolve or escalate cases.
- Notifications provide in-app status and links to relevant records for account and workflow events.
- Complaints are restricted to authorised participants and reviewers. A complaint is not a public accusation or automatic penalty.

### 5.9 Reporting, audit and administration

- Role-specific reports expose the supported summaries for budgets, spending, allocations, progress, harvest/sales, funding status, repayments and distributions.
- Audit log pages show attributable material changes, with actor, timestamp, entity, action, reason and summary where recorded.
- User management supports account status and role administration within the available workflows.
- System settings expose configurable values such as approval limits and platform-level controls.
- Records should be corrected through traceable status or adjustment actions, not silently removed. Financial records are not hard-deleted in the product rules.

## 6. Status model

| Domain | Statuses represented in the application |
|---|---|
| Account/verification | Draft, Submitted, Under Review, Additional Information Required, Verified, Rejected, Suspended |
| Funding request/project | Draft, Submitted, Under Review, Changes Requested, Approved, Open for Funding, Funding Target Reached, Ready for Disbursement, Active, Paused, Completed, Failed or Terminated |
| Farm | Active, Inactive |
| Document | Not uploaded, Uploaded/Submitted, Verified, Rejected or Flagged, depending on workflow |
| Transaction | Initiated, Pending, Confirmed, Failed, Reversed, Refunded, Under Reconciliation |
| Tranche | Locked, Pending Evidence, Under Review, Approved, Released, Rejected |
| Milestone | Not Started, Under Review, Approved, Delayed |
| Complaint | Open, Under Review, Awaiting Response, Resolved, Escalated |
| Risk case | Open, Under Review, Awaiting Response, Escalated and closed outcomes |

Labels may be normalised across API and local records. The UI must keep the semantic distinction between an approval, a confirmed receipt and a completed payment.

## 7. Non-functional and experience requirements

- Responsive layouts support desktop, tablet and mobile use; tables stay within their containing region and forms collapse to a readable single column on small screens.
- Plain language, clear labels, status text and useful validation messages support low digital literacy.
- Loading, empty, success and error states are provided in the relevant pages.
- Search, filters, sorting, pagination, tabs, tables and summary indicators are used where appropriate to the workflow.
- Forms use visible labels, required/optional cues and accessible error messages. Icon-only actions have accessible names.
- Modals support dismissal, focus management and confirmation for consequential actions.
- Colour is not the only indicator of status.
- Personal identifiers and documents are not included in audit summaries or investor-facing farmer views.

## 8. Current implementation and dependencies

The repository is a React frontend with role-specific route groups, shared layouts/components, a central application context, local collections and business-rule helpers. Current code contains both authenticated API requests and local/demo state updates. Login and profile operations and selected administrator review, verification, farmer, milestone, disbursement, wallet and reconciliation surfaces call API endpoints. Other screens use the shared client-side store or simulated waits. Availability and completeness therefore depend on the backend contract and the records available to the signed-in user.

File previews require a valid accessible file URL and a browser-supported content type. An unsupported or blocked PDF/image can fail to display inline even though a preview control is present. Local/demo upload controls do not imply durable server storage unless the specific flow submits to an API.

The current interface supports the following prominent shared functions: account profile and password change, settings, notifications, complaints, agreements, reports, help and support, chatbot entry point, and audit history where routed for the role.

## 9. Out of scope or not implied by this as-built document

The application must not be read as evidence that CollabFarm holds investor funds, guarantees principal or returns, automatically scores credit or recommends investments, uses blockchain or satellite monitoring, or operates a produce marketplace or logistics network. These capabilities are not part of the current MVP interface scope. Regulatory, financial-partner, investment and agreement decisions remain subject to approved business and legal terms.

## 10. Acceptance criteria for the current product baseline

1. A user can reach the public information and account-access flows for their role.
2. A cooperative or investor can complete, save, submit and revisit an editable onboarding profile; the application shows the resulting review state.
3. Role dashboards and route menus expose the relevant features listed in Section 4 and do not show another role's private records.
4. An investor can inspect an eligible package and follow the gated commitment flow; the interface keeps intended, committed, confirmed, disbursed and returned amounts distinct where displayed.
5. A cooperative can prepare a funding request and report progress, evidence, inputs, harvest or sales through the relevant screens.
6. An administrator can review user/cooperative submissions, package applications, milestones, payment actions and complaints through the corresponding work queues and detail views.
7. Consequential financial actions respect the approval and tranche gates represented by the shared rules and display a review/confirmation step where implemented.
8. Material changes, decisions, notifications and complaint actions remain attributable and visible to the appropriate parties.
9. The interface distinguishes recorded claims and estimates from confirmed financial events.

## Source basis

Prepared from the current route manifest, page and component inventory, shared context and business rules, together with the repository's requirements digest, build brief and design specification. Where implementation patterns differ from a document-level target, this file describes the current application and calls out the mixed API/local-state implementation rather than treating intended behavior as completed backend behavior.
