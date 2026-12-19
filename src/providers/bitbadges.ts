import type { OAuthConfig, OAuthUserConfig } from 'next-auth/providers';

export interface AdditionalQueryParams {
    claimId?: string;
    hideIfAlreadyClaimed?: boolean;
    expectVerifySuccess?: boolean;
    expectAttestations?: boolean;
}

export interface BitBadgesProfile {
    id: string;
    name: string;
    address: string;
    chain?: string;
}

export default function BitBadges(
    config: OAuthUserConfig<BitBadgesProfile> &
        AdditionalQueryParams & {
            onlyCheckClaimBehindTheScenes?: boolean;
            issuedAtTimeWindowMs?: number;
        }
): OAuthConfig<BitBadgesProfile> {
    const frontendParams: Record<string, string | boolean> = {};
    if (config.expectAttestations) {
        frontendParams.expectAttestations = config.expectAttestations;
    }
    if (config.expectVerifySuccess) {
        frontendParams.expectVerifySuccess = config.expectVerifySuccess;
    }
    if (config.claimId && !config.onlyCheckClaimBehindTheScenes) {
        frontendParams.claimId = config.claimId;
    }
    if (config.hideIfAlreadyClaimed) {
        frontendParams.hideIfAlreadyClaimed = config.hideIfAlreadyClaimed;
    }

    const BITBADGES_API_KEY = process.env.BITBADGES_API_KEY ?? '';
    if (!BITBADGES_API_KEY) {
        throw new Error('BITBADGES_API_KEY is not set');
    }

    return {
        id: 'bitbadges',
        name: 'BitBadges',
        type: 'oauth',
        clientId: config.clientId ?? process.env.BITBADGES_CLIENT_ID,
        clientSecret: config.clientSecret ?? process.env.BITBADGES_CLIENT_SECRET,
        authorization: {
            url: 'https://bitbadges.io/siwbb/authorize',
            params: frontendParams,
            headers: {
                'x-api-key': BITBADGES_API_KEY,
            },
        },
        token: {
            url: 'https://api.bitbadges.io/api/v0/siwbb/token',
            params: {
                options: config.issuedAtTimeWindowMs
                    ? JSON.stringify({
                          issuedAtTimeWindowMs: config.issuedAtTimeWindowMs,
                      })
                    : undefined,
            },
            headers: {
                'x-api-key': BITBADGES_API_KEY,
            },
        },
        userinfo: {
            url: 'https://bitbadges.io',
            async request({ tokens }: { tokens: { access_token?: string } }) {
                const address = tokens.access_token;
                const res = await fetch('https://api.bitbadges.io/api/v0/users', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': BITBADGES_API_KEY,
                    },
                    body: JSON.stringify({
                        accountsToFetch: [{ address }],
                    }),
                });
                const accountsResponse = await res.json();
                const account = accountsResponse.accounts[0];

                if (config.claimId) {
                    const claimRes = await fetch(
                        `https://api.bitbadges.io/api/v0/claims/success/${config.claimId}/${address}`,
                        {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'x-api-key': BITBADGES_API_KEY,
                            },
                        }
                    );
                    const claimStatus = await claimRes.json();
                    if (!claimStatus.successCount) {
                        throw new Error('Claim verification failed');
                    }
                }

                return {
                    address: account.address,
                    chain: account.chain,
                    id: account.bitbadgesAddress,
                    name: account.address,
                };
            },
        },
        style: { bg: '#24292f', text: '#fff', logo: '' },
    };
}

export const BitBadgesNextAuth = BitBadges;
