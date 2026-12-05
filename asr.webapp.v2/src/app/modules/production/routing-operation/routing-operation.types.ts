import { Paging } from "app/core/type/paging/paging.type";
import { ATTRIBUTE_STATUSES } from "app/modules/inventory/attribute/attribute.types";

/** Hard-coded, like the inventory modules: a routing is Active (the default) or Inactive. */
export const ROUTING_OPERATION_STATUSES: Array<any> = ATTRIBUTE_STATUSES;
export const ROUTING_OPERATION_STATUS_ACTIVE = 1000001;

/** What can be placed on a routing's canvas. */
export type RoutingNodeType = 'ITEM' | 'PRODUCT' | 'OPERATION';

/**
 * A routing (`/api/production/routingOperation`): how something is made - a named layout of items, products and operations,
 * its bill of materials and its steps in one. `nodes` and `links` are left out of the paged list. The output (what it finally
 * makes) and the step numbers are worked out by the server; `isDefault` marks the routing production uses for that output.
 */
export class RoutingOperation {
    routingId: number;
    routingCode: string;
    routingName: string;
    description: string;
    status: number;
    statusDescription: string;
    statusColor: string;
    isDefault: boolean;
    outputItemType?: RoutingNodeType;
    outputItemId?: number;
    outputItemCode?: string;
    outputItemName?: string;
    nodes: Array<RoutingNode>;
    links: Array<RoutingLink>;
    userId: string;
    userFullName: string;
    changeDate: string;
}

/**
 * One item placed on the canvas. `itemId` points at the item, product or operation given by `itemType`;
 * `positionX`/`positionY` are its top-left corner in canvas pixels. The same item may be placed more than once.
 */
export class RoutingNode {
    routingNodeId: number;
    /** Client-generated and saved with the node: links refer to nodes by it, so they work before the nodes have ids. */
    nodeKey: string;
    itemType: RoutingNodeType;
    itemId: number;
    itemCode: string;
    itemName: string;
    positionX: number;
    positionY: number;
    /** Operations only: the order of the steps (10, 20...), worked out by the server from the links. */
    stepNo?: number;
    /** Operations only, optional. */
    setupTimeMinutes?: number;
    runTimeMinutes?: number;
    description?: string;
    /** Server-derived, for a material/product part: whether it has a routing of its own (can be unfolded). */
    hasRouting?: boolean;
}

/**
 * A directed link on the canvas: the output of `fromNodeKey` goes into `toNodeKey` - e.g. two items into an
 * Assembly operation, that operation into the next one, the last one into its output. An operation's output is a raw
 * material (an intermediate part, which can feed a later operation) or a product; a product is only ever an output,
 * never a source. One end is always an operation.
 */
export class RoutingLink {
    routingLinkId: number;
    fromNodeKey: string;
    toNodeKey: string;
    /** Input (item/product -> operation): how much goes in per one output. Output (operation -> item/product): how much one run
     * makes. A hand-over between two operations has none. In `unitId`, one of that item's or product's units. */
    quantity?: number;
    unitId?: number;
    unitName?: string;
    /** Input links only: extra waste. */
    scrapPercent?: number;
    /** Given by size: pieces x length x width (x height) in a length unit - the quantity is then calculated by the server. */
    pieces?: number;
    length?: number;
    width?: number;
    height?: number;
    dimensionUnitId?: number;
    dimensionUnitName?: string;
}

/** A unit an arrow at an item or product may use - that item's or product's own units, primary first. */
export interface RoutingUnit {
    unitId: number;
    unitName: string;
    isPrimary?: boolean;
}

/** An item, product or operation in the canvas palette, before it is placed. */
export type RoutingPaletteItem = Pick<RoutingNode, 'itemType' | 'itemId' | 'itemCode' | 'itemName'>;

/** An operation (`/api/production/operation`) - a production step such as cutting or assembly. */
export class Operation {
    operationId: number;
    operationCode: string;
    operationName: string;
    status: number;
    statusDescription: string;
    statusColor: string;
    userId: string;
    userFullName: string;
    changeDate: string;
}

export class RoutingOperationSearch {
    routingCode: string;
    routingName: string;
    statusIdList: Array<number> = [];
    page: Paging;
}
