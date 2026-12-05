import { Paging } from "app/core/type/paging/paging.type";

/** A status an item category can have. */
export class ItemCategoryStatus {
    statusId: number;
    statusDescription: string;
    color: string;
    isDefault: number;
}

// Hard-coded: an item category is Active (the default for a new one) or Inactive.
export const ITEM_CATEGORY_STATUSES: Array<ItemCategoryStatus> = [
    { statusId: 1000001, statusDescription: 'Active', color: 'bg-green-500', isDefault: 1 },
    { statusId: 1000000, statusDescription: 'Inactive', color: 'bg-red-500', isDefault: 0 },
];

/** Fills statusDescription / statusColor from ITEM_CATEGORY_STATUSES when the backend only sends the status id. */
export function withCategoryStatusInfo(category: ItemCategory): ItemCategory {
    const status = ITEM_CATEGORY_STATUSES.find(x => x.statusId === category.status);
    if (status) {
        category.statusDescription = category.statusDescription || status.statusDescription;
        category.statusColor = category.statusColor || status.color;
    }
    return category;
}

/**
 * An attribute assigned to an item category, with the values its items may use: the allowed
 * value ids of a LIST attribute (at least one); empty for a number or text attribute - any value.
 */
export interface ItemCategoryAttribute {
    attributeId: number;
    attributeValueIds: Array<number>;
}

/**
 * An item category as the API returns it. fullCode, fullName, levelId, parentFullName, status
 * description/colour and the audit fields are server-owned: the backend ignores them on save.
 * `attributes` limits the category's items to those attributes and values; a category without
 * any leaves every attribute open.
 */
export class ItemCategory {
    itemCategoryId: number;
    itemCategoryCode: string;
    fullCode: string;
    itemCategoryName: string;
    fullName: string;
    parentId: number;
    parentFullName: string;
    orderDeadline: number;
    orderCriticalPoint: number;
    levelId: number;
    status: number;
    statusDescription: string;
    statusColor: string;
    userId: string;
    userFullName: string;
    changeDate: string;
    attributes: Array<ItemCategoryAttribute>;
}

export class ItemCategorySearch {
    itemCategoryCode: string;
    itemCategoryName: string;
    fullCode: string;
    fullName: string;
    parentId: number;
    levelId: number;
    statusIdList: Array<number> = [];
    page: Paging;
}

/** A node of the category tree page (nested, before MatTreeFlattener flattens it). */
export class ItemCategoryNode {
    category: ItemCategory;
    children: Array<ItemCategoryNode> = [];
}

/** A flattened tree node, the shape MatTree renders. */
export class ItemCategoryFlatNode {
    id: number;
    category: ItemCategory;
    level: number;
    expandable: boolean;
}
