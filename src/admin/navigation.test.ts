import { describe, expect, it } from 'vitest';
import { dashboardPath } from '../../portals/access/api';
import { futurePortalPath } from '../../portals/paths';
import { adminRouteAvailable, visibleAdminNavigation } from './navigation';

describe('Admin Center routes', () => {
  it('opens the home, shared workspaces and only the enabled database and future portal routes', () => {
    for (const path of ['/admin-center', '/admin-center/', '/admin-center/library/pages', '/admin-center/sites', '/admin-center/url-parameter-builder']) {
      expect(adminRouteAvailable(path)).toBe(true);
    }
    for (const path of ['/admin-center/changes', '/admin-center/releases/r1', '/admin-center/analytics', '/admin-center/librarian']) {
      expect(adminRouteAvailable(path, true, true)).toBe(false);
    }
    expect(adminRouteAvailable('/admin-center/applications', false)).toBe(false);
    expect(adminRouteAvailable('/admin-center/applications/A-1', true)).toBe(true);
    expect(adminRouteAvailable(`${futurePortalPath}/tpa`, false, false)).toBe(false);
    expect(adminRouteAvailable(`${futurePortalPath}/tpa`, false, true)).toBe(true);
  });
});

describe('Admin Center navigation', () => {
  it.each([
    [false, false, false],
    [false, false, true],
    [true, false, false],
    [true, true, false],
  ])('shows Portal, Templates, Library, and Storybook under Home with database=%s, admin=%s, and future portals=%s', (database, admin, futurePortals) => {
    const groups = visibleAdminNavigation(database, admin, futurePortals);
    expect(groups.map(group => group.label)).toEqual(['Home', 'Future']);
    expect(groups[0].items.map(item => item.label)).toEqual(['Portal', 'Templates', 'Library', 'Storybook']);
    expect(groups[0].items[0].path).toBe('/admin-center/sites');
    expect(groups[0].items[1].path).toBe('/admin-center/templates');
    expect(groups[0].items[3].external).toBe(true);
    expect(groups[1].items.filter(item => item.label === 'Applicant Admin').map(item => item.path))
      .toEqual([futurePortals ? dashboardPath.applicant : '/admin-center/applicant-admin']);
  });

  it('keeps the enabled portal workspaces and shared tools under Future', () => {
    const future = visibleAdminNavigation(false, false, true)[1].items;
    expect(future.map(item => item.label)).toEqual([
      'Applicant Admin', 'Advisor Admin', 'TPA Admin', 'Underwriting', 'Filing', 'Tutorials', 'Site Builder', 'URL Parameter Builder',
    ]);
    expect(future.slice(0, 4).map(item => item.path)).toEqual([
      dashboardPath.applicant, dashboardPath.advisor, dashboardPath.tpa, dashboardPath.underwriter,
    ]);
  });

  it('keeps database-only and portal-admin-only links under Future', () => {
    const futureLabels = (database: boolean, admin: boolean) =>
      visibleAdminNavigation(database, admin, false)[1].items.map(item => item.label);
    expect(futureLabels(false, true)).not.toContain('Applications');
    expect(futureLabels(true, false)).toContain('Applications');
    expect(futureLabels(true, false)).not.toContain('Portal users');
    expect(futureLabels(true, false)).not.toContain('Template & Site Editor');
    expect(futureLabels(true, true)).toEqual(expect.arrayContaining(['Applications', 'Portal users', 'Template & Site Editor']));
  });
});
