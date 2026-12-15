import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { api } from './api';

export const passkeysSupported = (): boolean =>
  typeof window !== 'undefined' && !!window.PublicKeyCredential;

export function friendlyPasskeyError(err: unknown): string {
  const name = (err as { name?: string }).name;
  if (name === 'NotAllowedError') return 'The passkey prompt was cancelled or timed out. Please try again.';
  if (name === 'InvalidStateError') return 'This device already has a passkey for you.';
  return (err as Error).message || 'Passkey failed.';
}

type Options = Parameters<typeof startRegistration>[0]['optionsJSON'];
type AuthOptions = Parameters<typeof startAuthentication>[0]['optionsJSON'];

/** Create a passkey from options the server issued. */
export function createPasskey(options: unknown) {
  return startRegistration({ optionsJSON: options as Options });
}

/** Sign in (or unlock) with a passkey. Resolves when the server accepted it. */
export async function signInWithPasskey(label?: string): Promise<void> {
  const { flowId, options } = await api<{ flowId: string; options: unknown }>('POST', '/auth/passkey/login/options', {});
  const response = await startAuthentication({ optionsJSON: options as AuthOptions });
  await api('POST', '/auth/passkey/login/verify', { flowId, response, deviceLabel: label });
}
