import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { PageEvent } from '@angular/material/paginator';
import { Sort } from '@angular/material/sort';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { Paging } from 'app/core/type/paging/paging.type';
import { CustomerService } from '../customer.service';
import { CustomerRecord, CustomerSearch, CustomerStatusOption, CUSTOMER_DEFAULT_STATUSES, Option } from '../customer.model';

/**
 * The customer list, paged on the server: the quick search (code, name, company, phone), the advanced search panel, the
 * sort headers and the paginator each ask the server for one page. The row's 3-dots menu opens the customer for editing.
 */
@Component({
    selector: 'customer-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .customer-grid {
                grid-template-columns: 80px auto 96px;

                @screen lg {
                    grid-template-columns: 80px minmax(180px, auto) 110px 140px minmax(160px, 1fr) 140px 140px 110px 70px 90px 96px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CustomerListComponent implements OnInit, OnDestroy {
    customers: CustomerRecord[] = [];
    selectedInfoRow: CustomerRecord = new CustomerRecord();
    statuses: CustomerStatusOption[] = CUSTOMER_DEFAULT_STATUSES;
    customerTypes: Option[] = [];
    organizations: Option[] = [];
    isLoading: boolean;
    loadError: string;
    pagination: Paging = { pageNumber: 1, pageSize: 50, length: 0, flag: true, sort: 'displayName', order: 'asc' };
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        customerTypeId: new FormControl(null),
        organizationId: new FormControl(null),
        statusIdList: new FormControl([]),
    });

    private onInit = true;
    private request: Subscription;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: CustomerService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(300), distinctUntilChanged())
            .subscribe(() => this.firstPage());
        this.service.getStatuses().pipe(takeUntil(this._unsubscribeAll)).subscribe(statuses => this.set(() => {
            this.statuses = statuses;
            this.frmAdvancedSearch.patchValue({ statusIdList: this.defaultStatusIds() });
        }));
        this.service.getCustomerTypes().pipe(takeUntil(this._unsubscribeAll)).subscribe(d => this.set(() => this.customerTypes = d || []));
        this.service.getOrganizations().pipe(takeUntil(this._unsubscribeAll)).subscribe(d => this.set(() => this.organizations = d || []));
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
        this.frmAdvancedSearch.reset({ customerTypeId: null, organizationId: null, statusIdList: this.defaultStatusIds() });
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
        this.pagination.sort = sort.direction ? sort.active : 'displayName';
        this.pagination.order = sort.direction || 'asc';
        this.firstPage();
    }

    trackByFn(index: number, item: CustomerRecord): any {
        return item.customerId || index;
    }

    edit(customer: CustomerRecord): void {
        if (customer && customer.customerId) {
            this.router.navigate(['/configuration/customer/customer/details', customer.customerId]);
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
        const search: CustomerSearch = {
            searchText: text || null,
            customerTypeId: f.customerTypeId || null,
            organizationId: f.organizationId || null,
            statusIdList: this.onInit ? [] : (f.statusIdList || []),
            page: { ...this.pagination }
        };
        const request = this.onInit ? this.service.getCustomersOnInit(search) : this.service.getCustomers(search);
        if (this.request) {
            this.request.unsubscribe();
        }
        this.request = request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => this.set(() => {
                this.customers = (list && list.customers) || [];
                if (list && list.page && list.page.length != null) {
                    this.pagination.length = list.page.length;
                }
                this.isLoading = false;
            }),
            error: (err) => this.set(() => {
                this.customers = [];
                this.pagination.length = 0;
                this.loadError = CustomerService.errorDetail(err) || 'Could not load the customers. Please reload the page or contact the administrator';
                this.isLoading = false;
            })
        });
    }

    private defaultStatusIds(): number[] {
        return this.statuses.filter(s => s.isDefault === 1).map(s => s.statusId);
    }

    private set(change: () => void): void {
        change();
        this._changeDetectorRef.markForCheck();
    }
}
