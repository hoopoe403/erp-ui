import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { fuseAnimations } from "../../../../../../@fuse/animations";
import { FormArray, FormBuilder, FormGroup, Validators } from "@angular/forms";
import { animate, state, style, transition, trigger } from "@angular/animations";
import { PurchaseInvoiceService } from "../purchase-invoice.service";
import { FuseAlertService } from '@fuse/components/alert';
import { FuseConfirmationService } from '@fuse/services/confirmation';
import { Observable, Subject, of } from 'rxjs';
import { catchError, map, switchMap, take, takeUntil, tap } from 'rxjs/operators';
import { PurchaseInvoice, PurchaseInvoiceAction, PurchaseInvoiceDetail, PurchaseInvoiceReviewer } from '../purchase-invoice.types';
import { OpResult } from 'app/core/type/result/result.types';
import { ActivatedRoute, Router } from '@angular/router';
import { formatDate, Location } from '@angular/common';
import { FuseDataEntryDialogService } from '@fuse/services/data-entry-dialog/data-entry-dialog.service';
import { FuseDataEntryDialogFormControls } from '@fuse/services/data-entry-dialog/data-entry-dialog.types';
import { VendorLookupService } from '../../../shared/lookup/vendor-lookup.service';
import { GlAccountLookupService } from '../../../shared/lookup/gl-account-lookup.service';
import { FixedAssetLookupService } from '../../../shared/lookup/fixed-asset-lookup.service';
import { CostCenterLookupService } from '../../../shared/lookup/cost-center-lookup.service';
import { VatLookupService } from '../../../shared/lookup/vat-lookup.service';
import { toUnitLookupOption, UnitLookupService, UnitOption } from '../../../shared/lookup/unit-lookup.service';
import { GoodsLookupService, GoodsOption, GoodsUnitOption } from '../../../shared/lookup/goods-lookup.service';
import { PaymentTypeLookupService, PaymentTypeOption } from '../../../shared/lookup/payment-type-lookup.service';
import { CurrencyLookupService } from '../../../shared/lookup/currency-lookup.service';
import {
    AccountOption, CostCenterOption, CurrencyOption, FixedAssetOption, VatGroupOption, VendorOption
} from '../../../shared/master-data.types';
import { DEFAULT_CURRENCY_ABBREVIATION, PURCHASE_INVOICE_STATUS_CANCELLED, PURCHASE_INVOICE_STATUS_DRAFT, PURCHASE_INVOICE_STATUS_POSTED } from '../../../shared/financial-constants';
import { LookupOption } from '../../../shared/lookup-option.type';

/** Shown in the success alert - the same text erp-be's envelope used to send. */
const SAVE_SUCCEEDED_MESSAGE = 'Execute Operation Successfully';

@Component({
    selector: 'purchase-invoice-details',
    templateUrl: './details.component.html',
    styleUrls: ['./details.component.scss'],
    animations: [fuseAnimations, trigger('detailExpand', [
        state('collapsed', style({ height: '0px', minHeight: '0' })),
        state('expanded', style({ height: '*' })),
        transition('expanded <=> collapsed', animate('225ms cubic-bezier(0.4, 0.0, 0.2, 1)')),
    ]),
    ],
    encapsulation: ViewEncapsulation.None
})
export class PurchaseInvoiceDetailsComponent implements OnInit, OnDestroy {
    pageType: string;
    id: number = 0;
    invoiceInfo: PurchaseInvoice = new PurchaseInvoice();
    _result: OpResult = new OpResult();
    titleInfo: string;
    private _unsubscribeAll: Subject<any>;
    isLoading: boolean = false;
    actionDisable: boolean = false;
    /** Set once Send for Review's row-level validation has been attempted -
     *  turns on red highlighting in the line-items table (see sendForReview()
     *  / LineItemsTableComponent.showRequiredHighlight). */
    reviewValidationAttempted: boolean = false;
    frmInvoice: FormGroup;
    vendors: VendorOption[] = [];
    glAccounts: AccountOption[] = [];
    fixedAssets: FixedAssetOption[] = [];
    glAccountOptions: LookupOption[] = [];
    fixedAssetOptions: LookupOption[] = [];
    costCenters: CostCenterOption[] = [];
    vatPostingGroups: VatGroupOption[] = [];
    vatProductPostingGroups: VatGroupOption[] = [];
    reviewers: PurchaseInvoiceReviewer[] = [];
    units: UnitOption[] = [];
    unitOptions: LookupOption[] = [];
    /** Goods for 'IT' lines - "Item" in the UI. */
    goods: GoodsOption[] = [];
    itemOptions: LookupOption[] = [];
    /** Each picked goods' own units (primary first), keyed by goods id - fetched once per goods. */
    goodsUnitOptions: { [goodsId: number]: LookupOption[] } = {};
    paymentTypes: PaymentTypeOption[] = [];
    currencies: CurrencyOption[] = [];

    readonly STATUS_DRAFT = PURCHASE_INVOICE_STATUS_DRAFT;
    readonly STATUS_POSTED = PURCHASE_INVOICE_STATUS_POSTED;

    /** Posted and cancelled invoices live in the Posted Invoices list - the breadcrumb leads back there. */
    get isInPostedList(): boolean {
        const status = this.invoiceInfo?.status;
        return status === PURCHASE_INVOICE_STATUS_POSTED || status === PURCHASE_INVOICE_STATUS_CANCELLED;
    }

    /**
     * Whether the current user may take a workflow step now. erp-be decides it for every
     * invoice it returns (allowedActions: status + who you are - e.g. only the assigned
     * approver gets APPROVE/REJECT); a brand-new, unsaved invoice can be edited, sent or posted.
     */
    can(action: PurchaseInvoiceAction): boolean {
        if (!this.invoiceInfo.purchaseInvoiceId) {
            return action === 'EDIT' || action === 'SEND_FOR_APPROVAL' || action === 'POST';
        }
        return (this.invoiceInfo.allowedActions || []).includes(action);
    }

    /** Draft or Rejected: the content can change. Pending Approval, Approved and Posted are locked. */
    get isEditable(): boolean {
        return this.can('EDIT');
    }

    /** Documents can be attached once the invoice has an id (first draft save). */
    get attachmentsPath(): string | null {
        return this.invoiceInfo.purchaseInvoiceId ? this.service.filesPath(this.invoiceInfo.purchaseInvoiceId) : null;
    }

    private _selectedVendorVatGroupId: number | null = null;

    constructor(
        private service: PurchaseInvoiceService,
        private _formBuilder: FormBuilder,
        private cdr: ChangeDetectorRef,
        private route: ActivatedRoute,
        private _router: Router,
        private _location: Location,
        private _fuseAlertService: FuseAlertService,
        private _fuseDataEntryDialogService: FuseDataEntryDialogService,
        private _vendorLookupService: VendorLookupService,
        private _glAccountLookupService: GlAccountLookupService,
        private _fixedAssetLookupService: FixedAssetLookupService,
        private _costCenterLookupService: CostCenterLookupService,
        private _vatLookupService: VatLookupService,
        private _unitLookupService: UnitLookupService,
        private _goodsLookupService: GoodsLookupService,
        private _paymentTypeLookupService: PaymentTypeLookupService,
        private _currencyLookupService: CurrencyLookupService,
        private _fuseConfirmationService: FuseConfirmationService
    ) {
        this._unsubscribeAll = new Subject();
        this.invoiceInfo.purchaseInvoiceDetailList = [];
    }

