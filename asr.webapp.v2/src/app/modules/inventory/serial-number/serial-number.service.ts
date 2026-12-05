import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../environments/api-helper.service';
import { SerialNumber, SerialNumberList, SerialNumberSearch, WarehouseOption } from './serial-number.types';

/**
 * erp-be's Serial Number API (/api/inventory/serialNumber) - read only: serials are created and moved by stock postings (production
 * output, item journals, transfers). Plain HTTP semantics - no envelope; a failure's RFC 7807 `detail` holds the readable text.
 */
@Injectable({
    providedIn: 'root'
})
export class SerialNumberService {

    private url: string = 'inventory/serialNumber/';

    constructor(private _httpClient: HttpClient) {
    }

    getSerialsOnInit(search: SerialNumberSearch): Observable<SerialNumberList> {
        return this._httpClient.post<SerialNumberList>(ApiHelperService.BASE_URL + this.url + 'findByObjInOnInit', search);
    }

    getSerials(search: SerialNumberSearch): Observable<SerialNumberList> {
        return this._httpClient.post<SerialNumberList>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    /** The serials a document created - e.g. a production order's output (source type 5). */
    getSerialsOf(sourceTypeId: number, sourceId: number): Observable<SerialNumber[]> {
        const search: SerialNumberSearch = {
            searchText: null, warehouseIdList: [], inStockOnly: false, sourceTypeId, sourceId,
            page: { pageNumber: 1, pageSize: 1000, length: 0, flag: false, sort: 'serialNo', order: 'asc' }
        };
        return this.getSerials(search).pipe(map(list => (list && list.serialNumbers) || []));
    }

    getSerial(id: number): Observable<SerialNumber> {
        return this._httpClient.get<SerialNumber>(ApiHelperService.BASE_URL + this.url + id);
    }

    /** What a barcode scan (or a typed serial no.) finds - 404 when there is no such serial. */
    scan(serialNo: string): Observable<SerialNumber> {
        return this._httpClient.get<SerialNumber>(ApiHelperService.BASE_URL + this.url + 'scan', { params: { no: serialNo } });
    }

    /** What can be picked for a line: a product (and variant) in stock in a warehouse, oldest first. */
    inStock(itemTypeId: number, itemId: number, itemVariantId: number, warehouseId: number): Observable<SerialNumber[]> {
        const params: any = { itemTypeId: String(itemTypeId || 2), itemId: String(itemId), warehouseId: String(warehouseId) };
        if (itemVariantId)
            params.itemVariantId = String(itemVariantId);
        return this._httpClient.get<SerialNumber[]>(ApiHelperService.BASE_URL + this.url + 'inStock', { params });
    }

    getWarehouses(): Observable<WarehouseOption[]> {
        return this._httpClient.get<WarehouseOption[]>(ApiHelperService.BASE_URL + 'inventory/warehouse/drp/list');
    }

    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }
}
