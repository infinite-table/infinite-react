/*
 * The pattern the social card renderer (satori, in next/og) uses to tell
 * that a piece of text is an emoji. Keep the two the same: text that matches
 * here is text the renderer would download an image for, when no font has
 * it. ©, ® and ™ are emoji to the renderer too, but every font it uses has
 * them, so they stay.
 */
const EMOJI_CHAR = String.raw`\p{Emoji}(?:\p{EMod}|[\u{E0020}-\u{E007E}]+\u{E007F}|️?⃣?)`;
const EMOJI = new RegExp(
  String.raw`\p{RI}{2}|(?![#*\d](?!️?⃣))(?![©®™](?!️))${EMOJI_CHAR}(?:‍${EMOJI_CHAR})*`,
  'gu',
);

/** "📣 Infinite Table is Here 🎉" -> "Infinite Table is Here" */
export function stripEmoji(text: string) {
  return text.replace(EMOJI, '').replace(/\s+/g, ' ').trim();
}
