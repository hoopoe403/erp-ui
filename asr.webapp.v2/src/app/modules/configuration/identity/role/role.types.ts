import { BaseModel } from "app/core/type/base/BaseModel";
import { Paging } from "app/core/type/paging/paging.type";

/** A role as erp-be returns it (/api/configuration/identity/role) and as the form sends it back. */
export class Role extends BaseModel {
    roleId: number;
    roleCode: string;
    roleName: string;
    /** a status id, e.g. 1000001 Active / 1000000 Inactive */
    status: any;
    changeDate?: string;
    /** who last changed it (username) */
    userFullName?: string;
    statusDescription: string;
    statusColor: string;
    userIdList: Array<number>;
    menuIdList: Array<number>;
    accessIdList: Array<number>;
    statusIdList: Array<number>;
    page: Paging;
}

/** One page of the role list - POST /findByObj. */
export interface RoleList {
    roles: Role[];
    page: Paging;
}
