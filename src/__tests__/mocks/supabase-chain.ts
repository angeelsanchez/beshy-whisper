import { vi } from 'vitest';

export interface QueuedResult {
  readonly data?: unknown;
  readonly error?: unknown;
  readonly count?: number | null;
}

type Builder = Record<string, ReturnType<typeof vi.fn>> & PromiseLike<QueuedResult>;

const CHAIN_METHODS = ['select', 'eq', 'is', 'in', 'lt', 'lte', 'gt', 'gte', 'order', 'limit', 'insert', 'update', 'upsert', 'delete'] as const;

/**
 * Chainable Supabase query mock: every call to `from(table)` consumes the next
 * queued result for that table when the query is awaited (so `Promise.all`
 * consumes in array order), whether it ends in `.maybeSingle()`, `.single()`
 * or is awaited directly.
 */
export function createSupabaseChainMock() {
  const queues = new Map<string, QueuedResult[]>();
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];

  function next(table: string): QueuedResult {
    return queues.get(table)?.shift() ?? { data: null, error: null };
  }

  function from(table: string): Builder {
    let resolved: QueuedResult | null = null;
    const take = (): QueuedResult => {
      resolved ??= next(table);
      return resolved;
    };
    const builder = {} as Builder;
    for (const method of CHAIN_METHODS) {
      builder[method] = vi.fn((...args: unknown[]) => {
        calls.push({ table, method, args });
        return builder;
      });
    }
    const lazy = (): PromiseLike<QueuedResult> => ({
      then: (onFulfilled, onRejected) => Promise.resolve(take()).then(onFulfilled, onRejected),
    });
    builder.maybeSingle = vi.fn(lazy);
    builder.single = vi.fn(lazy);
    (builder as { then: PromiseLike<QueuedResult>['then'] }).then = (onFulfilled, onRejected) =>
      Promise.resolve(take()).then(onFulfilled, onRejected);
    return builder;
  }

  return {
    from: vi.fn(from),
    queue(table: string, ...results: QueuedResult[]): void {
      queues.set(table, [...(queues.get(table) ?? []), ...results]);
    },
    reset(): void {
      queues.clear();
      calls.length = 0;
    },
    calls,
  };
}
