import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LEGAL_CONTACT_ADDRESS, LegalContact, LegalPage } from '../components/LegalPage';
import { useAlphaTesterAccess } from '../hooks/useAlphaTesterAccess';
import { useNoindexMeta } from '../hooks/useNoindexMeta';
import { SITE_FEEDBACK_EMAIL } from '../lib/siteFooter';

const PRACTICAL_BENCHMARKS_TERMS =
  'Advantage does not set requirements and does not include a list of Practical Benchmarks. A new belt starts with three editable starter prompts (black belt and up start with one blank card instead), which are seeds, not requirements, and the Practical Benchmarks feature is a place to keep the benchmarks you or your coach add. They are general guidance only, not an official curriculum, a promotion standard, or a replacement for instruction from a qualified coach. Every academy and coach sees things differently. Always review and adjust the benchmarks with your coach, who has the final say on your progress and promotions. For children, a parent or guardian is responsible for deciding what their child trains and when. Advantage App, LLC does not set, guarantee, or award belt promotions.';

function SupportEmail() {
  return <a href={`mailto:${SITE_FEEDBACK_EMAIL}`}>{SITE_FEEDBACK_EMAIL}</a>;
}

/**
 * Signed-out visitors get the public terms only: the Advantage BJJ Scoreboard and
 * the parts that are not about a specific edition. The Student, Instructor and Pro
 * sections show only to a signed-in alpha tester. Headings are numbered in the
 * order shown, so the public page has no gaps.
 */
