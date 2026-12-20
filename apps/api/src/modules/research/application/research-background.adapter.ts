import { getDeadline, waitUntil } from '@vercel/functions';
import type { ResearchBackgroundPort } from './research-background.port.js';

export class ResearchBackgroundAdapter implements ResearchBackgroundPort {
  track(promise: Promise<void>): void {
    waitUntil(promise);
  }

  getDeadlineMs(): number | undefined {
    const deadline = getDeadline();
    return deadline ? Math.max(0, deadline.getTime() - Date.now()) : undefined;
  }
}
