import { Paging } from 'app/core/type/paging/paging.type';

/** TBL_ITEM_LEDGER_SOURCE_TYPE ids - the document that created a serial. */
export const SOURCE_TYPE_ITEM_JOURNAL = 1;
export const SOURCE_TYPE_TRANSFER = 2;
export const SOURCE_TYPE_PRODUCTION = 5;

export interface SerialNumberEntry {
    serialNumberEntryId: number;
    serialNumberId: number;
    serialNo: string;
    itemLedgerEntryId: number;
    quantity: number;
    warehouseId: number;
    warehouseName: string;
    postingDate: any;
    ledgerEntryTypeId: number;
    ledgerEntryTypeName: string;
    entryKindId: number;
    sourceTypeId: number;
    sourceTypeName: string;
    sourceId: number;
    sourceNumber: string;
}

export interface SerialNumber {
    serialNumberId: number;
    serialNo: string;
    itemTypeId: number;
    itemId: number;
    itemCode: string;
    itemName: string;
    itemVariantId: number;
    variantSku: string;
    warehouseId: number;
    warehouseName: string;
    quantity: number;
    quantityRemaining: number;
    unitId: number;
    unitName: string;
    parentSerialNumberId: number;
    parentSerialNo: string;
    sourceTypeId: number;
    sourceTypeName: string;
    sourceId: number;
    sourceNumber: string;
    entries: SerialNumberEntry[];
    userFullName: string;
    changeDate: any;
}

export interface SerialNumberSearch {
    searchText: string;
    warehouseIdList: number[];
    inStockOnly: boolean;
    sourceTypeId?: number;
    sourceId?: number;
    itemId?: number;
    page: Paging;
}

export interface SerialNumberList {
    serialNumbers: SerialNumber[];
    page: Paging;
}

export interface WarehouseOption {
    warehouseId: number;
    warehouseName: string;
}
