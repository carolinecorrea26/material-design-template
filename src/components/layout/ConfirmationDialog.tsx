import type { ReactNode } from "react";
import { DialogContentText } from "@mui/material";
import AppModal from "./AppModal";

type ConfirmationDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmColor?: "primary" | "error";
  maxWidth?: number;
  minHeight?: string;
  onConfirm: () => void;
};

export default function ConfirmationDialog({
  open,
  onClose,
  title,
  message,
  confirmLabel = "Yes",
  cancelLabel = "Cancel",
  confirmColor = "primary",
  maxWidth = 480,
  minHeight = "auto",
  onConfirm,
}: ConfirmationDialogProps) {
  return (
    <AppModal
      open={open}
      onClose={onClose}
      maxWidth={maxWidth}
      minHeight={minHeight}
      title={title}
      role="alertdialog"
      actions={[
        {
          label: confirmLabel,
          onClick: onConfirm,
          variant: "contained",
          color: confirmColor,
        },
        {
          label: cancelLabel,
          onClick: onClose,
          variant: "text",
        },
      ]}
    >
      <DialogContentText>{message}</DialogContentText>
    </AppModal>
  );
}
