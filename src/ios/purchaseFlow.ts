/**
 * The state machine behind the iPhone Buy page.
 *
 * Nothing here gives up on Apple. A purchase waits for as long as the person and Apple take
 * (Face ID, a password, a slow sandbox, a parent's Ask to Buy). Restore shows a soft
 * "Still checking with Apple" after a while and keeps waiting. The only failures are a real
 * error from StoreKit, which always reads the same plain line.
 */

export type PurchaseResultLike = {
  ok?: boolean;
  entitled?: boolean;
  cancelled?: boolean;
  pending?: boolean;
  status?: string;
  productId?: string;
  displayPrice?: string;
  error?: string;
};

export type RestoreResultLike = {
  ok?: boolean;
  entitled?: boolean;
  cancelled?: boolean;
  skippedStoreKit?: boolean;
  productId?: string;
  error?: string;
};

export type PurchaseOutcome = 'success' | 'cancelled' | 'pending' | 'busy' | 'error';
export type RestoreOutcome = 'restored' | 'none' | 'cancelled' | 'unavailable' | 'error';

/** After this long a Restore says "Still checking with Apple…". It never fails the Restore. */
export const RESTORE_SOFT_NOTICE_MS = 20000;

export function classifyPurchase(result: PurchaseResultLike | null | undefined): PurchaseOutcome {
  if (!result) return 'error';
  if (result.status === 'busy') return 'busy';
  if (result.entitled && (result.ok ?? true)) return 'success';
  if (result.cancelled) return 'cancelled';
  if (result.pending) return 'pending';
  return 'error';
}

export function classifyRestore(result: RestoreResultLike | null | undefined): RestoreOutcome {
  if (!result) return 'error';
  if (result.skippedStoreKit) return 'unavailable';
  if (result.cancelled) return 'cancelled';
  if (!result.ok) return 'error';
  return result.entitled ? 'restored' : 'none';
}

export type BuyNotice =
  | 'none'
  | 'waitingForApproval'
  | 'stillChecking'
  | 'restored'
  | 'noPurchases'
  | 'unavailable'
  | 'couldntReachApple';

export type BuyUi = {
  /** What is in flight. Every button is disabled while this is not "none". */
  busy: 'none' | 'purchase' | 'restore';
  /** The product id whose button reads "Waiting for Apple…". */
  waitingProductId: string;
  notice: BuyNotice;
};

export const INITIAL_BUY_UI: BuyUi = { busy: 'none', waitingProductId: '', notice: 'none' };

export type BuyAction =
  | { type: 'purchaseStart'; productId: string }
  | { type: 'purchaseDone'; outcome: PurchaseOutcome }
  | { type: 'restoreStart' }
  | { type: 'restoreSoftNotice' }
  | { type: 'restoreDone'; outcome: RestoreOutcome }
  /** Apple unlocked it on its own: Ask to Buy approved, a late purchase, an offer code. */
  | { type: 'entitled' };

export function reduceBuy(state: BuyUi, action: BuyAction): BuyUi {
  switch (action.type) {
    case 'purchaseStart':
      if (state.busy !== 'none') return state;
      return { busy: 'purchase', waitingProductId: action.productId, notice: 'none' };
    case 'purchaseDone': {
      const idle: BuyUi = { busy: 'none', waitingProductId: '', notice: 'none' };
      if (action.outcome === 'pending') return { ...idle, notice: 'waitingForApproval' };
      if (action.outcome === 'error') return { ...idle, notice: 'couldntReachApple' };
      // success, cancelled and busy return quietly to normal.
      return idle;
    }
    case 'restoreStart':
      if (state.busy !== 'none') return state;
      return { busy: 'restore', waitingProductId: '', notice: 'none' };
    case 'restoreSoftNotice':
      if (state.busy !== 'restore') return state;
      return { ...state, notice: 'stillChecking' };
    case 'restoreDone': {
      const idle: BuyUi = { busy: 'none', waitingProductId: '', notice: 'none' };
      if (action.outcome === 'restored') return { ...idle, notice: 'restored' };
      if (action.outcome === 'none') return { ...idle, notice: 'noPurchases' };
      if (action.outcome === 'unavailable') return { ...idle, notice: 'unavailable' };
      if (action.outcome === 'error') return { ...idle, notice: 'couldntReachApple' };
      return idle;
    }
    case 'entitled':
      // Do not clear a purchase that is still waiting on the sheet. Only drop stale notices.
      return { ...state, notice: state.notice === 'waitingForApproval' || state.notice === 'stillChecking' ? 'none' : state.notice };
    default:
      return state;
  }
}

export type Timers = {
  set: (handler: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

const realTimers: Timers = {
  set: (handler, ms) => setTimeout(handler, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** Runs one purchase. Never rejects and never times out. */
export async function runPurchase<R extends PurchaseResultLike>(
  productId: string,
  call: () => Promise<R>,
  dispatch: (action: BuyAction) => void,
): Promise<{ outcome: PurchaseOutcome; result: R | null }> {
  dispatch({ type: 'purchaseStart', productId });
  let result: R | null = null;
  try {
    result = await call();
  } catch {
    result = null;
  }
  const outcome = classifyPurchase(result);
  dispatch({ type: 'purchaseDone', outcome });
  return { outcome, result };
}

/** Runs one Restore. After the soft-notice delay it says so and keeps waiting. Never times out. */
export async function runRestore<R extends RestoreResultLike>(
  call: () => Promise<R>,
  dispatch: (action: BuyAction) => void,
  options: { softNoticeMs?: number; timers?: Timers } = {},
): Promise<{ outcome: RestoreOutcome; result: R | null }> {
  const timers = options.timers ?? realTimers;
  dispatch({ type: 'restoreStart' });
  const soft = timers.set(() => dispatch({ type: 'restoreSoftNotice' }), options.softNoticeMs ?? RESTORE_SOFT_NOTICE_MS);
  let result: R | null = null;
  try {
    result = await call();
  } catch {
    result = null;
  } finally {
    timers.clear(soft);
  }
  const outcome = classifyRestore(result);
  dispatch({ type: 'restoreDone', outcome });
  return { outcome, result };
}

/**
 * Prices are cosmetic. When Apple's product list comes back empty the page keeps its built-in
 * $19.99 and $1.99 and asks again a few times. It never shows an error for this.
 */
export const PRICE_RETRY_DELAYS_MS = [2000, 5000, 12000] as const;

export async function loadEntitlementWithPriceRetry<T extends { displayPrice: string; monthlyDisplayPrice: string; skippedStoreKit?: boolean }>(
  load: () => Promise<T>,
  onResult: (result: T) => void,
  options: { delays?: readonly number[]; isLive?: () => boolean; wait?: (ms: number) => Promise<void> } = {},
): Promise<void> {
  const delays = options.delays ?? PRICE_RETRY_DELAYS_MS;
  const isLive = options.isLive ?? (() => true);
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    if (!isLive()) return;
    let result: T | null = null;
    try {
      result = await load();
    } catch {
      result = null;
    }
    if (!isLive()) return;
    if (result) {
      onResult(result);
      if (result.skippedStoreKit || (result.displayPrice && result.monthlyDisplayPrice)) return;
    }
    if (attempt < delays.length) await wait(delays[attempt]);
  }
}
