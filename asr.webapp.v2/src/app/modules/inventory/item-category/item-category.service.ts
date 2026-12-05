import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import {
    ITEM_CATEGORY_STATUSES, ItemCategory, ItemCategorySearch, ItemCategoryStatus, withCategoryStatusInfo
} from './item-category.types';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import { Paging } from 'app/core/type/paging/paging.type';

/**
 * Inventory Item category API. These endpoints return the resource itself (no
 * `{ succeed, message, data }` envelope); failures are RFC 7807 problems - see `errorMessage`.
 */
@Injectable({
    providedIn: 'root'
})
export class ItemCategoryService {

    private url: string = 'inventory/itemCategory/';
    private _pagination: BehaviorSubject<Paging | null> = new BehaviorSubject(null);
    private _categories: BehaviorSubject<ItemCategory[] | null> = new BehaviorSubject(null);

    constructor(private _httpClient: HttpClient) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Accessors
    // -----------------------------------------------------------------------------------------------------

    get pagination$(): Observable<Paging> {
        return this._pagination.asObservable();
    }

    get categories$(): Observable<ItemCategory[]> {
        return this._categories.asObservable();
    }

    disposeCategories$() {
        this._categories.next([]);
    }

    disposePaginator$() {
        this._pagination.next(null);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Item category
    // -----------------------------------------------------------------------------------------------------

    getCategories(search: ItemCategorySearch): Observable<{ itemCategories: ItemCategory[]; page: Paging }> {
        return this._httpClient.post<{ itemCategories: ItemCategory[]; page: Paging }>(ApiHelperService.BASE_URL + this.url + 'findByObj', search).pipe(
            tap(response => (response.itemCategories || []).forEach(withCategoryStatusInfo)),
            tap((response) => {
                this._pagination.next(response.page);
                this._categories.next(response.itemCategories);
            })
        );
    }

    getCategoriesOnInit(search: ItemCategorySearch): Observable<{ itemCategories: ItemCategory[]; page: Paging }> {
        return this._httpClient.post<{ itemCategories: ItemCategory[]; page: Paging }>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search).pipe(
            tap(response => (response.itemCategories || []).forEach(withCategoryStatusInfo)),
            tap((response) => {
                this._pagination.next(response.page);
                this._categories.next(response.itemCategories);
            })
        );
    }

    getCategory(id: number): Observable<ItemCategory> {
        return this._httpClient.get<ItemCategory>(ApiHelperService.BASE_URL + this.url + id).pipe(
            map(withCategoryStatusInfo)
        );
    }

    /** Every category in full-code (tree) order - the tree page and the parent dropdown. */
    getAllCategories(): Observable<ItemCategory[]> {
        return this._httpClient.get<ItemCategory[]>(ApiHelperService.BASE_URL + this.url + 'drp/list').pipe(
            map(categories => (categories || []).map(withCategoryStatusInfo))
        );
    }

    createCategory(category: ItemCategory): Observable<ItemCategory> {
        return this._httpClient.post<ItemCategory>(ApiHelperService.BASE_URL + this.url + 'create', category).pipe(
            map(withCategoryStatusInfo)
        );
    }

    editCategory(category: ItemCategory): Observable<ItemCategory> {
        return this._httpClient.post<ItemCategory>(ApiHelperService.BASE_URL + this.url + 'edit', category).pipe(
            map(withCategoryStatusInfo)
        );
    }

    getStatuses(): Observable<ItemCategoryStatus[]> {
        return of(ITEM_CATEGORY_STATUSES);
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
}
