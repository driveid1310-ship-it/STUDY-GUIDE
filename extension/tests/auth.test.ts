import { describe, expect, it } from 'vitest';
import { buildGoogleAuthUrl, extractIdTokenFromRedirectUrl } from '../src/shared/auth';

describe('OCRYX Extension — Native Google Identity Auth Helpers', () => {
  it('builds a valid Google OAuth id_token URL with nonce and redirect URI', () => {
    const url = buildGoogleAuthUrl(
      'test-client.apps.googleusercontent.com',
      'https://abcdef.chromiumapp.org/',
      'nonce-12345'
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://accounts.google.com');
    expect(parsed.searchParams.get('client_id')).toBe('test-client.apps.googleusercontent.com');
    expect(parsed.searchParams.get('response_type')).toBe('id_token');
    expect(parsed.searchParams.get('redirect_uri')).toBe('https://abcdef.chromiumapp.org/');
    expect(parsed.searchParams.get('nonce')).toBe('nonce-12345');
  });

  it('extracts id_token from launchWebAuthFlow redirect hash fragment safely', () => {
    const token = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.fake.payload';
    expect(
      extractIdTokenFromRedirectUrl(`https://abcdef.chromiumapp.org/#id_token=${token}&state=ok`)
    ).toBe(token);
    expect(
      extractIdTokenFromRedirectUrl('https://abcdef.chromiumapp.org/#error=access_denied')
    ).toBeNull();
    expect(extractIdTokenFromRedirectUrl('not-a-url')).toBeNull();
  });
});
