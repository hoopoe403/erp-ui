import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../../environments/api-helper.service';
import { Paging } from 'app/core/type/paging/paging.type';
import { MovementRow, MovementSearch, ReportItemOption, ReportOption, ReportWarehouseOption, StockRow, StockSearch } from './stock-report.types';

/**
 * erp-be's stock API (/api/inventory/stock) - read only: stock on hand and the movement history. Plain HTTP semantics:
 * a failure is an HTTP error whose RFC 7807 `detail` holds the readable text.
 */
@Injectable({
    providedIn: 'root'
})
export class StockReportService {

    private url: string = 'inventory/stock/';

    constructor(private _httpClient: HttpClient) {
    }

    getStock(search: StockSearch): Observable<{ stock: StockRow[]; page: Paging }> {
        return this._httpClient.post<{ stock: StockRow[]; page: Paging }>(ApiHelperService.BASE_URL + this.url + 'findByObj', search);
    }

    getMovements(search: MovementSearch): Observable<{ entries: MovementRow[]; page: Paging }> {
        return this._httpClient.post<{ entries: MovementRow[]; page: Paging }>(ApiHelperService.BASE_URL + this.url + 'ledger/findByObj', search);
    }

    getEntryTypes(): Observable<ReportOption[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + this.url + 'drp/entryTypes').pipe(
            map(rows => (rows || []).map(r => ({ id: r.itemJournalEntryTypeId, name: r.itemJournalEntryTypeName })))
        );
    }

    getWarehouseTypes(): Observable<ReportOption[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/warehouse/drp/warehouseTypes').pipe(
            map(rows => (rows || []).map(r => ({ id: r.warehouseTypeId, name: r.warehouseTypeName })))
        );
    }

    getItems(): Observable<ReportItemOption[]> {
        return this._httpClient.get<ReportItemOption[]>(ApiHelperService.BASE_URL + 'inventory/item/drp/list');
    }

    getWarehouses(): Observable<ReportWarehouseOption[]> {
        return this._httpClient.get<ReportWarehouseOption[]>(ApiHelperService.BASE_URL + 'inventory/warehouse/drp/list');
    }

    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }
}
