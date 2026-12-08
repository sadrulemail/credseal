import { didWebToUrl, type IssuerTrust, type VerifierDependencies } from '@credseal/core';

async function getJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { headers: { accept: 'application/json' }, redirect: 'error' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * Dependencies for running the verifier in the browser: DID documents and status lists are
 * fetched straight from where the credential says they live, so the result does not depend on
 * trusting this site's own verdict. Issuer standing is the one thing only the registry can say.
 */
export function browserVerifier(): VerifierDependencies {
  return {
    resolveDid: (did) => (did.startsWith('did:web:') ? getJson(didWebToUrl(did)) : Promise.resolve(null)),
    fetchStatusList: (url) => (/^https?:\/\//.test(url) ? getJson(url) : Promise.resolve(null)),
    issuerTrust: async (did) =>
      (await getJson(`/v1/trust?did=${encodeURIComponent(did)}`)) as IssuerTrust | null,
  };
}
