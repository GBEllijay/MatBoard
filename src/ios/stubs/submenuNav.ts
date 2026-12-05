/** White iOS back targets. Other edition menus are not in this bundle. */

export const TIER_PICKER_PATH = '/white';

export type SubmenuNavInput = {
  pathname: string;
  search?: string;
  detailOpen?: boolean;
  proUnlocked?: boolean;
  coachUnlocked?: boolean;
  seated?: boolean;
  unlimited?: boolean;
};

export function preservesAppHomeQuery(): boolean {
  return false;
}

export function tierHomeHref(): string {
  return '/white';
}

export function submenuHomeTarget(): string {
  return '/white';
}

export function submenuBackTarget(input: SubmenuNavInput): string | null {
  const path = input.pathname;
  if (path === '/' || path === '/white' || path === '/buy') return null;
  return '/white';
}
