import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import {
    CustomerOption, ItemOption, Option, SalesAgent, SalesOrder, SalesOrderList, SalesOrderSearch, SalesOrderStatusCount, SalesOrderStatusOption,
    SALES_ORDER_DEFAULT_STATUSES, UserOption, VariantOption, WarehouseOption
} from './sales-order.types';

export type SalesOrderAction = 'submit' | 'approve' | 'reject' | 'reopen' | 'hold' | 'removeHold' | 'confirmForProduction' | 'cancel';

/**
 * erp-be's Sales Order API (/api/sales/salesOrder). Plain HTTP semantics - no envelope: a successful call's body IS the
 * resource; a failure is an HTTP error whose RFC 7807 `detail` holds the readable text (400 invalid, missing reason or
 * unknown customer, 404 not found, 409 wrong status for the change / not ready to submit / inactive customer / already shipped).
 */
@Injectable({
    providedIn: 'root'
})
export class SalesOrderService {

    private url: string = 'sales/salesOrder/';

    constructor(private _httpClient: HttpClient) {
    }

    getSalesOrdersOnInit(search: SalesOrderSearch): Observable<SalesOrderList> {
        return this._httpClient.post<SalesOrderList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getSalesOrders(search: SalesOrderSearch): Observable<SalesOrderList> {
        return this._httpClient.post<SalesOrderList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    getSalesOrder(id: number): Observable<SalesOrder> {
        return this._httpClient.get<SalesOrder>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - the stored draft with its id, number, the customer's terms and the totals. */
    create(order: SalesOrder): Observable<SalesOrder> {
        return this._httpClient.post<SalesOrder>(ApiHelperService.BASE_URL + this.url + 'create', order);
    }

    edit(order: SalesOrder): Observable<SalesOrder> {
        return this._httpClient.post<SalesOrder>(ApiHelperService.BASE_URL + this.url + 'edit', order);
    }

    /** A status change - 'submit', 'approve', 'reject', 'reopen', 'hold', 'removeHold', 'confirmForProduction' or 'cancel'. */
    changeStatus(id: number, action: SalesOrderAction, reason?: string): Observable<SalesOrder> {
        return this._httpClient.post<SalesOrder>(ApiHelperService.BASE_URL + this.url + id + '/' + action, { reason: reason || null });
    }

    /** How many orders are in each status, plus the late ones (statusId null). */
    getStatusCounts(): Observable<SalesOrderStatusCount[]> {
        return this._httpClient.get<SalesOrderStatusCount[]>(ApiHelperService.BASE_URL + this.url + 'statusCounts');
    }

    getSalesAgents(): Observable<SalesAgent[]> {
        return this._httpClient.get<SalesAgent[]>(ApiHelperService.BASE_URL + 'sales/salesAgent/list');
    }

    getSalesAgent(id: number): Observable<SalesAgent> {
        return this._httpClient.get<SalesAgent>(ApiHelperService.BASE_URL + 'sales/salesAgent/' + id);
    }

    saveSalesAgent(agent: SalesAgent): Observable<SalesAgent> {
        return this._httpClient.post<SalesAgent>(ApiHelperService.BASE_URL + 'sales/salesAgent/' + (agent.salesAgentId ? 'edit' : 'create'), agent);
    }

    getUsers(): Observable<UserOption[]> {
        return this._httpClient.get<UserOption[]>(ApiHelperService.BASE_URL + 'configuration/identity/user/drp/list');
    }

    getStatuses(): Observable<SalesOrderStatusOption[]> {
        return this._httpClient.get<SalesOrderStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : SALES_ORDER_DEFAULT_STATUSES)
        );
    }

    /** Up to 20 active customers whose code, name, company or phone contains `text` - the customer picker. */
    searchCustomers(text: string): Observable<CustomerOption[]> {
        const search = {
            searchText: text || null,
            statusIdList: [1],
            page: { pageNumber: 1, pageSize: 20, length: 0, flag: false, sort: 'displayName', order: 'asc' }
        };
        return this._httpClient.post<any>(ApiHelperService.BASE_URL + 'configuration/customer/customer/findByObj', search).pipe(
            map(list => (list && list.customers) || [])
        );
    }

    getItems(): Observable<ItemOption[]> {
        return this._httpClient.get<ItemOption[]>(ApiHelperService.BASE_URL + 'inventory/item/drp/list');
    }

    /** One item with its stock unit and its other units (unitList). */
    getItem(itemId: number): Observable<ItemOption> {
        return this._httpClient.get<ItemOption>(ApiHelperService.BASE_URL + 'inventory/item/' + itemId);
    }

    getProducts(): Observable<any[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/product/drp/list');
    }

    /** A product's units, primary first (the same list routings use). */
    getProductUnits(productId: number): Observable<{ unitId: number; unitName: string; isPrimary?: boolean; conversionRate?: number }[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'production/routingOperation/drp/units',
            { params: { itemType: 'PRODUCT', itemId: String(productId) } });
    }

    getVariants(itemId: number): Observable<VariantOption[]> {
        return this._httpClient.get<VariantOption[]>(ApiHelperService.BASE_URL + 'inventory/itemVariant/item/' + itemId);
    }

    getWarehouses(): Observable<WarehouseOption[]> {
        return this._httpClient.get<WarehouseOption[]>(ApiHelperService.BASE_URL + 'inventory/warehouse/drp/list');
    }

    getOrganizations(): Observable<Option[]> {
        return this.options('configuration/organization/organization/drp/list', 'organizationId', 'organizationName');
    }

    getBranches(organizationId: number): Observable<Option[]> {
        return this.options('configuration/organization/branch/drp/list/' + organizationId, 'branchId', 'branchName');
    }

    getCurrencies(): Observable<Option[]> {
        return this.options('financial/currency/drp/list', 'currencyId', 'currencyName');
    }

    getVatGroups(): Observable<Option[]> {
        return this.options('financial/vatGroup/drp/active', 'vatGroupId', 'vatGroupName');
    }

    getVatProductGroups(): Observable<Option[]> {
        return this.options('financial/vatProductGroup/drp/active', 'vatProductGroupId', 'vatProductGroupName');
    }

    getPaymentTypes(): Observable<Option[]> {
        return this.options('financial/paymentType/drp/active', 'paymentTypeId', 'paymentTypeName');
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }

    private options(path: string, idField: string, nameField: string): Observable<Option[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + path).pipe(
            map(rows => (rows || []).map(r => ({ id: r[idField], name: r[nameField] })))
        );
    }
}
