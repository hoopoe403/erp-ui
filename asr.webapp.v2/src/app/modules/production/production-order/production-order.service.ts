import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import {
    MakeableOption, PRODUCTION_ORDER_DEFAULT_STATUSES, ProductionOrder, ProductionOrderList, ProductionOrderRequest, ProductionOrderSearch,
    ProductionOrderStatusOption, WarehouseOption
} from './production-order.types';

export type ProductionOrderAction = 'release' | 'finish' | 'cancel';

/**
 * erp-be's Production Order API (/api/production/productionOrder). Plain HTTP semantics - no envelope: a successful call's body
 * IS the resource; a failure is an HTTP error whose RFC 7807 `detail` holds the readable text (400 invalid, 404 not found,
 * 409 no active routing / wrong status for the change / more output than is left to make).
 */
@Injectable({
    providedIn: 'root'
})
export class ProductionOrderService {

    private url: string = 'production/productionOrder/';

    constructor(private _httpClient: HttpClient) {
    }

    getOrdersOnInit(search: ProductionOrderSearch): Observable<ProductionOrderList> {
        return this._httpClient.post<ProductionOrderList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getOrders(search: ProductionOrderSearch): Observable<ProductionOrderList> {
        return this._httpClient.post<ProductionOrderList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    getOrder(id: number): Observable<ProductionOrder> {
        return this._httpClient.get<ProductionOrder>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - the Planned order with its number, components and steps copied from the routing, availability checked. */
    create(order: ProductionOrderRequest): Observable<ProductionOrder> {
        return this._httpClient.post<ProductionOrder>(ApiHelperService.BASE_URL + this.url + 'create', order);
    }

    /** Planned orders only - the components and steps are copied from the routing again. */
    edit(order: ProductionOrderRequest): Observable<ProductionOrder> {
        return this._httpClient.post<ProductionOrder>(ApiHelperService.BASE_URL + this.url + 'edit', order);
    }

    changeStatus(id: number, action: ProductionOrderAction): Observable<ProductionOrder> {
        return this._httpClient.post<ProductionOrder>(ApiHelperService.BASE_URL + this.url + id + '/' + action, {});
    }

    /** Posts made output: the output goes into stock and the materials it took are consumed (backflush). */
    postOutput(id: number, quantity: number, postingDate: string): Observable<ProductionOrder> {
        return this._httpClient.post<ProductionOrder>(ApiHelperService.BASE_URL + this.url + id + '/output', { quantity, postingDate: postingDate || null });
    }

    /** 201 - a new Planned order that makes a short material (one that has a routing). */
    produceComponent(id: number, componentId: number): Observable<ProductionOrder> {
        return this._httpClient.post<ProductionOrder>(ApiHelperService.BASE_URL + this.url + id + '/components/' + componentId + '/produce', {});
    }

    /** Re-checks every open order against stock, earliest due date first. */
    checkAvailability(): Observable<any> {
        return this._httpClient.post(ApiHelperService.BASE_URL + this.url + 'checkAvailability', {});
    }

    getStatuses(): Observable<ProductionOrderStatusOption[]> {
        return this._httpClient.get<ProductionOrderStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : PRODUCTION_ORDER_DEFAULT_STATUSES),
            catchError(() => of(PRODUCTION_ORDER_DEFAULT_STATUSES))
        );
    }

    /** Everything that can be made - products first, then materials. */
    getMakeables(): Observable<MakeableOption[]> {
        const products = this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/product/drp/list').pipe(
            map(rows => (rows || []).map(x => ({ key: '2:' + x.productId, itemTypeId: 2, itemId: x.productId, code: x.productCode, name: x.productName }))));
        const items = this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/item/drp/list').pipe(
            map(rows => (rows || []).map(x => ({ key: '1:' + x.itemId, itemTypeId: 1, itemId: x.itemId, code: x.itemCode, name: x.itemName }))));
        return forkJoin([products, items]).pipe(map(([p, i]) => [...p, ...i]));
    }

    /** The active production warehouses - where materials are taken from. */
    getProductionWarehouses(): Observable<WarehouseOption[]> {
        return this._httpClient.get<WarehouseOption[]>(ApiHelperService.BASE_URL + 'inventory/warehouse/drp/production');
    }

    getWarehouses(): Observable<WarehouseOption[]> {
        return this._httpClient.get<WarehouseOption[]>(ApiHelperService.BASE_URL + 'inventory/warehouse/drp/list');
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }
}
