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
};

export type GenerateResult<T> = {
  data: T;
  modelInfo: ModelInfoDto;
};

export interface LlmPort {
  readonly name: string;
  isConfigured(): boolean;
  generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>>;
  embed(texts: string[]): Promise<number[][]>;
}