    get lines(): FormArray {
        return this.frmInvoice.get('lines') as FormArray;
    }

    /**
     * On init
     */
    ngOnInit(): void {
        this.frmInvoice = this.createFormObject();
        this.isLoading = true;
        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.loadLookups();
        if (this.id > 0) {
            this.pageType = 'edit';
            this.getById(this.id);
        }
        else {
            this.invoiceInfo.total = 0;
            this.invoiceInfo.subTotal = 0;
            this.invoiceInfo.discount = 0;
            this.invoiceInfo.totalNetAmount = 0;
            this.invoiceInfo.totalVatAmount = 0;
            this.invoiceInfo.totalGrossAmount = 0;
            this.titleInfo = 'Register New Purchase Invoice';
            this.pageType = 'new';
            this.isLoading = false;
            this.frmInvoice.controls['jdatepicker'].setValue(new Date());
            // Added immediately, not gated on any lookup finishing — the line-items
            // table only knows how to auto-add a *replacement* row once the last one
            // gets data (see LineItemsTableComponent._checkAutoAddRow), so if the form
            // ever starts with zero rows there's no way to add one at all. The VAT
            // product default (below) is backfilled once it's actually loaded instead.
            this.addNewItem();
        }
    }

    /**
     * On destroy
     */
    ngOnDestroy(): void {
        this._unsubscribeAll.next();
        this._unsubscribeAll.complete();
    }

    private loadLookups(): void {
        this._vendorLookupService.getVendors().subscribe((v) => {
            this.vendors = v;
            this._rememberLoadedVendorDefaults();
            this.cdr.detectChanges();
        });
        this._glAccountLookupService.getGlAccounts().subscribe((v) => {
            this.glAccounts = v;
            this.glAccountOptions = v.map((a) => ({ id: a.accountId, code: a.accountCode, name: a.accountName }));
            this.cdr.detectChanges();
        });
        this._fixedAssetLookupService.getFixedAssets().subscribe((v) => {
            this.fixedAssets = v;
            this.fixedAssetOptions = v.map((a) => ({ id: a.fixedAssetId, code: a.fixedAssetCode, name: a.fixedAssetName }));
            this.cdr.detectChanges();
        });
        this._costCenterLookupService.getCostCenters().subscribe((v) => {
            this.costCenters = v;
            this.cdr.detectChanges();
        });
        this._vatLookupService.getVatPostingGroups().subscribe((v) => {
            this.vatPostingGroups = v;
            this.cdr.detectChanges();
        });
        this._vatLookupService.getVatProductPostingGroups().subscribe((v) => {
            this.vatProductPostingGroups = v;
            // Lines added before this lookup finished loading (e.g. the initial blank
            // row on a brand-new invoice) couldn't get a default VAT product group yet
            // — backfill it now, but only onto lines still untouched by the user.
            const defaultId = this._vatLookupService.getDefaultVatProductPostingGroupId();
            if (defaultId != null) {
                this.lines.controls.forEach((group: FormGroup, index) => {
                    const line = this.invoiceInfo.purchaseInvoiceDetailList[index];
                    if (line && !line.vatProductGroupId && this._isLineBlank(line)) {
                        line.vatProductGroupId = defaultId;
                        group.controls['vatProductPostingGroupId'].setValue(defaultId);
                    }
                });
            }
            this.cdr.detectChanges();
        });
        // Only users with the PI_REVIEWER role (erp-be filters by role).
        this.service.getReviewers().pipe(catchError(() => of([] as PurchaseInvoiceReviewer[]))).subscribe((v) => {
            this.reviewers = v;
            this.cdr.detectChanges();
        });
        this._unitLookupService.getUnits().subscribe((v) => {
            this.units = v;
            this.unitOptions = v.map(toUnitLookupOption);
            this.cdr.detectChanges();
        });
        this._goodsLookupService.getGoods().subscribe((v) => {
            this.goods = v;
            this.itemOptions = v.map((g) => ({ id: g.goodsId, code: g.goodsCode, name: g.goodsName }));
            this.cdr.detectChanges();
        });
        this._paymentTypeLookupService.getPaymentTypes().subscribe((v) => {
            this.paymentTypes = v;
            this.cdr.detectChanges();
        });
        this._currencyLookupService.getCurrencies().subscribe((v) => {
            this.currencies = v;
            // A new invoice starts in the default currency (EUR) until a vendor brings its own.
            if (this.pageType === 'new' && !this.invoiceInfo.currencyId) {
                const defaultCurrency = v.find((c) => c.currencyCode === DEFAULT_CURRENCY_ABBREVIATION);
                if (defaultCurrency) {
                    this._applyCurrency(defaultCurrency);
                    this.frmInvoice.controls['currencyId'].setValue(defaultCurrency.currencyId);
                }
            }
            this.cdr.detectChanges();
        });
        // The whole VAT setup in one request, kept in memory by VatLookupService - every
        // group x product group change on a line is then looked up locally (getRate()).
        // Lines entered before it arrived are recalculated once it does - only while the
        // invoice is editable: what was sent, approved or posted keeps its amounts.
        this._vatLookupService.loadVatRates().subscribe(() => {
            if (this.isEditable) {
                this.lines.controls.forEach((group: FormGroup, index) => {
                    const line = this.invoiceInfo.purchaseInvoiceDetailList[index];
                    if (line) {
                        this.onLineChanged(line, group.getRawValue());
                    }
                });
            }
        });
    }

