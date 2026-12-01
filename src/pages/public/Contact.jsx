import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import '../../styles/pages/pub.css';
import { Banner } from '../../components/ui/index.js';
import { useDocTitle } from '../../components/pub/hooks.js';
import { PubHero, PubSection } from '../../components/pub/PubChrome.jsx';

export default function Contact() {
  useDocTitle('Contact');
  return (
    <>
      <PubHero
        eyebrow="Contact and support"
        title="We are here to help"
        lead="Find answers to common questions or learn how to raise a complaint about your account or a project."
        photo="explore-associations.jpg"
        theme="farmers"
      />
      <PubSection id="contact" tone="white" tight>
        <div className="pub-contact">
          <div className="card card--pad pub-contact__form">
            <h2 className="pub-contact__h">Contact support</h2>
            <Banner tone="info">Support contact details and message delivery are not configured yet. No message has been sent.</Banner>
            <div className="pub-contact__links">
              <Link to="/faq" className="pub-link">Frequently asked questions<ArrowRight size={14} /></Link>
              <Link to="/complaints-information" className="pub-link">Complaints and dispute resolution<ArrowRight size={14} /></Link>
              <Link to="/how-it-works" className="pub-link">How the platform works<ArrowRight size={14} /></Link>
            </div>
          </div>
        </div>
      </PubSection>
    </>
  );
}
