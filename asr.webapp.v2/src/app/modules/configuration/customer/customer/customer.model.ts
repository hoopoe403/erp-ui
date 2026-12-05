import { Paging } from 'app/core/type/paging/paging.type';

/** Customer status ids (TBL_CUSTOMER.STATUS). */
export const CUSTOMER_STATUS_ACTIVE = 1;
export const CUSTOMER_STATUS_INACTIVE = 0;

/**
 * A customer as erp-be's Customer API returns it (and accepts back as an edit): a person (name + family) or a company.
 * The display name, type/organization/branch names, discount, status description/colour and audit fields are server-owned.
 * (The legacy `Customer` type in customer.types.ts stays for the legacy sales and financial screens.)
 */
export class CustomerRecord {
    customerId: number = null;
    customerCode: string = null;
    customerName: string = null;
    customerFamily: string = null;
    companyName: string = null;
    displayName?: string;
    customerTypeId: number = null;
    customerTypeName?: string;
    discountPercent?: number;
    organizationId: number = null;
    organizationName?: string;
    branchId: number = null;
    branchName?: string;
    currencyId: number = null;
    vatGroupId: number = null;
    dueDate: number = null;
    paymentTypeId: number = null;
    creditLimit: number = null;
    taxId: string = null;
    companyEntityIdentificationNumber: string = null;
    companyRegistrationNumber: string = null;
    registryLocationCityId: number = null;
    provinceId: number = null;
    cityId: number = null;
    postalCode: string = null;
    address: string = null;
    email: string = null;
    phone: string = null;
    landline: string = null;
    status: number = null;
    statusDescription?: string;
    statusColor?: string;
    userFullName?: string;
    changeDate?: string;
}

export interface CustomerSearch {
    searchText?: string;
    customerTypeId?: number;
    organizationId?: number;
    branchId?: number;
    statusIdList?: number[];
    page: Paging;
}

export interface CustomerList {
    customers: CustomerRecord[];
    page: Paging;
}

export interface CustomerStatusOption {
    statusId: number;
    statusDescription: string;
    color?: string;
    isDefault?: number;
}

export interface Option {
    id: number;
    name: string;
}

export const CUSTOMER_DEFAULT_STATUSES: CustomerStatusOption[] = [
    { statusId: CUSTOMER_STATUS_ACTIVE, statusDescription: 'Active', isDefault: 1 },
    { statusId: CUSTOMER_STATUS_INACTIVE, statusDescription: 'Inactive', isDefault: 0 },
];
