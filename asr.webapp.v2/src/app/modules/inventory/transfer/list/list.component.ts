import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { TransferService } from '../transfer.service';
import { Transfer, TransferSearch, TransferStatusOption, TRANSFER_DEFAULT_STATUSES } from '../transfer.types';

@Component({
    selector: 'transfer-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .transfer-grid {
                grid-template-columns: 120px auto 70px;

                @screen lg {
                    grid-template-columns: 120px 120px 160px auto 120px 70px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TransferListComponent implements OnInit, OnDestroy {
    transfers: Transfer[] = [];
    filteredTransfers: Transfer[] = [];
    selectedInfoRow: Transfer = new Transfer();
    statuses: TransferStatusOption[] = TRANSFER_DEFAULT_STATUSES;
    isLoading: boolean;
    loadError: string;
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        statusIdList: new FormControl([]),
        postingDateFrom: new FormControl(null),
        postingDateTo: new FormControl(null),
    });

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: TransferService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(150), distinctUntilChanged())
            .subscribe(() => {
                this.applyFilter();
                this._changeDetectorRef.markForCheck();
            });
        this.service.getStatuses().pipe(takeUntil(this._unsubscribeAll)).subscribe(statuses => {
            this.statuses = statuses;
            // The first load shows the default statuses (Draft) - the backend picks them; the filter shows the same
            this.frmAdvancedSearch.patchValue({ statusIdList: this.defaultStatusIds() });
            this._changeDetectorRef.markForCheck();
        });
        this.load(true);
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    /** Advanced search: ask the server with the panel's filters. */
    advancedSearch(): void {
        this.load(false);
    }

    /** Back to the first-load filters (the default statuses). */
    resetAdvancedSearch(): void {
        this.frmAdvancedSearch.reset({ statusIdList: this.defaultStatusIds(), postingDateFrom: null, postingDateTo: null });
        this.load(true);
    }

    trackByFn(index: number, item: Transfer): any {
        return item.transferId || index;
    }

    rowClicked(transfer: Transfer): void {
        this.router.navigate(['/inventory/transfer/details', transfer.transferId]);
    }

    /** Transfers are loaded up to 400 at a time; the quick search filters them on the client. */
    private load(onInit: boolean): void {
        this.isLoading = true;
        this.loadError = null;
        const f = this.frmAdvancedSearch.value;
        const search: TransferSearch = {
            statusIdList: onInit ? [] : (f.statusIdList || []),
            postingDateFrom: f.postingDateFrom || null,
            postingDateTo: f.postingDateTo || null,
            page: { pageNumber: 1, pageSize: 400, flag: true, length: 0, sort: 'transferId', order: 'desc' }
        };
        const request = onInit ? this.service.getTransfersOnInit(search) : this.service.getTransfers(search);
        request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => {
                this.transfers = (list && list.transfers) || [];
                this.applyFilter();
                this.isLoading = false;
                this._changeDetectorRef.markForCheck();
            },
            error: (err) => {
                this.transfers = [];
                this.applyFilter();
                this.loadError = TransferService.errorDetail(err) || 'Could not load the transfers. Please reload the page or contact the administrator';
                this.isLoading = false;
                this._changeDetectorRef.markForCheck();
            }
        });
    }

    private defaultStatusIds(): number[] {
        return this.statuses.filter(s => s.isDefault === 1).map(s => s.statusId);
    }

    private applyFilter(): void {
        const value: string = (this.searchInputControl.value || '').trim().toLowerCase();
        this.filteredTransfers = !value ? this.transfers : this.transfers.filter(row => Object.keys(row).some(key => {
            const field = row[key];
            return (typeof field === 'string' || typeof field === 'number') && field.toString().toLowerCase().includes(value);
        }));
    }
}
