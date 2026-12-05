import { useLocation, useSearchParams } from 'react-router-dom';
import { COACH_UNLIMITED_PATH, SUITE_FROM, UNLIMITED_FROM, WHITE_BOARD_FROM, withHubFrom, withSuiteFrom } from '../lib/productNames';
import { isWhiteBoardOrigin, WHITE_BRACKETS_PATH } from '../lib/bracketRosterStore';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';

/** Suite hub visits keep the mat theme and return to `/suite`. White visits stay on `/white`. */
export function useSuiteOrigin() {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const from = searchParams.get('from');
  const fromSuite = from === SUITE_FROM;
  const fromUnlimited = from === UNLIMITED_FROM;
  const fromWhite = isWhiteBoardOrigin(pathname, from);
  return {
    fromSuite,
    fromUnlimited,
    fromWhite,
    homePath:
      IOS_WHITE_BUNDLE
        ? '/white'
        : fromSuite
          ? '/suite'
          : fromUnlimited
            ? COACH_UNLIMITED_PATH
            : '/white',
    withFrom(path: string) {
      if (IOS_WHITE_BUNDLE || fromWhite) {
        if (path === '/tournament' || path.startsWith('/tournament?')) return WHITE_BRACKETS_PATH;
        return withHubFrom(path, WHITE_BOARD_FROM);
      }
      if (fromUnlimited && !fromSuite) return withHubFrom(path, UNLIMITED_FROM);
      return withSuiteFrom(path, fromSuite);
    },
  };
}
