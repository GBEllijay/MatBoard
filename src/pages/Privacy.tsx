import { useAlphaTesterAccess } from '../hooks/useAlphaTesterAccess';
import { useNoindexMeta } from '../hooks/useNoindexMeta';
import { isAlphaSiteInBrowser, isPublicHostGateInBrowser } from '../lib/siteHosts';
import { PrivacyPageOnMain } from './privacyOnMain';

/**
 * Live website Privacy Policy. The alpha host and the public-gate host show
 * the same approved text as the public site. useAlphaTesterAccess stays on
 * those hosts so the tester-only footer controls keep their check. The legal
 * article does not add tester, preview-host, or build-note copy.
 */
export function PrivacyPage() {
  if (isPublicHostGateInBrowser() || isAlphaSiteInBrowser()) return <GatedPrivacyPage />;
  return <PrivacyPageOnMain />;
}

function GatedPrivacyPage() {
  useAlphaTesterAccess();
  useNoindexMeta();
  return <PrivacyPageOnMain />;
}
