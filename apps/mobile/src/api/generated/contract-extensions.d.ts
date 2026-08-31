import type { components } from './schema';

declare module './schema' {
  interface components {
    'x-stateOperation': unknown;
    'x-lookupOperation': unknown;
  }
}

export type ContractComponents = components;
