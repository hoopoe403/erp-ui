import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { ApiHelperService } from '../../../../../environments/api-helper.service';
import { Paging } from 'app/core/type/paging/paging.type';
import {
    ClosingMethodOption, Shareholder, ShareholderList, ShareholderSearch, ShareholderStatusOption, SHAREHOLDER_DEFAULT_STATUSES
} from './shareholder.types';

/**
 * erp-be's Shareholder API (/api/configuration/organization/shareholder). Plain HTTP semantics - no
 * `{succeed, message, data}` envelope: a successful call's body IS the resource, and a failure is an HTTP
 * error whose RFC 7807 `detail` holds the readable text (400 invalid, 404 not found, 409 duplicate name).
 */
@Injectable({
    providedIn: 'root'
})
export class ShareholderService {

    private url: string = 'configuration/organization/shareholder/';
    private closingMethodUrl: string = 'financial/closingMethod/';
    private _pagination: BehaviorSubject<Paging | null> = new BehaviorSubject(null);
    private _shareholders: BehaviorSubject<Shareholder[] | null> = new BehaviorSubject(null);

    constructor(private _httpClient: HttpClient) {
    }

    get pagination$(): Observable<Paging> {
        return this._pagination.asObservable();
    }

    get shareholders$(): Observable<Shareholder[]> {
        return this._shareholders.asObservable();
    }

    disposeShareholders$(): void {
        this._shareholders.next([]);
    }

    disposePaginator$(): void {
        this._pagination.next(null);
    }

    getShareholdersOnInit(search: ShareholderSearch): Observable<ShareholderList> {
        return this.search('findByObjInOnInit', search);
    }

    getShareholders(search: ShareholderSearch): Observable<ShareholderList> {
        return this.search('findByObj', search);
    }

    /** 404 (no such shareholder) arrives as an HTTP error. */
    getShareholder(id: number): Observable<Shareholder> {
        return this._httpClient.get<Shareholder>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - emits the stored shareholder with its id and generated code. */
    create(shareholder: Shareholder): Observable<Shareholder> {
        return this._httpClient.post<Shareholder>(ApiHelperService.BASE_URL + this.url + 'create', shareholder);
    }

    edit(shareholder: Shareholder): Observable<Shareholder> {
        return this._httpClient.post<Shareholder>(ApiHelperService.BASE_URL + this.url + 'edit', shareholder);
    }

    /** The statuses configured for TBL_SHAREHOLDER, or Active/Inactive while none are configured. */
    getStatuses(): Observable<ShareholderStatusOption[]> {
        return this._httpClient.get<ShareholderStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : SHAREHOLDER_DEFAULT_STATUSES)
        );
    }

    getClosingMethods(): Observable<ClosingMethodOption[]> {
        return this._httpClient.get<ClosingMethodOption[]>(ApiHelperService.BASE_URL + this.closingMethodUrl + 'drp/list');
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }

    private search(path: string, search: ShareholderSearch): Observable<ShareholderList> {
        return this._httpClient.post<ShareholderList>(ApiHelperService.BASE_URL + this.url + path, search).pipe(
            tap((list) => {
                this._pagination.next(list.page);
                this._shareholders.next(list.shareholders || []);
            })
        );
    }
}
