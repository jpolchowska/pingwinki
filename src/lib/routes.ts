/** Record IDs contain characters like ":", so links encode them. A broken code is kept as is. */
export function decodeRouteParam(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
