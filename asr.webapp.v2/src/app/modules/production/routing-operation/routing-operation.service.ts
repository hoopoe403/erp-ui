import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import { Paging } from 'app/core/type/paging/paging.type';
import { withStatusInfo } from 'app/modules/inventory/attribute/attribute.types';
import { Item } from 'app/modules/inventory/item/item.types';
import { Product } from 'app/modules/inventory/product/product.types';
import { Operation, RoutingNodeType, RoutingOperation, RoutingOperationSearch, RoutingUnit, ROUTING_OPERATION_STATUSES } from './routing-operation.types';

/**
 * Production Routing Operation API (`/api/production/routingOperation`). Like the inventory endpoints these return the
 * resource itself (no `{ succeed, message, data }` envelope); failures are RFC 7807 problems - see `errorMessage`. A
 * routing is saved with its canvas nodes in one call. `drp/...` are the canvas palette lists: every operation (whatever
 * its status), and the first 10 active items / products, searched server-side.
 */
@Injectable({
    providedIn: 'root'
})
export class RoutingOperationService {

    /**
     * Whether erp-be's routing endpoints (findByObj / findByObjInOnInit / {id} / create / edit) are there - they are. Set to
     * false only against a backend without them: the list then answers empty and get/save answer with a clear message.
     */
    static readonly ROUTING_API_AVAILABLE = true;
    static readonly ROUTING_API_MISSING_MESSAGE =
        'Saving and loading routings is not available yet - the routing backend is still being built. The canvas and its lists work.';

    private url: string = 'production/routingOperation/';
    private _pagination: BehaviorSubject<Paging | null> = new BehaviorSubject(null);
    private _routings: BehaviorSubject<RoutingOperation[] | null> = new BehaviorSubject(null);

    constructor(private _httpClient: HttpClient) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Accessors
    // -----------------------------------------------------------------------------------------------------

    get pagination$(): Observable<Paging> {
        return this._pagination.asObservable();
    }

    get routings$(): Observable<RoutingOperation[]> {
        return this._routings.asObservable();
    }

    disposeRoutings$() {
        this._routings.next([]);
    }

    disposePaginator$() {
        this._pagination.next(null);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Routing
    // -----------------------------------------------------------------------------------------------------

    getRoutings(search: RoutingOperationSearch): Observable<{ routings: RoutingOperation[]; page: Paging }> {
        return this.searchRoutings('findByObj', search);
    }

    getRoutingsOnInit(search: RoutingOperationSearch): Observable<{ routings: RoutingOperation[]; page: Paging }> {
        return this.searchRoutings('findByObjInOnInit', search);
    }

    getRouting(id: number): Observable<RoutingOperation> {
        if (!RoutingOperationService.ROUTING_API_AVAILABLE) {
            return RoutingOperationService.notAvailable();
        }
        return this._httpClient.get<RoutingOperation>(ApiHelperService.BASE_URL + this.url + id).pipe(map(withStatusInfo));
    }

    createRouting(routing: RoutingOperation): Observable<RoutingOperation> {
        if (!RoutingOperationService.ROUTING_API_AVAILABLE) {
            return RoutingOperationService.notAvailable();
        }
        return this._httpClient.post<RoutingOperation>(ApiHelperService.BASE_URL + this.url + 'create', routing).pipe(map(withStatusInfo));
    }

    editRouting(routing: RoutingOperation): Observable<RoutingOperation> {
        if (!RoutingOperationService.ROUTING_API_AVAILABLE) {
            return RoutingOperationService.notAvailable();
        }
        return this._httpClient.post<RoutingOperation>(ApiHelperService.BASE_URL + this.url + 'edit', routing).pipe(map(withStatusInfo));
    }

    getStatuses(): Observable<any[]> {
        return of(ROUTING_OPERATION_STATUSES);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Palette
    // -----------------------------------------------------------------------------------------------------

    getOperations(): Observable<Operation[]> {
        return this._httpClient.get<Operation[]>(ApiHelperService.BASE_URL + this.url + 'drp/operations');
    }

    /** The first 10 active items by name; `search` (server-side) matches the code, name or category name. */
    getItems(search?: string): Observable<Item[]> {
        return this._httpClient.get<Item[]>(ApiHelperService.BASE_URL + this.url + 'drp/items', { params: RoutingOperationService.searchParams(search) });
    }

    /** The first 10 active products by name; `search` (server-side) matches the code, name or brand name. */
    getProducts(search?: string): Observable<Product[]> {
        return this._httpClient.get<Product[]>(ApiHelperService.BASE_URL + this.url + 'drp/products', { params: RoutingOperationService.searchParams(search) });
    }

    /** The routing of an item or product (its default, else its best other one); a 404 when it has none yet. */
    getRoutingByOutput(itemType: RoutingNodeType, itemId: number): Observable<RoutingOperation> {
        const params = new HttpParams().set('itemType', itemType).set('itemId', String(itemId));
        return this._httpClient.get<RoutingOperation>(ApiHelperService.BASE_URL + this.url + 'byOutput', { params }).pipe(map(withStatusInfo));
    }

    /** Every active length unit (mm, cm, m...) - what a size is given in. */
    getLengthUnits(): Observable<RoutingUnit[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'shared/unit/drp/active').pipe(
            map(units => (units || []).filter(u => u.measurementMetricId === 3).map(u => ({ unitId: u.unitId, unitName: u.unitName }))));
    }

    /** The units an arrow at this item or product may use, primary first. */
    getUnits(itemType: RoutingNodeType, itemId: number): Observable<RoutingUnit[]> {
        const params = new HttpParams().set('itemType', itemType).set('itemId', String(itemId));
        return this._httpClient.get<RoutingUnit[]>(ApiHelperService.BASE_URL + this.url + 'drp/units', { params });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Helpers
    // -----------------------------------------------------------------------------------------------------

    /** The human-readable message of an RFC 7807 problem (400 validation, 404, 409), or a generic fallback. */
    errorMessage(error: any): string {
        if (error instanceof HttpErrorResponse && error.error) {
            return error.error.detail || error.error.title || error.message;
        }
        return 'Something went wrong. Please try again.';
    }

    private static searchParams(search: string): HttpParams {
        return search ? new HttpParams().set('search', search) : new HttpParams();
    }

    /** What get/create/edit answer while the routing backend is missing - shown by the page like any RFC 7807 problem. */
    private static notAvailable<T>(): Observable<T> {
        return throwError(new HttpErrorResponse({
            status: 501,
            statusText: 'Not Implemented',
            error: { status: 501, title: 'Not Implemented', detail: RoutingOperationService.ROUTING_API_MISSING_MESSAGE }
        }));
    }

    private searchRoutings(path: string, search: RoutingOperationSearch): Observable<{ routings: RoutingOperation[]; page: Paging }> {
        if (!RoutingOperationService.ROUTING_API_AVAILABLE) {
            // no list endpoint yet: an empty list, so the page opens normally and "add" leads to the canvas
            const page = Object.assign(new Paging(), search && search.page, { length: 0 });
            this._pagination.next(page);
            this._routings.next([]);
            return of({ routings: [], page });
        }
        return this._httpClient.post<{ routings: RoutingOperation[]; page: Paging }>(ApiHelperService.BASE_URL + this.url + path, search).pipe(
            tap((response) => {
                (response.routings || []).forEach(withStatusInfo);
                this._pagination.next(response.page);
                this._routings.next(response.routings);
            })
        );
    }
}
