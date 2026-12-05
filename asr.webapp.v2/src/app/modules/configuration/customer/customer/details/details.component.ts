import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { CustomerService } from '../customer.service';
import { CustomerRecord, CustomerStatusOption, CUSTOMER_DEFAULT_STATUSES, CUSTOMER_STATUS_ACTIVE, Option } from '../customer.model';

/** An empty input means "not given". */
function text(value: any): string {
    const t = (value === null || value === undefined ? '' : String(value)).trim();
    return t ? t : null;
}

function toNumber(value: any): number {
    return value === null || value === undefined || value === '' ? null : Number(value);
}

/**
 * The customer form: a person (name + family) or a company, its sales settings, contact and legal details. The backend
 * checks the rules (code, duplicates, branch of the organization, deactivation with an open balance) and answers with a
 * readable message.
 */
@Component({
    selector: 'customer-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class CustomerDetailsComponent implements OnInit, OnDestroy {
    id: number = 0;
    titleInfo: string = 'New Customer';
    isLoading: boolean = false;
    actionDisable: boolean = false;
    customer: CustomerRecord = new CustomerRecord();
    statuses: CustomerStatusOption[] = CUSTOMER_DEFAULT_STATUSES;
    customerTypes: Option[] = [];
    organizations: Option[] = [];
    branches: Option[] = [];
    currencies: Option[] = [];
    vatGroups: Option[] = [];
    paymentTypes: Option[] = [];
    _result: OpResult = new OpResult();
    form: FormGroup;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: CustomerService,
                private _formBuilder: FormBuilder,
                private cdr: ChangeDetectorRef,
                private route: ActivatedRoute,
                private _fuseAlertService: FuseAlertService) {
    }

    ngOnInit(): void {
        this.form = this._formBuilder.group({
            customerCode: [null, [Validators.maxLength(50), Validators.pattern('^\\s*[0-9]*\\s*$')]],
            customerTypeId: [null, Validators.required],
            status: [CUSTOMER_STATUS_ACTIVE],
            customerName: [null, [Validators.maxLength(100)]],
            customerFamily: [null, [Validators.maxLength(100)]],
            companyName: [null, [Validators.maxLength(255)]],
            organizationId: [null],
            branchId: [null],
            currencyId: [null],
            vatGroupId: [null],
            dueDate: [null, [Validators.min(0)]],
            paymentTypeId: [null],
            creditLimit: [null, [Validators.min(0)]],
            phone: [null, [Validators.maxLength(30)]],
            landline: [null, [Validators.maxLength(30)]],
            email: [null, [Validators.email, Validators.maxLength(255)]],
            address: [null, [Validators.maxLength(500)]],
            postalCode: [null, [Validators.maxLength(20)]],
            provinceId: [null],
            cityId: [null],
            taxId: [null, [Validators.maxLength(30)]],
            companyEntityIdentificationNumber: [null, [Validators.maxLength(30)]],
            companyRegistrationNumber: [null, [Validators.maxLength(30)]],
            registryLocationCityId: [null],
        });
        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    /** A new organization: its branches replace the list, and the chosen branch is cleared. */
    organizationChanged(organizationId: number): void {
        this.form.patchValue({ branchId: null });
        this.loadBranches(organizationId);
    }

    save(): void {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            this.showResult(false, 'Please correct the highlighted fields (the customer type is required)');
            return;
        }
        const v = this.form.getRawValue();
        const body: CustomerRecord = {
            ...this.customer,
            customerId: this.id > 0 ? this.id : null,
            customerCode: text(v.customerCode),
            customerTypeId: v.customerTypeId,
            status: v.status,
            customerName: text(v.customerName),
            customerFamily: text(v.customerFamily),
            companyName: text(v.companyName),
            organizationId: v.organizationId || null,
            branchId: v.branchId || null,
            currencyId: v.currencyId || null,
            vatGroupId: v.vatGroupId || null,
            dueDate: toNumber(v.dueDate),
            paymentTypeId: v.paymentTypeId || null,
            creditLimit: toNumber(v.creditLimit),
            phone: text(v.phone),
            landline: text(v.landline),
            email: text(v.email),
            address: text(v.address),
            postalCode: text(v.postalCode),
            provinceId: toNumber(v.provinceId),
            cityId: toNumber(v.cityId),
            taxId: text(v.taxId),
            companyEntityIdentificationNumber: text(v.companyEntityIdentificationNumber),
            companyRegistrationNumber: text(v.companyRegistrationNumber),
            registryLocationCityId: toNumber(v.registryLocationCityId),
        };
        this._fuseAlertService.dismiss('successMessage');
        this._fuseAlertService.dismiss('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        const request = this.id > 0 ? this.service.edit(body) : this.service.create(body);
        request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (saved) => {
                // From now on the form edits the stored customer (with its id and, when left empty, its generated code)
                this.id = saved.customerId;
                this.setFormValues(saved);
                this.showResult(true, 'The customer was saved');
            },
            error: (err) => this.showResult(false, CustomerService.errorDetail(err) || 'Could not save the customer')
        });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Private methods
    // -----------------------------------------------------------------------------------------------------

    private loadData(): void {
        this.isLoading = true;
        const failed: string[] = [];
        const requests: Observable<any>[] = [
            this.load(this.service.getStatuses(), 'statuses', failed, d => this.statuses = d || CUSTOMER_DEFAULT_STATUSES),
            this.load(this.service.getCustomerTypes(), 'customer types', failed, d => this.customerTypes = d || []),
            this.load(this.service.getOrganizations(), 'organizations', failed, d => this.organizations = d || []),
            this.load(this.service.getCurrencies(), 'currencies', failed, d => this.currencies = d || []),
            this.load(this.service.getVatGroups(), 'VAT groups', failed, d => this.vatGroups = d || []),
            this.load(this.service.getPaymentTypes(), 'payment types', failed, d => this.paymentTypes = d || []),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getCustomer(this.id), 'customer', failed, d => this.setFormValues(d)));
        forkJoin(requests).pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            this.isLoading = false;
            if (failed.length > 0)
                this.showResult(false, 'Could not load ' + failed.join(', ') + '. Please reload the page or contact the administrator');
            this.cdr.detectChanges();
        });
    }

    private loadBranches(organizationId: number): void {
        this.branches = [];
        if (!organizationId)
            return;
        this.service.getBranches(organizationId).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: d => {
                this.branches = d || [];
                this.cdr.detectChanges();
            },
            error: () => this.showResult(false, 'Could not load the branches of this organization')
        });
    }

    private load<T>(request: Observable<T>, name: string, failed: string[], apply: (data: T) => void): Observable<any> {
        return request.pipe(tap(data => apply(data)), catchError(() => {
            failed.push(name);
            return of(null);
        }));
    }

    private setFormValues(data: CustomerRecord): void {
        if (!data)
            return;
        this.customer = data;
        this.titleInfo = data.displayName || data.customerCode || 'Customer';
        this.form.patchValue({ ...data }, { emitEvent: false });
        this.loadBranches(data.organizationId);
    }

    private showResult(succeed: boolean, message: string): void {
        this.isLoading = false;
        this.actionDisable = false;
        this._result.succeed = succeed;
        this._result.message = message;
        this.cdr.detectChanges();
        this._fuseAlertService.show(succeed ? 'successMessage' : 'errorMessage');
    }
}
