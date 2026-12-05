import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import {
    EntryTypeOption, ItemJournal, ItemJournalList, ItemJournalSearch, ItemOption, JournalStatusOption, JournalTypeOption,
    JOURNAL_DEFAULT_STATUSES, VariantOption, WarehouseOption
} from './item-journal.types';

/**
 * erp-be's Item Journal API (/api/inventory/itemJournal) - the form for changing stock by hand. Plain HTTP
 * semantics - no envelope: a successful call's body IS the resource; a failure is an HTTP error whose RFC 7807
 * `detail` holds the readable text (400 invalid, 404 not found, 409 not a draft / not ready / not enough stock).
 */
@Injectable({
    providedIn: 'root'
})
export class ItemJournalService {

    private url: string = 'inventory/itemJournal/';

    constructor(private _httpClient: HttpClient) {
    }

    getJournalsOnInit(search: ItemJournalSearch): Observable<ItemJournalList> {
        return this._httpClient.post<ItemJournalList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getJournals(search: ItemJournalSearch): Observable<ItemJournalList> {
        return this._httpClient.post<ItemJournalList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    getJournal(id: number): Observable<ItemJournal> {
        return this._httpClient.get<ItemJournal>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - the stored draft with its id and number. */
    create(journal: ItemJournal): Observable<ItemJournal> {
        return this._httpClient.post<ItemJournal>(ApiHelperService.BASE_URL + this.url + 'create', journal);
    }

    edit(journal: ItemJournal): Observable<ItemJournal> {
        return this._httpClient.post<ItemJournal>(ApiHelperService.BASE_URL + this.url + 'edit', journal);
    }

    /** Writes the stored journal's lines to stock; it becomes Posted. */
    post(id: number): Observable<ItemJournal> {
        return this._httpClient.post<ItemJournal>(ApiHelperService.BASE_URL + this.url + id + '/post', {});
    }

    /** Drops a draft, or undoes a posted journal. */
    cancel(id: number): Observable<ItemJournal> {
        return this._httpClient.post<ItemJournal>(ApiHelperService.BASE_URL + this.url + id + '/cancel', {});
    }

    getStatuses(): Observable<JournalStatusOption[]> {
        return this._httpClient.get<JournalStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : JOURNAL_DEFAULT_STATUSES)
        );
    }

    getJournalTypes(): Observable<JournalTypeOption[]> {
        return this._httpClient.get<JournalTypeOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/journalTypes');
    }

    /** In / Out - what an adjustment line can be. */
    getEntryTypes(): Observable<EntryTypeOption[]> {
        return this._httpClient.get<EntryTypeOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/entryTypes');
    }

    getItems(): Observable<ItemOption[]> {
        return this._httpClient.get<ItemOption[]>(ApiHelperService.BASE_URL + 'inventory/item/drp/list');
    }

    /** One item with its stock unit and its other units (unitList). */
    getItem(itemId: number): Observable<ItemOption> {
        return this._httpClient.get<ItemOption>(ApiHelperService.BASE_URL + 'inventory/item/' + itemId);
    }

    getVariants(itemId: number): Observable<VariantOption[]> {
        return this._httpClient.get<VariantOption[]>(ApiHelperService.BASE_URL + 'inventory/itemVariant/item/' + itemId);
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
