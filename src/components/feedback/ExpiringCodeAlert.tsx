import { requirementValidationMessage } from "../../domain/requirementValidations";
import { requirementText } from "../../domain/requirementContent";
import type { ReactNode } from "react";
import { Alert, Link } from "@mui/material";

type ExpiringCodeAlertProps = {
  secondsLeft: number;
  disabled?: boolean;
  kind: "link" | "code";
  onResend: () => void;
  children?: ReactNode;
  activeIcon?: ReactNode;
  confirmationMessage?: ReactNode;
  showConfirmation?: boolean;
};

/** Shared active/expired/resend alert for resume links and verification codes. */
export default function ExpiringCodeAlert({
  secondsLeft,
  disabled = false,
  kind,
  onResend,
  children,
  activeIcon,
  confirmationMessage,
  showConfirmation = false,
}: ExpiringCodeAlertProps) {
  if (secondsLeft === 0) {
    return (
      <Alert severity="error">
        {kind === "code" ? requirementValidationMessage("resume-code-active") :
          `${requirementText("application.ui.your")}${requirementText("application.ui.secure-link")} ${requirementText("application.ui.has-expired")}`}{" "}
        <Link
          component="button"
          type="button"
          disabled={disabled}
          onClick={(event) => {
            event.preventDefault();
            onResend();
          }}
          sx={{ fontSize: "inherit", verticalAlign: "baseline" }}
        >
          {requirementText(kind === 'link' ? 'resume.feedback.resend-link' : 'resume.feedback.resend-code')}
        </Link>
      </Alert>
    );
  }

  if (showConfirmation && confirmationMessage) {
    return <Alert severity="success">{confirmationMessage}</Alert>;
  }

  return children ? (
    <Alert severity="success" icon={activeIcon}>
      {children}
    </Alert>
  ) : null;
}
