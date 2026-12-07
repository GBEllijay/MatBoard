import { FAQ_ENTRIES } from '../lib/faq';
import { StudentMarks, useStudentPath } from './student/chrome';
import { FaqBoard } from './Faq';

/**
 * Student route for /student/faq.
 * Alpha answers live in src/lib/faqAlpha.ts and stay out of this file, so the
 * public site and the iOS bundle do not ship them.
 */
export function StudentFaqPage() {
  const to = useStudentPath();
  return (
    <main className="faq-page">
      <StudentMarks />
      <FaqBoard to={to} entries={FAQ_ENTRIES} />
    </main>
  );
}
