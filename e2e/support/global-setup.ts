import { startStack, stopStack } from './server.js';

export default async function globalSetup(): Promise<() => Promise<void>> {
  await startStack();
  return stopStack;
}
