import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ApiHelperService } from '../../../../../environments/api-helper.service';
import { CurrencyOption } from '../master-data.types';

/**
 * Active currencies (erp-be `currency`). The option's code is the abbreviation (USD, EUR) shown next to
 * amounts - like VendorLookupService - not erp-be's currencyCode, which is the ISO number (840).
 */
@Injectable({
    providedIn: 'root'
})
export class CurrencyLookupService {

    private readonly _url = ApiHelperService.BASE_URL + 'financial/currency/drp/list';

    constructor(private _httpClient: HttpClient) {
    }

    getCurrencies(): Observable<CurrencyOption[]> {
        return this._httpClient.get<any[]>(this._url).pipe(
            map((list) => (list || []).map((c): CurrencyOption => ({
                currencyId: c.currencyId, currencyCode: c.currencyAbbreviation ?? c.currencyCode,
                currencyName: c.currencyName
            }))),
            catchError(() => of([] as CurrencyOption[]))
        );
    }
}
