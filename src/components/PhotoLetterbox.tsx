/**
 * Full-bleed uploaded photo.
 *
 * Same two layers as the Pro Shop / gallery screensaver (`.saver__fill` and
 * `.saver__img` in Screensaver.tsx): a slightly enlarged, blurred copy of the
 * picture fills the letterbox with that picture's own colors, and the sharp
 * photo sits on top, contained and centered, so the whole image stays visible
 * in portrait, landscape, on a phone, and on a TV.
 */
export function PhotoLetterbox({
  src,
  className,
  customSkin = false,
}: {
  src: string;
  className: string;
  /** Marks an uploaded skin, as opposed to the round-timer background photo. */
  customSkin?: boolean;
}) {
  return (
    <div className={className} data-custom-skin-bg={customSkin ? '' : undefined} aria-hidden="true">
      <img className="photo-fit__fill" src={src} alt="" draggable={false} />
      <img className="photo-fit__photo" src={src} alt="" draggable={false} />
    </div>
  );
}
