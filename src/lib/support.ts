/**
 * Change history:
 * - 2026-12-12: Shared donation details for the Support page and the About panel, so both show the same Ko-fi link
 *   and summary.
 * - 2026-12-12: About summary set to the approved short wording, followed by a "Learn more" link.
 * - 2026-12-12: Set KOFI_URL to the confirmed Ko-fi page (ko-fi.com/idealea) and enabled SHOW_KOFI_BUTTON.
 */

// Set to true once KOFI_URL is the real Ko-fi page; hides the Support on Ko-fi button when false.
export const SHOW_KOFI_BUTTON = true;

export const KOFI_URL = "https://ko-fi.com/idealea";

// Short summary shown in the About panel, followed by a "Learn more" link to /support.
export const SUPPORT_SUMMARY = "studylea is free to use. If you find studylea useful, consider making a voluntary contribution to support its continued operation and development.";
