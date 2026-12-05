import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { ItemJournalService } from '../item-journal.service';
import { ItemJournal, ItemJournalSearch, JournalStatusOption, JournalTypeOption, JOURNAL_DEFAULT_STATUSES } from '../item-journal.types';

@Component({
    selector: 'item-journal-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .item-journal-grid {
                grid-template-columns: 120px auto 70px;

                @screen lg {
                    grid-template-columns: 120px 160px 120px auto 120px 70px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ItemJournalListComponent implements OnInit, OnDestroy {
    journals: ItemJournal[] = [];
    filteredJournals: ItemJournal[] = [];
    selectedInfoRow: ItemJournal = new ItemJournal();
    statuses: JournalStatusOption[] = JOURNAL_DEFAULT_STATUSES;
    journalTypes: JournalTypeOption[] = [];
    isLoading: boolean;
    loadError: string;
    searchInputControl: FormControl = new FormControl();
    frmAdvancedSearch = new FormGroup({
        journalTypeId: new FormControl(null),
        statusIdList: new FormControl([]),
        postingDateFrom: new FormControl(null),
        postingDateTo: new FormControl(null),
    });

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: ItemJournalService, private router: Router, private _changeDetectorRef: ChangeDetectorRef) {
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
        this.service.getJournalTypes().pipe(takeUntil(this._unsubscribeAll)).subscribe(types => {
            this.journalTypes = types || [];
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
        this.frmAdvancedSearch.reset({ journalTypeId: null, statusIdList: this.defaultStatusIds(), postingDateFrom: null, postingDateTo: null });
        this.load(true);
    }

    trackByFn(index: number, item: ItemJournal): any {
        return item.itemJournalId || index;
    }

    rowClicked(journal: ItemJournal): void {
        this.router.navigate(['/inventory/item-journal/details', journal.itemJournalId]);
    }

    /** Journals are loaded up to 400 at a time; the quick search filters them on the client. */
    private load(onInit: boolean): void {
        this.isLoading = true;
        this.loadError = null;
        const f = this.frmAdvancedSearch.value;
        const search: ItemJournalSearch = {
            statusIdList: onInit ? [] : (f.statusIdList || []),
            journalTypeId: f.journalTypeId || null,
            postingDateFrom: f.postingDateFrom || null,
            postingDateTo: f.postingDateTo || null,
            page: { pageNumber: 1, pageSize: 400, flag: true, length: 0, sort: 'itemJournalId', order: 'desc' }
        };
        const request = onInit ? this.service.getJournalsOnInit(search) : this.service.getJournals(search);
        request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (list) => {
                this.journals = (list && list.itemJournals) || [];
                this.applyFilter();
                this.isLoading = false;
                this._changeDetectorRef.markForCheck();
            },
            error: (err) => {
                this.journals = [];
                this.applyFilter();
                this.loadError = ItemJournalService.errorDetail(err) || 'Could not load the journals. Please reload the page or contact the administrator';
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
        this.filteredJournals = !value ? this.journals : this.journals.filter(row => Object.keys(row).some(key => {
            const field = row[key];
            return (typeof field === 'string' || typeof field === 'number') && field.toString().toLowerCase().includes(value);
        }));
    }
}
