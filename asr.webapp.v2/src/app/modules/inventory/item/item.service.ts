import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import { Paging } from 'app/core/type/paging/paging.type';
import { withStatusInfo } from '../attribute/attribute.types';
import { Item, ItemSearch, ItemVariant, ItemVariantAttributeValueRow, ItemVariantSkuUsage, ITEM_STATUSES } from './item.types';

/**
 * Inventory Item API. These endpoints return the resource itself (no `{ succeed, message, data }`
 * envelope); failures are RFC 7807 problems - see `errorMessage`. An item is saved with its attribute
 * values in one call - the server generates its variants (SKUs) from them; a variant is edited on its own. Attributes and their list values come from `ProductService`/`ProductCategoryService`,
 * accounts from `GoodsService` and units from `AttributeService` - the same lookups the other inventory forms use.
 */
@Injectable({
    providedIn: 'root'
})
export class ItemService {

    private url: string = 'inventory/item/';
    private variantUrl: string = 'inventory/itemVariant/';
    private _pagination: BehaviorSubject<Paging | null> = new BehaviorSubject(null);
    private _items: BehaviorSubject<Item[] | null> = new BehaviorSubject(null);

    constructor(private _httpClient: HttpClient) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Accessors
    // -----------------------------------------------------------------------------------------------------

    get pagination$(): Observable<Paging> {
        return this._pagination.asObservable();
    }

    get items$(): Observable<Item[]> {
        return this._items.asObservable();
    }

    disposeItems$() {
        this._items.next([]);
    }

    disposePaginator$() {
        this._pagination.next(null);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Item
    // -----------------------------------------------------------------------------------------------------

    getItems(search: ItemSearch): Observable<{ items: Item[]; page: Paging }> {
        return this.searchItems('findByObj', search);
    }

    getItemsOnInit(search: ItemSearch): Observable<{ items: Item[]; page: Paging }> {
        return this.searchItems('findByObjInOnInit', search);
    }

    getItem(id: number): Observable<Item> {
        return this._httpClient.get<Item>(ApiHelperService.BASE_URL + this.url + id).pipe(map(withStatusInfo));
    }

    createItem(item: Item): Observable<Item> {
        return this._httpClient.post<Item>(ApiHelperService.BASE_URL + this.url + 'create', item).pipe(map(withStatusInfo));
    }

    editItem(item: Item): Observable<Item> {
        return this._httpClient.post<Item>(ApiHelperService.BASE_URL + this.url + 'edit', item).pipe(map(withStatusInfo));
    }

    getStatuses(): Observable<any[]> {
        return of(ITEM_STATUSES);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Variant
    // -----------------------------------------------------------------------------------------------------

    getVariants(itemId: number): Observable<ItemVariant[]> {
        return this._httpClient.get<ItemVariant[]>(ApiHelperService.BASE_URL + this.variantUrl + 'item/' + itemId)
            .pipe(map(variants => (variants || []).map(withStatusInfo)));
    }

    createVariant(variant: ItemVariant): Observable<ItemVariant> {
        return this._httpClient.post<ItemVariant>(ApiHelperService.BASE_URL + this.variantUrl + 'create', variant).pipe(map(withStatusInfo));
    }

    editVariant(variant: ItemVariant): Observable<ItemVariant> {
        return this._httpClient.post<ItemVariant>(ApiHelperService.BASE_URL + this.variantUrl + 'edit', variant).pipe(map(withStatusInfo));
    }

    /** Every variant - of any item, active or inactive - that already uses one of these SKUs (compared in upper case). */
    checkSkus(skus: Array<string>): Observable<ItemVariantSkuUsage[]> {
        return this._httpClient.post<ItemVariantSkuUsage[]>(ApiHelperService.BASE_URL + this.variantUrl + 'checkSkus', { skus: skus })
            .pipe(map(usages => usages || []));
    }

    /** Every value row of the variant - active and removed (its history lives in the _LOG table). */
    getVariantValueHistory(itemVariantId: number): Observable<ItemVariantAttributeValueRow[]> {
        return this._httpClient.get<ItemVariantAttributeValueRow[]>(
            ApiHelperService.BASE_URL + 'inventory/itemVariantAttributeValue/variant/' + itemVariantId)
            .pipe(map(rows => (rows || []).map(withStatusInfo)));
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

    private searchItems(path: string, search: ItemSearch): Observable<{ items: Item[]; page: Paging }> {
        return this._httpClient.post<{ items: Item[]; page: Paging }>(ApiHelperService.BASE_URL + this.url + path, search).pipe(
            tap((response) => {
                (response.items || []).forEach(withStatusInfo);
                this._pagination.next(response.page);
                this._items.next(response.items);
            })
        );
    }
}
