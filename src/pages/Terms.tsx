import { useAlphaTesterAccess } from '../hooks/useAlphaTesterAccess';
import { useNoindexMeta } from '../hooks/useNoindexMeta';
import { isAlphaSiteInBrowser, isPublicHostGateInBrowser } from '../lib/siteHosts';
import { TermsPageOnMain } from './termsOnMain';

/**
 * Live website Terms of Use. The alpha host and the public-gate host show the
 * same approved text as the public site. useAlphaTesterAccess stays on those
 * hosts so the tester-only footer controls (account login and the update
 * button) keep the check added for public visitors. The legal article does
 * not add tester, preview-host, or build-note copy.
 */
export function TermsPage() {
  if (isPublicHostGateInBrowser() || isAlphaSiteInBrowser()) return <GatedTermsPage />;
  return <TermsPageOnMain />;
}

function GatedTermsPage() {
  useAlphaTesterAccess();
  useNoindexMeta();
  return <TermsPageOnMain />;
}
