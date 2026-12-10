import { alphaHomePath } from '../lib/alphaTesterNav';
import { useAlphaTesterAccess } from './useAlphaTesterAccess';

/** /products for an alpha tester (open door or live seat). / for everyone else. */
export function useAlphaHomePath(): '/' | '/products' {
  return alphaHomePath(useAlphaTesterAccess());
}
