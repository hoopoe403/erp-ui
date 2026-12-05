import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { Subject, Subscription } from 'rxjs';
import { Paging } from 'app/core/type/paging/paging.type';
import { parseStockableKey, PRODUCT, StockableLookupService, StockableOption } from '../../../shared/stockable/stockable-lookup.service';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { StockReportService } from '../stock-report.service';
import { ReportOption, ReportWarehouseOption, StockRow, StockSearch } from '../stock-report.types';

/**
 * Stock on hand: how much of each material / product is in each warehouse, in its stock unit. Read only. Paged on the
 * server: the paginator and the sort headers ask for one page; the quick search (code or name) and the advanced search
 * panel (settings icon) start again at page 1, which is also the only time the total is counted.
 */
@Component({
    selector: 'stock-on-hand',
    templateUrl: './stock-on-hand.component.html',
    styles: [
        /* language=SCSS */
        `
            .stock-grid {
                grid-template-columns: auto 120px;

                @screen lg {
                    grid-template-columns: 140px auto 140px 200px 140px 120px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockOnHandComponent implements OnInit, OnDestroy {
    rows: StockRow[] = [];
    items: StockableOption[] = [];
    warehouses: ReportWarehouseOption[] = [];
    warehouseTypes: ReportOption[] = [];
    isLoading: boolean;
    loadError: string;
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        itemKey: new FormControl(null),
        warehouseId: new FormControl(null),
        warehouseTypeId: new FormControl(null),
        onlyInStock: new FormControl(true),
    });

    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'itemName', order: 'asc' };

    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: StockReportService, private stockables: StockableLookupService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.stockables.getAll().pipe(takeUntil(this._unsubscribeAll)).subscribe({ next: d => this.set(() => this.items = d || []), error: () => this.set(() => this.items = []) });
        this.service.getWarehouses().pipe(takeUntil(this._unsubscribeAll)).subscribe(d => this.set(() => this.warehouses = d || []));
        this.service.getWarehouseTypes().pipe(takeUntil(this._unsubscribeAll)).subscribe(d => this.set(() => this.warehouseTypes = d || []));
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(300), distinctUntilChanged())
            .subscribe(() => this.firstPage());
        this.load();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    /** Advanced search: ask the server with the panel's filters. */
    advancedSearch(): void {
        this.firstPage();
    }

    pageChanged(event: PageEvent): void {
        this.pagination.pageNumber = event.pageIndex + 1;
        this.pagination.pageSize = event.pageSize;
        this.pagination.flag = false;
        this.load();
    }

    sortChanged(sort: Sort): void {
        this.pagination.sort = sort.direction ? sort.active : 'itemName';
        this.pagination.order = sort.direction || 'asc';
        this.firstPage();
    }

    get products(): StockableOption[] {
        return this.items.filter(i => i.itemTypeId === PRODUCT);
    }

    get materials(): StockableOption[] {
        return this.items.filter(i => i.itemTypeId !== PRODUCT);
    }

    /** Back to the default filters (everything in stock). */
    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ itemKey: null, warehouseId: null, warehouseTypeId: null, onlyInStock: true });
        this.firstPage();
    }

    trackByFn(index: number, row: StockRow): any {
        return row.itemStockId || index;
    }

    /** A row opens the movements of that item in that warehouse. */
    rowClicked(row: StockRow): void {
        this.router.navigate(['/inventory/reports/stock-movement'], { queryParams: { itemTypeId: row.itemTypeId || 1, itemId: row.itemId, warehouseId: row.warehouseId } });
    }

    private firstPage(): void {
        this.pagination.pageNumber = 1;
        this.pagination.flag = true;
        this.load();
    }

    private load(): void {
        this.isLoading = true;
        this.loadError = null;
        const f = this.frmAdvancedSearch.value;
        const item = parseStockableKey(f.itemKey);
        const search: StockSearch = {
            itemTypeId: item.itemId ? item.itemTypeId : null,
            itemId: item.itemId || null,
            itemName: (this.searchInputControl.value || '').trim() || null,
            warehouseId: f.warehouseId || null,
            warehouseTypeId: f.warehouseTypeId || null,
            onlyInStock: !!f.onlyInStock,
            page: { ...this.pagination }
        };
        if (this.request)
            this.request.unsubscribe();
        this.request = this.service.getStock(search).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.rows = (list && list.stock) || [];
                if (list && list.page && list.page.length != null)
                    this.pagination.length = list.page.length;
                this.isLoading = false;
            }),
            error: (err) => this.set(() => {
                this.rows = [];
                this.pagination.length = 0;
                this.loadError = StockReportService.errorDetail(err) || 'Could not load the stock. Please reload the page or contact the administrator';
                this.isLoading = false;
            })
        });
    }

    private set(change: () => void): void {
        change();
        this._changeDetectorRef.markForCheck();
    }
}
