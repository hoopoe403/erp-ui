import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { BranchService } from '../branch.service';
import { Branch, BranchStatusOption, BRANCH_DEFAULT_STATUSES, BRANCH_STATUS_ACTIVE, OrganizationOption } from '../branch.types';

/** "a, b ,, c" -> ["a", "b", "c"] - the contact fields hold several values separated by commas. */
function toList(value: string): string[] {
    return (value || '').split(',').map(v => v.trim()).filter(v => v.length > 0);
}

function fromList(values: string[]): string {
    return (values || []).join(', ');
}

@Component({
    selector: 'branch-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class BranchDetailsComponent implements OnInit, OnDestroy {
    pageType: string;
    titleInfo: string;
    id: number = 0;
    isLoading: boolean = false;
    actionDisable: boolean = false;
    branchInfo: Branch = new Branch();
    organizations: OrganizationOption[] = [];
    statuses: BranchStatusOption[] = BRANCH_DEFAULT_STATUSES;
    _result: OpResult = new OpResult();
    frmBranch: FormGroup;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(
        private service: BranchService,
        private _formBuilder: FormBuilder,
        private cdr: ChangeDetectorRef,
        private route: ActivatedRoute,
        private _fuseAlertService: FuseAlertService
    ) {
    }

    ngOnInit(): void {
        // Only what a draft must have is required; the backend validates the rest and answers with a readable `detail`
        this.frmBranch = this._formBuilder.group({
            organizationId: [null, Validators.required],
            status: [BRANCH_STATUS_ACTIVE, Validators.required],
            branchCode: [null, [Validators.min(0)]],
            branchName: [null, [Validators.required, Validators.maxLength(200)]],
            phones: [null],
            faxes: [null],
            emails: [null],
            websites: [null],
            postalCode: [null, [Validators.maxLength(500)]],
            address: [null, [Validators.maxLength(500)]],
        });

        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.pageType = this.id > 0 ? 'edit' : 'new';
        this.titleInfo = this.id > 0 ? '' : 'Register New Branch';
        // Opened from one organization's branches: preselect it
        const organizationId = Number(this.route.snapshot.queryParamMap.get('organizationId'));
        if (this.id === 0 && organizationId > 0)
            this.frmBranch.controls['organizationId'].setValue(organizationId);
        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    save(): void {
        if (this.frmBranch.invalid || !(this.frmBranch.controls['branchName'].value || '').trim()) {
            this.frmBranch.markAllAsTouched();
            this.showResult(false, 'Please choose an organization and enter a branch name');
            return;
        }
        const values = this.frmBranch.getRawValue();
        const code = values.branchCode === null || values.branchCode === '' ? null : Number(values.branchCode);
        const branch: Branch = {
            ...this.branchInfo,
            branchId: this.id > 0 ? this.id : null,
            organizationId: values.organizationId,
            status: values.status,
            branchCode: code,
            branchName: values.branchName.trim(),
            phones: toList(values.phones),
            faxes: toList(values.faxes),
            emails: toList(values.emails),
            websites: toList(values.websites),
            postalCode: values.postalCode,
            address: values.address,
        };

        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        const request = this.pageType === 'new' ? this.service.create(branch) : this.service.edit(branch);
        request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (saved) => {
                this.actionDisable = false;
                // From now on the form edits the stored branch (with its id and, when left empty, its generated code)
                this.setFormValues(saved);
                this.id = saved.branchId;
                this.pageType = 'edit';
                this.showResult(true, 'The branch was saved');
            },
            error: (err) => {
                this.actionDisable = false;
                this.showResult(false, BranchService.errorDetail(err) || 'Could not save the branch');
            }
        });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Private methods
    // -----------------------------------------------------------------------------------------------------

    // Each request loads on its own, so one failing request doesn't leave the others empty, and failures are shown
    private loadData(): void {
        this.isLoading = true;
        const failed: string[] = [];
        const requests: Observable<any>[] = [
            this.load(this.service.getOrganizations(), 'organizations', failed, data => this.organizations = data || []),
            this.load(this.service.getStatuses(), 'statuses', failed, data => this.statuses = data || BRANCH_DEFAULT_STATUSES),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getBranch(this.id), 'branch', failed, data => this.setFormValues(data)));

        forkJoin(requests).pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            this.isLoading = false;
            if (failed.length > 0)
                this.showResult(false, 'Could not load ' + failed.join(', ') + '. Please reload the page or contact the administrator');
            this.cdr.detectChanges();
        });
    }

    // Runs a request, applies its data, and records its name instead of failing when it errors
    private load<T>(request: Observable<T>, name: string, failed: string[], apply: (data: T) => void): Observable<any> {
        return request.pipe(
            tap(data => apply(data)),
            catchError(() => {
                failed.push(name);
                return of(null);
            })
        );
    }

    private setFormValues(data: Branch): void {
        if (!data)
            return;
        this.branchInfo = data;
        this.frmBranch.patchValue({
            organizationId: data.organizationId,
            status: data.status,
            branchCode: data.branchCode,
            branchName: data.branchName,
            phones: fromList(data.phones),
            faxes: fromList(data.faxes),
            emails: fromList(data.emails),
            websites: fromList(data.websites),
            postalCode: data.postalCode,
            address: data.address,
        });
        // The organization of an existing branch can't be changed
        this.frmBranch.controls['organizationId'].disable();
        this.titleInfo = data.branchName;
    }

    private showResult(succeed: boolean, message: string): void {
        this.isLoading = false;
        this._result.succeed = succeed;
        this._result.message = message;
        this.cdr.detectChanges();
        this.showAlert(succeed ? 'successMessage' : 'errorMessage');
    }

    private showAlert(name: string): void {
        this._fuseAlertService.show(name);
    }

    private dismissAlert(name: string): void {
        this._fuseAlertService.dismiss(name);
    }
}
