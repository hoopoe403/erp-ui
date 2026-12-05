import { Paging } from 'app/core/type/paging/paging.type';

/** Transfer status ids (TBL_STATUS). */
export const TRANSFER_STATUS_DRAFT = 1000007;
export const TRANSFER_STATUS_POSTED = 1000092;
export const TRANSFER_STATUS_CANCELLED = 1000096;

/** One row of a transfer: QUANTITY of an item (in unitId) moving from one warehouse to another. */
export class TransferLine {
    transferLineId?: number = null;
    lineNo?: number;
    /** 1 = material (default), 2 = product. */
    itemTypeId: number = 1;
    itemId: number = null;
    itemCode?: string;
    itemName?: string;
    itemVariantId: number = null;
    variantSku?: string;
    fromWarehouseId: number = null;
    fromWarehouseName?: string;
    toWarehouseId: number = null;
    toWarehouseName?: string;
    unitId: number = null;
    unitName?: string;
    quantity: number = null;
    description: string = null;
    /** Products only: picked when stock leaves, typed when it comes in by hand. */
    serialNumbers: string[] = [];
}

/** A transfer as erp-be returns it (and accepts back as an edit). Number, status and posted data are server-owned. */
export class Transfer {
    transferId: number = null;
    transferNumber?: string;
    postingDate: string = null;
    documentDate: string = null;
    referenceNo: string = null;
    description: string = null;
    status?: number;
    statusDescription?: string;
    statusColor?: string;
    postedDate?: string;
    postedBy?: number;
    postedByName?: string;
    lines: TransferLine[] = [];
    userFullName?: string;
    changeDate?: string;
}

export interface TransferSearch {
    transferNumber?: string;
    statusIdList?: number[];
    postingDateFrom?: string;
    postingDateTo?: string;
    page: Paging;
}

export interface TransferList {
    transfers: Transfer[];
    page: Paging;
}

export interface TransferStatusOption {
    statusId: number;
    statusDescription: string;
    color?: string;
    isDefault?: number;
}

export interface ItemOption {
    itemId: number;
    itemCode: string;
    itemName: string;
    unitId?: number;
    unitName?: string;
    unitList?: { unitId: number; unitName: string; conversionRate: number }[];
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

export const TRANSFER_DEFAULT_STATUSES: TransferStatusOption[] = [
    { statusId: TRANSFER_STATUS_DRAFT, statusDescription: 'Draft', isDefault: 1 },
    { statusId: TRANSFER_STATUS_POSTED, statusDescription: 'Posted', isDefault: 0 },
    { statusId: TRANSFER_STATUS_CANCELLED, statusDescription: 'Cancelled', isDefault: 0 },
];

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
