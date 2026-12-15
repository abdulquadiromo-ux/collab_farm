import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Beef, Bird, Camera, Fish, Layers, Sprout, SlidersHorizontal, Wheat } from 'lucide-react';
import '../../styles/pages/pub.css';
import { useApp } from '../../context/AppContext.jsx';
import { Banner, Checklist, EmptyState, PillTabs, StatusPill } from '../../components/ui/index.js';
import { CATEGORIES, tranchePlanFor } from '../../data/funding.js';
import { CATEGORY_TONES } from '../../utils/status.js';
import { formatNaira, percent } from '../../utils/format.js';
import { INVESTOR_VISIBLE } from '../../utils/rules.js';
import { useDocTitle, useJoinLinks } from '../../components/pub/hooks.js';
import { CtaBand, PubHero, PubSection } from '../../components/pub/PubChrome.jsx';
import { COOP_REGISTRATION, COOP_RULES, COOP_STEPS } from '../../components/pub/content.jsx';

const CATEGORY_ICONS = { 'Crop Farming': Wheat, Fishery: Fish, 'Mixed Farming': Layers, Livestock: Beef, Poultry: Bird, Custom: SlidersHorizontal };
const TABS = [...CATEGORIES, 'Custom'].map((c) => {
  const Icon = CATEGORY_ICONS[c] || Sprout;
  return { id: c, label: c, icon: <Icon size={18} aria-hidden="true" /> };
});
const EVIDENCE = ['Input delivery receipts', 'Supplier invoices', 'Field inspection reports', 'Planting and maintenance reports', 'Harvest quantities', 'Storage records', 'Sales receipts', 'Buyer confirmations', 'Loss records'];

