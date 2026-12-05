import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { Paging } from 'app/core/type/paging/paging.type';
import { SalesOrderService } from 'app/modules/sales/sales-order/sales-order.service';
import {
    SalesOrder, SalesOrderSearch, SalesOrderStatusCount, SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION, SALES_ORDER_STATUS_ON_HOLD,
    SALES_ORDER_STATUS_PENDING_APPROVAL, SALES_ORDER_STATUS_RELEASED
} from 'app/modules/sales/sales-order/sales-order.types';

interface Tab {
    key: string;
    label: string;
    statusId?: number;
    late?: boolean;
}

/**
 * The sales manager's queue. The advanced search panel picks the queue - waiting for approval (first), on hold, released (to
 * confirm for production), confirmed for production or late deliveries, each with its count - and an order date range; the
 * quick search filters by order number, customer or reference. Paged on the server; a row opens the decision page.
 */
@Component({
    selector: 'sales-order-approval-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .approval-grid {
                grid-template-columns: 110px auto 120px;

                @screen lg {
                    grid-template-columns: 110px minmax(200px, auto) 140px 110px 110px 130px 140px 120px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesOrderApprovalListComponent implements OnInit, OnDestroy {
    tabs: Tab[] = [
        { key: 'pending', label: 'Waiting for Approval', statusId: SALES_ORDER_STATUS_PENDING_APPROVAL },
        { key: 'hold', label: 'On Hold', statusId: SALES_ORDER_STATUS_ON_HOLD },
        { key: 'released', label: 'Released', statusId: SALES_ORDER_STATUS_RELEASED },
        { key: 'production', label: 'Confirmed for Production', statusId: SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION },
        { key: 'late', label: 'Late Deliveries', late: true },
    ];
    activeTab: Tab = this.tabs[0];
    frmAdvancedSearch = new FormGroup({
        queue: new FormControl(this.tabs[0].key),
        orderDateFrom: new FormControl(null),
        orderDateTo: new FormControl(null),
    });
    counts: { [key: string]: number } = {};
    orders: SalesOrder[] = [];
    isLoading: boolean;
    loadError: string;
    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'salesOrderId', order: 'asc' };
    searchInputControl: FormControl = new FormControl();

    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: SalesOrderService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(300), distinctUntilChanged())
            .subscribe(() => this.firstPage());
        this.loadCounts();
        this.load();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    advancedSearch(): void {
        this.activeTab = this.tabs.find(t => t.key === this.frmAdvancedSearch.value.queue) || this.tabs[0];
        this.firstPage();
    }

    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ queue: this.tabs[0].key, orderDateFrom: null, orderDateTo: null });
        this.advancedSearch();
    }

    /** Whether a date range is applied - shown next to the queue name. */
    get hasDateFilter(): boolean {
        const f = this.frmAdvancedSearch.value;
        return !!(f.orderDateFrom || f.orderDateTo);
    }

    pageChanged(event: PageEvent): void {
        this.pagination.pageNumber = event.pageIndex + 1;
        this.pagination.pageSize = event.pageSize;
        this.pagination.flag = false;
        this.load();
    }

    open(order: SalesOrder): void {
        this.router.navigate(['/sales/sales-order-approval/details', order.salesOrderId]);
    }

    trackByFn(index: number, item: SalesOrder): any {
        return item.salesOrderId || index;
    }

    private firstPage(): void {
        this.pagination.pageNumber = 1;
        this.pagination.flag = true;
        this.loadCounts();
        this.load();
    }

    private loadCounts(): void {
        this.service.getStatusCounts().pipe(takeUntil(this._unsubscribeAll)).subscribe(rows => this.set(() => {
            const byStatus: { [statusId: number]: number } = {};
            let late = 0;
            (rows || []).forEach((r: SalesOrderStatusCount) => {
                if (r.statusId === null || r.statusId === undefined)
                    late = r.count;
                else
                    byStatus[r.statusId] = r.count;
            });
            this.tabs.forEach(t => this.counts[t.key] = t.late ? late : (byStatus[t.statusId] || 0));
        }));
    }

    private load(): void {
        this.isLoading = true;
        this.loadError = null;
        // Oldest first: the order that has waited longest is decided first
        const search: SalesOrderSearch = {
            searchText: (this.searchInputControl.value || '').trim() || null,
            statusIdList: this.activeTab.statusId ? [this.activeTab.statusId] : [],
            lateOnly: !!this.activeTab.late,
            orderDateFrom: this.frmAdvancedSearch.value.orderDateFrom || null,
            orderDateTo: this.frmAdvancedSearch.value.orderDateTo || null,
            page: { ...this.pagination, sort: this.activeTab.late ? 'requestedDeliveryDate' : 'salesOrderId', order: 'asc' }
        };
        if (this.request)
            this.request.unsubscribe();
        this.request = this.service.getSalesOrders(search).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.orders = (list && list.salesOrders) || [];
                if (list && list.page && list.page.length != null)
                    this.pagination.length = list.page.length;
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
