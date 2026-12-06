import { ROUTE_PATHS } from "@/services/constant";
import type { ProtectedCmsRoutePath } from "@/services/routes";

export const permissions = {
  CLIENT_USER_SHOW: "clientUser.show",
  CLIENT_USER_CREATE: "clientUser.create",
  CLIENT_USER_DELETE: "clientUser.delete",
  CLIENT_USER_CHANGE_STATUS: "clientUser.changeStatus",
  CLIENT_USER_REVOKE_BAN: "clientUser.revokeBan",
  IP_LIMIT_SHOW: "ipLimit.show",
  IP_LIMIT_DELETE: "ipLimit.delete",
  DASHBOARD_SHOW: "dashboard.show",
  SUBMISSION_SHOW: "submission.show",
  SUBMISSION_CREATE: "submission.create",
  SUBMISSION_UPDATE: "submission.update",
  SUBMISSION_DELETE: "submission.delete",
  SUBMISSION_UPDATE_STATUS: "submission.updateSubmissionStatus",
  SUBMISSION_UPDATE_VALIDITY: "submission.updateSubmissionValidity",
  CONTENT_FILTER_SHOW: "contentFilter.show",
  CONTENT_FILTER_KEYWORD_CREATE: "contentFilter.filterKeywordCreate",
  CONTENT_FILTER_KEYWORD_DELETE: "contentFilter.filterKeywordDelete",
  CONTENT_FILTER_REGEX_CREATE: "contentFilter.filterRegexCreate",
  CONTENT_FILTER_REGEX_DELETE: "contentFilter.filterRegexDelete",
  ACCOUNT_SHOW: "account.show",
  ACCOUNT_CREATE: "account.create",
  ACCOUNT_UPDATE: "account.update",
  ACCOUNT_DELETE: "account.delete",
  ACCOUNT_RESET_PASSWORD: "account.resetPasswordPermission",
  ROLE_SHOW: "role.show",
  ROLE_CREATE: "role.create",
  ROLE_UPDATE: "role.update",
  ROLE_DELETE: "role.delete",
} as const;
export type PermissionKey = (typeof permissions)[keyof typeof permissions];

const legacyContentFilterPermissions = new Map<string, PermissionKey>([
  ["contentFilterKeyword.create", permissions.CONTENT_FILTER_KEYWORD_CREATE],
  ["contentFilterKeyword.delete", permissions.CONTENT_FILTER_KEYWORD_DELETE],
  ["contentFilterRegex.create", permissions.CONTENT_FILTER_REGEX_CREATE],
  ["contentFilterRegex.delete", permissions.CONTENT_FILTER_REGEX_DELETE],
]);

export function normalizePermissionKeys(scopes: readonly string[]): string[] {
  // Vai trò đã lưu theo mã cũ sẽ dùng mã mới khi đọc và khi được lưu lại từ CMS.
  return [...new Set(scopes.map((scope) => legacyContentFilterPermissions.get(scope) ?? scope))];
}

export type DefaultPermissions = Partial<
  Record<"show" | "create" | "update" | "delete", PermissionKey>
>;

export type PermissionRules = DefaultPermissions & {
  custom?: PermissionKey[];
};

interface PermissionModule {
  key: string;
  defaults: DefaultPermissions;
  custom: readonly PermissionKey[];
}

export interface PagePermission {
  show: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  custom: string[];
}

export const contentFilterActions = {
  keyword: { create: permissions.CONTENT_FILTER_KEYWORD_CREATE, delete: permissions.CONTENT_FILTER_KEYWORD_DELETE },
  regex: { create: permissions.CONTENT_FILTER_REGEX_CREATE, delete: permissions.CONTENT_FILTER_REGEX_DELETE },
} as const;
const contentFilterCustomPermissions = [
  ...Object.values(contentFilterActions.keyword),
  ...Object.values(contentFilterActions.regex),
];

