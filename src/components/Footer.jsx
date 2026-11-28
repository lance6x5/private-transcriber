import FeedbackMenu from './FeedbackMenu.jsx';
import StudioCredit from './StudioCredit.jsx';
import { APP_VERSION } from '../lib/feedback.js';

export default function Footer() {
  return (
    <footer className="app-footer">
      <FeedbackMenu version={APP_VERSION} />
      <p className="small">
        Your audio and transcripts stay on this device. No uploads, no accounts, no analytics and no visit counter. The only
        outside requests are model downloads from Hugging Face and, only when you click Summarize, the AI provider you pick.
      </p>
      <p className="app-version small">Hushscribe v{APP_VERSION}</p>
      <StudioCredit />
    </footer>
  );
}
