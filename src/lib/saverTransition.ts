import { folderUsesEventSlides, type FolderId } from './photoStore.ts';

/** Crossfade duration for photo-to-photo transitions in the Media Gallery slideshow. */
export const SAVER_CROSSFADE_MS = 450;

export type SaverPhotoTarget = {
  id: string;
  folderId: FolderId;
  src: string;
  altFrame: boolean;
  caption?: string;
  tall: boolean;
};

export type SaverPhotoLayer = SaverPhotoTarget & {
  /** Stable React key kept when a layer promotes from entering -> base so it never remounts. */
  instanceKey: string;
  role: 'base' | 'entering';
};

export type DecodedImageInfo = {
  naturalWidth: number;
  naturalHeight: number;
};

export function isTallEventPhoto(folderId: FolderId, naturalWidth: number, naturalHeight: number): boolean {
  return folderUsesEventSlides(folderId) && naturalHeight > naturalWidth;
}

/**
 * Push a decoded photo onto the double-buffered stage.
 * - First photo enters directly as the opaque base layer.
 * - Subsequent photos enter on top at opacity 0 -> 1 while the previous photo stays
 *   fully opaque underneath, so combined opacity is always 100% (no black flash or
 *   background bleed) and at most two layers exist at once.
 */
export function pushReadyPhotoLayer(
  layers: readonly SaverPhotoLayer[],
  next: SaverPhotoTarget,
  seq: number,
): SaverPhotoLayer[] {
  if (layers.length === 0) {
    return [{ ...next, instanceKey: `${next.id}#${seq}`, role: 'base' }];
  }
  const top = layers[layers.length - 1];
  if (top.id === next.id && top.src === next.src) {
    if (
      top.caption === next.caption &&
      top.tall === next.tall &&
      top.altFrame === next.altFrame &&
      top.folderId === next.folderId
    ) {
      return layers as SaverPhotoLayer[];
    }
    return [
      ...layers.slice(0, -1),
      { ...top, caption: next.caption, tall: next.tall, altFrame: next.altFrame, folderId: next.folderId },
    ];
  }
  const base: SaverPhotoLayer = top.role === 'base' ? top : { ...top, role: 'base' };
  const entering: SaverPhotoLayer = { ...next, instanceKey: `${next.id}#${seq}`, role: 'entering' };
  return [base, entering];
}

/**
 * Promote the finished entering layer to the sole base layer while preserving its
 * instanceKey so React does not remount the DOM node or reset its Ken Burns motion.
 */
export function settlePhotoLayers(
  layers: readonly SaverPhotoLayer[],
  enteringKey: string,
): SaverPhotoLayer[] {
  if (layers.length <= 1) return layers as SaverPhotoLayer[];
  const top = layers[layers.length - 1];
  if (top.instanceKey !== enteringKey) return layers as SaverPhotoLayer[];
  return [{ ...top, role: 'base' }];
}

/** Drop any layer whose blob URL was revoked or replaced (for example, after deleting a photo). */
export function pruneStalePhotoLayers(
  layers: readonly SaverPhotoLayer[],
  srcById: Readonly<Record<string, string>>,
): SaverPhotoLayer[] {
  if (layers.length === 0) return layers as SaverPhotoLayer[];
  const kept = layers.filter((layer) => srcById[layer.id] === layer.src);
  if (kept.length === layers.length) return layers as SaverPhotoLayer[];
  if (kept.length === 1 && kept[0].role !== 'base') {
    return [{ ...kept[0], role: 'base' }];
  }
  return kept;
}

/** Preload and decode an image off-DOM before revealing it on the slideshow stage. */
export function preloadDecodedImage(src: string): {
  promise: Promise<DecodedImageInfo>;
  cancel: () => void;
} {
  let cancelled = false;
  let settled = false;
  let img: HTMLImageElement | null = typeof Image === 'undefined' ? null : new Image();

  const promise = new Promise<DecodedImageInfo>((resolve) => {
    const finish = () => {
      if (cancelled || settled) return;
      settled = true;
      resolve({
        naturalWidth: img?.naturalWidth ?? 0,
        naturalHeight: img?.naturalHeight ?? 0,
      });
    };

    if (!img) {
      finish();
      return;
    }

    const decodeAndFinish = () => {
      if (cancelled || settled) return;
      if (typeof img?.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };

    img.decoding = 'async';
    img.onload = decodeAndFinish;
    img.onerror = finish;
    img.src = src;

    if (img.complete && img.naturalWidth > 0) {
      decodeAndFinish();
    }
  });

  return {
    promise,
    cancel: () => {
      cancelled = true;
      if (img) {
        img.onload = null;
        img.onerror = null;
        img = null;
      }
    },
  };
}
