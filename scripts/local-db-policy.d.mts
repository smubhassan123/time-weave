export type LocalDbDecision = { run: true } | { run: false; reason: string };

export function isLocalUrl(value: string): boolean;

export function decideLocalDb(input: {
  skipFlag: string | undefined;
  supabaseUrl: string | undefined;
}): LocalDbDecision;

export function readDotenvValue(text: string, name: string): string | undefined;
