import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, BarChart3, ClipboardCheck, MapPin, MessageSquare, ShieldCheck, Sprout, Tractor, Users, Wheat } from 'lucide-react';
import '../../styles/pages/pub.css';
import { Banner } from '../../components/ui/index.js';
import { PhotoFill, Photo } from '../../components/common/Photo.jsx';
import { useDocTitle, useJoinLinks } from '../../components/pub/hooks.js';
import { CtaBand, PubSection } from '../../components/pub/PubChrome.jsx';
import { HERO_FEATURES, VERIFY_CARDS, WHY_CARDS } from '../../components/pub/content.jsx';

const NODE_ICONS = [Sprout, Wheat, Tractor, Users];

export default function Home() {
  useDocTitle('');
  const { signedIn, dashboardTo } = useJoinLinks();

  return (
    <>
      {/* ---------------- Hero ---------------- */}
      <section className="hero pub-home-hero" aria-labelledby="home-title">
        <div className="hero__bg pub-quiet" aria-hidden="true"><PhotoFill name="hero-farm.jpg" theme="field" position="center 30%" loading="eager" /></div>
        <div className="container hero__content">
          <span className="pub-chip-hero"><BadgeCheck size={18} aria-hidden="true" />VERIFIED AGRICULTURAL FINANCE</span>
          <h1 id="home-title">Connecting Cooperatives, Farmers and Investors With Full Financial Visibility</h1>
          <p>CollabFarm unites KYC-verified cooperatives, NIN-checked farmer directories, structured funding packages, Paystack wallets, pre-investment risk agreements, milestone-gated installment releases and role-based analytics in one platform.</p>
          <div className="pub-hero__actions">
            {signedIn ? (
              <>
                <Link to={dashboardTo} className="btn btn--primary btn--lg">Open my dashboard<ArrowRight size={18} /></Link>
                <Link to="/how-it-works" className="btn btn--lg pub-btn-glass">How it works</Link>
              </>
            ) : (
              <>
                <Link to="/register/investor" className="btn btn--primary btn--lg">Investor Portal<ArrowRight size={18} /></Link>
                <Link to="/register/cooperative" className="btn btn--lg pub-btn-glass">Cooperative Portal</Link>
              </>
            )}
          </div>
          <ul className="pub-hero-row" aria-label="Platform highlights">
            {HERO_FEATURES.map((f, i) => {
              const Icon = f.icon;
              return <li key={f.label} className={i === 0 ? 'pub-hero-row__on' : undefined}><Icon size={18} aria-hidden="true" />{f.label}</li>;
            })}
          </ul>
        </div>
        <a
          className="pub-home-hero__photo-credit"
          href="https://commons.wikimedia.org/wiki/File:Farmer_at_harvest.jpg"
          target="_blank"
          rel="noreferrer"
        >
          Photo: Photobyamin / Wikimedia Commons (CC BY-SA 4.0)
        </a>
      </section>

      {/* ---------------- Explore ---------------- */}
      <PubSection id="explore" title="Explore Our Platform" sub="Purpose-built workflows for every participant in agricultural funding">
        <div className="pub-bento">
          <Link to="/how-it-works?role=farmer" className="bento__card pub-bento__farmers" aria-labelledby="bento-f-h" aria-describedby="bento-f-p">
            <h3 id="bento-f-h">Farmers &amp; Farms</h3>
            <p id="bento-f-p">Cooperatives register member farmers with NIN and ID verification alongside farm locations and hectare sizes. Investors view privacy-safe profiles only.</p>
            <div className="pub-bento__tags" aria-hidden="true">
              <span className="pub-tag pub-tag--green"><BadgeCheck size={16} />NIN &amp; ID verified</span>
              <span className="pub-tag pub-tag--blue"><MapPin size={16} />Location &amp; hectares</span>
              <span className="pub-tag pub-tag--amber"><ClipboardCheck size={16} />Privacy protected</span>
            </div>
          </Link>

          <Link to="/cooperative-funding" className="bento__card pub-bento__coops" aria-labelledby="bento-c-h" aria-describedby="bento-c-p">
            <h3 id="bento-c-h">Cooperatives</h3>
            <p id="bento-c-p">Create Starter, Growth or Commercial funding packages across six farming categories, review admin ROI offers, upload milestone evidence and report settlements.</p>
            <div className="pub-net" aria-hidden="true">
              <svg viewBox="0 0 300 110" preserveAspectRatio="none" className="pub-net__lines">
                <path d="M150 20 C 110 40, 70 55, 40 70" /><path d="M150 20 C 135 45, 120 65, 105 85" /><path d="M150 20 C 165 45, 180 65, 195 85" /><path d="M150 20 C 190 40, 230 55, 260 70" />
              </svg>
              <span className="pub-net__hub"><Users size={22} /></span>
              {NODE_ICONS.map((Icon, i) => <span key={i} className={`pub-net__node pub-net__node--${i + 1}`}><Icon size={18} /></span>)}
            </div>
          </Link>

          <Link to="/investor-information" className="bento__card bento__card--photo pub-bento__investors" aria-labelledby="bento-i-h" aria-describedby="bento-i-p">
            <PhotoFill name="explore-investors.jpg" theme="field" position="58% 14%" />
            <div className="pub-bento__investors-body">
              <h3 id="bento-i-h">Individual &amp; Group Investors</h3>
              <p id="bento-i-p">Onboard as an individual or investment group, fund your Paystack wallet, accept pre-investment risk agreements, and track installments and settlements.</p>
              <ul className="pub-bento__list" aria-hidden="true">
                <li>Paystack wallet</li>
                <li>Risk agreements</li>
                <li>Installment tracking</li>
                <li>PDF/Excel reports</li>
              </ul>
            </div>
          </Link>

          <Link to="/how-it-works" className="bento__card bento__card--photo pub-bento__assoc" aria-labelledby="bento-a-h" aria-describedby="bento-a-p">
            <PhotoFill name="explore-associations.jpg" theme="harvest" position="center 38%" />
            <h3 id="bento-a-h">Governance, Analytics &amp; Support</h3>
            <p id="bento-a-p">Multi-stage administrator verification, package offer negotiation, milestone disbursement approvals, complaint resolution, unified role reports and a built-in AI assistant keep every cycle accountable.</p>
            <div className="pub-bento__tags pub-bento__tags--row" aria-hidden="true">
              <span className="pub-tag pub-tag--glass"><ShieldCheck size={16} />Admin &amp; milestone review</span>
              <span className="pub-tag pub-tag--glass"><BarChart3 size={16} />Unified PDF &amp; Excel reports</span>
              <span className="pub-tag pub-tag--glass"><MessageSquare size={16} />Complaints &amp; AI assistant</span>
            </div>
          </Link>
        </div>
      </PubSection>

      {/* ---------------- Verification ---------------- */}
      <PubSection id="verification" title="Layered Verification & Stage Controls" sub="Every participant, package, agreement and disbursement passes through documented checks.">
        <div className="pub-verify">
          <div className="pub-verify__photo"><Photo name="verification-farmers.jpg" theme="seedling" position="center 34%" alt="Nigerian farmer tending young green crops in his field" /></div>
          <div className="pub-verify__cards">
            {VERIFY_CARDS.map((c) => (
              <article key={c.title} className="pub-verify__card">
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </article>
            ))}
          </div>
        </div>
        <p className="center small" style={{ marginTop: 20 }}>
          <Link to="/how-it-works?role=cooperative&step=5" className="pub-link">See how milestone evidence is reviewed<ArrowRight size={14} /></Link>
        </p>
      </PubSection>

      {/* ---------------- Why choose ---------------- */}
      <PubSection id="why" title="Why Choose CollabFarm Finance?" sub="Built around explicit agreements, regulated payment rails and live operational reporting.">
        <div className="feature-cards">
          {WHY_CARDS.map((c) => {
            const Icon = c.icon;
            return (
              <article key={c.title} className={`feature-card pub-why${c.tone === 'gold' ? ' feature-card--gold' : ''}`}>
                <h3><span className="pub-why__icon" aria-hidden="true"><Icon size={18} /></span>{c.title}</h3>
                <p>{c.body}</p>
              </article>
            );
          })}
        </div>
        <div className="pub-why__photo"><Photo name="why-choose-us.jpg" theme="harvest" position="center 38%" alt="Nigerian woman farmer tending freshly planted cassava mounds" /></div>
      </PubSection>

      {/* ---------------- Honest note + final call ---------------- */}
      <div className="container pub-home-note">
        <Banner tone="green" title="Funding with open eyes">
          CollabFarm does not guarantee returns. Funds move through regulated Paystack and bank payout rails, every investment requires explicit acceptance of package terms and risk disclosures, and you can lose some or all of what you invest.
          {' '}<Link to="/investor-information" className="pub-link">Read the risks<ArrowRight size={14} /></Link>
        </Banner>
      </div>

      <CtaBand
        title="Ready to Fund or Farm With Full Visibility?"
        text="Join verified cooperatives and individual or group investors managing packages, agreements, milestone installments and analytics in one place."
        note="Investing carries risk. Returns are never guaranteed."
        photo="cta-field.jpg"
        theme="field"
      >
        {signedIn ? (
          <>
            <Link to={dashboardTo} className="btn btn--lg pub-btn-light">My dashboard<ArrowRight size={18} /></Link>
            <Link to="/how-it-works" className="btn btn--lg pub-btn-glass">How it works</Link>
          </>
        ) : (
          <>
            <Link to="/register/investor" className="btn btn--lg pub-btn-light">Register as Investor<ArrowRight size={18} /></Link>
            <Link to="/register/cooperative" className="btn btn--lg pub-btn-glass">Register Cooperative<ArrowRight size={18} /></Link>
          </>
        )}
      </CtaBand>
    </>
  );
}
