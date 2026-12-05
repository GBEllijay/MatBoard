import { useLocation } from 'react-router-dom';
import { useCoachUnlocked } from './useCoachUnlocked';
import { useProUnlocked } from './useProUnlocked';
import { useCurrentSeat } from '../components/SeatSessionBar';
import { isLiveSeat } from '../lib/instructorSeats';
import { submenuBackTarget, type SubmenuNavInput } from '../lib/submenuNav';
import { IOS_WHITE_BUNDLE } from '../lib/iosBundleFlag';

/** One-level back target for the page on screen. */
export function useSubmenuBack(
  options?: Pick<SubmenuNavInput, 'detailOpen' | 'unlimited'>,
): string | null {
  const { pathname, search } = useLocation();
  const seat = useCurrentSeat();
  const proUnlocked = useProUnlocked();
  const coachUnlocked = useCoachUnlocked();
  if (IOS_WHITE_BUNDLE) {
    return submenuBackTarget({
      pathname,
      search,
      detailOpen: options?.detailOpen,
      unlimited: options?.unlimited,
    });
  }
  return submenuBackTarget({
    pathname,
    search,
    proUnlocked,
    coachUnlocked,
    seated: seat ? isLiveSeat(seat) : false,
    detailOpen: options?.detailOpen,
    unlimited: options?.unlimited,
  });
}
