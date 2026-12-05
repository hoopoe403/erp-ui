import { Paging } from 'app/core/type/paging/paging.type';

/** Stock of one item (and variant) in one warehouse, in the item's stock unit. */
export interface StockRow {
    itemStockId: number;
    itemTypeId?: number;
    itemId: number;
    itemCode: string;
    itemName: string;
    itemVariantId: number;
    variantSku: string;
    warehouseId: number;
    warehouseName: string;
    warehouseTypeId: number;
    quantity: number;
    stockUnitId: number;
    stockUnitName: string;
    changeDate: string;
}

export interface StockSearch {
    itemTypeId?: number;
    itemId?: number;
    warehouseId?: number;
    warehouseTypeId?: number;
    itemName?: string;
    onlyInStock?: boolean;
    page: Paging;
}

/** One stock movement: quantity is signed (+ in, - out) in the stock unit. */
export interface MovementRow {
    itemLedgerEntryId: number;
    postingDate: string;
    ledgerEntryTypeId: number;
    ledgerEntryTypeName: string;
    entryKindId: number;
    entryKindName: string;
    reversesEntryId: number;
    itemCode: string;
    itemName: string;
    variantSku: string;
    warehouseName: string;
    quantity: number;
    stockUnitName: string;
    sourceQuantity: number;
    sourceUnitName: string;
    sourceTypeId: number;
    sourceTypeName: string;
    sourceId: number;
    sourceNumber: string;
    description: string;
    userFullName: string;
}

export interface MovementSearch {
    itemTypeId?: number;
    itemId?: number;
    warehouseId?: number;
    ledgerEntryTypeId?: number;
    sourceNumber?: string;
    postingDateFrom?: string;
    postingDateTo?: string;
    page: Paging;
}

export interface ReportItemOption {
    itemId: number;
    itemCode: string;
    itemName: string;
}

export interface ReportWarehouseOption {
    warehouseId: number;
    warehouseName: string;
}

export interface ReportOption {
    id: number;
    name: string;
}

/** ITEM_LEDGER_SOURCE_TYPE id of an item journal - its entries link to the journal. */
export const SOURCE_TYPE_ITEM_JOURNAL = 1;
/** ITEM_LEDGER_SOURCE_TYPE id of a transfer order - its entries link to the transfer. */
export const SOURCE_TYPE_TRANSFER_ORDER = 2;
/** ITEM_LEDGER_ENTRY_KIND id of a reversal. */
export const ENTRY_KIND_REVERSAL = 2;
