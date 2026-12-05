import {
    ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewChild, ViewEncapsulation
} from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSort, Sort } from '@angular/material/sort';
import { forkJoin, Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { Paging } from 'app/core/type/paging/paging.type';
import { ShareholderService } from '../shareholder.service';
import {
    ClosingMethodOption, Shareholder, ShareholderList, ShareholderSearch, ShareholderStatusOption,
    SHAREHOLDER_DEFAULT_STATUSES, SHAREHOLDER_STATUS_ACTIVE
} from '../shareholder.types';

const DEFAULT_PAGE_SIZE = 400;

@Component({
    selector: 'shareholder-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .shareholders-grid {
                grid-template-columns: 112px auto 40px;

                @screen sm {
                    grid-template-columns: 112px auto 100px 70px;
                }

                @screen md {
                    grid-template-columns: 150px auto 200px 100px 70px;
                }

                @screen lg {
                    grid-template-columns: 150px auto 250px 100px 70px;
                }
                @screen print {
                    grid-template-columns: 112px 370px 200px 100px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShareholderListComponent implements OnInit, OnDestroy {
    @ViewChild(MatPaginator) private _paginator: MatPaginator;
    @ViewChild(MatSort) private _sort: MatSort;

    isLoading: boolean;
    loadError: string;
    searchInputControl: FormControl = new FormControl();
    pagination: Paging;
    shareholders: Shareholder[] = [];
    selectedInfoRow: Shareholder = new Shareholder();
    statuses: ShareholderStatusOption[] = SHAREHOLDER_DEFAULT_STATUSES;
    closingMethods: ClosingMethodOption[] = [];
    readonly statusActive = SHAREHOLDER_STATUS_ACTIVE;

    formAdvanceSearch = new FormGroup({
        status: new FormControl([SHAREHOLDER_STATUS_ACTIVE]),
        closingMethod: new FormControl(null),
        code: new FormControl(),
        name: new FormControl(),
    });

    /** The criteria of the list on screen - paging and sorting reuse them. */
    private search: ShareholderSearch = {};
    private _allShareholders: Shareholder[] = [];
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(public service: ShareholderService,
        private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.isLoading = true;
        this.service.pagination$
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe((pagination: Paging) => {
                if (pagination)
                    this.pagination = pagination;
                this._changeDetectorRef.markForCheck();
            });

        // The quick search filters the page on screen
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(150), distinctUntilChanged())
            .subscribe(() => {
                this.applyQuickSearch();
                this._changeDetectorRef.markForCheck();
            });

        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
        this.service.disposeShareholders$();
        this.service.disposePaginator$();
    }

    trackByFn(index: number, item: Shareholder): any {
        return item.shareholderId || index;
    }

    get pageIndex(): number {
        return this.pagination && this.pagination.pageNumber > 0 ? this.pagination.pageNumber - 1 : 0;
    }

    handlePageEvent(event: PageEvent): void {
        this.pagination.pageSize = event.pageSize;
        this.pagination.pageNumber = event.pageIndex + 1;
        this.pagination.flag = false;
        this.getShareholders();
    }

    sortChanged(sort: Sort): void {
        if (!this.pagination)
            return;
        this.pagination.sort = sort.direction ? sort.active : '';
        this.pagination.order = sort.direction || 'asc';
        this.pagination.pageNumber = 1;
        this.pagination.flag = false;
        if (this._paginator)
            this._paginator.pageIndex = 0;
        this.getShareholders();
    }

    shareholderSearch(): void {
        const values = this.formAdvanceSearch.value;
        const statuses: number[] = Array.isArray(values.status) ? values.status : [];
        this.search = {
            shareholderCode: (values.code || '').trim() || null,
            shareholderName: (values.name || '').trim() || null,
            closingMethodId: values.closingMethod || null,
            statusIdList: statuses.length > 0 ? statuses : null,
        };
        this.pagination.pageNumber = 1;
        this.pagination.flag = true;
        this.pagination.length = 0;
        if (this._paginator)
            this._paginator.pageIndex = 0;
        this.getShareholders();
    }

    /** Back to the defaults this page started with; nothing is searched until Apply. */
    resetAdvancedSearch(): void {
        this.formAdvanceSearch.reset({ status: [SHAREHOLDER_STATUS_ACTIVE], closingMethod: null, code: null, name: null });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Private methods
    // -----------------------------------------------------------------------------------------------------

    private loadData(): void {
        forkJoin([this.service.getStatuses(), this.service.getClosingMethods()])
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({
                next: ([statuses, closingMethods]) => {
                    this.statuses = statuses;
                    this.closingMethods = closingMethods || [];
                    this.loadFirstPage();
                },
                // The pickers are only for the advanced search - the list still loads without them
                error: () => this.loadFirstPage()
            });
    }

    private loadFirstPage(): void {
        this.pagination = Object.assign(new Paging(), {
            pageNumber: 1, pageSize: DEFAULT_PAGE_SIZE, length: 0, flag: true, sort: '', order: 'asc'
        });
        this.search = { statusIdList: [SHAREHOLDER_STATUS_ACTIVE] };
        this.isLoading = true;
        this.service.getShareholdersOnInit({ ...this.search, page: this.pagination })
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({ next: list => this.showList(list), error: err => this.showError(err) });
    }

    private getShareholders(): void {
        this.isLoading = true;
        this.service.getShareholders({ ...this.search, page: this.pagination })
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({ next: list => this.showList(list), error: err => this.showError(err) });
    }

    private showList(list: ShareholderList): void {
        this.loadError = null;
        this._allShareholders = (list && list.shareholders) || [];
        this.applyQuickSearch();
        this.isLoading = false;
        this._changeDetectorRef.markForCheck();
    }

    private showError(err: any): void {
        this._allShareholders = [];
        this.applyQuickSearch();
        this.loadError = ShareholderService.errorDetail(err) || 'Could not load shareholders. Please reload the page or contact the administrator';
        this.isLoading = false;
        this._changeDetectorRef.markForCheck();
    }

    private applyQuickSearch(): void {
        const value: string = (this.searchInputControl.value || '').trim().toLowerCase();
        this.shareholders = !value ? this._allShareholders : this._allShareholders.filter(x =>
            (x.shareholderName || '').toLowerCase().includes(value) ||
            (x.shareholderCode || '').toLowerCase().includes(value) ||
            (x.closingMethodName || '').toLowerCase().includes(value));
    }
}