export default function CooperativeFundingInfo() {
  useDocTitle('Cooperative funding');
  const { data, role } = useApp();
  const { signedIn, dashboardTo } = useJoinLinks();
  const [params, setParams] = useSearchParams();

  const rawCat = params.get('category');
  const category = TABS.some((t) => t.id === rawCat) ? rawCat : 'Crop Farming';
  const setCategory = (c) => { const n = new URLSearchParams(params); n.set('category', c); setParams(n, { replace: true }); };

  const tranchePlan = tranchePlanFor(category);
  const approved = useMemo(
    () => data.packages.filter((p) => p.category === category && INVESTOR_VISIBLE.includes(p.status)),
    [data.packages, category],
  );


  const coopCta = !signedIn
    ? { to: '/register/cooperative', label: 'Register your cooperative' }
    : role === 'cooperative'
      ? { to: '/coop/funding/new', label: 'Start a funding request' }
      : { to: dashboardTo, label: 'Go to my dashboard' };

  return (
    <>
      <PubHero
        eyebrow="For cooperatives"
        title="How cooperative funding works"
        lead="Verified cooperatives present an approved budget to investors, receive funds in three stages (40%, 35%, and 25%) and report evidence as farming moves forward."
        theme="farmers"
        photo="explore-associations.jpg"
        actions={(
          <>
            <Link to={coopCta.to} className="btn btn--primary btn--lg">{coopCta.label}<ArrowRight size={18} /></Link>
            <button type="button" className="btn btn--lg pub-btn-glass" onClick={() => document.getElementById('stages')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>See the three stages</button>
          </>
        )}
      />

      <PubSection id="steps" title="Eight steps from registration to harvest" sub="Each step has to be finished and checked before the next one opens." tone="white">
        <ol className="pub-steps">
          {COOP_STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <li key={s.title} className="pub-steps__item">
                <span className="pub-steps__n" aria-hidden="true">{i + 1}</span>
                <span className="pub-icon" aria-hidden="true"><Icon size={22} /></span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            );
          })}
        </ol>
      </PubSection>

      <PubSection id="packages" title="Approved packages" sub="Browse packages submitted by cooperatives after administrator review.">
        <PillTabs items={TABS} value={category} onChange={setCategory} label="Package categories" />

        <div className="pub-panel" role="tabpanel" aria-label={`${category} packages`}>
          {approved.length === 0 ? (
              <EmptyState title={`No approved ${category.toLowerCase()} packages yet`} action={<Link to={coopCta.to} className="btn btn--outline-green">{coopCta.label}</Link>}>
                Once a cooperative's {category.toLowerCase()} project is approved, it appears here.
              </EmptyState>
            ) : (
              <div className="pub-approved">
                {approved.map((p) => {
                  const tone = CATEGORY_TONES[p.category] || CATEGORY_TONES.Custom;
                  return (
                    <article key={p.id} className="card card--pad pub-approved__card">
                      <div className="row between">
                        <span className="chip" style={{ background: tone.bg, color: tone.fg, borderColor: tone.border }}>{p.category}</span>
                        <StatusPill>{p.status}</StatusPill>
                      </div>
                      <h3>{p.name}</h3>
                      <p className="small muted">{p.description}</p>
                      <div className="row between small">
                        <span>Target {formatNaira(p.amount)}</span>
                        <span className="muted">{percent(p.raised, p.amount)}% confirmed</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
        </div>
      </PubSection>

      <PubSection id="stages" title="Funds arrive in three installments" sub="An installment is one stage of the approved budget (40% / 35% / 25%). Installment 1 releases on request after funding closes, and Installments 2 and 3 open only after milestone evidence is approved." tone="tint">
        <div className="pub-stagebox">
          <div className="pub-split" role="img" aria-label={tranchePlan.map((t) => `Stage ${t.number} ${t.name}: ${Math.round(t.share * 100)} percent`).join(', ')}>
            {tranchePlan.map((t) => <span key={t.number} className={`pub-split__seg pub-split__seg--${t.number}`} style={{ width: `${t.share * 100}%` }}>T{t.number}</span>)}
          </div>
          <div className="pub-stages">
            {tranchePlan.map((t) => (
              <article key={t.number} className="card card--pad pub-stage">
                <div className="pub-stage__top"><span className="pub-stage__t">T{t.number}</span><span className="chip" style={{ background: 'var(--primary-50)', color: 'var(--primary-700)' }}>{Math.round(t.share * 100)}% of the budget</span></div>
                <h3>{t.name}</h3>
                <p className="small muted">{t.purpose}</p>
                <p className="caption strong" style={{ marginTop: 6 }}>Before release</p>
                <ul className="pub-ticks pub-ticks--sm">{t.conditions.map((c) => <li key={c}>{c}</li>)}</ul>
              </article>
            ))}
          </div>
          <Banner tone="info" title="No stage is released on request alone">
            A reviewer checks the evidence and a payment approver authorises the release. Where possible suppliers are paid directly. Payments above the approval limit need a second, different approver.
          </Banner>
        </div>
      </PubSection>

      <PubSection id="evidence" title="Evidence you will be asked for" sub="Evidence is how a reviewer confirms that approved work happened.">
        <div className="pub-evidence">
          <ul className="tag-list" aria-label="Kinds of evidence">
            {EVIDENCE.map((e) => <li key={e} className="pub-tagitem"><Camera size={14} aria-hidden="true" />{e}</li>)}
          </ul>
          <Banner tone="warn" title="Photos and GPS help, but they do not decide">
            A reviewer looks at all the evidence together. A late report or a failed crop is not treated as fraud. Report problems early so they can be assessed fairly.
          </Banner>
        </div>
      </PubSection>

      <PubSection id="rules" title="Rules cooperatives work within" tone="white">
        <div className="pub-grid pub-grid--3">
          {COOP_RULES.map((r) => {
            const Icon = r.icon;
            return (
              <article key={r.title} className="card card--pad pub-feature">
                <span className="pub-icon" aria-hidden="true"><Icon size={22} /></span>
                <h3>{r.title}</h3>
                <p className="small muted">{r.body}</p>
              </article>
            );
          })}
        </div>
      </PubSection>

      <PubSection id="register" title="What you need to register" sub="Have these ready before you start." left>
        <div className="pub-two">
          <div className="card card--pad"><Checklist items={COOP_REGISTRATION} /></div>
          <div className="stack">
            <Banner tone="green" title="Farms are optional at registration">
              You do not have to add a farm or plot while registering. Add them later, when you are ready to plan a project.
            </Banner>
            <Banner tone="info" title="Verification comes first">
              Until an administrator verifies your cooperative, you can prepare drafts but you cannot submit funding requests or ask for disbursements.
            </Banner>
          </div>
        </div>
      </PubSection>

      <CtaBand
        title="Ready to put your cooperative forward?"
        text="Register, get verified and build a budget investors can follow. Approval is never a guarantee of funding."
        photo="package-crop.jpg"
        theme="seedling"
      >
        <Link to={coopCta.to} className="btn btn--lg pub-btn-light">{coopCta.label}<ArrowRight size={18} /></Link>
        <Link to="/faq" className="btn btn--lg pub-btn-glass">Read the FAQ</Link>
      </CtaBand>
    </>
  );
}
