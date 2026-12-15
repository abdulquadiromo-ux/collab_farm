import { useEffect, useState } from 'react';
import { Card, EmptyState, PageHeader, PageSkeleton } from '../../components/ui/index.js';
import { useApp } from '../../context/AppContext.jsx';
import { authenticatedApiRequest } from '../../utils/api.js';
import { AssessmentError, CreditAssessmentView } from '../../components/inv/CreditAssessmentView.jsx';
import '../../styles/pages/credit-assessment.css';

export default function CreditAssessment() {
  const { accessToken } = useApp(); const [assessment, setAssessment] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { const controller = new AbortController(); authenticatedApiRequest('/credit-assessments/me', { accessToken, signal: controller.signal }).then((data) => setAssessment(data?.data || data?.assessment || data)).catch((cause) => { if (cause.name !== 'AbortError') setError(cause.message || 'Could not load your credit assessment.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [accessToken]);
  if (loading) return <PageSkeleton />;
  return <div className="page ca-page"><PageHeader title="Credit Assessment" subtitle="Review your cooperative’s advisory credit profile and the information used to prepare it." />{error ? <AssessmentError message={error} /> : assessment ? <CreditAssessmentView assessment={assessment} /> : <Card><EmptyState title="Assessment not available yet">A credit assessment will appear here once one has been prepared for your cooperative.</EmptyState></Card>}</div>;
}
