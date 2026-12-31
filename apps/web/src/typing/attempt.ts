import type { AttemptResult, AttemptTicket, FinishAttempt, StartAttempt } from '@thw/contracts';
import type { SessionResult } from '@thw/typing-engine';
import { api, ApiRequestError } from '../client/api.ts';

export type SaveOutcome = { saved: true; result: AttemptResult } | { saved: false; reason: string };

const RETRY_AFTER_MS = 1_500;

/**
 * The two calls of one attempt. Typing never waits for them, and a failure only
 * means that this run is not saved.
 */
export class Attempt {
  private readonly info: StartAttempt;
  private ticket: Promise<AttemptTicket> | undefined;

  constructor(info: StartAttempt) {
    this.info = info;
  }

  /** Safe to call after every key: only the first call does something. */
  start(): void {
    if (this.ticket) return;
    this.ticket = api<AttemptTicket>('POST', '/attempts', this.info);
    // Handled in finish(). Without this the browser would report it as lost.
    this.ticket.catch(() => undefined);
  }

  async finish(result: SessionResult): Promise<SaveOutcome> {
    try {
      if (!this.ticket) throw new ApiRequestError(0);
      const { attemptId, ticket } = await this.ticket;
      const body: FinishAttempt = { ticket, ...result };
      const send = () => api<AttemptResult>('POST', `/attempts/${attemptId}/finish`, body);
      try {
        return { saved: true, result: await send() };
      } catch (error) {
        if (!(error instanceof ApiRequestError) || !error.isTemporary) throw error;
        await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
        // The ticket makes this safe: a second finish returns the stored result.
        return { saved: true, result: await send() };
      }
    } catch (error) {
      return { saved: false, reason: explain(error) };
    }
  }
}

function explain(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 429)
      return 'There were too many requests. Wait a minute before the next run.';
    if (error.status === 409 || error.status === 410) {
      return 'This lesson was updated or open for too long. Reload the page to save the next run.';
    }
    if (!error.isTemporary) return `The server did not accept this run. ${error.message}.`;
  }
  return 'The server could not be reached. Your next run will be saved if the connection is back.';
}
