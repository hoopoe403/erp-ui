import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { Paging } from 'app/core/type/paging/paging.type';
import { ProductionOrderService } from '../production-order.service';
import {
    AVAILABILITIES, availability, AvailabilityOption, PRODUCTION_ORDER_DEFAULT_STATUSES, PRODUCTION_ORDER_OPEN_STATUSES, ProductionOrder,
    ProductionOrderSearch, ProductionOrderStatusOption
} from '../production-order.types';

/**
 * The production order list, paged on the server: the quick search (order number, item code/name), the advanced search panel
 * (status, availability, due dates), the sort headers and the paginator each ask the server for one page. First load: the open
 * orders, earliest due first. "Check availability" re-runs the stock check over every open order.
 */
@Component({
    selector: 'production-order-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .production-order-grid {
                grid-template-columns: 110px auto 96px;

                @screen lg {
                    grid-template-columns: 110px minmax(200px, auto) 130px 110px 120px 150px 110px 96px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductionOrderListComponent implements OnInit, OnDestroy {
    orders: ProductionOrder[] = [];
    selectedInfoRow: ProductionOrder = new ProductionOrder();
    statuses: ProductionOrderStatusOption[] = PRODUCTION_ORDER_DEFAULT_STATUSES;
    availabilities: AvailabilityOption[] = AVAILABILITIES;
    isLoading: boolean;
    isChecking: boolean;
    loadError: string;
    message: string;
    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'dueDate', order: 'asc' };
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        statusIdList: new FormControl(PRODUCTION_ORDER_OPEN_STATUSES),
        availabilityIdList: new FormControl([]),
        dueDateFrom: new FormControl(null),
        dueDateTo: new FormControl(null),
    });

    private onInit = true;
    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: ProductionOrderService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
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

    availabilityOf(order: ProductionOrder): AvailabilityOption {
        return availability(order.availabilityId);
    }

    advancedSearch(): void {
        this.onInit = false;
        this.firstPage();
    }

    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ statusIdList: PRODUCTION_ORDER_OPEN_STATUSES, availabilityIdList: [], dueDateFrom: null, dueDateTo: null });
        this.onInit = true;
        this.firstPage();
    }

    checkAvailability(): void {
        this.isChecking = true;
        this.message = null;
        this.service.checkAvailability().pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: () => this.set(() => {
                this.isChecking = false;
                this.message = 'Availability was checked for every open order';
                this.load();
            }),
            error: (err) => this.set(() => {
                this.isChecking = false;
                this.message = ProductionOrderService.errorDetail(err) || 'Could not check the availability';
            })
        });
    }

    pageChanged(event: PageEvent): void {
        this.pagination.pageNumber = event.pageIndex + 1;
        this.pagination.pageSize = event.pageSize;
        this.pagination.flag = false;
        this.load();
    }

    sortChanged(sort: Sort): void {
        this.pagination.sort = sort.direction ? sort.active : 'dueDate';
        this.pagination.order = sort.direction || 'asc';
        this.firstPage();
    }

    trackByFn(index: number, item: ProductionOrder): any {
        return item.productionOrderId || index;
    }

    edit(order: ProductionOrder): void {
        if (order && order.productionOrderId) {
            this.router.navigate(['/production/production-order/details', order.productionOrderId]);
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
        const search: ProductionOrderSearch = {
            searchText: text || null,
            statusIdList: this.onInit ? [] : (f.statusIdList || []),
            availabilityIdList: this.onInit ? [] : (f.availabilityIdList || []),
            dueDateFrom: this.onInit ? null : (f.dueDateFrom || null),
            dueDateTo: this.onInit ? null : (f.dueDateTo || null),
            page: { ...this.pagination }
        };
        const request = this.onInit ? this.service.getOrdersOnInit(search) : this.service.getOrders(search);
        if (this.request) {
            this.request.unsubscribe();
        }
        this.request = request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.orders = (list && list.productionOrders) || [];
                if (list && list.page && list.page.length != null) {
                    this.pagination.length = list.page.length;
                }
                this.isLoading = false;
            }),
            error: (err) => this.set(() => {
                this.orders = [];
                this.pagination.length = 0;
                this.loadError = ProductionOrderService.errorDetail(err) || 'Could not load the production orders. Please reload the page or contact the administrator';
                this.isLoading = false;
            })
        });
    }

    private set(change: () => void): void {
        change();
        this._changeDetectorRef.markForCheck();
    }
}
