import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Card, EmptyState, PageHeader, PageSkeleton } from '../../components/ui/index.js';
import { LinkButton } from '../../components/ui/Button.jsx';
import { authenticatedApiRequest } from '../../utils/api.js';
import { useApp } from '../../context/AppContext.jsx';
import { AssessmentError, CreditAssessmentView } from '../../components/inv/CreditAssessmentView.jsx';
import '../../styles/pages/credit-assessment.css';

export default function CooperativeCreditAssessment() {
  const { id } = useParams(); const { accessToken } = useApp(); const [assessment, setAssessment] = useState(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { const controller = new AbortController(); authenticatedApiRequest(`/credit-assessments/cooperative/${encodeURIComponent(id)}`, { accessToken, signal: controller.signal }).then((data) => setAssessment(data?.data || data?.assessment || data)).catch((cause) => { if (cause.name !== 'AbortError') setError(cause.message || 'Could not load this cooperative’s assessment.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [id, accessToken]);
  if (loading) return <PageSkeleton />;
  return <div className="page ca-page"><LinkButton to="/investor/cooperatives" variant="outline"><ArrowLeft size={16} />Back to Cooperatives</LinkButton><PageHeader title={assessment?.cooperative_name || 'Cooperative Credit Assessment'} subtitle="Advisory assessment based on information available for this cooperative." />{error ? <AssessmentError message={error} /> : assessment ? <CreditAssessmentView assessment={assessment} /> : <Card><EmptyState title="Assessment not available">This cooperative does not have an assessment available to view.</EmptyState></Card>}<Link className="small muted" to="/investor/cooperatives">Return to cooperative directory</Link></div>;
}
