// Platform defaults and help content. No example accounts or activity records live here.

export const RISK_CATEGORIES = ['Missed reporting deadline', 'Project delay', 'Disputed expense', 'Genuine crop failure', 'Inability to repay', 'Suspected misuse of funds', 'Confirmed fraud or breach'];

export const PLATFORM_SETTINGS = {
  approvalLimits: { singleApproverMax: 50000, secondApproverAbove: 50000, dailyDisbursementCap: 20000000 },
  investor: { minimumInvestment: 50000, requireRiskAcknowledgement: true, eligibilityCheck: 'Configurable per legal structure' },
  notifications: { emailEnabled: true, lateReportReminderDays: 3, milestoneReminderDays: 7 },
  security: { adminMfa: true, loginAttemptLimit: 5, sessionMinutes: 30 },
  pendingDecisions: [],
};

export const FAQ = [
  { q: 'What is CollabFarm Finance?', a: 'A cooperative-led platform that connects investors with verified agricultural cooperatives. Every naira is approved, released in stages and traced from commitment to repayment.' },
  { q: 'Does CollabFarm hold my money?', a: 'No. Payments are received and paid out by a regulated financial partner. CollabFarm records commitments, approvals and confirmations. It does not claim to hold or transfer money itself.' },
  { q: 'Is my return guaranteed?', a: 'No. Project approval is not a guarantee of success and returns depend on the signed agreement and crop outcomes. Expected figures on the platform are estimates, never promises.' },
  { q: 'What happens if a crop fails?', a: 'A genuine crop failure is assessed on evidence and the signed agreement. It is not treated as fraud, and it does not automatically excuse repayment unless the agreement or law says so.' },
  { q: 'How do farmers get paid?', a: 'Funds are released in installments. Where possible suppliers are paid directly. Payments to farmers need confirmed identity, an approved amount and purpose, and independent approval.' },
  { q: 'Who checks the cooperatives?', a: 'CollabFarm administrators review identity, leadership, registration, membership, farming capacity, location and documents. Uploaded and verified documents are shown separately.' },
  { q: 'How do I raise a complaint?', a: 'Sign in and open Complaints. Every complaint gets a reference, an assigned reviewer and a visible status. A complaint never triggers a public accusation.' },
  { q: 'Do you offer a mobile app?', a: 'The first release is a responsive website that works on phones, tablets and computers. Native apps are not part of the first release.' },
];
