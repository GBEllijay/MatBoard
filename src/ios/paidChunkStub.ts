/** iOS build stand-in. Paid edition chunks are not part of the White bundle. */
export const PAID_CHUNK_FILES: Record<string, string> = {};

export function armPaidChunkRequest(): void {}

export function clearPaidCookie(): void {}

export function paidChunkLabel(): string {
  return '';
}

export function preparePaidImport(): null {
  return null;
}

export async function clearPaidScreens(): Promise<void> {}

export async function clearPaidChunkCache(): Promise<void> {}

export async function syncPaidChunkCache(): Promise<void> {}

export async function prefetchStoredPaidChunks(): Promise<void> {}
