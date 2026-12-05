import { Paging } from "app/core/type/paging/paging.type";
import { ATTRIBUTE_STATUSES, AttributeValue } from "../attribute/attribute.types";
import { suggestedSku } from "../product/product.types";
import { UnitRow } from "app/modules/configuration/shared/unit-properties-dialog/unit-properties-dialog.types";

/** Hard-coded, like the other inventory modules: an item is Active (the default) or Inactive. */
export const ITEM_STATUSES: Array<any> = ATTRIBUTE_STATUSES;
export const ITEM_STATUS_ACTIVE = 1000001;

/**
 * An item (`/api/inventory/item`). `categoryId` must be a leaf of the item category tree;
 * the unit and the account are optional; `unitList` holds the units it is counted in (one primary, the others with a
 * conversion rate to it) and `unitId` is its primary unit. Like a product (without the brand): a list attribute can be
 * given several values and the server generates a variant (SKU) per combination of the list values; a number or text
 * attribute has one value, shared by all variants. When the category has attributes assigned, only those (and their
 * allowed values) can be used. `attributeIds` (the list attributes with values) is read-only. Both are left out of the
 * paged list; a single item (get, create, edit) carries them.
 */
export class Item {
    itemId: number;
    /** Required, unique, at most 38 characters. */
    itemCode: string;
    itemName: string;
    categoryId: number;
    categoryFullCode: string;
    categoryFullName: string;
    accountId: number;
    accountFullCode: string;
    accountFullName: string;
    unitId: number;
    unitName: string;
    unitList: Array<UnitRow>;
    technicalNumber: string;
    status: number;
    statusDescription: string;
    statusColor: string;
    attributeIds: Array<number>;
    attributeValues: Array<ItemAttributeValue>;
    /** Sent on save only: the SKU chosen for each combination (blank = let the server generate it). */
    variantSkus?: Array<ItemVariantSku>;
    userId: string;
    userFullName: string;
    changeDate: string;
}

/** What the item form sends for a value: the column that fits the attribute's data type. */
export class ItemAttributeValueInput {
    attributeId: number;
    valueId?: number;
    valueNum?: number;
    valueText?: string;
}

/** An item's value of an attribute (TBL_ITEM_ATTRIBUTE_VALUE). */
export class ItemAttributeValue extends ItemAttributeValueInput {
    itemAttributeValueId: number;
    itemId: number;
    attributeCode: string;
    attributeName: string;
    dataType: string;
    /** The list value's text, for a LIST attribute. */
    attributeValue: string;
    status: number;
    statusDescription: string;
    statusColor: string;
    userFullName: string;
    changeDate: string;
}

export class ItemSearch {
    itemCode: string;
    itemName: string;
    technicalNumber: string;
    categoryId: number;
    accountId: number;
    unitId: number;
    statusIdList: Array<number> = [];
    page: Paging;
}

/**
 * A variant (SKU) of an item (`/api/inventory/itemVariant`): one value per variant attribute of the item
 * (`attributeValueIds`). `combinationKey` is derived by the server.
 */
export class ItemVariant {
    itemVariantId: number;
    itemId: number;
    itemName: string;
    sku: string;
    barcode: string;
    combinationKey: string;
    attributeValueIds: Array<number>;
    status: number;
    statusDescription: string;
    statusColor: string;
    userId: string;
    userFullName: string;
    changeDate: string;
}

/** A variant's value row (TBL_ITEM_VARIANT_ATTRIBUTE_VALUE, history in its _LOG table), active or removed. */
export class ItemVariantAttributeValueRow {
    itemVariantAttributeValueId: number;
    itemVariantId: number;
    attributeValueId: number;
    attributeId: number;
    attributeCode: string;
    attributeName: string;
    attributeValue: string;
    status: number;
    statusDescription: string;
    statusColor: string;
    userFullName: string;
    changeDate: string;
}

/** The SKU chosen on the item form for one combination of its list values. */
export class ItemVariantSku {
    attributeValueIds: Array<number>;
    sku: string;
}

/** A variant that already uses a SKU (`POST itemVariant/checkSkus`) - of any item, active or inactive. */
export class ItemVariantSkuUsage {
    sku: string;
    itemVariantId: number;
    itemId: number;
    itemCode: string;
    itemName: string;
    combinationKey: string;
    status: number;
}

/**
 * The SKU the backend generates for an item's combination (ItemVariantGeneration.proposedSku) - the same rule as
 * for a product: the item code, then each value's short code (else its text), joined by '-'.
 */
export function suggestedItemSku(item: { itemId?: number; itemCode?: string; itemName?: string },
                                 values: Array<AttributeValue>): string {
    return suggestedSku({ productId: item.itemId, productCode: item.itemCode, productName: item.itemName }, values);
}
