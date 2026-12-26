import { describe, expect, it } from 'vitest';
import {
  sectionToViewKey,
  viewKeyToDefaultPlatform,
  viewKeyToSection,
} from './UnifiedPlatformTabs';

describe('UnifiedPlatformTabs view mapping', () => {
  it('maps usage-records as a platform-agnostic unified view', () => {
    expect(sectionToViewKey('usage-records', 'trae')).toBe('usage-records');
    expect(sectionToViewKey('usage-records', 'qoder-global')).toBe('usage-records');
    expect(viewKeyToSection('usage-records')).toBe('usage-records');
    expect(viewKeyToDefaultPlatform('usage-records')).toBeNull();
  });

  it('preserves platform-scoped section mappings', () => {
    expect(sectionToViewKey('accounts', 'buddy-ai')).toBe('buddyai-accounts');
    expect(viewKeyToSection('buddyai-accounts')).toBe('accounts');
    expect(viewKeyToDefaultPlatform('buddyai-accounts')).toBe('buddy-ai');
  });
});
