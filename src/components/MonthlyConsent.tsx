import { useId } from 'react';
import { siteT } from '../i18n/site.ts';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';
import {
  STOREFRONT_MONTHLY_AGREE,
  STOREFRONT_MONTHLY_AGREE_LINK_TEXT,
  STOREFRONT_MONTHLY_DISCLOSURE,
  TERMS_AUTO_RENEWAL_PATH,
} from '../lib/storefront';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Id of the paragraph that holds the renewal terms, so the Monthly button can point at it. */
  disclosureId: string;
  /** Called with the checkbox element so the page can focus it on arrival from the homepage. */
  inputRef?: (element: HTMLInputElement | null) => void;
};

/**
 * Website Buy page only. The auto-renewal terms and the required, unticked agree box that sit
 * directly above the Monthly button. Stripe Managed Payments refuses custom checkout text, so
 * this is where buyers agree before Checkout opens. The iPhone app buys through StoreKit and
 * never renders this (it does not import the website Buy page either).
 */
export function MonthlyConsent({ checked, onChange, disclosureId, inputRef }: Props) {
  const inputId = useId();
  if (IOS_WHITE_BUNDLE) return null;
  const label = siteT(STOREFRONT_MONTHLY_AGREE);
  const at = label.indexOf(STOREFRONT_MONTHLY_AGREE_LINK_TEXT);
  const link = (
    <a
      className="bv2-consent-link"
      href={TERMS_AUTO_RENEWAL_PATH}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="monthly-terms-link"
    >
      {STOREFRONT_MONTHLY_AGREE_LINK_TEXT}
    </a>
  );
  return (
    <div className="bv2-consent" data-testid="monthly-consent">
      <p className="bv2-consent-terms" id={disclosureId} data-testid="monthly-disclosure">
        {siteT(STOREFRONT_MONTHLY_DISCLOSURE)}
      </p>
      <div className="bv2-consent-row">
        <input
          id={inputId}
          ref={inputRef}
          className="bv2-consent-box"
          type="checkbox"
          name="monthlyRenewalConsent"
          data-testid="monthly-consent-box"
          checked={checked}
          onChange={(event) => onChange(event.currentTarget.checked)}
          required
          aria-describedby={disclosureId}
        />
        <label className="bv2-consent-label" htmlFor={inputId} data-testid="monthly-consent-label">
          <span>
            {at >= 0 ? (
              <>
                {label.slice(0, at)}
                {link}
                {label.slice(at + STOREFRONT_MONTHLY_AGREE_LINK_TEXT.length)}
              </>
            ) : (
              <>
                {label} ({link})
              </>
            )}
          </span>
        </label>
      </div>
    </div>
  );
}
