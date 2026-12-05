import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { Subject, Subscription } from 'rxjs';
import { Paging } from 'app/core/type/paging/paging.type';
import { parseStockableKey, StockableLookupService, StockableOption, stockableKey } from '../../../shared/stockable/stockable-lookup.service';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { StockReportService } from '../stock-report.service';
import {
    ENTRY_KIND_REVERSAL, MovementRow, MovementSearch, ReportOption, ReportWarehouseOption, SOURCE_TYPE_ITEM_JOURNAL,
    SOURCE_TYPE_TRANSFER_ORDER
} from '../stock-report.types';

/**
 * Stock movements: the item ledger - every stock change, newest first, signed in the stock unit, with the document
 * that caused it. Read only. Opened from Stock on Hand with ?itemTypeId=&itemId=&warehouseId=. Paged on the server: the
 * paginator and the sort headers ask for one page; the quick search (document number) and the advanced search panel
 * (settings icon) start again at page 1. The total is counted only then - on millions of entries it is the slow part.
 */
@Component({
    selector: 'stock-movement',
    templateUrl: './stock-movement.component.html',
    styles: [
        /* language=SCSS */
        `
            .movement-grid {
                grid-template-columns: 100px auto 110px;

                @screen lg {
                    grid-template-columns: 100px auto 180px 170px 120px 150px 130px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockMovementComponent implements OnInit, OnDestroy {
    readonly kindReversal = ENTRY_KIND_REVERSAL;
    rows: MovementRow[] = [];
    items: StockableOption[] = [];
    warehouses: ReportWarehouseOption[] = [];
    entryTypes: ReportOption[] = [];
    isLoading: boolean;
    loadError: string;
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        itemKey: new FormControl(null),
        warehouseId: new FormControl(null),
        ledgerEntryTypeId: new FormControl(null),
        postingDateFrom: new FormControl(null),
        postingDateTo: new FormControl(null),
        sourceNumber: new FormControl(''),
    });

    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'itemLedgerEntryId', order: 'desc' };

    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: StockReportService,
                private stockables: StockableLookupService,
                private route: ActivatedRoute,
                private router: Router,
                private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.stockables.getAll().pipe(takeUntil(this._unsubscribeAll)).subscribe({ next: d => this.set(() => this.items = d || []), error: () => this.set(() => this.items = []) });
        this.service.getWarehouses().pipe(takeUntil(this._unsubscribeAll)).subscribe(d => this.set(() => this.warehouses = d || []));
        this.service.getEntryTypes().pipe(takeUntil(this._unsubscribeAll)).subscribe(d => this.set(() => this.entryTypes = d || []));
        const params = this.route.snapshot.queryParamMap;
        this.frmAdvancedSearch.patchValue({
            itemKey: stockableKey(Number(params.get('itemTypeId')) || 1, Number(params.get('itemId')) || null),
            warehouseId: Number(params.get('warehouseId')) || null,
        }, { emitEvent: false });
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
        this.pagination.sort = sort.direction ? sort.active : 'itemLedgerEntryId';
        this.pagination.order = sort.direction || 'desc';
        this.firstPage();
    }

    get products(): StockableOption[] {
        return this.items.filter(i => i.itemTypeId === 2);
    }

    get materials(): StockableOption[] {
        return this.items.filter(i => i.itemTypeId !== 2);
    }

    /** Back to no filters - every movement, newest first. */
    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ itemKey: null, warehouseId: null, ledgerEntryTypeId: null, postingDateFrom: null,
            postingDateTo: null, sourceNumber: '' });
        this.firstPage();
    }

    trackByFn(index: number, row: MovementRow): any {
        return row.itemLedgerEntryId || index;
    }

    /** A movement's document number opens that document (item journal or transfer). */
    openSource(row: MovementRow): void {
        if (row.sourceTypeId === SOURCE_TYPE_ITEM_JOURNAL)
            this.router.navigate(['/inventory/item-journal/details', row.sourceId]);
        else if (row.sourceTypeId === SOURCE_TYPE_TRANSFER_ORDER)
            this.router.navigate(['/inventory/transfer/details', row.sourceId]);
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
        const quick = (this.searchInputControl.value || '').trim();
        const search: MovementSearch = {
            itemTypeId: item.itemId ? item.itemTypeId : null,
            itemId: item.itemId || null,
            warehouseId: f.warehouseId || null,
            ledgerEntryTypeId: f.ledgerEntryTypeId || null,
            postingDateFrom: f.postingDateFrom || null,
            postingDateTo: f.postingDateTo || null,
            sourceNumber: quick || (f.sourceNumber || '').trim() || null,
            page: { ...this.pagination }
        };
        if (this.request)
            this.request.unsubscribe();
        this.request = this.service.getMovements(search).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.rows = (list && list.entries) || [];
                if (list && list.page && list.page.length != null)
                    this.pagination.length = list.page.length;
                this.isLoading = false;
            }),
            error: (err) => this.set(() => {
                this.rows = [];
                this.pagination.length = 0;
                this.loadError = StockReportService.errorDetail(err) || 'Could not load the movements. Please reload the page or contact the administrator';
                this.isLoading = false;
            })
        });
    }

    private set(change: () => void): void {
        change();
        this._changeDetectorRef.markForCheck();
    }
}