export const permissionModules: readonly PermissionModule[] = [
  {
    key: "dashboard",
    defaults: {
      show: permissions.DASHBOARD_SHOW,
    },
    custom: [],
  },
  {
    key: "submission",
    defaults: {
      show: permissions.SUBMISSION_SHOW,
      create: permissions.SUBMISSION_CREATE,
      update: permissions.SUBMISSION_UPDATE,
      delete: permissions.SUBMISSION_DELETE,
    },
    custom: [permissions.SUBMISSION_UPDATE_STATUS, permissions.SUBMISSION_UPDATE_VALIDITY],
  },
  {
    key: "contentFilter",
    defaults: { show: permissions.CONTENT_FILTER_SHOW },
    custom: contentFilterCustomPermissions,
  },
  {
    key: "clientUser",
    defaults: {
      show: permissions.CLIENT_USER_SHOW,
      create: permissions.CLIENT_USER_CREATE,
      delete: permissions.CLIENT_USER_DELETE,
    },
    custom: [permissions.CLIENT_USER_CHANGE_STATUS, permissions.CLIENT_USER_REVOKE_BAN],
  },
  {
    key: "ipLimit",
    defaults: { show: permissions.IP_LIMIT_SHOW, delete: permissions.IP_LIMIT_DELETE },
    custom: [],
  },
  {
    key: "account",
    defaults: {
      show: permissions.ACCOUNT_SHOW,
      create: permissions.ACCOUNT_CREATE,
      update: permissions.ACCOUNT_UPDATE,
      delete: permissions.ACCOUNT_DELETE,
    },
    custom: [permissions.ACCOUNT_RESET_PASSWORD],
  },
  {
    key: "role",
    defaults: {
      show: permissions.ROLE_SHOW,
      create: permissions.ROLE_CREATE,
      update: permissions.ROLE_UPDATE,
      delete: permissions.ROLE_DELETE,
    },
    custom: [],
  },
];
const ACCOUNT_PERMISSION_RULES: PermissionRules = {
  show: permissions.ACCOUNT_SHOW,
  create: permissions.ACCOUNT_CREATE,
  update: permissions.ACCOUNT_UPDATE,
  delete: permissions.ACCOUNT_DELETE,
  custom: [permissions.ACCOUNT_RESET_PASSWORD],
};
const ROLE_PERMISSION_RULES: PermissionRules = {
  show: permissions.ROLE_SHOW,
  create: permissions.ROLE_CREATE,
  update: permissions.ROLE_UPDATE,
  delete: permissions.ROLE_DELETE,
};
const SUBMISSION_PERMISSION_RULES: PermissionRules = {
  show: permissions.SUBMISSION_SHOW,
  create: permissions.SUBMISSION_CREATE,
  update: permissions.SUBMISSION_UPDATE,
  delete: permissions.SUBMISSION_DELETE,
  custom: [permissions.SUBMISSION_UPDATE_STATUS, permissions.SUBMISSION_UPDATE_VALIDITY],
};
const CLIENT_USER_PERMISSION_RULES: PermissionRules = {
  show: permissions.CLIENT_USER_SHOW,
  create: permissions.CLIENT_USER_CREATE,
  delete: permissions.CLIENT_USER_DELETE,
  custom: [permissions.CLIENT_USER_CHANGE_STATUS, permissions.CLIENT_USER_REVOKE_BAN],
};
export const ROUTES_PERMISSIONS = {
  [ROUTE_PATHS.CLIENT_USERS]: CLIENT_USER_PERMISSION_RULES,
  [ROUTE_PATHS.CLIENT_USER_DETAIL]: CLIENT_USER_PERMISSION_RULES,
  [ROUTE_PATHS.IP_LIMITS]: { show: permissions.IP_LIMIT_SHOW, delete: permissions.IP_LIMIT_DELETE },
  [ROUTE_PATHS.SUBMISSIONS]: SUBMISSION_PERMISSION_RULES,
  [ROUTE_PATHS.SUBMISSION_DETAIL]: SUBMISSION_PERMISSION_RULES,
  [ROUTE_PATHS.CONTENT_FILTERS]: {
    show: permissions.CONTENT_FILTER_SHOW,
    custom: contentFilterCustomPermissions,
  },
  [ROUTE_PATHS.DASHBOARD]: {
    show: permissions.DASHBOARD_SHOW,
  },
  [ROUTE_PATHS.ACCOUNTS]: ACCOUNT_PERMISSION_RULES,
  [ROUTE_PATHS.ACCOUNT_DETAIL]: ACCOUNT_PERMISSION_RULES,
  [ROUTE_PATHS.ROLES]: ROLE_PERMISSION_RULES,
  [ROUTE_PATHS.ROLE_DETAIL]: ROLE_PERMISSION_RULES,
  [ROUTE_PATHS.CHANGE_PASSWORD]: undefined,
  [ROUTE_PATHS.PROFILE]: undefined,
  [ROUTE_PATHS.GENERAL]: undefined,
} satisfies Record<ProtectedCmsRoutePath, PermissionRules | undefined>;
export const CMS_LANDING_ROUTES = [
  [ROUTE_PATHS.DASHBOARD, permissions.DASHBOARD_SHOW],
  [ROUTE_PATHS.SUBMISSIONS, permissions.SUBMISSION_SHOW],
  [ROUTE_PATHS.CONTENT_FILTERS, permissions.CONTENT_FILTER_SHOW],
  [ROUTE_PATHS.CLIENT_USERS, permissions.CLIENT_USER_SHOW],
  [ROUTE_PATHS.IP_LIMITS, permissions.IP_LIMIT_SHOW],
  [ROUTE_PATHS.ACCOUNTS, permissions.ACCOUNT_SHOW],
  [ROUTE_PATHS.ROLES, permissions.ROLE_SHOW],
] as const;
export function checkPermission(scopes: readonly string[], permission: string): boolean {
  return scopes.includes("*") || scopes.includes(permission);
}

export function resolvePermission(
  scopes: readonly string[],
  rules?: PermissionRules,
): PagePermission {
  const wildcard = scopes.includes("*");
  return {
    show: !rules?.show || checkPermission(scopes, rules.show),
    create: wildcard || !rules || Boolean(rules.create && checkPermission(scopes, rules.create)),
    update: wildcard || !rules || Boolean(rules.update && checkPermission(scopes, rules.update)),
    delete: wildcard || !rules || Boolean(rules.delete && checkPermission(scopes, rules.delete)),
    custom: (rules?.custom ?? []).filter((permission) => checkPermission(scopes, permission)),
  };
}
