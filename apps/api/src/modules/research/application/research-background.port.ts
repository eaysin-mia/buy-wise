export interface ResearchBackgroundPort {
  track(promise: Promise<void>): void;
  getDeadlineMs(): number | undefined;
}

export const RESEARCH_BACKGROUND_PORT = Symbol('RESEARCH_BACKGROUND_PORT');
