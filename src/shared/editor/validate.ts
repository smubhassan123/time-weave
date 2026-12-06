import { z } from 'zod';

import { RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';

import type { RichTextField } from './extensions';
import { isRegisteredVersion, RICH_TEXT_DOC_SCHEMAS } from './schema-versions';

/** A stored rich-text field: a document and the schema version it was written under. */
export interface RichTextValue<F extends RichTextField> {
  schemaVersion: number;
  /** Parsed as the current version's schema, which holds every document of an older version. */
  doc: z.infer<(typeof RICH_TEXT_DOC_SCHEMAS)[typeof RICH_TEXT_SCHEMA_VERSION][F]>;
}

export interface RichTextIssue {
  path: PropertyKey[];
  message: string;
}

export type RichTextResult<F extends RichTextField> =
  { ok: true; value: RichTextValue<F> } | { ok: false; issues: RichTextIssue[] };

const envelopeSchema = z.strictObject({ schemaVersion: z.int(), doc: z.unknown() });

function fail<F extends RichTextField>(issues: RichTextIssue[]): RichTextResult<F> {
  return { ok: false, issues };
}

/**
 * Parses a stored field of any registered schema version, for reading and rendering. The
 * document must match the field's schema for that version: a tool the field does not offer, an
 * unknown node or attribute, raw HTML, and a link are all rejected.
 */
export function parseRichTextField<F extends RichTextField>(
  field: F,
  value: unknown,
): RichTextResult<F> {
  const envelope = envelopeSchema.safeParse(value);
  if (!envelope.success) {
    return fail(envelope.error.issues.map(({ path, message }) => ({ path, message })));
  }
  const { schemaVersion, doc } = envelope.data;
  if (!isRegisteredVersion(schemaVersion)) {
    return fail([
      {
        path: ['schemaVersion'],
        message: `Unknown rich-text schema version ${String(schemaVersion)}`,
      },
    ]);
  }
  const parsed = RICH_TEXT_DOC_SCHEMAS[schemaVersion][field].safeParse(doc);
  if (!parsed.success) {
    return fail(
      parsed.error.issues.map(({ path, message }) => ({ path: ['doc', ...path], message })),
    );
  }
  return { ok: true, value: { schemaVersion, doc: parsed.data } as RichTextValue<F> };
}

/** The check on every save: {@link parseRichTextField}, and the version must be the current one. */
export function validateRichTextField<F extends RichTextField>(
  field: F,
  value: unknown,
): RichTextResult<F> {
  const result = parseRichTextField(field, value);
  if (result.ok && result.value.schemaVersion !== RICH_TEXT_SCHEMA_VERSION) {
    return fail([
      {
        path: ['schemaVersion'],
        message: `New saves use rich-text schema version ${String(RICH_TEXT_SCHEMA_VERSION)}`,
      },
    ]);
  }
  return result;
}
