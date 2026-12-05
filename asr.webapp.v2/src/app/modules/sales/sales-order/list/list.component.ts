import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { Paging } from 'app/core/type/paging/paging.type';
import { SalesOrderService } from '../sales-order.service';
import { SalesOrder, SalesOrderSearch, SalesOrderStatusOption, SALES_ORDER_DEFAULT_STATUSES, SALES_ORDER_OPEN_STATUSES } from '../sales-order.types';

/**
 * The sales order list, paged on the server: the quick search (order number, customer code/name, customer reference), the
 * advanced search panel, the sort headers and the paginator each ask the server for one page. First load: the open orders.
 */
@Component({
    selector: 'sales-order-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .sales-order-grid {
                grid-template-columns: 110px auto 96px;

                @screen lg {
                    grid-template-columns: 110px minmax(200px, auto) 120px 110px 110px 130px 90px 110px 96px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesOrderListComponent implements OnInit, OnDestroy {
    orders: SalesOrder[] = [];
    selectedInfoRow: SalesOrder = new SalesOrder();
    statuses: SalesOrderStatusOption[] = SALES_ORDER_DEFAULT_STATUSES;
    isLoading: boolean;
    loadError: string;
    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'salesOrderId', order: 'desc' };
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        statusIdList: new FormControl(SALES_ORDER_OPEN_STATUSES),
        orderDateFrom: new FormControl(null),
        orderDateTo: new FormControl(null),
    });

    private onInit = true;
    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: SalesOrderService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(300), distinctUntilChanged())
            .subscribe(() => this.firstPage());
        this.service.getStatuses().pipe(takeUntil(this._unsubscribeAll)).subscribe(statuses => this.set(() => this.statuses = statuses));
        this.load();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    advancedSearch(): void {
        this.onInit = false;
        this.firstPage();
    }

    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ statusIdList: SALES_ORDER_OPEN_STATUSES, orderDateFrom: null, orderDateTo: null });
        this.onInit = true;
        this.firstPage();
    }

    pageChanged(event: PageEvent): void {
        this.pagination.pageNumber = event.pageIndex + 1;
        this.pagination.pageSize = event.pageSize;
        this.pagination.flag = false;
        this.load();
    }

    sortChanged(sort: Sort): void {
        this.pagination.sort = sort.direction ? sort.active : 'salesOrderId';
        this.pagination.order = sort.direction || 'desc';
        this.firstPage();
    }

    trackByFn(index: number, item: SalesOrder): any {
        return item.salesOrderId || index;
    }

    edit(order: SalesOrder): void {
        if (order && order.salesOrderId) {
            this.router.navigate(['/sales/sales-order/details', order.salesOrderId]);
        }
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
        const text = (this.searchInputControl.value || '').trim();
        const search: SalesOrderSearch = {
            searchText: text || null,
            statusIdList: this.onInit ? [] : (f.statusIdList || []),
            orderDateFrom: this.onInit ? null : (f.orderDateFrom || null),
            orderDateTo: this.onInit ? null : (f.orderDateTo || null),
            page: { ...this.pagination }
        };
        const request = this.onInit ? this.service.getSalesOrdersOnInit(search) : this.service.getSalesOrders(search);
        if (this.request) {
            this.request.unsubscribe();
        }
        this.request = request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.orders = (list && list.salesOrders) || [];
                if (list && list.page && list.page.length != null) {
                    this.pagination.length = list.page.length;
                }
                this.isLoading = false;
            }),
            error: (err) => this.set(() => {
                this.orders = [];
                this.pagination.length = 0;
                this.loadError = SalesOrderService.errorDetail(err) || 'Could not load the sales orders. Please reload the page or contact the administrator';
                this.isLoading = false;
            })
        });
    }

    private set(change: () => void): void {
        change();
        this._changeDetectorRef.markForCheck();
    }
}
