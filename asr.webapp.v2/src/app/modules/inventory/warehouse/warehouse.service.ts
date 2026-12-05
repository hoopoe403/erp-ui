import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import { Paging } from 'app/core/type/paging/paging.type';
import {
    BranchOption, OrganizationOption, UnitOption, Warehouse, WarehouseList, WarehouseSearch, WarehouseStatusOption,
    WarehouseTypeOption, WAREHOUSE_DEFAULT_STATUSES
} from './warehouse.types';

/**
 * erp-be's Warehouse API (/api/inventory/warehouse). Plain HTTP semantics - no `{succeed, message, data}`
 * envelope: a successful call's body IS the resource, and a failure is an HTTP error whose RFC 7807 `detail`
 * holds the readable text (400 invalid, 404 not found, 409 duplicate). Owners, branches and units come from
 * their own APIs.
 */
@Injectable({
    providedIn: 'root'
})
export class WarehouseService {

    private url: string = 'inventory/warehouse/';
    private organizationUrl: string = 'configuration/organization/organization/';
    private branchUrl: string = 'configuration/organization/branch/';
    private unitUrl: string = 'shared/unit/';
    private _pagination: BehaviorSubject<Paging | null> = new BehaviorSubject(null);
    private _warehouses: BehaviorSubject<Warehouse[] | null> = new BehaviorSubject(null);

    constructor(private _httpClient: HttpClient) {
    }

    get pagination$(): Observable<Paging> {
        return this._pagination.asObservable();
    }

    get warehouses$(): Observable<Warehouse[]> {
        return this._warehouses.asObservable();
    }

    disposeWarehouses$() {
        this._warehouses.next([]);
    }

    disponsePaginator$() {
        this._pagination.next(null);
    }

    /** The first load: the default statuses only, unless the search already filters by status. */
    getWarehousesOnInit(search: WarehouseSearch): Observable<WarehouseList> {
        return this._httpClient.post<WarehouseList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search).pipe(
            tap(list => this.publish(list))
        );
    }

    getWarehouses(search: WarehouseSearch): Observable<WarehouseList> {
        return this._httpClient.post<WarehouseList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search).pipe(
            tap(list => this.publish(list))
        );
    }

    /** 404 (no such warehouse) arrives as an HTTP error. */
    getWarehouse(id: number): Observable<Warehouse> {
        return this._httpClient.get<Warehouse>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - emits the stored warehouse with its id (and generated code, when none was given). */
    createWarehouse(warehouse: Warehouse): Observable<Warehouse> {
        return this._httpClient.post<Warehouse>(ApiHelperService.BASE_URL + this.url + 'create', warehouse);
    }

    editWarehouse(warehouse: Warehouse): Observable<Warehouse> {
        return this._httpClient.post<Warehouse>(ApiHelperService.BASE_URL + this.url + 'edit', warehouse);
    }

    /** The statuses configured for TBL_WAREHOUSE, or Active/Inactive while none are configured. */
    getStatuses(): Observable<WarehouseStatusOption[]> {
        return this._httpClient.get<WarehouseStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : WAREHOUSE_DEFAULT_STATUSES)
        );
    }

    getWarehouseTypes(): Observable<WarehouseTypeOption[]> {
        return this._httpClient.get<WarehouseTypeOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/warehouseTypes');
    }

    /** The active organizations - the owners a warehouse can have for now. */
    getOrganizations(): Observable<OrganizationOption[]> {
        return this._httpClient.get<OrganizationOption[]>(ApiHelperService.BASE_URL + this.organizationUrl + 'drp/list');
    }

    getBranches(organizationId: number): Observable<BranchOption[]> {
        return this._httpClient.get<BranchOption[]>(ApiHelperService.BASE_URL + this.branchUrl + 'drp/list/' + organizationId);
    }

    /** The active units (length and weight ones are picked by unitType). */
    getUnits(): Observable<UnitOption[]> {
        return this._httpClient.get<UnitOption[]>(ApiHelperService.BASE_URL + this.unitUrl + 'drp/active');
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }

    private publish(list: WarehouseList): void {
        this._pagination.next(list ? list.page : null);
        this._warehouses.next(list ? list.warehouses || [] : []);
    }
}
