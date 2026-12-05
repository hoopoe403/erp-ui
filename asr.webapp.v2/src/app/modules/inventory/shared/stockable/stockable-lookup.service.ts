import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { ApiHelperService } from '../../../../../environments/api-helper.service';

/** Something stock is kept of: a material (1, TBL_ITEM) or a product (2, TBL_PRODUCT), keyed "<type>:<id>". */
export interface StockableOption {
    key: string;
    itemTypeId: number;
    itemId: number;
    code: string;
    name: string;
}

export interface StockableUnit {
    unitId: number;
    unitName: string;
}

export interface StockableVariant {
    itemVariantId: number;
    sku: string;
}

export const MATERIAL = 1;
export const PRODUCT = 2;

export function stockableKey(itemTypeId: number, itemId: number): string {
    return itemId ? (itemTypeId || MATERIAL) + ':' + itemId : null;
}

export function parseStockableKey(key: string): { itemTypeId: number; itemId: number } {
    if (!key)
        return { itemTypeId: MATERIAL, itemId: null };
    const [type, id] = key.split(':').map(Number);
    return { itemTypeId: type, itemId: id };
}

/**
 * Materials and products for stock documents (item journals, transfers): the picker list, and per material / product its units
 * (stock unit first) and variants - each read once.
 */
@Injectable({
    providedIn: 'root'
})
export class StockableLookupService {

    private units: { [key: string]: Observable<{ units: StockableUnit[]; variants: StockableVariant[] }> } = {};

    constructor(private _httpClient: HttpClient) {
    }

    /** Products first, then materials. */
    getAll(): Observable<StockableOption[]> {
        const products = this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/product/drp/list').pipe(
            catchError(() => of([])),
            map(rows => (rows || []).map(x => ({ key: PRODUCT + ':' + x.productId, itemTypeId: PRODUCT, itemId: x.productId, code: x.productCode, name: x.productName }))));
        const materials = this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/item/drp/list').pipe(
            map(rows => (rows || []).map(x => ({ key: MATERIAL + ':' + x.itemId, itemTypeId: MATERIAL, itemId: x.itemId, code: x.itemCode, name: x.itemName }))));
        return forkJoin([products, materials]).pipe(map(([p, m]) => [...p, ...m]));
    }

    /** The units a quantity may be given in (stock unit first) and the variants of a material / product. */
    unitsAndVariants(key: string): Observable<{ units: StockableUnit[]; variants: StockableVariant[] }> {
        if (!key)
            return of({ units: [], variants: [] });
        if (!this.units[key]) {
            const { itemTypeId, itemId } = parseStockableKey(key);
            this.units[key] = (itemTypeId === PRODUCT ? this.product(itemId) : this.material(itemId)).pipe(shareReplay(1));
        }
        return this.units[key];
    }

    private product(productId: number): Observable<{ units: StockableUnit[]; variants: StockableVariant[] }> {
        return forkJoin([
            this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'production/routingOperation/drp/units',
                { params: { itemType: 'PRODUCT', itemId: String(productId) } }).pipe(catchError(() => of([]))),
            this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/productVariant/product/' + productId).pipe(catchError(() => of([]))),
        ]).pipe(map(([units, variants]) => ({
            units: (units || []).slice().sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0))
                .map(u => ({ unitId: u.unitId, unitName: u.unitName + (u.isPrimary ? ' (stock unit)' : (u.conversionRate ? ' (= ' + u.conversionRate + ')' : '')) })),
            variants: (variants || []).map(v => ({ itemVariantId: v.productVariantId, sku: v.sku })),
        })));
    }

    private material(itemId: number): Observable<{ units: StockableUnit[]; variants: StockableVariant[] }> {
        return forkJoin([
            this._httpClient.get<any>(ApiHelperService.BASE_URL + 'inventory/item/' + itemId).pipe(catchError(() => of(null))),
            this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'inventory/itemVariant/item/' + itemId).pipe(catchError(() => of([]))),
        ]).pipe(map(([item, variants]) => {
            const units: StockableUnit[] = [];
            if (item && item.unitId)
                units.push({ unitId: item.unitId, unitName: (item.unitName || 'Stock unit') + ' (stock unit)' });
            ((item && item.unitList) || []).forEach((u: any) => {
                if (u.unitId !== item.unitId)
                    units.push({ unitId: u.unitId, unitName: u.unitName + ' (= ' + u.conversionRate + ')' });
            });
            return { units, variants: (variants || []).map((v: any) => ({ itemVariantId: v.itemVariantId, sku: v.sku })) };
        }));
    }
}
