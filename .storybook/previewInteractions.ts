import { userEvent, waitFor, within } from 'storybook/test';

/** Open the real owner through its normal UI before presenting an overlay story. */
export const openOverlay = (name: string | RegExp | (() => string), role: 'button' | 'link' = 'button', index = 0) => async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  const screen = within(canvasElement.ownerDocument.body);
  const triggers = await waitFor(() => screen.getAllByRole(role, { name: typeof name === 'function' ? name() : name }));
  await userEvent.click(triggers[index]);
};
