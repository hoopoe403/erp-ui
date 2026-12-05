import { Paging } from "app/core/type/paging/paging.type";
import { BaseModel } from "app/core/type/base/BaseModel";

/**
 * A customer type as erp-be returns it (/api/configuration/customer/customerType) and as the form sends it back.
 * Server-owned and ignored when sent: status description/colour and the audit fields.
 */
export class CustomerType {
    customerTypeId: number;
    customerTypeName: any;
    customerTypeCode: any;
    discountPercent: number;
    status: number;
    statusDescription?: string;
    statusColor?: string;
    /** who last changed it (username) and when */
    userFullName?: string;
    changeDate?: string;
    // legacy fields - no longer returned by erp-be
    clientIP?: string;
    registerUserID?: number;
    registerUserName?: string;
    localChangeDate?: string;
    localChangeTime?: string;
    chaneDate?: string;
}

/** One page of the customer type list - POST /findByObj. */
export interface CustomerTypeList {
    customerTypes: CustomerType[];
    page: Paging;
}
