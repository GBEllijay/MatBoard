import { Sheet } from './Sheet';
import { t } from '../i18n/t.ts';


export const DELETE_PHOTO_SKIN_TITLE = 'Delete this photo skin?';
export const DELETE_BACKGROUND_PHOTO_TITLE = 'Delete this background photo?';

type Props = {
  open: boolean;
  title: string;
  body: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * In-app confirm for a photo skin or a timer background.
 * Styled with the same sheet, Cancel, and danger button as the rest of the app.
 */
export function PhotoDeleteConfirm({ open, title, body, onCancel, onConfirm }: Props) {
  return (
    <Sheet
      open={open}
      title={title}
      onClose={onCancel}
      portal
      stacked
      className="sheet--photo-delete"
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            {t('common:cancel')}</button>
          <button type="button" className="btn btn--danger" data-photo-delete-go="" onClick={onConfirm}>
            {t('common:delete')}</button>
        </>
      }
    >
      <p>{body}</p>
    </Sheet>
  );
}
