/**
 * What just happened.
 *
 * A resolved item leaves the queue, so without this the only feedback for a
 * change is that a row disappeared. The summary comes from the store's own
 * mutation result, which states the consequence ("1 kg bought puts 450 g on
 * the plate") rather than "Saved".
 */
export function Flash({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="flash" role="status">
      <span className="tick">&#10003;</span>
      <span>{message}</span>
    </div>
  );
}

/** Next 15 hands searchParams in as a promise. */
export async function flashFrom(
  searchParams: Promise<Record<string, string | string[] | undefined>> | undefined,
): Promise<string | undefined> {
  if (!searchParams) return undefined;
  const params = await searchParams;
  const done = params['done'];
  return typeof done === 'string' ? done : undefined;
}
