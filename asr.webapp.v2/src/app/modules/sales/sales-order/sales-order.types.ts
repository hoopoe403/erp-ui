import { Paging } from 'app/core/type/paging/paging.type';

/** Sales order status ids (TBL_STATUS). */
export const SALES_ORDER_STATUS_DRAFT = 1000007;
export const SALES_ORDER_STATUS_PENDING_APPROVAL = 1000099;
export const SALES_ORDER_STATUS_RELEASED = 1000097;
export const SALES_ORDER_STATUS_ON_HOLD = 1000100;
export const SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION = 1000101;
export const SALES_ORDER_STATUS_CLOSED = 1000098;
export const SALES_ORDER_STATUS_CANCELLED = 1000096;

/**
 * One line of a sales order: QUANTITY of an item (in unitId) at UNIT_PRICE, shipped from warehouseId (empty = the order's).
 * The amounts, VAT % and shipped/invoiced quantities are calculated by the server.
 */
export class SalesOrderLine {
    salesOrderLineId?: number = null;
    lineNumber?: number;
    /** Always 2 - a product; materials are never sold. */
    itemTypeId: number = 2;
    itemId: number = null;
    itemCode?: string;
    itemName?: string;
    itemVariantId: number = null;
    variantSku?: string;
    warehouseId: number = null;
    warehouseName?: string;
    quantity: number = null;
    unitId: number = null;
    unitName?: string;
    unitPrice: number = null;
    discountPercent: number = null;
    discountAmount?: number;
    vatProductGroupId: number = null;
    vatProductGroupName?: string;
    vatPercent?: number;
    vatAmount?: number;
    lineAmount?: number;
    quantityShipped?: number;
    quantityInvoiced?: number;
    requestedDeliveryDate: string = null;
    description: string = null;
}

/** A sales order as erp-be returns it (and accepts back as an edit). Number, names, totals, status and released data are server-owned. */
export class SalesOrder {
    salesOrderId: number = null;
    salesOrderNumber?: string;
    customerId: number = null;
    customerCode?: string;
    customerDisplayName?: string;
    customerReference: string = null;
    salesAgentUserId?: number;
    salesAgentName?: string;
    orderDate: string = null;
    requestedDeliveryDate: string = null;
    organizationId: number = null;
    organizationName?: string;
    branchId: number = null;
    branchName?: string;
    warehouseId: number = null;
    warehouseName?: string;
    currencyId: number = null;
    currencyName?: string;
    vatGroupId: number = null;
    vatGroupName?: string;
    paymentTypeId: number = null;
    dueDate: number = null;
    discountPercent: number = null;
    shipToAddress: string = null;
    description: string = null;
    subTotal?: number;
    discountAmount?: number;
    vatAmount?: number;
    totalAmount?: number;
    status?: number;
    statusDescription?: string;
    statusColor?: string;
    approvedDate?: string;
    approvedBy?: number;
    approvedByName?: string;
    /** Why the sales manager should look twice (credit limit, discount above the agent's maximum) - shown, never blocking. */
    approvalNotes?: string[];
    statusHistory?: SalesOrderStatusChange[];
    lines: SalesOrderLine[] = [];
    userFullName?: string;
    changeDate?: string;
}

/** One status change: who, when, from -> to, why. */
export interface SalesOrderStatusChange {
    salesOrderStatusHistoryId: number;
    fromStatus?: number;
    fromStatusDescription?: string;
    toStatus: number;
    toStatusDescription?: string;
    reason?: string;
    changeDate: string;
    userName?: string;
}

/** How many orders are in a status; statusId null = late orders. */
export interface SalesOrderStatusCount {
    statusId: number;
    count: number;
}

export interface SalesAgent {
    salesAgentId: number;
    agentUserId: number;
    agentUserName?: string;
    maxDiscountPercent: number;
    userFullName?: string;
    changeDate?: string;
}

export interface UserOption {
    userId: number;
    username: string;
    firstName?: string;
    lastName?: string;
}

export interface SalesOrderSearch {
    searchText?: string;
    customerId?: number;
    statusIdList?: number[];
    orderDateFrom?: string;
    orderDateTo?: string;
    lateOnly?: boolean;
    page: Paging;
}

export interface SalesOrderList {
    salesOrders: SalesOrder[];
    page: Paging;
}

export interface SalesOrderStatusOption {
    statusId: number;
    statusDescription: string;
    color?: string;
    isDefault?: number;
}

export interface CustomerOption {
    customerId: number;
    customerCode: string;
    displayName: string;
}

export interface ItemOption {
    itemId: number;
    itemCode: string;
    itemName: string;
    unitId?: number;
    unitName?: string;
    unitList?: { unitId: number; unitName: string; conversionRate: number }[];
}

/** A material or a product in the line picker; `key` is "<type>:<id>". */
export interface SellableOption {
    key: string;
    itemTypeId: number;
    itemId: number;
    code: string;
    name: string;
}

export interface VariantOption {
    itemVariantId: number;
    sku: string;
}

export interface WarehouseOption {
    warehouseId: number;
    warehouseName: string;
    warehouseCode: string;
}

export interface UnitOption {
    unitId: number;
    unitName: string;
}

export interface Option {
    id: number;
    name: string;
}

export const SALES_ORDER_DEFAULT_STATUSES: SalesOrderStatusOption[] = [
    { statusId: SALES_ORDER_STATUS_DRAFT, statusDescription: 'Draft', isDefault: 1 },
    { statusId: SALES_ORDER_STATUS_PENDING_APPROVAL, statusDescription: 'Pending Approval', isDefault: 0 },
    { statusId: SALES_ORDER_STATUS_RELEASED, statusDescription: 'Released', isDefault: 0 },
    { statusId: SALES_ORDER_STATUS_ON_HOLD, statusDescription: 'On Hold', isDefault: 0 },
    { statusId: SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION, statusDescription: 'Confirmed for Production', isDefault: 0 },
    { statusId: SALES_ORDER_STATUS_CLOSED, statusDescription: 'Closed', isDefault: 0 },
    { statusId: SALES_ORDER_STATUS_CANCELLED, statusDescription: 'Cancelled', isDefault: 0 },
];

/** The orders still in progress - what the list shows first. */
export const SALES_ORDER_OPEN_STATUSES = [SALES_ORDER_STATUS_DRAFT, SALES_ORDER_STATUS_PENDING_APPROVAL, SALES_ORDER_STATUS_RELEASED,
    SALES_ORDER_STATUS_ON_HOLD, SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION];

/** A date from the API (ISO text or epoch) as the yyyy-MM-dd an <input type="date"> needs. */
export function toInputDate(value: any): string {
    if (value === null || value === undefined || value === '')
        return null;
    if (typeof value === 'string')
        return value.substring(0, 10);
    const d = new Date(value);
    const pad = (n: number) => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
