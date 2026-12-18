/*
 * Change history
 * - 2026-12-14: Removed ensureTopicDisclaimer and its context type; generation no longer inserts a disclaimer paragraph.
 * - 2026-12-14: Added isDisclaimerParagraph so enhancement can recognise a saved disclaimer paragraph and keep it out of the prompt.
 * - 2026-12-14: Standardized every lesson on one general educational disclaimer; removed topic-specific classification.
 * - 2026-12-14: Added topic-aware health and financial disclaimers for generated and existing lesson content.
 *
 * Shared disclaimer text and the helper that recognises saved disclaimer paragraphs in older lessons.
 * The text is intentionally fixed so legal wording is never weakened or rewritten by a model.
 */

export const GENERAL_DISCLAIMER = `**Educational Disclaimer**

Lessons are provided for general educational and informational purposes only. Learners should use their own judgement and verify important information against reliable sources where appropriate.`;

/** True when a paragraph is a saved disclaimer heading block (general or topic-specific). */
export function isDisclaimerParagraph(paragraph: string): boolean {
  return /^\*\*(Health|Financial|Legal|Emergency and Safety|Educational) Disclaimer\*\*/i.test(paragraph.trim());
}
