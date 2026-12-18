import { dashboardPath } from '../../portals/access/api';
import { futurePortalPath, futurePortalsEnabled } from '../../portals/paths';
import { getStorybookUrl } from '../config/storybook';
import type { SvgIconComponent } from '@mui/icons-material';
import AutoStoriesRoundedIcon from '@mui/icons-material/AutoStoriesRounded';
import BusinessRoundedIcon from '@mui/icons-material/BusinessRounded';
import ConstructionRoundedIcon from '@mui/icons-material/ConstructionRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import DesignServicesRoundedIcon from '@mui/icons-material/DesignServicesRounded';
import FactCheckRoundedIcon from '@mui/icons-material/FactCheckRounded';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import LibraryBooksRoundedIcon from '@mui/icons-material/LibraryBooksRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import ManageAccountsRoundedIcon from '@mui/icons-material/ManageAccountsRounded';
import PersonSearchRoundedIcon from '@mui/icons-material/PersonSearchRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import SupportAgentRoundedIcon from '@mui/icons-material/SupportAgentRounded';
import ViewQuiltRoundedIcon from '@mui/icons-material/ViewQuiltRounded';

type AdminNavigationItem = { label: string; path: string; icon: SvgIconComponent; external?: boolean };
type AdminNavigationGroup = { label: string; items: AdminNavigationItem[] };

const homeNavigation: AdminNavigationGroup = { label: 'Home', items: [
  { label: 'Portal', path: '/admin-center/sites', icon: LanguageRoundedIcon },
  { label: 'Templates', path: '/admin-center/templates', icon: ViewQuiltRoundedIcon },
  { label: 'Library', path: '/admin-center/library', icon: LibraryBooksRoundedIcon },
  { label: 'Storybook', path: getStorybookUrl(), icon: AutoStoriesRoundedIcon, external: true },
] };

const sharedAdminRoute = /^\/admin-center(?:\/?$|\/(?:sites|templates|library|filing|tutorials|applicant-admin|site-builder|url-parameter-builder)(?:\/|$))/;
const databaseAdminRoute = /^\/admin-center\/(?:applications|administration|template-editor)(?:\/|$)/;

/** Admin Center routes that open in this build; other paths redirect to the default workspace. */
export function adminRouteAvailable(pathname: string, database = false, futurePortals = futurePortalsEnabled) {
  return sharedAdminRoute.test(pathname)
    || futurePortals && (pathname === futurePortalPath || pathname.startsWith(futurePortalPath + '/'))
    || database && databaseAdminRoute.test(pathname);
}

export function visibleAdminNavigation(database = false, admin = false, futurePortals = futurePortalsEnabled): AdminNavigationGroup[] {
  const futureItems: AdminNavigationItem[] = [
    { label: 'Applicant Admin', path: futurePortals ? dashboardPath.applicant : '/admin-center/applicant-admin', icon: PersonSearchRoundedIcon },
  ];
  if (futurePortals) {
    futureItems.push(
      { label: 'Advisor Admin', path: dashboardPath.advisor, icon: SupportAgentRoundedIcon },
      { label: 'TPA Admin', path: dashboardPath.tpa, icon: BusinessRoundedIcon },
      { label: 'Underwriting', path: dashboardPath.underwriter, icon: FactCheckRoundedIcon },
    );
  }
  if (database) {
    futureItems.push({ label: 'Applications', path: '/admin-center/applications', icon: DescriptionRoundedIcon });
    if (admin) {
      futureItems.push(
        { label: 'Portal users', path: '/admin-center/administration', icon: ManageAccountsRoundedIcon },
        { label: 'Template & Site Editor', path: '/admin-center/template-editor', icon: DesignServicesRoundedIcon },
      );
    }
  }
  futureItems.push(
    { label: 'Filing', path: '/admin-center/filing', icon: FolderOutlinedIcon },
    { label: 'Tutorials', path: '/admin-center/tutorials', icon: SchoolRoundedIcon },
    { label: 'Site Builder', path: '/admin-center/site-builder', icon: ConstructionRoundedIcon },
    { label: 'URL Parameter Builder', path: '/admin-center/url-parameter-builder', icon: LinkRoundedIcon },
  );
  return [homeNavigation, { label: 'Future', items: futureItems }];
}
