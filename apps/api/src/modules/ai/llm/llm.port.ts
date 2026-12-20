import type { ModelInfoDto } from '@buywise/dtos/ai';
import type { ZodType } from 'zod';

export const LLM_PRIMARY_PORT = Symbol('LLM_PRIMARY_PORT');
export const LLM_FALLBACK_PORT = Symbol('LLM_FALLBACK_PORT');

export type GenerateArgs<T> = {
  schema: ZodType<T>;
  system: string;
  input: unknown;
  promptVersion: string;
  temperature?: number;
  timeoutMs?: number;
};

export type GenerateResult<T> = {
  data: T;
  modelInfo: ModelInfoDto;
};

export type StreamTextArgs = {
  system: string;
  input: unknown;
  promptVersion: string;
  temperature?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export interface LlmPort {
  readonly name: string;
  isConfigured(): boolean;
  generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>>;
  streamText?(args: StreamTextArgs): AsyncIterable<string>;
  embed(texts: string[]): Promise<number[][]>;
}
