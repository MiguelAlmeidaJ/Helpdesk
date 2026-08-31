import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  enforceSupportedAppVersion,
} from '../src/modules/version/version.routes.js';

describe('mobile version policy', () => {
  it('blocks versions older than the configured minimum', () => {
    expect(compareVersions('1.0.9', '1.1.0')).toBeLessThan(0);
  });

  it('accepts the minimum version and newer releases', () => {
    expect(compareVersions('1.1.0', '1.1.0')).toBe(0);
    expect(compareVersions('1.2.0', '1.1.0')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '1.9.9')).toBeGreaterThan(0);
  });

  it('rejects missing and outdated native client headers when enforcement is active', () => {
    const env = {
      MOBILE_ANDROID_MINIMUM_VERSION: '1.1.0',
      MOBILE_IOS_MINIMUM_VERSION: '1.1.0',
      MOBILE_ANDROID_STORE_URL:
        'https://play.google.com/store/apps/details?id=br.com.nivel3ti.helpdesk',
      MOBILE_IOS_STORE_URL: '',
    };

    expect(() => {
      enforceSupportedAppVersion({}, env);
    }).toThrowError('Atualize o Helpdesk pela loja para continuar.');
    expect(() => {
      enforceSupportedAppVersion({ 'x-app-platform': 'android', 'x-app-version': '1.0.0' }, env);
    }).toThrowError('Atualize o Helpdesk pela loja para continuar.');
  });

  it('accepts current native versions and explicit web clients', () => {
    const env = {
      MOBILE_ANDROID_MINIMUM_VERSION: '1.1.0',
      MOBILE_IOS_MINIMUM_VERSION: '1.1.0',
      MOBILE_ANDROID_STORE_URL:
        'https://play.google.com/store/apps/details?id=br.com.nivel3ti.helpdesk',
      MOBILE_IOS_STORE_URL: '',
    };

    expect(() => {
      enforceSupportedAppVersion({ 'x-app-platform': 'android', 'x-app-version': '1.1.0' }, env);
    }).not.toThrow();
    expect(() => {
      enforceSupportedAppVersion({ 'x-app-platform': 'web' }, env);
    }).not.toThrow();
  });
});
