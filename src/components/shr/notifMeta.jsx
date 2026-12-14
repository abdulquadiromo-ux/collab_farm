import {
  Flag, FileSignature, CircleDollarSign, ShieldCheck, Banknote, Landmark,
  Sprout, AlertTriangle, Receipt, MessageSquareWarning, FileBarChart, Lock,
  Wallet, Users, TrendingUp,
} from 'lucide-react';
import { NOTIFICATION_ICON } from '../../layouts/navConfig.jsx';

const S = 20;
// Type specific icons. Anything unknown falls back to keyword matching or the bell used in the app shell.
export const NOTIF_TYPES = {
  milestone: { label: 'Milestones', icon: <Flag size={S} />, tone: 'green' },
  contract: { label: 'Agreements', icon: <FileSignature size={S} />, tone: 'gold' },
  agreement: { label: 'Agreements', icon: <FileSignature size={S} />, tone: 'gold' },
  funding: { label: 'Packages', icon: <CircleDollarSign size={S} />, tone: 'green' },
  package: { label: 'Packages', icon: <CircleDollarSign size={S} />, tone: 'green' },
  investment: { label: 'Investments', icon: <TrendingUp size={S} />, tone: 'green' },
  verification: { label: 'Verification', icon: <ShieldCheck size={S} />, tone: 'blue' },
  disbursement: { label: 'Disbursements', icon: <Banknote size={S} />, tone: 'green' },
  distribution: { label: 'Settlements', icon: <Landmark size={S} />, tone: 'gold' },
  settlement: { label: 'Settlements', icon: <Landmark size={S} />, tone: 'gold' },
  wallet: { label: 'Wallet', icon: <Wallet size={S} />, tone: 'green' },
  farmer: { label: 'Farmers', icon: <Users size={S} />, tone: 'green' },
  farm: { label: 'Farms', icon: <Sprout size={S} />, tone: 'green' },
  project: { label: 'Projects', icon: <Sprout size={S} />, tone: 'green' },
  risk: { label: 'Risk alerts', icon: <AlertTriangle size={S} />, tone: 'red' },
  payment: { label: 'Payments', icon: <Receipt size={S} />, tone: 'green' },
  complaint: { label: 'Complaints', icon: <MessageSquareWarning size={S} />, tone: 'gold' },
  report: { label: 'Reports', icon: <FileBarChart size={S} />, tone: 'blue' },
  security: { label: 'Security', icon: <Lock size={S} />, tone: 'blue' },
};

export function notifMeta(type) {
  const key = String(type || '').trim().toLowerCase().replaceAll('_', '-');
  if (NOTIF_TYPES[key]) return NOTIF_TYPES[key];
  if (key.includes('milestone')) return NOTIF_TYPES.milestone;
  if (key.includes('agreement') || key.includes('contract')) return NOTIF_TYPES.agreement;
  if (key.includes('investment')) return NOTIF_TYPES.investment;
  if (key.includes('package') || key.includes('funding') || key.includes('offer')) return NOTIF_TYPES.package;
  if (key.includes('settlement') || key.includes('distribution') || key.includes('repay')) return NOTIF_TYPES.settlement;
  if (key.includes('disbursement') || key.includes('tranche')) return NOTIF_TYPES.disbursement;
  if (key.includes('wallet') || key.includes('deposit') || key.includes('withdraw')) return NOTIF_TYPES.wallet;
  if (key.includes('verif') || key.includes('kyc')) return NOTIF_TYPES.verification;
  if (key.includes('complaint') || key.includes('dispute')) return NOTIF_TYPES.complaint;
  if (key.includes('farmer')) return NOTIF_TYPES.farmer;
  if (key.includes('farm')) return NOTIF_TYPES.farm;
  if (key.includes('risk') || key.includes('overdue')) return NOTIF_TYPES.risk;
  if (key.includes('payment') || key.includes('transaction')) return NOTIF_TYPES.payment;
  if (key.includes('security') || key.includes('password')) return NOTIF_TYPES.security;
  return { label: 'General', icon: NOTIFICATION_ICON, tone: 'grey' };
}
