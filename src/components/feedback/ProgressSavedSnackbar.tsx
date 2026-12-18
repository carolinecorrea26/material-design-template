import AppSnackbar from "./AppSnackbar";
import { requirementText } from '../../domain/requirementContent';

type ProgressSavedSnackbarProps = {
  open: boolean;
  onClose: () => void;
};

export default function ProgressSavedSnackbar({
  open,
  onClose,
}: ProgressSavedSnackbarProps) {
  return (
    <AppSnackbar
      open={open}
      onClose={onClose}
      message={requirementText('recovery.progress-saved')}
      severity="success"
      autoHideDuration={2000}
    />
  );
}
