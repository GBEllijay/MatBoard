import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import {
  APP_STORE_DOCS,
  APP_STORE_FAQ,
  APP_STORE_PRIVACY,
  APP_STORE_PUBLISHED_TITLES,
  APP_STORE_SUPPORT,
  APP_STORE_SUPPORT_EMAIL,
  APP_STORE_TERMS,
  appStoreLegalCanonical,
  isPublishedAppStoreLegalPath,
  legalDocUpdated,
  splitTrailingPunctuation,
  type LegalBlock,
  type LegalDoc,
} from '../lib/appStoreLegal';
import './appStoreLegal.css';
import { useTranslation } from 'react-i18next';
import { t, tx } from '../i18n/t.ts';


const ROBOTS_CONTENT = 'noindex, nofollow';

function useAppStoreLegalMeta(doc: LegalDoc) {
  const path = doc.path;
  const published = isPublishedAppStoreLegalPath(path);
  const pageTitle = isPublishedAppStoreLegalPath(path)
    ? APP_STORE_PUBLISHED_TITLES[path]
    : `${doc.title} — Advantage BJJ Scoreboard`;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = pageTitle;

    const owned: HTMLElement[] = [];
    if (isPublishedAppStoreLegalPath(path)) {
      const link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      link.setAttribute('href', appStoreLegalCanonical(path));
      document.head.appendChild(link);
      owned.push(link);
    } else {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      meta.setAttribute('content', ROBOTS_CONTENT);
      document.head.appendChild(meta);
      owned.push(meta);
    }

    return () => {
      document.title = previousTitle;
      for (const el of owned) el.remove();
    };
  }, [doc.path, pageTitle, published]);
}

function linkify(text: string) {
  const parts = text.split(/(https:\/\/[^\s)]+|advantageappllc@gmail\.com)/g);
  return parts.map((part, index) => {
    if (part === APP_STORE_SUPPORT_EMAIL) {
      return (
        <a key={index} href={`mailto:${APP_STORE_SUPPORT_EMAIL}`}>
          {part}
        </a>
      );
    }
    if (part.startsWith('https://')) {
      const { href, tail } = splitTrailingPunctuation(part);
      return (
        <span key={index}>
          <a href={href} rel="noopener noreferrer">
            {href}
          </a>
          {tail}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

function blockCopy(block: Extract<LegalBlock, { type: 'p' | 'pending' }>): string {
  if (block.type === 'p' && block.textKey) return t(block.textKey);
  return block.text;
}

function Block({ block }: { block: LegalBlock }) {
  if (block.type === 'ul') {
    return (
      <ul>
        {block.items.map((item) => (
          <li key={item}>{linkify(item)}</li>
        ))}
      </ul>
    );
  }
  // No current doc uses pending blocks. If one appears, show the text only, with no review banner.
  if (block.type === 'pending') {
    return <p>{linkify(block.text)}</p>;
  }
  return <p>{linkify(blockCopy(block))}</p>;
}

function LegalKicker({ text }: { text: string }) {
  const lines = text.split('\n');
  return lines.map((line, index) => (
    <span key={index}>
      {index > 0 ? <br /> : null}
      {line}
    </span>
  ));
}

function AppStoreLegalPage({ doc }: { doc: LegalDoc }) {
  useAppStoreLegalMeta(doc);
  useTranslation();
  const updated = legalDocUpdated(doc);

  return (
    <main className="home home--legal app-store-legal">
      <div className="home__inner">
        <HomeMark tagline={<LegalKicker text={doc.kicker} />} />
        <article className="legal">
          <header className="legal__header">
            <h2>{doc.title}</h2>
            <p className="legal__updated">{t('common:lastUpdated')}{tx(updated)}</p>
            <p className="legal__related">
              {doc.related.map((item, index) => (
                <span key={item.to}>
                  {index > 0 ? ' · ' : null}
                  <Link to={item.to}>{tx(item.label)}</Link>
                </span>
              ))}
            </p>
          </header>
          {doc.sections.map((section) => (
            <section key={section.heading}>
              <h3>{section.headingKey ? t(section.headingKey) : section.heading}</h3>
              {section.blocks.map((block, index) => (
                <Block key={`${section.heading}-${index}`} block={block} />
              ))}
            </section>
          ))}
          <nav className="legal__actions" aria-label={t('common:appStoreLegalPages')}>
            {doc.related.map((item) => (
              <Link key={item.to} className="btn btn--ghost" to={item.to}>
                {tx(item.label)}
              </Link>
            ))}
          </nav>
        </article>
      </div>
    </main>
  );
}

export function AppStoreTermsPage() {
  return <AppStoreLegalPage doc={APP_STORE_TERMS} />;
}

export function AppStorePrivacyPage() {
  return <AppStoreLegalPage doc={APP_STORE_PRIVACY} />;
}

export function AppStoreFaqPage() {
  return <AppStoreLegalPage doc={APP_STORE_FAQ} />;
}

export function AppStoreSupportPage() {
  return <AppStoreLegalPage doc={APP_STORE_SUPPORT} />;
}

export const APP_STORE_LEGAL_PAGES = APP_STORE_DOCS;
