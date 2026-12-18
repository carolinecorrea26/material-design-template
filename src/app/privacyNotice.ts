export const openPrivacyNoticeEvent = "app:open-privacy-notice";
export const privacyNoticeContentId = "footer-privacy-print";

export function openPrivacyNoticeModal() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(openPrivacyNoticeEvent));
}