    private getById(id: number) {
        this.isLoading = true;
        this.service.getPurchaseInvoice(id).subscribe({
            next: (invoice) => {
                this.invoiceInfo = invoice;
                if (!this.invoiceInfo.purchaseInvoiceDetailList) {
                    this.invoiceInfo.purchaseInvoiceDetailList = [];
                }
                this.titleInfo = this.invoiceInfo.creditorName || 'Purchase Invoice';
                this.setFormValues();
                this._applyLock();
                this._rememberLoadedVendorDefaults();
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            // e.g. a 404 for an invoice that doesn't exist (any more)
            error: (err) => this._onRequestError(err)
        });
    }

    private createFormObject(): FormGroup {
        return this._formBuilder.group({
            vendorId: [null, Validators.required],
            creditorCode: [{ value: '', disabled: true }],
            currencyId: [null],
            jdatepicker: '',
            vendorInvoiceNumber: '',
            dueDatepicker: '',
            reviewedByUserId: [null],
            paymentTypeId: [null],
            lines: this._formBuilder.array([]),
        });
    }

    private setFormValues() {
        this.frmInvoice.controls['vendorId'].setValue(this.invoiceInfo.creditorId);
        this.frmInvoice.controls['creditorCode'].setValue(this.invoiceInfo.creditorCode);
        this.frmInvoice.controls['vendorInvoiceNumber'].setValue(this.invoiceInfo.vendorInvoiceNumber);
        this.frmInvoice.controls['reviewedByUserId'].setValue(this.invoiceInfo.reviewedByUserId);
        this.frmInvoice.controls['paymentTypeId'].setValue(this.invoiceInfo.paymentTypeId);
        this.frmInvoice.controls['currencyId'].setValue(this.invoiceInfo.currencyId);
        this.frmInvoice.controls['jdatepicker'].setValue(this._parseDate(this.invoiceInfo.postingDate));
        this.frmInvoice.controls['dueDatepicker'].setValue(this._parseDate(this.invoiceInfo.dueDate));

        // Lines are added silently: the line-items table adds a blank row whenever the last
        // row has data, and it would do that on every saved line pushed here - on top of the
        // one blank row added below, leaving two empty rows at the end of a loaded invoice.
        this.lines.clear({ emitEvent: false });
        this.invoiceInfo.purchaseInvoiceDetailList.forEach((line) => {
            if (!line.lineType) {
                line.lineType = 'GL';
            }
            if (line.netAmount === undefined || line.netAmount === null) {
                line.netAmount = (line.unitPrice ?? 0) * (line.quantity ?? 0);
            }
            if (line.grossAmount === undefined || line.grossAmount === null) {
                line.grossAmount = line.netAmount;
            }
            this.lines.push(this.createLineGroup(line), { emitEvent: false });
            if (line.lineType === 'IT' && line.goodsId) {
                this._loadGoodsUnits(line.goodsId).subscribe();
            }
        });
        // Keep exactly one blank row ready at the end, Excel/Business-Central style - only
        // while the invoice can still be changed.
        if (this.isEditable) {
            this.addNewItem();
        }
        this.recomputeHeaderTotals();
    }

    /**
     * Best-effort parse for dates coming back from the backend. Existing records
     * created before the switch from the Persian/Jalali calendar to the template's
     * default (Gregorian) one may still hold a Jalali-formatted string (e.g.
     * "1402/05/12"), which isn't a valid JS Date input — falls back to null
     * (empty field) rather than showing an "Invalid Date" for those.
     */
    private _parseDate(value: string): Date | null {
        if (!value) {
            return null;
        }
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Vendor
    // -----------------------------------------------------------------------------------------------------

    /**
     * The vendor brings its defaults straight from erp-be's vendor record (no second
     * request): currency, VAT group, payment type and due date = posting date + the
     * vendor's due days. They are defaults, not locks - every field stays editable - and a
     * vendor without a value leaves the current one alone instead of clearing it.
     *
     * Changing the vendor of a draft (a wrong vendor picked) re-applies the new vendor's
     * defaults the same way; lines still carrying the previous vendor's VAT group move to
     * the new one (their VAT is recalculated), lines whose VAT group was picked by hand keep it.
     * Runs the draft auto-create check last, so a new draft gets the defaults already in place.
     */
    onVendorSelected(vendor: VendorOption | null): void {
        this.invoiceInfo.creditorId = vendor ? vendor.vendorId : null;
        this.invoiceInfo.creditorName = vendor ? vendor.vendorName : '';
        this.invoiceInfo.creditorCode = vendor ? vendor.vendorCode : '';
        this.frmInvoice.controls['creditorCode'].setValue(this.invoiceInfo.creditorCode);
        const previousVendorVatGroupId = this._selectedVendorVatGroupId;
        this._selectedVendorVatGroupId = vendor ? vendor.vatGroupId : null;

        if (!vendor) {
            return;
        }

        if (vendor.currencyId) {
            const currency = this.currencies.find((c) => c.currencyId === vendor.currencyId);
            this._applyCurrency(currency || {
                currencyId: vendor.currencyId, currencyCode: vendor.currencyCode, currencyName: vendor.currencyName
            });
            this.frmInvoice.controls['currencyId'].setValue(vendor.currencyId);
        }
        if (vendor.vatGroupId) {
            this._applyVendorVatGroup(vendor.vatGroupId, previousVendorVatGroupId);
        }
        if (vendor.paymentTypeId) {
            const paymentType = this.paymentTypes.find((p) => p.paymentTypeId === vendor.paymentTypeId);
            this.invoiceInfo.paymentTypeId = vendor.paymentTypeId;
            this.invoiceInfo.paymentTypeName = paymentType ? paymentType.paymentTypeName : vendor.paymentTypeName;
            this.frmInvoice.controls['paymentTypeId'].setValue(vendor.paymentTypeId);
        }
        if (vendor.dueDays != null) {
            this._applyDueDateFromPaymentTerm(vendor.dueDays);
        }
        this.cdr.detectChanges();
        this.checkAutoCreateDraft();
    }

    openVendorRegisterTab(): void {
        const url = this._router.serializeUrl(this._router.createUrlTree(['/configuration/vendor/register']));
        window.open(url, '_blank');
    }

    /**
     * Vendors may be added or changed elsewhere (e.g. "+ Add new vendor" opens the Vendor form
     * in another tab, or another user) while this form is open. Silently refresh the list whenever the user comes back to this
     * tab/window, rather than making them find a manual refresh button.
     */
    @HostListener('window:focus')
    private refreshVendors(): void {
        this._vendorLookupService.getVendors().subscribe((v) => {
            this.vendors = v;
            this.cdr.detectChanges();
        });
    }

    /** Defaults from the selected vendor (see onVendorSelected()) but stays
     *  editable — this only fires when the user picks a different one by hand. */
    onCurrencySelected(currency: CurrencyOption | null): void {
        this._applyCurrency(currency);
        this.checkAutoCreateDraft();
    }

    /** The option's code is the abbreviation (see CurrencyLookupService). */
    private _applyCurrency(currency: CurrencyOption | null): void {
        this.invoiceInfo.currencyId = currency ? currency.currencyId : null;
        this.invoiceInfo.currencyName = currency ? currency.currencyName : null;
        this.invoiceInfo.currencyAbbreviation = currency ? currency.currencyCode : null;
    }

    /** For a loaded invoice: which VAT group is its vendor's default, so changing the vendor
     *  later moves the lines that still carry it (see onVendorSelected()). Needs both the
     *  invoice and the vendor list, whichever arrives last. */
    private _rememberLoadedVendorDefaults(): void {
        if (this._selectedVendorVatGroupId != null || !this.invoiceInfo.creditorId) {
            return;
        }
        const vendor = this.vendors.find((v) => v.vendorId === this.invoiceInfo.creditorId);
        this._selectedVendorVatGroupId = vendor ? vendor.vatGroupId : null;
    }

    /** Sets the vendor's VAT group on lines that have none, or still have the previous
     *  vendor's default; a VAT group the user picked by hand is kept. */
    private _applyVendorVatGroup(vatGroupId: number, previousVendorVatGroupId: number | null): void {
        this.lines.controls.forEach((group: FormGroup) => {
            const current = group.controls['vatPostingGroupId'].value;
            if (!current || (previousVendorVatGroupId != null && current === previousVendorVatGroupId)) {
                group.controls['vatPostingGroupId'].setValue(vatGroupId);
            }
        });
    }

    /** Due Date defaults to Posting Date + the vendor's due days (erp-be vendor
     *  `dueDate`, e.g. 30) when a vendor is selected - a one-time default, same as
     *  currency/VAT group above, not a formula kept in sync afterwards. Stays
     *  fully editable. No-ops if Posting Date isn't set yet (shouldn't normally
     *  happen - see the "today by default" fill in ngOnInit). */
    private _applyDueDateFromPaymentTerm(days: number): void {
        const postingDate: Date | null = this.frmInvoice.controls['jdatepicker'].value;
        if (!postingDate) {
            return;
        }
        const dueDate = new Date(postingDate);
        dueDate.setDate(dueDate.getDate() + days);
        this.frmInvoice.controls['dueDatepicker'].setValue(dueDate);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Reviewed by
    // -----------------------------------------------------------------------------------------------------

    onReviewerSelected(reviewer: PurchaseInvoiceReviewer | null): void {
        this.invoiceInfo.reviewedByUserId = reviewer ? reviewer.userId : null;
        this.invoiceInfo.reviewedByUserName = reviewer ? reviewer.fullName : null;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Payment type
    // -----------------------------------------------------------------------------------------------------

    /** Defaults from the selected vendor (see onVendorSelected()) but stays
     *  editable — this only fires when the user picks a different one by hand. */
    onPaymentTypeSelected(paymentType: PaymentTypeOption | null): void {
        this.invoiceInfo.paymentTypeId = paymentType ? paymentType.paymentTypeId : null;
        this.invoiceInfo.paymentTypeName = paymentType ? paymentType.paymentTypeName : null;
        this.checkAutoCreateDraft();
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Line items
    // -----------------------------------------------------------------------------------------------------

    addNewItem(): void {
        const detail = new PurchaseInvoiceDetail();
        detail.purchaseInvoiceDetailId = -(this.invoiceInfo.purchaseInvoiceDetailList.length + 1);
        detail.rowNumber = this.invoiceInfo.purchaseInvoiceDetailList.length + 1;
        detail.lineType = 'GL';
        detail.quantity = 1;
        detail.unitId = null;
        detail.unitPrice = 0;
        detail.netAmount = 0;
        detail.grossAmount = 0;
        detail.itemDesc = '';
        detail.vatGroupId = this._selectedVendorVatGroupId ?? null;
        detail.vatProductGroupId = this._vatLookupService.getDefaultVatProductPostingGroupId();
        this.invoiceInfo.purchaseInvoiceDetailList.push(detail);
        this.lines.push(this.createLineGroup(detail));
    }

    removeItem(index: number): void {
        if (!this.isEditable) {
            return;
        }
        // The invoice always needs at least one line to submit — keep the last
        // remaining row in place rather than letting the table go empty.
        if (this.invoiceInfo.purchaseInvoiceDetailList.length <= 1) {
            return;
        }
        this.invoiceInfo.purchaseInvoiceDetailList.splice(index, 1);
        this.lines.removeAt(index);
        this.recomputeHeaderTotals();
    }

    openAddCostCenterDialog(searchText: string, lineIndex: number): void {
        const configForm = this.buildQuickAddDialog('Add New Cost Center', searchText);
        const dialogRef = this._fuseDataEntryDialogService.open(configForm.value);
        dialogRef.afterClosed().subscribe((result) => {
            if (result === 'cancelled' || !result) {
                return;
            }
            const code = result.filter((x) => x.index === 0)[0].value;
            const name = result.filter((x) => x.index === 1)[0].value;
            if (!name) {
                return;
            }
            this._costCenterLookupService.addQuickCostCenter(code, name).subscribe((costCenter) => {
                if (!costCenter) {
                    return;
                }
                this.costCenters = [...this.costCenters, costCenter];
                (this.lines.at(lineIndex) as FormGroup).controls['costCenterId'].setValue(costCenter.costCenterId);
                this.cdr.detectChanges();
            });
        });
    }

    openAddUnitDialog(searchText: string, lineIndex: number): void {
        const configForm = this.buildQuickAddDialog('Add New Unit', searchText);
        const dialogRef = this._fuseDataEntryDialogService.open(configForm.value);
        dialogRef.afterClosed().subscribe((result) => {
            if (result === 'cancelled' || !result) {
                return;
            }
            const code = result.filter((x) => x.index === 0)[0].value;
            const name = result.filter((x) => x.index === 1)[0].value;
            if (!name) {
                return;
            }
            this._unitLookupService.addQuickUnit(code, name).subscribe((unit) => {
                if (!unit) {
                    return;
                }
                this.units = [...this.units, unit];
                this.unitOptions = [...this.unitOptions, toUnitLookupOption(unit)];
                (this.lines.at(lineIndex) as FormGroup).controls['unitId'].setValue(unit.unitId);
                this.cdr.detectChanges();
            });
        });
    }

    private createLineGroup(line: PurchaseInvoiceDetail): FormGroup {
        const group = this._formBuilder.group({
            lineType: [line.lineType || 'GL'],
            accountId: [this._lineReferenceId(line)],
            costCenterId: [line.costCenterId],
            itemDesc: [line.itemDesc || ''],
            // Control names are the shared line-items table's; the line itself uses erp-be's
            // field names (vatGroupId / vatProductGroupId).
            vatPostingGroupId: [line.vatGroupId],
            vatProductPostingGroupId: [line.vatProductGroupId],
            unitId: [line.unitId],
            quantity: [line.quantity ?? 1, [Validators.required, Validators.min(0.0001)]],
            unitPrice: [line.unitPrice ?? 0, [Validators.required, Validators.min(0)]],
            netAmount: [{ value: line.netAmount ?? 0, disabled: true }],
            grossAmount: [{ value: line.grossAmount ?? 0, disabled: true }],
        });
        group.valueChanges.pipe(takeUntil(this._unsubscribeAll)).subscribe((value) => this.onLineChanged(line, value));
        return group;
    }

    /** The one id the line's "Account / Item" column holds - which one depends on the line type. */
    private _lineReferenceId(line: PurchaseInvoiceDetail): number | null {
        switch (line.lineType) {
            case 'FA':
                return line.fixedAssetId;
            case 'IT':
                return line.goodsId;
            default:
                return line.accountId;
        }
    }

    private onLineChanged(line: PurchaseInvoiceDetail, value: any): void {
        const group = this.lines.at(this.invoiceInfo.purchaseInvoiceDetailList.indexOf(line)) as FormGroup;
        const previousType = line.lineType;
        const previousGoodsId = line.goodsId;
        line.lineType = value.lineType;
        // The "Account / Item" column means something else per type - an account id isn't a
        // goods id - so a type change clears it. The cleared value re-enters here.
        if (group && previousType && previousType !== value.lineType && value.accountId != null) {
            group.controls['accountId'].setValue(null);
            return;
        }

        line.accountId = null;
        line.accountCode = '';
        line.accountName = '';
        line.fixedAssetId = null;
        line.fixedAssetCode = '';
        line.fixedAssetName = '';
        line.goodsId = null;
        line.goodsCode = '';
        line.goodsName = '';
        if (value.lineType === 'FA') {
            const fa = this.fixedAssets.find((a) => a.fixedAssetId === value.accountId);
            line.fixedAssetId = value.accountId;
            line.fixedAssetCode = fa ? fa.fixedAssetCode : '';
            line.fixedAssetName = fa ? fa.fixedAssetName : '';
        } else if (value.lineType === 'IT') {
            const goods = this.goods.find((g) => g.goodsId === value.accountId);
            line.goodsId = value.accountId ?? null;
            line.goodsCode = goods ? goods.goodsCode : '';
            line.goodsName = goods ? goods.goodsName : '';
            if (group && line.goodsId && line.goodsId !== previousGoodsId) {
                this._applyPrimaryUnit(line.goodsId, group);
            }
        } else {
            const acc = this.glAccounts.find((a) => a.accountId === value.accountId);
            line.accountId = value.accountId;
            line.accountCode = acc ? acc.accountCode : '';
            line.accountName = acc ? acc.accountName : '';
        }
        const cc = this.costCenters.find((c) => c.costCenterId === value.costCenterId);
        line.costCenterId = value.costCenterId;
        line.costCenterCode = cc ? cc.costCenterCode : '';
        line.costCenterName = cc ? cc.costCenterName : '';
        line.itemDesc = value.itemDesc || '';
        line.vatGroupId = value.vatPostingGroupId;
        line.vatProductGroupId = value.vatProductPostingGroupId;

        const unit = this.units.find((u) => u.unitId === value.unitId);
        line.unitId = value.unitId ?? null;
        line.unitCode = unit ? unit.unitCode : '';
        line.unitName = unit ? unit.unitName : '';

        // unitPrice/quantity are the real, typed inputs now — netAmount/grossAmount
        // are always derived from them, never typed directly.
        const quantity = parseFloat(value.quantity) || 0;
        const unitPrice = parseFloat(value.unitPrice) || 0;
        const netAmount = unitPrice * quantity;
        const rate = this._vatLookupService.getRate(value.vatPostingGroupId, value.vatProductPostingGroupId);
        const grossAmount = netAmount + (netAmount * rate / 100);

        line.quantity = quantity;
        line.unitPrice = unitPrice;
        line.netAmount = netAmount;
        line.grossAmount = grossAmount;

        if (group && group.controls['netAmount'].value !== netAmount) {
            group.controls['netAmount'].setValue(netAmount, { emitEvent: false });
        }
        if (group && group.controls['grossAmount'].value !== grossAmount) {
            group.controls['grossAmount'].setValue(grossAmount, { emitEvent: false });
        }
        this.recomputeHeaderTotals();
    }

    /**
     * Fetches a goods' units once and caches them for the line-items table's Unit dropdown.
     * Primary unit first, as erp-be sends them.
     */
    private _loadGoodsUnits(goodsId: number): Observable<GoodsUnitOption[]> {
        return this._goodsLookupService.getGoodsUnits(goodsId).pipe(
            tap((units) => {
                this.goodsUnitOptions = {
                    ...this.goodsUnitOptions,
                    [goodsId]: units.map((u) => ({ id: u.unitId, code: u.unitCode, name: u.unitName }))
                };
                this.cdr.detectChanges();
            })
        );
    }

    /** Picking an item sets the line's unit to that goods' primary unit (e.g. gram); its
     *  other units (e.g. kilo) stay selectable in the dropdown. */
    private _applyPrimaryUnit(goodsId: number, group: FormGroup): void {
        this._loadGoodsUnits(goodsId).subscribe((units) => {
            // The user may have picked another item while this was loading.
            if (group.controls['accountId'].value !== goodsId) {
                return;
            }
            const primary = units.find((u) => u.isPrimary) ?? units[0];
            group.controls['unitId'].setValue(primary ? primary.unitId : null);
        });
    }

    private recomputeHeaderTotals(): void {
        let sumNet = 0;
        let sumGross = 0;
        this.invoiceInfo.purchaseInvoiceDetailList.forEach((l) => {
            sumNet += l.netAmount || 0;
            sumGross += l.grossAmount || 0;
        });
        this.invoiceInfo.totalNetAmount = sumNet;
        this.invoiceInfo.totalVatAmount = sumGross - sumNet;
        this.invoiceInfo.totalGrossAmount = sumGross;
        // Keep the legacy aggregate fields (still on the backend model) in sync.
        // Discount removed from the purchase invoice for now (open question on
        // whether it should reduce the VAT base — see the purchase-invoice plan).
        this.invoiceInfo.subTotal = sumNet;
        this.invoiceInfo.discount = 0;
        this.invoiceInfo.total = this.invoiceInfo.subTotal;
        this.cdr.detectChanges();
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Quick-add dialog (reuses the FuseDataEntryDialogService pattern from
    // financial/category/details/details.component.ts) — still used by Cost Center.
    // -----------------------------------------------------------------------------------------------------

    private buildQuickAddDialog(title: string, prefillName: string): FormGroup {
        const formControls: Array<FuseDataEntryDialogFormControls> = [
            { formControlName: 'code', index: 0, label: 'Code', placeHolder: 'Code', type: 'text', disabled: false, value: '' },
            { formControlName: 'name', index: 1, label: 'Name', placeHolder: 'Name', type: 'text', disabled: false, value: prefillName || '' },
        ];
        return this._formBuilder.group({
            title,
            message: 'Enter the code and name, then confirm to add it to the list.',
            formControls: this._formBuilder.group(formControls),
            icon: this._formBuilder.group({
                show: true,
                name: 'heroicons_outline:information-circle',
                color: 'info'
            }),
            actions: this._formBuilder.group({
                confirm: this._formBuilder.group({
                    show: true,
                    label: 'Add',
                    color: 'primary'
                }),
                cancel: this._formBuilder.group({
                    show: true,
                    label: 'Cancel'
                })
            }),
            dismissible: true
        });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Header fields
    // -----------------------------------------------------------------------------------------------------

    /** Both alerts show `_result.message`, so the other one is hidden - else a success alert still
     *  open from an earlier save would show the new error text in green. */
    private showAlert(name: string): void {
        this._fuseAlertService.dismiss(name === 'successMessage' ? 'errorMessage' : 'successMessage');
        this._fuseAlertService.show(name);
    }

    private dismissAlert(name: string): void {
        this._fuseAlertService.dismiss(name);
    }


    /**
     * The line-items table always keeps one trailing blank row ready for the next
     * entry (see LineItemsTableComponent) — it's a placeholder, not a real line,
     * so it's excluded from "at least one item" / per-row validation and from the
     * saved payload (see toBackendPayload()).
     */
    private _isLineBlank(line: PurchaseInvoiceDetail): boolean {
        return !line.accountId && !line.fixedAssetId && !line.goodsId && !line.costCenterId
            && !(line.itemDesc && line.itemDesc.trim())
            && !((line.netAmount || 0) > 0);
    }

    private getFormInfo(): boolean {
        const nonBlankLines = this.invoiceInfo.purchaseInvoiceDetailList.filter((l) => !this._isLineBlank(l));
        if (nonBlankLines.length <= 0) {
            this._result.succeed = false;
            this._result.message = "At least one item in the invoice should be entered";
            this.showAlert('errorMessage');
            return false;
        }

        let linesValid = true;
        this.lines.controls.forEach((group: FormGroup, index) => {
            if (this._isLineBlank(this.invoiceInfo.purchaseInvoiceDetailList[index])) {
                return;
            }
            const quantity = parseFloat(group.controls['quantity'].value);
            const unitPrice = parseFloat(group.controls['unitPrice'].value);
            if (!group.controls['accountId'].value || Number.isNaN(quantity) || quantity <= 0
                || Number.isNaN(unitPrice) || unitPrice < 0) {
                linesValid = false;
            }
        });
        if (!linesValid) {
            this._result.succeed = false;
            this._result.message = "Each line needs an account, fixed asset or item, a quantity greater than zero, and a valid unit price";
            this.showAlert('errorMessage');
            return false;
        }

        if (!this.invoiceInfo.creditorId) {
            this._result.succeed = false;
            this._result.message = 'Please select a vendor';
            this.showAlert('errorMessage');
            return false;
        }

        const postingDate: Date | null = this.frmInvoice.controls['jdatepicker'].value;
        this.invoiceInfo.postingDate = postingDate ? formatDate(postingDate, 'yyyy/MM/dd', 'en-US') : '';

        if (!this.invoiceInfo.postingDate) {
            this._result.succeed = false;
            this._result.message = "Please enter the posting date";
            this.showAlert('errorMessage');
            return false;
        }

        const dueDate: Date | null = this.frmInvoice.controls['dueDatepicker'].value;
        this.invoiceInfo.dueDate = dueDate ? formatDate(dueDate, 'yyyy/MM/dd', 'en-US') : '';

        if (!this.invoiceInfo.dueDate) {
            this._result.succeed = false;
            this._result.message = "Please enter the due date";
            this.showAlert('errorMessage');
            return false;
        }

        this.invoiceInfo.vendorInvoiceNumber = this.frmInvoice.controls['vendorInvoiceNumber'].value;

        if (!this.invoiceInfo.vendorInvoiceNumber) {
            this._result.succeed = false;
            this._result.message = "Please enter the vendor invoice number";
            this.showAlert('errorMessage');
            return false;
        }

        return true;
    }

    /**
     * Stricter than getFormInfo()'s per-row check above - only used for Send
     * for Review, not for a plain Save/Draft. Every non-blank line needs
     * everything except Cost Center: account/asset, description, VAT group,
     * VAT product group, unit, a positive quantity, and a non-negative unit
     * price. Drives the line-items table's red cell highlighting too (see
     * reviewValidationAttempted / LineItemsTableComponent.isFieldMissing()).
     */
    private _hasValidLinesForReview(): boolean {
        let valid = true;
        this.lines.controls.forEach((group: FormGroup, index) => {
            if (this._isLineBlank(this.invoiceInfo.purchaseInvoiceDetailList[index])) {
                return;
            }
            const quantity = parseFloat(group.controls['quantity'].value);
            const unitPrice = parseFloat(group.controls['unitPrice'].value);
            if (!group.controls['accountId'].value
                || !group.controls['itemDesc'].value || !String(group.controls['itemDesc'].value).trim()
                || !group.controls['vatPostingGroupId'].value
                || !group.controls['vatProductPostingGroupId'].value
                || !group.controls['unitId'].value
                || Number.isNaN(quantity) || quantity <= 0
                || Number.isNaN(unitPrice) || unitPrice < 0) {
                valid = false;
            }
        });
        return valid;
    }

    /**
     * The whole invoice (header + lines) round-trips through the local-mock-data
     * store on the erp-be side (see PurchaseInvoiceRepositoryMock) — only
     * the trailing always-blank placeholder row is dropped before saving.
     */
    private toBackendPayload(): PurchaseInvoice {
        const header: any = { ...this.invoiceInfo };
        header.purchaseInvoiceDetailList = (this.invoiceInfo.purchaseInvoiceDetailList || [])
            .filter((line) => !this._isLineBlank(line));
        return header;
    }

    /**
     * Whichever it should be is decided by whether this invoice already has a
     * server-assigned id (see _applyCreatedId()) - not by pageType, which is
     * only set once from the route at load time and would otherwise cause a
     * second click on a still-'new' page to create a duplicate invoice.
     */
    save() {
        if (!this.getFormInfo()) {
            return;
        }
        if (this.invoiceInfo.purchaseInvoiceId)
            this.edit();
        else
            this.create();
    }

    /**
     * Requires an approver to be picked (in the "Approver" field above),
     * at least one line item, and - stricter than a plain Save/Draft - every
     * non-blank line filled in except Cost Center (see
     * _hasValidLinesForReview()), then saves the invoice and sends it for approval:
     * it becomes Pending Approval and is locked until the reviewer approves or
     * rejects it, or the sender withdraws it. erp-be re-checks the rules (a reviewer
     * from the reviewer role, not yourself, at least one line).
     */
    sendForReview() {
        if (!this.invoiceInfo.reviewedByUserId) {
            this._result.succeed = false;
            this._result.message = 'Please select an approver first';
            this.showAlert('errorMessage');
            return;
        }
        const nonBlankLines = this.invoiceInfo.purchaseInvoiceDetailList.filter((l) => !this._isLineBlank(l));
        if (nonBlankLines.length <= 0) {
            this._result.succeed = false;
            this._result.message = 'At least one item in the invoice should be entered';
            this.showAlert('errorMessage');
            return;
        }
        this.reviewValidationAttempted = true;
        if (!this._hasValidLinesForReview()) {
            this._result.succeed = false;
            this._result.message = 'Each line (except Cost Center) needs an account, fixed asset or item, a description, VAT group, VAT product group, unit, a quantity greater than zero, and a valid unit price before sending for review';
            this.showAlert('errorMessage');
            this.cdr.detectChanges();
            return;
        }
        if (!this.getFormInfo()) {
            return;
        }
        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        const save$: Observable<PurchaseInvoice> = this.invoiceInfo.purchaseInvoiceId
            ? this.service.edit(this.toBackendPayload())
            : this._createInvoice();
        save$.pipe(
            tap(() => this.frmInvoice.markAsPristine()),
            switchMap(() => this.service.sendForApproval(this.invoiceInfo.purchaseInvoiceId))
        ).subscribe({
            next: () => this._afterWorkflowStep('Sent for approval'),
            error: (err) => this._onRequestError(err)
        });
    }

    create() {
        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        this._createInvoice().subscribe({
            next: () => {
                this.isLoading = false;
                this.actionDisable = false;
                this._result.succeed = true;
                this._result.message = SAVE_SUCCEEDED_MESSAGE;
                this.frmInvoice.markAsPristine();
                this.showAlert('successMessage');
                this.cdr.detectChanges();
            },
            error: (err) => this._onRequestError(err)
        });
    }

    edit() {
        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        this.service.edit(this.toBackendPayload()).subscribe({
            next: () => {
                this.isLoading = false;
                this.actionDisable = false;
                this._result.succeed = true;
                this._result.message = SAVE_SUCCEEDED_MESSAGE;
                this.frmInvoice.markAsPristine();
                this.showAlert('successMessage');
                this.cdr.detectChanges();
            },
            error: (err) => this._onRequestError(err)
        });
    }

    /**
     * Any failed request lands here instead of a `next` callback: erp-be answers
     * with real HTTP statuses - 400 for an invalid request, 404 for an invoice that
     * doesn't exist, 409 for a duplicate vendor invoice number, 5xx/no connection
     * otherwise. Without this the form stayed stuck on "loading" with its buttons
     * disabled. Shown through the same alert as the client-side validation messages.
     */
    private _onRequestError(error: any): void {
        this.isLoading = false;
        this.actionDisable = false;
        this._result.succeed = false;
        this._result.message = this._errorMessage(error);
        this.showAlert('errorMessage');
        this.cdr.detectChanges();
    }

    /**
     * erp-be reports every failure as an RFC 7807 problem - the readable text is
     * in `detail` (e.g. "Please select a vendor", "Purchase invoice not found").
     * Anything without one gets a generic message rather than a raw HTTP error.
     */
    private _errorMessage(error: any): string {
        const detail = error && error.error && error.error.detail;
        if (typeof detail === 'string' && detail) {
            return detail;
        }
        if (error && error.status === 0) {
            return 'Could not reach the server. Please check your connection and try again.';
        }
        return 'Something went wrong. Please try again.';
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Draft auto-create + save-on-leave
    // -----------------------------------------------------------------------------------------------------

    /**
     * Whether the minimum fields for a Draft to exist server-side are filled in
     * - much looser than getFormInfo()'s full validation (no line items
     * required), since this only exists to get the invoice a real id/number
     * assigned as early as possible. Vendor, Posting Date, Vendor Invoice No.,
     * Due Date, Currency and Payment Type all have to be filled in - currency
     * and payment type default from the vendor (see onVendorSelected()) but
     * still count here since the user may have cleared either back out.
     */
    private _hasMinimumDraftFields(): boolean {
        return !!this.invoiceInfo.creditorId
            && !!this.frmInvoice.controls['jdatepicker'].value
            && !!this.frmInvoice.controls['vendorInvoiceNumber'].value
            && !!this.frmInvoice.controls['dueDatepicker'].value
            && !!this.invoiceInfo.currencyId
            && !!this.invoiceInfo.paymentTypeId;
    }

    /** Pulls postingDate/vendorInvoiceNumber/dueDate off the form controls onto
     *  invoiceInfo, the same way getFormInfo() does for the full form - needed
     *  before either of the light-validation save paths below, which run
     *  before the user necessarily gets to line items. currencyId/paymentTypeId
     *  are already kept live on invoiceInfo by onCurrencySelected()/
     *  onPaymentTypeSelected()/onVendorSelected(), so nothing to pull for those. */
    private _applyMinimumDraftFields(): void {
        const postingDate: Date | null = this.frmInvoice.controls['jdatepicker'].value;
        this.invoiceInfo.postingDate = postingDate ? formatDate(postingDate, 'yyyy/MM/dd', 'en-US') : '';
        this.invoiceInfo.vendorInvoiceNumber = this.frmInvoice.controls['vendorInvoiceNumber'].value;
        const dueDate: Date | null = this.frmInvoice.controls['dueDatepicker'].value;
        this.invoiceInfo.dueDate = dueDate ? formatDate(dueDate, 'yyyy/MM/dd', 'en-US') : '';
    }

    /**
     * Fires on blur/selection of Vendor, Posting Date, Vendor Invoice No., Due
     * Date, Currency and Payment Type - the first time all six are filled in,
     * silently creates the draft in the background so this invoice gets a real
     * server-assigned id/number before the user does anything else. A no-op
     * once it already has one (or every time after), so it only ever runs once
     * per invoice.
     */
    checkAutoCreateDraft(): void {
        if (this.invoiceInfo.purchaseInvoiceId || this.isLoading || !this.isEditable || !this._hasMinimumDraftFields()) {
            return;
        }
        this._applyMinimumDraftFields();
        this._createInvoice().subscribe({
            next: () => {
                this.frmInvoice.markAsPristine();
                this.cdr.detectChanges();
            },
            error: (err) => {
                // A 409 - another invoice from this vendor already has this vendor
                // invoice number - is worth showing right away, not only once the user
                // eventually clicks Save. Any other failure stays silent: this is a
                // best-effort background draft, the explicit Save/Edit paths report those.
                if (err && err.status === 409) {
                    this._onRequestError(err);
                }
            }
        });
    }

    /**
     * Called by CanDeactivatePurchaseInvoiceDetails (see purchase-invoice.guards.ts)
     * right before navigating away from this page in-app - best-effort background
     * save of whatever's there, mirroring save()'s create-or-edit branching, but
     * without the full validation or blocking error alert (the user is already on
     * their way elsewhere) and never blocking the navigation itself either way.
     * Deliberately doesn't attempt anything on an actual tab close/refresh/crash -
     * see the conversation this was designed in for why that's an accepted gap.
     */
    canDeactivate(): Observable<boolean> {
        if (!this.frmInvoice || !this.frmInvoice.dirty || !this.isEditable) {
            return of(true);
        }
        if (this.invoiceInfo.purchaseInvoiceId) {
            return (this.service.edit(this.toBackendPayload()) as Observable<any>).pipe(
                take(1),
                tap(() => this.frmInvoice.markAsPristine()),
                map(() => true),
                catchError(() => of(true))
            );
        }
        if (this._hasMinimumDraftFields()) {
            this._applyMinimumDraftFields();
            return this._createInvoice().pipe(
                take(1),
                tap(() => this.frmInvoice.markAsPristine()),
                map(() => true),
                catchError(() => of(true))
            );
        }
        return of(true);
    }

    /**
     * Core create request shared by the manual Save button (after full
     * validation via getFormInfo()), the blur-triggered draft auto-create, and
     * the leave-guard. On success, records the server-assigned id and swaps the
     * URL from the "new" route to the "edit" route in place (no navigation/
     * reload), so a page refresh - or a second save before the user notices -
     * can never create a second invoice.
     */
    private _createInvoice(): Observable<PurchaseInvoice> {
        return this.service.create(this.toBackendPayload()).pipe(
            tap((created: PurchaseInvoice) => this._applyCreated(created))
        );
    }

    /**
     * The create response is the stored invoice, so the fields the server assigns
     * (id, invoiceNumber, status...) come straight from it - no second request -
     * and only those are copied, so nothing the user might still be editing is touched.
     */
    private _applyCreated(created: PurchaseInvoice): void {
        this.invoiceInfo.purchaseInvoiceId = created.purchaseInvoiceId;
        this.pageType = 'edit';
        this.id = created.purchaseInvoiceId;

        const urlTree = this._router.createUrlTree(['details', created.purchaseInvoiceId], { relativeTo: this.route.parent });
        this._location.replaceState(this._router.serializeUrl(urlTree));

        this.invoiceInfo.invoiceNumber = created.invoiceNumber;
        this.invoiceInfo.status = created.status;
        this.invoiceInfo.statusDescription = created.statusDescription;
        this.invoiceInfo.statusColor = created.statusColor;
        this.invoiceInfo.allowedActions = created.allowedActions;
        this.cdr.detectChanges();
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Approval workflow (Draft -> Pending Approval -> Approved -> Posted, Rejected back for rework)
    // -----------------------------------------------------------------------------------------------------

    /** Pending Approval -> Draft: the sender takes it back, e.g. to fix a mistake. */
    withdraw(): void {
        this._runWorkflowStep(this.service.withdraw(this.invoiceInfo.purchaseInvoiceId), 'Withdrawn - the invoice is a draft again');
    }

    /** Pending Approval -> Approved, by the assigned approver, with an optional comment. */
    approve(): void {
        this._askForComment('Approve invoice', 'Approve', 'Comment (optional)').subscribe((comment) => {
            if (comment !== undefined) {
                this._runWorkflowStep(this.service.approve(this.invoiceInfo.purchaseInvoiceId, comment), 'Invoice approved');
            }
        });
    }

    /** Pending Approval -> Rejected, by the assigned approver, with an optional reason. */
    reject(): void {
        this._askForComment('Reject invoice', 'Reject', 'Reason (optional)').subscribe((comment) => {
            if (comment !== undefined) {
                this._runWorkflowStep(this.service.reject(this.invoiceInfo.purchaseInvoiceId, comment), 'Invoice rejected');
            }
        });
    }

    /** Approved -> Draft, to change something; it needs approving again. */
    reopen(): void {
        this._runWorkflowStep(this.service.reopen(this.invoiceInfo.purchaseInvoiceId), 'Reopened - the invoice is a draft again');
    }

    /**
     * Approved -> Posted; or a Draft posted straight away, for an invoice that needs no approval -
     * then it is validated and saved first (like Send for Approval) and the user confirms skipping approval.
     */
    post(): void {
        if (!this.isEditable) {
            this._runWorkflowStep(this.service.post(this.invoiceInfo.purchaseInvoiceId), 'Invoice posted');
            return;
        }
        if (!this.getFormInfo()) {
            return;
        }
        this.reviewValidationAttempted = true;
        if (!this._hasValidLinesForReview()) {
            this._result.succeed = false;
            this._result.message = 'Each line (except Cost Center) needs an account, fixed asset or item, a description, VAT group, VAT product group, unit, a quantity greater than zero, and a valid unit price before posting';
            this.showAlert('errorMessage');
            this.cdr.detectChanges();
            return;
        }
        this._confirm('Post invoice', 'Post this invoice without sending it for approval?', 'Post').subscribe((confirmed) => {
            if (!confirmed) {
                return;
            }
            const save$: Observable<PurchaseInvoice> = this.invoiceInfo.purchaseInvoiceId
                ? this.service.edit(this.toBackendPayload())
                : this._createInvoice();
            this._runWorkflowStep(save$.pipe(
                tap(() => this.frmInvoice.markAsPristine()),
                switchMap(() => this.service.post(this.invoiceInfo.purchaseInvoiceId))
            ), 'Invoice posted');
        });
    }

    private _runWorkflowStep(step$: Observable<PurchaseInvoice>, message: string): void {
        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        step$.subscribe({
            next: () => this._afterWorkflowStep(message),
            error: (err) => this._onRequestError(err)
        });
    }

    /** Reloads the invoice after a step: its status, what the user may do now and the lock all change. */
    private _afterWorkflowStep(message: string): void {
        this.isLoading = false;
        this.actionDisable = false;
        this.reviewValidationAttempted = false;
        this._result.succeed = true;
        this._result.message = message;
        this.showAlert('successMessage');
        this.getById(this.invoiceInfo.purchaseInvoiceId);
    }

    /** Header fields and line inputs follow the invoice's lock; the derived amounts stay read-only. */
    private _applyLock(): void {
        const locked = !this.isEditable;
        ['vendorId', 'currencyId', 'jdatepicker', 'vendorInvoiceNumber', 'dueDatepicker', 'reviewedByUserId', 'paymentTypeId']
            .forEach((name) => locked
                ? this.frmInvoice.controls[name].disable({ emitEvent: false })
                : this.frmInvoice.controls[name].enable({ emitEvent: false }));
        this.lines.controls.forEach((group: FormGroup) => Object.keys(group.controls)
            .filter((name) => name !== 'netAmount' && name !== 'grossAmount')
            .forEach((name) => locked
                ? group.controls[name].disable({ emitEvent: false })
                : group.controls[name].enable({ emitEvent: false })));
        this.cdr.detectChanges();
    }

    /** Emits the comment (null when left empty), or undefined when the dialog was cancelled. */
    private _askForComment(title: string, confirmLabel: string, label: string): Observable<string | null | undefined> {
        const formControls: Array<FuseDataEntryDialogFormControls> = [
            { formControlName: 'comment', index: 0, label, placeHolder: label, type: 'text', disabled: false, value: '' },
        ];
        const config = this._formBuilder.group({
            title,
            message: '',
            formControls: this._formBuilder.group(formControls),
            icon: this._formBuilder.group({ show: true, name: 'heroicons_outline:chat-alt', color: 'info' }),
            actions: this._formBuilder.group({
                confirm: this._formBuilder.group({ show: true, label: confirmLabel, color: 'primary' }),
                cancel: this._formBuilder.group({ show: true, label: 'Cancel' })
            }),
            dismissible: true
        });
        return this._fuseDataEntryDialogService.open(config.value).afterClosed().pipe(
            map((result) => {
                if (!result || result === 'cancelled') {
                    return undefined;
                }
                const value = (result.filter((x) => x.index === 0)[0] || {}).value;
                return value && String(value).trim() ? String(value).trim().substring(0, 500) : null;
            })
        );
    }

    /** Posted -> Cancelled, for good - after a confirmation. */
    cancel(): void {
        this._confirm('Cancel invoice', 'Cancel this posted invoice? This is final - it can\'t be posted again.', 'Cancel invoice')
            .subscribe((confirmed) => confirmed
                && this._runWorkflowStep(this.service.cancel(this.invoiceInfo.purchaseInvoiceId), 'Invoice cancelled'));
    }

    /**
     * Posted -> Cancelled, plus a new draft invoice (new number) to fix and post instead. The original is never
     * changed again; the page moves to the new invoice, where the vendor's corrected invoice number is entered.
     */
    correct(): void {
        const original = this.invoiceInfo.invoiceNumber;
        this._confirm('Correct invoice',
            `Cancel ${original} (its posting is reversed) and create a new draft invoice from it? Enter the vendor's corrected invoice number on the new one.`,
            'Correct')
            .subscribe((confirmed) => {
                if (!confirmed) {
                    return;
                }
                this.dismissAlert('successMessage');
                this.dismissAlert('errorMessage');
                this.isLoading = true;
                this.actionDisable = true;
                this.service.correct(this.invoiceInfo.purchaseInvoiceId).subscribe({
                    next: (created) => {
                        this.id = created.purchaseInvoiceId;
                        this.invoiceInfo.purchaseInvoiceId = created.purchaseInvoiceId;
                        // Same as a newly created invoice: the URL now names the new one, so a reload stays on it.
                        const urlTree = this._router.createUrlTree(['details', created.purchaseInvoiceId], { relativeTo: this.route.parent });
                        this._location.replaceState(this._router.serializeUrl(urlTree));
                        this._afterWorkflowStep(`${original} cancelled - new invoice ${created.invoiceNumber} created. Enter the vendor's corrected invoice number, then post it.`);
                    },
                    error: (err) => this._onRequestError(err)
                });
            });
    }

    private _confirm(title: string, message: string, confirmLabel: string): Observable<boolean> {
        return this._fuseConfirmationService.open({ title, message, actions: { confirm: { label: confirmLabel } } })
            .afterClosed().pipe(map((result) => result === 'confirmed'));
    }

    trackByFn(index: number, item: any): any {
        return item.id || index;
    }
}
