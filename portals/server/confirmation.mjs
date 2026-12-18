/** A sandbox receipt can be recovered from a saved case after the browser session ends. */
export function sandboxConfirmationId(application) {
  return application.applicationNumber ?? `APP-${application.id.replaceAll('-', '').slice(0, 12).toUpperCase()}`;
}
