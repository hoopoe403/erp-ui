import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import {
    ItemOption, Transfer, TransferList, TransferSearch, TransferStatusOption, TRANSFER_DEFAULT_STATUSES, VariantOption, WarehouseOption
} from './transfer.types';

/**
 * erp-be's Transfer API (/api/inventory/transfer) - stock moved between warehouses, immediately on posting. Plain HTTP
 * semantics - no envelope: a successful call's body IS the resource; a failure is an HTTP error whose RFC 7807
 * `detail` holds the readable text (400 invalid, 404 not found, 409 not a draft / not ready / not enough stock).
 */
@Injectable({
    providedIn: 'root'
})
export class TransferService {

    private url: string = 'inventory/transfer/';

    constructor(private _httpClient: HttpClient) {
    }

    getTransfersOnInit(search: TransferSearch): Observable<TransferList> {
        return this._httpClient.post<TransferList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getTransfers(search: TransferSearch): Observable<TransferList> {
        return this._httpClient.post<TransferList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    getTransfer(id: number): Observable<Transfer> {
        return this._httpClient.get<Transfer>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** 201 - the stored draft with its id and number. */
    create(transfer: Transfer): Observable<Transfer> {
        return this._httpClient.post<Transfer>(ApiHelperService.BASE_URL + this.url + 'create', transfer);
    }

    edit(transfer: Transfer): Observable<Transfer> {
        return this._httpClient.post<Transfer>(ApiHelperService.BASE_URL + this.url + 'edit', transfer);
    }

    /** Moves the stored transfer's stock; it becomes Posted. */
    post(id: number): Observable<Transfer> {
        return this._httpClient.post<Transfer>(ApiHelperService.BASE_URL + this.url + id + '/post', {});
    }

    /** Drops a draft, or undoes a posted transfer. */
    cancel(id: number): Observable<Transfer> {
        return this._httpClient.post<Transfer>(ApiHelperService.BASE_URL + this.url + id + '/cancel', {});
    }

    getStatuses(): Observable<TransferStatusOption[]> {
        return this._httpClient.get<TransferStatusOption[]>(ApiHelperService.BASE_URL + this.url + 'drp/statuses').pipe(
            map(statuses => statuses && statuses.length > 0 ? statuses : TRANSFER_DEFAULT_STATUSES)
        );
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
