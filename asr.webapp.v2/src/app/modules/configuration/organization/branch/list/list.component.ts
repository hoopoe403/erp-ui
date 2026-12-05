import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '@fuse/animations';
import { BranchService } from '../branch.service';
import { Branch, BranchSearch, BRANCH_STATUS_ACTIVE } from '../branch.types';

@Component({
    selector: 'branch-list',
    templateUrl: './list.component.html',
    styles: [
        /* language=SCSS */
        `
            .branch-grid {
                grid-template-columns: 112px auto 70px;

                @screen lg {
                    grid-template-columns: 112px auto 120px 120px 110px 70px;
                }
            }
        `
    ],
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchListComponent implements OnInit, OnDestroy {
    branches: Branch[] = [];
    filteredBranches: Branch[] = [];
    selectedInfoRow: Branch = new Branch();
    // Set when opened for one organization (?organizationId=)
    organizationId: number = null;
    organizationName: string;
    isLoading: boolean;
    loadError: string;
    searchInputControl: FormControl = new FormControl();
    readonly statusActive = BRANCH_STATUS_ACTIVE;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: BranchService,
        private route: ActivatedRoute,
        private router: Router,
        private _changeDetectorRef: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.searchInputControl.valueChanges
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(150), distinctUntilChanged())
            .subscribe(() => {
                this.applyFilter();
                this._changeDetectorRef.markForCheck();
            });

        this.route.queryParamMap
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe(params => {
                const organizationId = Number(params.get('organizationId'));
                this.organizationId = organizationId > 0 ? organizationId : null;
                this.getBranches();
            });
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    trackByFn(index: number, item: Branch): any {
        return item.branchId || index;
    }

    /** A row opens the branch for editing. */
    rowClicked(branch: Branch): void {
        this.router.navigate(['/configuration/organization/branch/details', branch.branchId]);
    }

    /** Branches are few: one call loads them (up to 400) and the quick search filters on the client. */
    private getBranches(): void {
        this.isLoading = true;
        this.loadError = null;
        const search: BranchSearch = { page: { pageNumber: 1, pageSize: 400, flag: true, length: 0, sort: 'branchCode', order: 'asc' } };
        if (this.organizationId)
            search.organizationId = this.organizationId;
        this.service.getBranchesOnInit(search)
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({
                next: (list) => {
                    this.branches = (list && list.branches) || [];
                    this.organizationName = this.organizationId && this.branches.length > 0 ? this.branches[0].organizationName : null;
                    this.applyFilter();
                    this.isLoading = false;
                    this._changeDetectorRef.markForCheck();
                },
                error: (err) => {
                    this.branches = [];
                    this.applyFilter();
                    this.loadError = BranchService.errorDetail(err) || 'Could not load branches. Please reload the page or contact the administrator';
                    this.isLoading = false;
                    this._changeDetectorRef.markForCheck();
                }
            });
    }

    /** Keeps the rows where any text or number field contains the search text. */
    private applyFilter(): void {
        const value: string = (this.searchInputControl.value || '').trim().toLowerCase();
        this.filteredBranches = !value ? this.branches : this.branches.filter(row => Object.keys(row).some(key => {
            const field = row[key];
            return (typeof field === 'string' || typeof field === 'number') && field.toString().toLowerCase().includes(value);
        }));
    }
}
