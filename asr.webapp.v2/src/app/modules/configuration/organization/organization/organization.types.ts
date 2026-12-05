import { Paging } from 'app/core/type/paging/paging.type';

/**
 * An organization as erp-be returns it (/api/configuration/organization/organization) and as the form
 * sends it back. `status` is 1 (active) or 0 (inactive). Server-owned and ignored when sent: logo (set by
 * the logo upload), status description/colour, branch/department counts and the audit fields.
 */
export class Organization {
    organizationId: number;
    organizationCode: string;
    organizationName: string;
    organizationDescription: string;
    isBeneficiary: boolean;
    status: number;
    statusDescription?: string;
    statusColor?: string;
    logo?: string;
    branchCount?: number;
    departmentCount?: number;
    userId?: string;
    userFullName?: string;
    changeDate?: string;
}

/** One page of the organization list. */
export interface OrganizationList {
    organizations: Organization[];
    page: Paging;
}

/** Search criteria + paging for /findByObj - every field optional. */
export interface OrganizationSearch {
    organizationCode?: string;
    organizationName?: string;
    isBeneficiary?: boolean;
    statusIdList?: number[];
    page?: Partial<Paging>;
}

export class drpOrganization {
    key: number;
    value: string;
    status: number;
}
