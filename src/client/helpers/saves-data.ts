/** Whether the browser says the reader wants to use less data (`navigator.connection.saveData`). */
export function savesData(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return connection?.saveData === true;
}
