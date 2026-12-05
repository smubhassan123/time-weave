export const BACKUPS_DIRECTORY: string;
export const DUMP_FILES: { roles: string; schema: string; data: string };
export const MANIFEST_FILE: string;
export const ATTACHMENTS_DIRECTORY: string;

export function backupFolderName(now: number): string;

export interface DumpRun {
  file: string;
  args: string[];
}

export function dumpPlan(databaseUrl: string): DumpRun[];
export function describeDatabase(databaseUrl: string): string;
export function objectPath(key: string): string | null;
export function objectContentType(key: string): string;
export function keyOfObjectPath(path: string): string | null;
