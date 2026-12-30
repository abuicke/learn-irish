export const FADA_CHARS = ['á', 'é', 'í', 'ó', 'ú', 'Á', 'É', 'Í', 'Ó', 'Ú'] as const;

const VOWEL_TO_FADA: Record<string, string> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú',
};

export interface CursorTextResult {
  value: string;
  cursorIndex: number;
  replaced: boolean;
}

/**
 * Inserts a character (such as a fada vowel) into an input value at the
 * current selection range and returns the updated value and new cursor position.
 */
export function insertAtCursor(
  currentValue: string,
  selectionStart: number,
  selectionEnd: number,
  textToInsert: string
): CursorTextResult {
  const safeStart = Math.max(0, Math.min(selectionStart, currentValue.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, currentValue.length));

  const before = currentValue.slice(0, safeStart);
  const after = currentValue.slice(safeEnd);
  const value = `${before}${textToInsert}${after}`;

  return {
    value,
    cursorIndex: safeStart + textToInsert.length,
    replaced: true,
  };
}

function convertSegmentShorthand(segment: string): string {
  return segment.replace(/([aeiouAEIOU])['’]/g, (_match, vowel: string) => {
    return VOWEL_TO_FADA[vowel] ?? _match;
  });
}

/**
 * Converts vowel + apostrophe sequences (a', e', i', o', u' and uppercase)
 * into Irish fada vowels (á, é, í, ó, ú) while preserving exact cursor position.
 */
export function applyApostropheShorthand(
  currentValue: string,
  cursorIndex: number = currentValue.length
): CursorTextResult {
  const safeCursor = Math.max(0, Math.min(cursorIndex, currentValue.length));
  const before = currentValue.slice(0, safeCursor);
  const after = currentValue.slice(safeCursor);

  const convertedBefore = convertSegmentShorthand(before);
  const convertedAfter = convertSegmentShorthand(after);
  const nextValue = `${convertedBefore}${convertedAfter}`;

  return {
    value: nextValue,
    cursorIndex: convertedBefore.length,
    replaced: nextValue !== currentValue,
  };
}