export function TermsPage() {
  const { hash } = useLocation();
  const alpha = useAlphaTesterAccess();
  useNoindexMeta();
  let section = 0;
  const num = () => (section += 1);
  useEffect(() => {
    const id = hash.startsWith('#') ? hash.slice(1) : '';
    if (!id) return;
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <LegalPage
      title="Terms of Service — Advantage"
      updated="December 3, 2026"
      related={{ to: '/privacy', label: 'Privacy Policy' }}
    >
      <section>
        <p>
          These Terms of Service (“Terms”) are a binding agreement between you and Advantage App,
          LLC (“Advantage,” “we,” “us,” or “our”) governing access to and use of the Advantage
          application and related websites, including{' '}
          <a href="https://advantagebjjtimer.com">https://advantagebjjtimer.com</a> and{' '}
          <a href="https://matboard.pages.dev">https://matboard.pages.dev</a> (collectively, the
          “Service”).
        </p>
        <p>
          By accessing or using the Service, you agree to these Terms. If you do not agree, do not
          use the Service.
        </p>
      </section>

      <section>
        <h3>{num()}. {alpha ? 'Eligibility and accounts' : 'Eligibility'}</h3>
        <p>
          You represent that you are at least 18 years old (or the age of majority where you live)
          and have authority to bind the gym or organization you represent. You are responsible for
          activity under your access{alpha ? ' and for keeping credentials and devices secure' : ' and for keeping devices secure'}.
        </p>
      </section>

      <section>
        <h3>{num()}. The Service</h3>
        {alpha ? (
          <p>
            Advantage provides tools that may include, without limitation, scoreboard and round-timer
            features, coaching and planning tools, competitor and event utilities, and media-related
            features for gym use. Features may vary by product tier (for example, Advantage BJJ Scoreboard, Instructor Edition, or
            Pro) and may change over time.
          </p>
        ) : (
          <p>
            Advantage provides scoreboard and round-timer features. Features may change over time.
          </p>
        )}
      </section>

      <section>
        <h3>{num()}. Purchases and Pricing</h3>
        {alpha ? (
          <>
            <p>Advantage is sold in tiers. All prices are in U.S. dollars:</p>
            <ul>
              <li>Advantage BJJ Scoreboard costs $19.99 as a one-time purchase. A limited launch price of $15.99 may apply for two months, as shown on the buy page.</li>
              <li>
                Advantage Student Edition costs $19.99 as a one-time purchase, once it’s offered for
                sale.
              </li>
              <li>
                Advantage Instructor Edition costs $49.99 as a one-time purchase, once it’s offered for sale.
              </li>
              <li>
                Advantage Pro costs $99.99 as a one-time purchase, plus a subscription of $5.99 per
                month, once it’s offered for sale. The subscription renews monthly until you cancel.
                Canceling stops future charges, and subscription features stay available through the end
                of the period you’ve already paid for.
              </li>
            </ul>
            <p>
              Advantage Instructor Edition includes everything in Advantage BJJ Scoreboard. Advantage Pro includes everything
              in Advantage Instructor Edition and Advantage BJJ Scoreboard. Advantage Student Edition is a separate add-on. It
              does not include Advantage Instructor Edition. It works best when connected to a valid Google Drive,
              OneDrive, or Google Photos account. Advantage App, LLC does not provide, manage, or back
              up that storage, and the account you connect is your own.
            </p>
          </>
        ) : (
          <>
            <p>All prices are in U.S. dollars:</p>
            <ul>
              <li>Advantage BJJ Scoreboard costs $19.99 as a one-time purchase. A limited launch price of $15.99 may apply for two months, as shown on the buy page.</li>
            </ul>
          </>
        )}
        <p>
          {alpha
            ? 'Purchases made on our website are processed by Stripe. Purchases made in the Apple App Store or Google Play are processed by Apple or Google, and refunds for those purchases are handled under Apple’s or Google’s refund rules. Advantage App, LLC does not receive or store your full card number. Prices may change in the future, but a change does not affect a purchase you’ve already completed.'
            : 'Purchases made on our website are processed by Stripe. Purchases made in the Apple App Store are processed by Apple, and refunds for those purchases are handled under Apple’s refund rules. Advantage App, LLC does not receive or store your full card number. Prices may change in the future, but a change does not affect a purchase you’ve already completed.'}
        </p>
        <p>
          We may offer promotional or discount codes at our discretion, to some or all customers.
          Codes have no cash value, may expire, cannot be combined unless stated, and may be
          revoked if misused.
        </p>
      </section>

      {alpha && (
        <section>
          <h3>{num()}. Alpha Access</h3>
          <p>
            Advantage Instructor Edition costs $49.99 as a one-time purchase, once it’s offered for sale.
            Advantage Pro is currently in alpha testing and is not offered for sale. We may provide free alpha access codes on request. To request one, email{' '}
            <SupportEmail />. Alpha features are provided “as is.” They may change, be incomplete,
            contain errors, or lose data, and we may end alpha access at any time. Alpha access does
            not guarantee future free access or any particular price.
          </p>
        </section>
      )}

      {alpha && (
        <section>
          <h3>{num()}. Your Cloud Storage Account</h3>
          <p>
            Advantage Student Edition, Advantage Instructor Edition, and Advantage Pro save plans, photos,
            videos, and related files to a cloud storage account that you own and control. The cloud
            options are Google Drive, OneDrive, and Google Photos. Google Drive is available now.
            Google Photos can be connected so Media Console can pick albums and photos from the gym’s
            library. OneDrive connects when this build includes it.
          </p>
          <ul>
            <li>
              Advantage App, LLC does not host, provide, manage, or back up your cloud storage.
            </li>
            <li>
              The account you connect must be your own or your gym’s. It must not be an account
              managed or provided by Advantage App, LLC.
            </li>
            <li>
              Your storage account is governed by your provider’s terms. You are responsible for its
              fees, capacity, access, and backups.
            </li>
            <li>
              The app works best with a connected storage account. Without one, some Student Edition,
              Instructor Edition, and Pro features are limited.
            </li>
            <li>
              Advantage App, LLC is not responsible for files lost, deleted, or made unavailable
              because of your storage provider, your account settings, or changes the provider makes
              to its service.
            </li>
          </ul>
          <p>
            You retain ownership of content you store in your cloud accounts. You grant Advantage a
            limited, non-exclusive license to access and process that content solely as needed to
            provide the features you use, in accordance with the permissions you grant and our{' '}
            <Link to="/privacy">Privacy Policy</Link>.
          </p>
          <h4>5.1 Purchase acknowledgment</h4>
          <p>
            Buyers of Advantage Student Edition, Advantage Instructor Edition, and Advantage Pro must
            accept the statement below. The buy flow does not collect that acceptance yet. It will be
            required at checkout when those tiers go on sale:
          </p>
          <p>
            “I understand that Advantage Student Edition, Advantage Instructor Edition, and Advantage Pro
            work best when connected to a valid Google Drive, OneDrive, or Google Photos account.
            Advantage App, LLC does not provide, manage, or back up that storage, and the account I
            connect is my own, not one managed by Advantage App, LLC.”
          </p>
        </section>
      )}

      <section>
        <h3>{num()}. Refunds</h3>
        {alpha ? (
          <>
            <p>
              If Advantage does not work as intended, we will refund your purchase. We would rather fix
              the problem or return your money than keep a fee for a product that is broken.
            </p>
            <p>
              That promise covers the app itself: unlocks that fail, paid features that do not load, or
              clear defects that stop normal use. Contact us at <SupportEmail /> with what went wrong,
              and we will work with you promptly.
            </p>
          </>
        ) : (
          <>
            <p>
              If a purchase you made on our website through Stripe does not work as intended, we will
              refund that purchase. We would rather fix the problem or return your money than keep a
              fee for a product that is broken.
            </p>
            <p>
              That promise covers the app itself: unlocks that fail, paid features that do not load, or
              clear defects that stop normal use. Contact us at <SupportEmail /> with what went wrong,
              and we will work with you promptly.
            </p>
            <p>
              Refunds for purchases made through the Apple App Store are handled by Apple, not by
              Advantage App, LLC. We cannot issue, approve, or process those refunds.
            </p>
            <p>
              To request a refund, use Apple’s report-a-problem page at{' '}
              <a href="https://reportaproblem.apple.com">https://reportaproblem.apple.com</a> or
              contact Apple Support (
              <a href="https://support.apple.com">https://support.apple.com</a>
              ). Apple decides refund requests under its policies.
            </p>
          </>
        )}
        {alpha && (
          <>
    <p>
              Advantage Student Edition, Advantage Instructor Edition, and Advantage Pro work best when
              connected to your own cloud storage account so they can save and open plans, photos, and
              videos. Google Drive is available now. Google Photos can be connected for Media Console.
              OneDrive connects when this build includes it. Setting up and connecting that account is
              your responsibility. Advantage App, LLC does not provide, manage, or back up your storage.
            </p>
            <p>
              A refund is not available when the app itself is working and the only issue is that your
              Google Drive, OneDrive, or Google Photos account was not connected, not created,
              not signed in, out of space, or otherwise misconfigured. In those cases we will help you
              get connected if we can, but the purchase stands.
            </p>
          </>
        )}
      </section>

      <section>
        <h3>{num()}. Acceptable use</h3>
        <p>
          You agree not to misuse the Service, including by attempting unauthorized access;
          interfering with the Service; reverse engineering except where permitted by law; using
          the Service to violate law or third-party rights; uploading unlawful, infringing, or
          harmful content; or reselling the Service except as we expressly allow in writing.
        </p>
      </section>

      <section>
        <h3>{num()}. Third-party services</h3>
        {alpha ? (
          <p>
            The Service may interoperate with Google and other third parties. Your use of those
            services is subject to their terms and privacy policies. Advantage is not responsible for
            third-party services, outages, API changes, or account suspensions outside our control.
          </p>
        ) : (
          <p>
            Advantage is not responsible for third-party services, outages, API changes, or account
            suspensions outside our control.
          </p>
        )}
      </section>

      <section>
        <h3>{num()}. Intellectual property</h3>
        <p>
          Advantage and its licensors own the Service, software, branding, and documentation. These
          Terms do not transfer ownership of Advantage IP to you. Feedback you provide may be used
          by us without obligation to you.
        </p>
      </section>

      <section>
        <h3>{num()}. Disclaimer of warranties</h3>
        <p className="legal__caps">
          {alpha
            ? 'THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE.” TO THE MAXIMUM EXTENT PERMITTED BY LAW, ADVANTAGE DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, OR THAT CLOUD-DEPENDENT FEATURES WILL REMAIN AVAILABLE IF A THIRD-PARTY PROVIDER CHANGES OR WITHDRAWS ACCESS.'
            : 'THE SERVICE IS PROVIDED “AS IS” AND “AS AVAILABLE.” TO THE MAXIMUM EXTENT PERMITTED BY LAW, ADVANTAGE DISCLAIMS ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED OR ERROR-FREE.'}
        </p>
      </section>

      <section>
        <h3>{num()}. Limitation of liability</h3>
        <p className="legal__caps">
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, ADVANTAGE WILL NOT BE LIABLE FOR INDIRECT,
          INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, OR FOR LOST PROFITS,
          LOST DATA, OR BUSINESS INTERRUPTION, EVEN IF ADVISED OF THE POSSIBILITY. OUR TOTAL
          LIABILITY FOR CLAIMS ARISING OUT OF OR RELATED TO THE SERVICE WILL NOT EXCEED THE GREATER
          OF (A) AMOUNTS YOU PAID TO ADVANTAGE FOR THE SERVICE IN THE TWELVE (12) MONTHS BEFORE THE
          CLAIM OR (B) ONE HUNDRED U.S. DOLLARS (US $100). SOME JURISDICTIONS DO NOT ALLOW CERTAIN
          LIMITATIONS; IN THOSE CASES, OUR LIABILITY IS LIMITED TO THE FULLEST EXTENT PERMITTED.
        </p>
      </section>

      <section>
        <h3>{num()}. Indemnity</h3>
        <p>
          You will defend and indemnify Advantage and its officers, directors, and agents against
          claims arising from your content,{alpha ? ' your cloud accounts,' : ''} your misuse of the Service, or
          your violation of these Terms or applicable law.
        </p>
      </section>

      <section>
        <h3>{num()}. Suspension and termination</h3>
        <p>
          We may suspend or terminate access if you breach these Terms, if required by law, or if
          needed to protect the Service or others. You may stop using the Service at any time.
          Provisions that by nature should survive (including ownership, disclaimers, limitations,
          and indemnity) will survive termination.
        </p>
      </section>

      <section>
        <h3>{num()}. Changes</h3>
        <p>
          We may modify the Service and these Terms. We will update the “Last updated” date when
          Terms change. Material changes may be communicated via the site or email if we have an
          address for you. Continued use after changes become effective constitutes acceptance,
          except where law requires otherwise.
        </p>
      </section>

      <section>
        <h3>{num()}. Governing law</h3>
        <p>
          These Terms are governed by the laws of the State of Georgia, USA, excluding
          conflict-of-law rules, unless mandatory local law provides otherwise. Courts located in
          Georgia will have exclusive jurisdiction over disputes, except where prohibited.
        </p>
      </section>

      <section>
        <h3>{num()}. Miscellaneous</h3>
        <p>
          These Terms and the <Link to="/privacy">Privacy Policy</Link> are the entire agreement
          regarding the Service. If any provision is unenforceable, the remainder stays in effect.
          Failure to enforce a provision is not a waiver. You may not assign these Terms without
          our consent; we may assign them in connection with a reorganization or sale.
        </p>
      </section>

      {alpha && (
        <section id="practical-benchmarks">
          <h3>{num()}. Practical Benchmarks</h3>
          <p>{PRACTICAL_BENCHMARKS_TERMS}</p>
        </section>
      )}

      <section>
        <h3>{num()}. Contact</h3>
        <LegalContact address={alpha ? undefined : LEGAL_CONTACT_ADDRESS} />
      </section>
    </LegalPage>
  );
}
