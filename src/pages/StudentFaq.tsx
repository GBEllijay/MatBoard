import { FAQ_ENTRIES } from '../lib/faq';
import { FAQ_ALPHA_ENTRIES } from '../lib/faqAlpha';
import { StudentMarks, useStudentPath } from './student/chrome';
import { FaqBoard } from './Faq';
import { faqHref } from '../lib/faq';

const WELCOME =
  'Welcome. If you already train, start with the belt you wear now. A full promotion history is optional, and a small number of logged hours is not your lifetime on the mat.';

/** Student Edition FAQ. Loads the alpha entries in their own chunk, off the public page. */
export function StudentFaqPage() {
  const to = useStudentPath();
  return (
    <main className="faq-page">
      <StudentMarks />
      <FaqBoard to={(path) => faqHref(path, true)} entries={[...FAQ_ALPHA_ENTRIES, ...FAQ_ENTRIES]} lead={WELCOME} />
    </main>
  );
}
