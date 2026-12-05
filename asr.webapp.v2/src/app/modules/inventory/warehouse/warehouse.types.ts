import { Paging } from "app/core/type/paging/paging.type";

/** OWNER_TYPE_ID of an organization - the only kind of owner the backend accepts for now. */
export const OWNER_TYPE_ORGANIZATION = 1;
/** Warehouse status ids (TBL_STATUS). */
export const WAREHOUSE_STATUS_ACTIVE = 1000001;
export const WAREHOUSE_STATUS_INACTIVE = 1000000;
/** Warehouse type ids (TBL_WAREHOUSE_TYPE): production takes items only from production warehouses. */
export const WAREHOUSE_TYPE_INVENTORY = 1;
export const WAREHOUSE_TYPE_PRODUCTION = 2;
/** TBL_UNIT.UNIT_TYPE of length and weight units. */
export const UNIT_TYPE_LENGTH = 1;
export const UNIT_TYPE_WEIGHT = 2;

/**
 * A warehouse as erp-be's Warehouse API returns it (and accepts it back as an edit). The names, status
 * description/colour and audit fields are server-owned; the owner and branch are fixed once it exists.
 */
export class Warehouse {
    warehouseId: number = null;
    warehouseCode: string = null;
    warehouseName: string = null;
    warehouseLength: number = null;
    warehouseWidth: number = null;
    warehouseHeight: number = null;
    dimensionsUnitId: number = null;
    dimensionsUnitName?: string;
    weightCapacity: number = null;
    weightUnitId: number = null;
    weightUnitName?: string;
    ownerTypeId: number = OWNER_TYPE_ORGANIZATION;
    ownerId: number = null;
    ownerName?: string;
    branchId: number = null;
    branchName?: string;
    warehouseTypeId: number = null;
    warehouseTypeName?: string;
    status: number = null;
    statusDescription?: string;
    statusColor?: string;
    userId?: string;
    userFullName?: string;
    changeDate?: string;
}

/** The list's criteria plus paging; empty = don't filter. */
export class WarehouseSearch {
    warehouseCode: string = null;
    warehouseName: string = null;
    ownerId: number = null;
    branchId: number = null;
    warehouseTypeId: number = null;
    statusIdList: Array<number> = [];
    page: Paging;
}

export interface WarehouseList {
    warehouses: Warehouse[];
    page: Paging;
}

export interface WarehouseStatusOption {
    statusId: number;
    statusDescription: string;
    color?: string;
    isDefault?: number;
}

export interface WarehouseTypeOption {
    warehouseTypeId: number;
    warehouseTypeCode: string;
    warehouseTypeName: string;
}

export interface OrganizationOption {
    organizationId: number;
    organizationName: string;
}

export interface BranchOption {
    branchId: number;
    branchName: string;
}

export interface UnitOption {
    unitId: number;
    unitName: string;
    unitType: number;
}

/** Shown while TBL_TABLE_STATUS has no rows for TBL_WAREHOUSE. */
export const WAREHOUSE_DEFAULT_STATUSES: WarehouseStatusOption[] = [
    { statusId: WAREHOUSE_STATUS_ACTIVE, statusDescription: 'Active', isDefault: 1 },
    { statusId: WAREHOUSE_STATUS_INACTIVE, statusDescription: 'Inactive', isDefault: 0 },
];
