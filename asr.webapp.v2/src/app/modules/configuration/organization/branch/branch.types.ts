import { Paging } from 'app/core/type/paging/paging.type';

/**
 * A branch as erp-be returns it (/api/configuration/organization/branch) and as the form sends it back.
 * `status` is 1 (active) or 0 (inactive). Server-owned and ignored when sent: organization name, status
 * description/colour, department/personnel counts and the audit fields.
 */
export class Branch {
    branchId: number;
    branchCode: number;
    branchName: string;
    organizationId: number;
    organizationName?: string;
    status: number;
    statusDescription?: string;
    statusColor?: string;
    departmentCount?: number;
    personnelCount?: number;
    phones?: string[];
    faxes?: string[];
    emails?: string[];
    websites?: string[];
    postalCode?: string;
    address?: string;
    userId?: string;
    userFullName?: string;
    changeDate?: string;
}

/** One page of the branch list. */
export interface BranchList {
    branches: Branch[];
    page: Paging;
}

/** Search criteria + paging for /findByObj - every field optional. */
export interface BranchSearch {
    branchCode?: number;
    branchName?: string;
    organizationId?: number;
    statusIdList?: number[];
    page?: Partial<Paging>;
}

/** A row of /drp/statuses (TBL_TABLE_STATUS). */
export interface BranchStatusOption {
    statusId: number;
    statusDescription: string;
    color?: string;
}

/** An organization for the picker (/configuration/organization/organization/drp/list). */
export interface OrganizationOption {
    organizationId: number;
    organizationCode?: string;
    organizationName: string;
}

export const BRANCH_STATUS_ACTIVE = 1;
/** Used while TBL_TABLE_STATUS has no TBL_BRANCH rows: the values erp-be stores (1 active, 0 inactive). */
export const BRANCH_DEFAULT_STATUSES: BranchStatusOption[] = [
    { statusId: 1, statusDescription: 'Active', color: 'bg-green-600' },
    { statusId: 0, statusDescription: 'Inactive', color: 'bg-red-600' },
];
