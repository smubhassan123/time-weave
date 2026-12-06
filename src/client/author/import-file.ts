import { IMPORT_LIMITS } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.workspace.import;

export type ImportFileText =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string };

/**
 * A file read as text in the browser, within the import's limits (nothing is uploaded as a file:
 * the text is sent in the request). Every place a file is chosen for an import reads it here.
 */
export async function readImportText(file: File): Promise<ImportFileText> {
  // A character is at most four bytes, so a bigger file cannot fit and is not read at all.
  if (file.size > IMPORT_LIMITS.maxTextLength * 4) {
    return { ok: false, message: text.tooLarge };
  }
  const contents = await file.text().catch(() => null);
  if (contents === null) {
    return { ok: false, message: text.unreadable };
  }
  return contents.length > IMPORT_LIMITS.maxTextLength
    ? { ok: false, message: text.tooLarge }
    : { ok: true, text: contents };
}
