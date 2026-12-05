import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, takeUntil, tap } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { WarehouseService } from '../warehouse.service';
import {
    BranchOption, OrganizationOption, OWNER_TYPE_ORGANIZATION, UnitOption, UNIT_TYPE_LENGTH, UNIT_TYPE_WEIGHT, Warehouse,
    WarehouseStatusOption, WarehouseTypeOption, WAREHOUSE_DEFAULT_STATUSES, WAREHOUSE_STATUS_ACTIVE, WAREHOUSE_TYPE_INVENTORY
} from '../warehouse.types';

/** An empty input means "not given"; anything else is sent as a number. */
function toNumber(value: any): number {
    return value === null || value === undefined || value === '' ? null : Number(value);
}

@Component({
    selector: 'warehouse-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class WarehouseDetailsComponent implements OnInit, OnDestroy {
    pageType: string;
    titleInfo: string;
    id: number = 0;
    isLoading: boolean = false;
    actionDisable: boolean = false;
    warehouseInfo: Warehouse = new Warehouse();
    organizations: OrganizationOption[] = [];
    branches: BranchOption[] = [];
    warehouseTypes: WarehouseTypeOption[] = [];
    dimUnitData: UnitOption[] = [];
    massUnitData: UnitOption[] = [];
    statuses: WarehouseStatusOption[] = WAREHOUSE_DEFAULT_STATUSES;
    _result: OpResult = new OpResult();
    warehouseForm: FormGroup;

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(
        private service: WarehouseService,
        private _formBuilder: FormBuilder,
        private cdr: ChangeDetectorRef,
        private route: ActivatedRoute,
        private _fuseAlertService: FuseAlertService
    ) {
    }

    ngOnInit(): void {
        // Only what the backend requires is required here; it validates the rest and answers with a readable `detail`
        this.warehouseForm = this._formBuilder.group({
            ownerId: [null, Validators.required],
            branchId: [null],
            warehouseTypeId: [WAREHOUSE_TYPE_INVENTORY, Validators.required],
            status: [WAREHOUSE_STATUS_ACTIVE, Validators.required],
            warehouseCode: [null, [Validators.maxLength(38)]],
            warehouseName: [null, [Validators.required, Validators.maxLength(100)]],
            warehouseLength: [null, [Validators.min(0)]],
            warehouseWidth: [null, [Validators.min(0)]],
            warehouseHeight: [null, [Validators.min(0)]],
            dimensionsUnitId: [null],
            weightCapacity: [null, [Validators.min(0)]],
            weightUnitId: [null],
        });

        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.pageType = this.id > 0 ? 'edit' : 'new';
        this.titleInfo = this.id > 0 ? '' : 'Register New Warehouse';
        this.loadData();
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    /** A new owner: its branches replace the list, and the chosen branch is cleared. */
    ownerChanged(organizationId: number): void {
        this.warehouseForm.controls['branchId'].setValue(null);
        this.loadBranches(organizationId);
    }

    save(): void {
        if (this.warehouseForm.invalid || !(this.warehouseForm.controls['warehouseName'].value || '').trim()) {
            this.warehouseForm.markAllAsTouched();
            this.showResult(false, 'Please choose an owner and a warehouse type, and enter a warehouse name');
            return;
        }
        const values = this.warehouseForm.getRawValue();
        const warehouse: Warehouse = {
            ...this.warehouseInfo,
            warehouseId: this.id > 0 ? this.id : null,
            ownerTypeId: OWNER_TYPE_ORGANIZATION,
            ownerId: values.ownerId,
            branchId: values.branchId || null,
            warehouseTypeId: values.warehouseTypeId,
            status: values.status,
            warehouseCode: (values.warehouseCode || '').trim() || null,
            warehouseName: values.warehouseName.trim(),
            warehouseLength: toNumber(values.warehouseLength),
            warehouseWidth: toNumber(values.warehouseWidth),
            warehouseHeight: toNumber(values.warehouseHeight),
            dimensionsUnitId: values.dimensionsUnitId || null,
            weightCapacity: toNumber(values.weightCapacity),
            weightUnitId: values.weightUnitId || null,
        };

        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        const request = this.pageType === 'new' ? this.service.createWarehouse(warehouse) : this.service.editWarehouse(warehouse);
        request.pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (saved) => {
                this.actionDisable = false;
                // From now on the form edits the stored warehouse (with its id and, when left empty, its generated code)
                this.setFormValues(saved);
                this.id = saved.warehouseId;
                this.pageType = 'edit';
                this.showResult(true, 'The warehouse was saved');
            },
            error: (err) => {
                this.actionDisable = false;
                this.showResult(false, WarehouseService.errorDetail(err) || 'Could not save the warehouse');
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
            this.load(this.service.getOrganizations(), 'owners', failed, data => this.organizations = data || []),
            this.load(this.service.getWarehouseTypes(), 'warehouse types', failed, data => this.warehouseTypes = data || []),
            this.load(this.service.getUnits(), 'units', failed, data => {
                this.dimUnitData = (data || []).filter(u => u.unitType === UNIT_TYPE_LENGTH);
                this.massUnitData = (data || []).filter(u => u.unitType === UNIT_TYPE_WEIGHT);
            }),
            this.load(this.service.getStatuses(), 'statuses', failed, data => this.statuses = data || WAREHOUSE_DEFAULT_STATUSES),
        ];
        if (this.id > 0)
            requests.push(this.load(this.service.getWarehouse(this.id), 'warehouse', failed, data => this.setFormValues(data)));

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
            next: data => {
                this.branches = data || [];
                this.cdr.detectChanges();
            },
            error: () => this.showResult(false, 'Could not load the branches of this owner')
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

    private setFormValues(data: Warehouse): void {
        if (!data)
            return;
        this.warehouseInfo = data;
        this.warehouseForm.patchValue({
            ownerId: data.ownerId,
            branchId: data.branchId,
            warehouseTypeId: data.warehouseTypeId,
            status: data.status,
            warehouseCode: data.warehouseCode,
            warehouseName: data.warehouseName,
            warehouseLength: data.warehouseLength,
            warehouseWidth: data.warehouseWidth,
            warehouseHeight: data.warehouseHeight,
            dimensionsUnitId: data.dimensionsUnitId,
            weightCapacity: data.weightCapacity,
            weightUnitId: data.weightUnitId,
        });
        // The owner and branch of an existing warehouse can't be changed - show the stored branch as the only choice
        this.branches = data.branchId ? [{ branchId: data.branchId, branchName: data.branchName }] : [];
        this.warehouseForm.controls['ownerId'].disable();
        this.warehouseForm.controls['branchId'].disable();
        this.titleInfo = data.warehouseName;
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
