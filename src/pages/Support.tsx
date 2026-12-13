import { LegalPage } from '../components/LegalPage';
import { WebsiteSupportBody } from './websiteLegalCopy';

/** Website Support. Same help a web buyer needs as /app-store/support, for Stripe purchases. */
export function SupportPage() {
  return (
    <LegalPage title="Support" updated="December 13, 2026" related={{ to: '/faq', label: 'FAQ' }}>
      <WebsiteSupportBody />
    </LegalPage>
  );
}
