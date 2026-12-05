import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { HomeMark } from '../components/HomeMark';
import { readIosWhiteBuild } from '../lib/iosWhiteBuild';
import {
  APP_STORE_DOCS,
  APP_STORE_FAQ,
  APP_STORE_PRIVACY,
  APP_STORE_PUBLISHED_TITLES,
  APP_STORE_SUPPORT,
  APP_STORE_SUPPORT_EMAIL,
  APP_STORE_TERMS,
  APP_STORE_UPDATED,
  appStoreLegalCanonical,
  isPublishedAppStoreLegalPath,
  splitTrailingPunctuation,
  type LegalBlock,
  type LegalDoc,
} from '../lib/appStoreLegal';
import './appStoreLegal.css';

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

/** The website legal page keeps its sentence. The iOS app does not say "browser". */
function textForThisBuild(text: string): string {
  if (!readIosWhiteBuild()) return text;
  return text.replace(
    'open in the system browser. That is a page you chose to open, not a transfer of your roster to us.',
    'open the page you chose. That is not a transfer of your roster to us.',
  );
}

function linkify(text: string) {
  const shown = textForThisBuild(text);
  const parts = shown.split(/(https:\/\/[^\s)]+|advantageappllc@gmail\.com)/g);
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
  return <p>{linkify(block.text)}</p>;
}

function AppStoreLegalPage({ doc }: { doc: LegalDoc }) {
  useAppStoreLegalMeta(doc);

  return (
    <main className="home home--legal app-store-legal">
      <div className="home__inner">
        <HomeMark tagline={doc.kicker} />
        <article className="legal">
          <header className="legal__header">
            <h2>{doc.title}</h2>
            <p className="legal__updated">Last updated: {APP_STORE_UPDATED}</p>
            <p className="legal__related">
              {doc.related.map((item, index) => (
                <span key={item.to}>
                  {index > 0 ? ' · ' : null}
                  <Link to={item.to}>{item.label}</Link>
                </span>
              ))}
            </p>
          </header>
          {doc.sections.map((section) => (
            <section key={section.heading}>
              <h3>{section.heading}</h3>
              {section.blocks.map((block, index) => (
                <Block key={`${section.heading}-${index}`} block={block} />
              ))}
            </section>
          ))}
          <nav className="legal__actions" aria-label="App Store legal pages">
            {doc.related.map((item) => (
              <Link key={item.to} className="btn btn--ghost" to={item.to}>
                {item.label}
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
