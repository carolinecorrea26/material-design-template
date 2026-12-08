import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Typography } from "@mui/material";
import AppModal, { type AppModalAction } from "./AppModal";

/**
 * AppModal is the base dialog primitive underneath ConfirmationDialog and
 * SendApplicationDialog (see Overlays/ConfirmationDialog,
 * Overlays/SendApplicationDialog) — fullScreen below md, a configurable
 * maxWidth on desktop, and a role prop for switching between "dialog" and
 * "alertdialog" semantics.
 */
const meta = {
  id: "overlays-appmodal",
  title: "Components/Feedback and overlays/Dialogs and drawers/Containers/Modal",
  component: AppModal,
  parameters: { docs: { description: { component: "Displays a focused dialog with primary and secondary actions." } }, layout: "centered" },
} satisfies Meta<typeof AppModal>;

export default meta;

function ModalDemo({
  children,
  actions,
  ...props
}: Omit<React.ComponentProps<typeof AppModal>, "open" | "onClose" | "children" | "actions"> & {
  children?: React.ReactNode;
  actions?: Omit<AppModalAction, 'onClick'>[];
}) {
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  return (
    <>
      {!open && <Button variant="outlined" onClick={() => setOpen(true)}>Reopen dialog</Button>}
      <AppModal {...props} open={open} onClose={close} actions={actions?.map(action => ({ ...action, onClick: close }))}>
        {children ?? (
          <Typography variant="body2" color="text.secondary">
            Modal content goes here.
          </Typography>
        )}
      </AppModal>
    </>
  );
}

export const Default: StoryObj = {
  render: () => <ModalDemo title="Modal title" />,
};

export const SingleAction: StoryObj = {
  name: "Single action (Dismiss)",
  render: () => (
    <ModalDemo
      title="Terms of use"
      actions={[{ label: "Dismiss" }]}
    />
  ),
};

export const NoCloseIcon: StoryObj = {
  name: "showCloseIcon={false}",
  render: () => (
    <ModalDemo
      title="No close icon"
      showCloseIcon={false}
      minHeight="auto"
      maxWidth={480}
      actions={[{ label: "OK" }]}
    />
  ),
  parameters: {
    docs: {
      description: {
        story:
          "OK dismisses the dialog when the title-bar close icon is hidden.",
      },
    },
  },
};
