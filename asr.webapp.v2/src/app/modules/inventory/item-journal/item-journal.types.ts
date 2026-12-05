import { Paging } from 'app/core/type/paging/paging.type';

/** Journal type ids (TBL_ITEM_JOURNAL_TYPE) - a contract with the backend. */
export const JOURNAL_TYPE_OPENING = 1;
export const JOURNAL_TYPE_ADJUSTMENT = 2;
export const JOURNAL_TYPE_PHYSICAL_COUNT = 3;
/** Line entry types (TBL_ITEM_JOURNAL_ENTRY_TYPE): stock in / stock out. */
export const ENTRY_TYPE_IN = 1;
export const ENTRY_TYPE_OUT = 2;
/** Journal status ids (TBL_STATUS). */
export const JOURNAL_STATUS_DRAFT = 1000007;
export const JOURNAL_STATUS_POSTED = 1000092;
export const JOURNAL_STATUS_CANCELLED = 1000096;

/** One row of an item journal. QUANTITY is in unitId; on a physical count it is what was counted. */
export class ItemJournalLine {
    itemJournalLineId?: number = null;
    lineNo?: number;
    entryTypeId: number = null;
    entryTypeName?: string;
    /** 1 = material (default), 2 = product. */
    itemTypeId: number = 1;
    itemId: number = null;
    itemCode?: string;
    itemName?: string;
    itemVariantId: number = null;
    variantSku?: string;
    warehouseId: number = null;
    warehouseName?: string;
    unitId: number = null;
    unitName?: string;
    quantity: number = null;
    unitCost: number = null;
    description: string = null;
    /** Products only: picked when stock leaves, typed when it comes in by hand. */
    serialNumbers: string[] = [];
}

/** An item journal as erp-be returns it (and accepts back as an edit). Number, status and posted data are server-owned. */
export class ItemJournal {
    itemJournalId: number = null;
    journalNumber?: string;
    journalTypeId: number = null;
    journalTypeName?: string;
    postingDate: string = null;
    documentDate: string = null;
    description: string = null;
    status?: number;
    statusDescription?: string;
    statusColor?: string;
    postedDate?: string;
    postedBy?: number;
    postedByName?: string;
    lines: ItemJournalLine[] = [];
    userFullName?: string;
    changeDate?: string;
}

export interface ItemJournalSearch {
    journalNumber?: string;
    journalTypeId?: number;
    statusIdList?: number[];
    postingDateFrom?: string;
    postingDateTo?: string;
    page: Paging;
}

export interface ItemJournalList {
    itemJournals: ItemJournal[];
    page: Paging;
}

export interface JournalTypeOption {
    itemJournalTypeId: number;
    itemJournalTypeCode: string;
    itemJournalTypeName: string;
}

export interface EntryTypeOption {
    itemJournalEntryTypeId: number;
    itemJournalEntryTypeCode: string;
    itemJournalEntryTypeName: string;
}

export interface JournalStatusOption {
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

export const JOURNAL_DEFAULT_STATUSES: JournalStatusOption[] = [
    { statusId: JOURNAL_STATUS_DRAFT, statusDescription: 'Draft', isDefault: 1 },
    { statusId: JOURNAL_STATUS_POSTED, statusDescription: 'Posted', isDefault: 0 },
    { statusId: JOURNAL_STATUS_CANCELLED, statusDescription: 'Cancelled', isDefault: 0 },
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
