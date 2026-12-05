import { Paging } from 'app/core/type/paging/paging.type';

/** TBL_TABLE_STATUS ids of TBL_PRODUCTION_ORDER - the contract with ProductionOrderStatus in erp-be. */
export const PRODUCTION_ORDER_STATUS_PLANNED = 1000102;
export const PRODUCTION_ORDER_STATUS_RELEASED = 1000097;
export const PRODUCTION_ORDER_STATUS_IN_PROGRESS = 1000103;
export const PRODUCTION_ORDER_STATUS_FINISHED = 1000104;
export const PRODUCTION_ORDER_STATUS_CANCELLED = 1000096;
export const PRODUCTION_ORDER_OPEN_STATUSES = [PRODUCTION_ORDER_STATUS_PLANNED, PRODUCTION_ORDER_STATUS_RELEASED, PRODUCTION_ORDER_STATUS_IN_PROGRESS];

/** TBL_PRODUCTION_AVAILABILITY - the contract with ProductionAvailability in erp-be. */
export const AVAILABILITY_IN_STOCK = 1;
export const AVAILABILITY_READY_TO_PRODUCE = 2;
export const AVAILABILITY_MATERIAL_SHORTAGE = 3;

export interface AvailabilityOption {
    id: number;
    name: string;
    color: string;
}

export const AVAILABILITIES: AvailabilityOption[] = [
    { id: AVAILABILITY_IN_STOCK, name: 'In Stock', color: 'bg-green-600' },
    { id: AVAILABILITY_READY_TO_PRODUCE, name: 'Ready to Produce', color: 'bg-blue-600' },
    { id: AVAILABILITY_MATERIAL_SHORTAGE, name: 'Material Shortage', color: 'bg-red-600' },
];

export interface ProductionOrderStatusOption {
    statusId: number;
    statusDescription: string;
    statusColor?: string;
}

export const PRODUCTION_ORDER_DEFAULT_STATUSES: ProductionOrderStatusOption[] = [
    { statusId: PRODUCTION_ORDER_STATUS_PLANNED, statusDescription: 'Planned', statusColor: 'bg-sky-500' },
    { statusId: PRODUCTION_ORDER_STATUS_RELEASED, statusDescription: 'Released', statusColor: 'bg-blue-600' },
    { statusId: PRODUCTION_ORDER_STATUS_IN_PROGRESS, statusDescription: 'In Progress', statusColor: 'bg-amber-500' },
    { statusId: PRODUCTION_ORDER_STATUS_FINISHED, statusDescription: 'Finished', statusColor: 'bg-green-600' },
    { statusId: PRODUCTION_ORDER_STATUS_CANCELLED, statusDescription: 'Cancelled', statusColor: 'bg-gray-500' },
];

export interface ProductionOrderComponent {
    productionOrderComponentId: number;
    lineNumber: number;
    itemTypeId: number;
    itemId: number;
    itemCode: string;
    itemName: string;
    stepNo: number;
    quantityPer: number;
    unitId: number;
    unitName: string;
    scrapPercent: number;
    quantityRequired: number;
    quantityConsumed: number;
    quantityAvailable: number;
    quantityShort: number;
    hasRouting: boolean;
}

export interface ProductionOrderOperation {
    productionOrderOperationId: number;
    stepNo: number;
    operationId: number;
    operationCode: string;
    operationName: string;
    setupTimeMinutes: number;
    runTimeMinutes: number;
    plannedMinutes: number;
}

export class ProductionOrder {
    productionOrderId: number;
    productionOrderNumber: string;
    itemTypeId: number;
    itemId: number;
    itemCode: string;
    itemName: string;
    routingId: number;
    routingCode: string;
    quantity: number;
    unitId: number;
    unitName: string;
    quantityFinished: number;
    productionWarehouseId: number;
    productionWarehouseName: string;
    outputWarehouseId: number;
    outputWarehouseName: string;
    dueDate: any;
    salesOrderId: number;
    salesOrderNumber: string;
    salesOrderLineId: number;
    parentProductionOrderId: number;
    parentProductionOrderNumber: string;
    availabilityId: number;
    availabilityName: string;
    availabilityCheckedAt: any;
    description: string;
    status: number;
    statusDescription: string;
    statusColor: string;
    releasedDate: any;
    releasedByName: string;
    finishedDate: any;
    components: ProductionOrderComponent[] = [];
    operations: ProductionOrderOperation[] = [];
    userFullName: string;
    changeDate: any;
}

/** What the order form sends - create and edit (edit = create plus the id). */
export interface ProductionOrderRequest {
    productionOrderId?: number;
    itemTypeId: number;
    itemId: number;
    routingId?: number;
    quantity: number;
    dueDate: string;
    productionWarehouseId: number;
    outputWarehouseId: number;
    description: string;
}

export interface ProductionOrderSearch {
    searchText: string;
    statusIdList: number[];
    availabilityIdList: number[];
    dueDateFrom: string;
    dueDateTo: string;
    salesOrderId?: number;
    page: Paging;
}

export interface ProductionOrderList {
    productionOrders: ProductionOrder[];
    page: Paging;
}

/** Something that can be made: a material (1) or a product (2), keyed "<type>:<id>". */
export interface MakeableOption {
    key: string;
    itemTypeId: number;
    itemId: number;
    code: string;
    name: string;
}

export interface WarehouseOption {
    warehouseId: number;
    warehouseCode?: string;
    warehouseName: string;
}

export function availability(id: number): AvailabilityOption {
    return AVAILABILITIES.find(a => a.id === id) || null;
}

/** A date for <input type="date"> - "yyyy-MM-dd". */
export function toInputDate(value: any): string {
    if (value === null || value === undefined || value === '')
        return null;
    if (typeof value === 'string')
        return value.substring(0, 10);
    const d = new Date(value);
    const pad = (n: number) => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
