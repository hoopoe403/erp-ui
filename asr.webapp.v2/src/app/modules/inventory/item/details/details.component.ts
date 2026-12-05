import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormControl, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoService } from '@ngneat/transloco';
import { forkJoin, merge, of, Subject } from 'rxjs';
import { catchError, debounceTime, finalize, map, takeUntil } from 'rxjs/operators';
import { fuseAnimations } from '../../../../../@fuse/animations';
import { Attribute, AttributeValue } from '../../attribute/attribute.types';
import { AttributeService } from '../../attribute/attribute.service';
import { ProductCategoryService } from '../../product-category/product-category.service';
import { ProductService } from '../../product/product.service';
import { combinationKey, DATA_TYPE_LIST, DATA_TYPE_NUMBER, MAX_VARIANTS } from '../../product/product.types';
import { GoodsService } from '../../goods/goods/goods.service';
import { AccountOption } from '../../goods/goods/goods.types';
import { UnitRow } from 'app/modules/configuration/shared/unit-properties-dialog/unit-properties-dialog.types';
import { ItemCategoryService } from '../../item-category/item-category.service';
import { ItemCategory } from '../../item-category/item-category.types';
import { ItemService } from '../item.service';
import { ITEM_STATUS_ACTIVE, Item, ItemAttributeValueInput, ItemVariant, ItemVariantSkuUsage, suggestedItemSku } from '../item.types';
import { ItemVariantAttribute, ItemVariantDialogComponent, ItemVariantDialogData } from '../variant-dialog/variant-dialog.component';

/** One attribute the user added to the item, as a row of the form. */
export class AttributeLine {
    attributeId: number;
    attributeCode: string;
    attributeName: string;
    dataType: string;
    unitName: string;
    /** The selectable values of a LIST attribute. */
    values: Array<AttributeValue> = [];
    /** valueIds (a LIST attribute can have several values - they make the variants), valueNum, valueText. */
    form: FormGroup;

    get isList(): boolean {
        return this.dataType === DATA_TYPE_LIST;
    }

    get isNumber(): boolean {
        return this.dataType === DATA_TYPE_NUMBER;
    }
}

/** One combination the item's list values make, with the SKU its variant gets (or has). */
export class SkuRow {
    /** The backend's combination key - matches an existing variant's. */
    key: string;
    valueIds: Array<number> = [];
    /** "Colour: Red · Size: M" - empty for the plain variant. */
    text: string;
    sku: string;
    /** The user typed this SKU - a new code no longer changes it. */
    edited: boolean = false;
    /** The variant this combination already has, if any. */
    variant: ItemVariant = null;
    /** Where the SKU is already used, from the last check. */
    conflict: string = null;
    checking: boolean = false;
}

/**
 * Item form - like the product form, without the brand. The user adds the attributes that describe the item.
 * A list attribute can be given several values; the backend makes one variant (SKU) per combination of the
 * selected list values when the item is saved, and keeps them in line on every save. A number or text attribute
 * has one value, shared by all variants. When the category has attributes assigned, only those can be added
 * (picking the category adds their rows), and a list attribute offers only the values the category allows; a
 * category without any leaves every attribute open. The Variants tab lists the generated SKUs.
 */
@Component({
    selector: 'item-details',
    templateUrl: './details.component.html',
    animations: fuseAnimations,
    encapsulation: ViewEncapsulation.None
})
export class ItemDetailsComponent implements OnInit, OnDestroy {
    readonly statusActive = ITEM_STATUS_ACTIVE;

    isLoading: boolean = false;
    isSaving: boolean = false;
    errorMessage: string = null;
    selectedTab: number = 0;

    item: Item = null;
    statuses: Array<any> = [];
    categories: Array<ItemCategory> = [];
    /** The item's units, as the unit editor last emitted them. */
    unitList: Array<UnitRow> = [];
    accounts: Array<AccountOption> = [];
    form: FormGroup;
    categoryFilter: FormControl = new FormControl('');
    /** The attribute picker: picking one adds its row, then the picker clears. */
    attributePicker: FormControl = new FormControl(null);
    attributeFilter: FormControl = new FormControl('');

    lines: Array<AttributeLine> = [];
    /** The selected category's attributes with their allowed value ids (empty: any value); null when it has none. */
    categoryAttributes: Map<number, Array<number>> = null;

    variants: Array<ItemVariant> = [];
    /** One row per combination the current selections make, with its SKU - sent with the item on save. */
    skuRows: Array<SkuRow> = [];
    private skuCheck$: Subject<void> = new Subject<void>();

    /** The units the unit editor offers, in the `{ data }` shape it expects. */
    loadUnits = () => this._attributeService.getUnits().pipe(map(data => ({ data })));

    private allAttributes: Array<Attribute> = [];
    /** Ids of categories that have sub-categories - an item can only be put in a leaf category. */
    private parentCategoryIds = new Set<number>();
    private valuesByAttribute = new Map<number, Array<AttributeValue>>();
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(
        private service: ItemService,
        private _categoryService: ItemCategoryService,
        private _productCategoryService: ProductCategoryService,
        private _productService: ProductService,
        private _attributeService: AttributeService,
        private _goodsService: GoodsService,
        private _formBuilder: FormBuilder,
        private _matDialog: MatDialog,
        private _snackBar: MatSnackBar,
        private route: ActivatedRoute,
        private router: Router,
        private cdr: ChangeDetectorRef,
        private _translocoService: TranslocoService
    ) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Lifecycle hooks
    // -----------------------------------------------------------------------------------------------------

    ngOnInit(): void {
        this.form = this._formBuilder.group({
            code: [null, [Validators.required, Validators.maxLength(38)]],
            name: [null, [Validators.required, Validators.maxLength(100)]],
            category: [null, [Validators.required, this.leafCategoryValidator]],
            technicalNumber: [null, Validators.maxLength(20)],
            account: [null],
            status: [null],
            attributes: this._formBuilder.array([]),
        });
        this.attributePicker.valueChanges.pipe(takeUntil(this._unsubscribeAll)).subscribe(attributeId => {
            if (!attributeId)
                return;
            this.addAttribute(attributeId);
            this.attributePicker.setValue(null, { emitEvent: false });
        });
        this.form.controls['category'].valueChanges.pipe(takeUntil(this._unsubscribeAll)).subscribe(() => {
            this.updateCategoryAttributes();
            this.applyCategoryAttributes();
        });
        // The suggested SKUs follow the item code (and the name when there is no code).
        merge(this.form.controls['code'].valueChanges, this.form.controls['name'].valueChanges)
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(150))
            .subscribe(() => this.rebuildSkuRows());
        // A short pause after the rows change, then check all their SKUs at once.
        this.skuCheck$
            .pipe(takeUntil(this._unsubscribeAll), debounceTime(400))
            .subscribe(() => this.checkSkus(this.skuRows));

        this.route.paramMap.pipe(takeUntil(this._unsubscribeAll)).subscribe(params => {
            const id = Number(params.get('id'));
            this.loadData(id > 0 ? id : null);
        });
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next();
        this._unsubscribeAll.complete();
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Accessors
    // -----------------------------------------------------------------------------------------------------

    get isNew(): boolean {
        return !this.item;
    }

    get filteredCategories(): Array<ItemCategory> {
        const term = (this.categoryFilter.value || '').trim().toLowerCase();
        return !term ? this.categories : this.categories.filter(x =>
            (x.fullCode || '').toLowerCase().includes(term) || (x.fullName || '').toLowerCase().includes(term));
    }

    isLeafCategory(category: ItemCategory): boolean {
        return !this.parentCategoryIds.has(category.itemCategoryId);
    }

    /**
     * What the attribute picker offers: attributes not added yet, matching the search - the category's attributes
     * when it has any, else every active attribute.
     */
    get attributeOptions(): Array<Attribute> {
        const added = new Set(this.lines.map(x => x.attributeId));
        const allowed = this.categoryAttributes;
        const term = (this.attributeFilter.value || '').trim().toLowerCase();
        return this.allAttributes.filter(x => !added.has(x.attributeId) &&
            (allowed ? allowed.has(x.attributeId) : x.status === ITEM_STATUS_ACTIVE) &&
            (!term || (x.attributeCode || '').toLowerCase().includes(term) || (x.attributeName || '').toLowerCase().includes(term)));
    }

    get activeVariantCount(): number {
        return this.variants.filter(x => x.status === ITEM_STATUS_ACTIVE).length;
    }

    /** How many variants the current selections make - every list attribute with values multiplies them. */
    get combinationCount(): number {
        return this.lines
            .filter(line => line.isList)
            .map(line => (line.form.controls['valueIds'].value || []).length)
            .filter(count => count > 0)
            .reduce((total, count) => total * count, 1);
    }

    get tooManyCombinations(): boolean {
        return this.combinationCount > MAX_VARIANTS;
    }

    /** The variant attributes as stored - what variants are made of (not the unsaved form). */
    get savedVariantAttributes(): Array<ItemVariantAttribute> {
        const ids = (this.item && this.item.attributeIds) || [];
        return ids.map(id => {
            const attribute = this.allAttributes.find(x => x.attributeId === id);
            return <ItemVariantAttribute>{
                attributeId: id,
                attributeName: attribute ? attribute.attributeName : '#' + id,
                values: this.valuesByAttribute.get(id) || []
            };
        });
    }

    get savedVariantAttributeNames(): string {
        return this.savedVariantAttributes.map(x => x.attributeName).join(', ');
    }

    /** The values a LIST row offers: the category's allowed ones when it limits them, else all of them. */
    allowedValues(line: AttributeLine): Array<AttributeValue> {
        const allowed = this.categoryAttributes && this.categoryAttributes.get(line.attributeId);
        return allowed && allowed.length ? line.values.filter(v => allowed.includes(v.attributeValueId)) : line.values;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Data
    // -----------------------------------------------------------------------------------------------------

    private loadData(id: number): void {
        this.isLoading = true;
        this.errorMessage = null;
        forkJoin([
            this.service.getStatuses(),
            this._categoryService.getAllCategories(),
            this._productCategoryService.getAttributes(),
            // The account is optional: the form still works without its list.
            this._goodsService.getAccounts().pipe(catchError(() => of([]))),
            id ? this.service.getItem(id) : of(null),
            id ? this.service.getVariants(id) : of([]),
        ])
            .pipe(takeUntil(this._unsubscribeAll), finalize(() => this.stopLoading()))
            .subscribe(([statuses, categories, attributes, accounts, item, variants]) => {
                this.statuses = statuses || [];
                this.categories = categories || [];
                this.parentCategoryIds = new Set(this.categories.filter(x => x.parentId).map(x => x.parentId));
                this.allAttributes = attributes || [];
                this.accounts = accounts || [];
                this.variants = variants || [];
                this.item = item;
                this.fillForm(item);
                if (this.route.snapshot.queryParamMap.get('tab') === 'variants' && item)
                    this.selectedTab = 1;
            }, error => this.errorMessage = this.service.errorMessage(error));
    }

    private fillForm(item: Item): void {
        const defaultStatus = this.statuses.find(x => x.isDefault === 1);
        this.form.reset({
            code: item ? item.itemCode : null,
            name: item ? item.itemName : null,
            category: item ? item.categoryId : null,
            technicalNumber: item ? item.technicalNumber : null,
            account: item ? item.accountId : null,
            status: item ? item.status : defaultStatus ? defaultStatus.statusId : null,
        }, { emitEvent: false });
        this.unitList = (item && item.unitList) || [];
        this.updateCategoryAttributes();
        // An item stored on a category that has since got sub-categories: show the error straight away.
        if (this.form.controls['category'].hasError('notLeaf'))
            this.form.controls['category'].markAsTouched();

        // One row per attribute - a LIST attribute comes back as one value per selected value: gather them.
        const lines: Array<AttributeLine> = [];
        ((item && item.attributeValues) || []).forEach(v => {
            let line = lines.find(x => x.attributeId === v.attributeId);
            if (!line) {
                line = this.createLine(v.attributeId, v.attributeCode, v.attributeName, v.dataType);
                lines.push(line);
            }
            const valueIds: Array<number> = line.form.controls['valueIds'].value || [];
            line.form.reset({
                valueIds: v.valueId != null ? [...valueIds, v.valueId] : valueIds,
                valueNum: v.valueNum ?? null,
                valueText: v.valueText ?? null
            }, { emitEvent: false });
        });
        this.setLines(lines);
        this.form.markAsPristine();
    }

    /** Arrow function so `this` is the component when the form calls it. */
    private leafCategoryValidator = (control: AbstractControl): ValidationErrors | null =>
        control.value && this.parentCategoryIds.has(control.value) ? { notLeaf: true } : null;

    // -----------------------------------------------------------------------------------------------------
    // @ Attributes
    // -----------------------------------------------------------------------------------------------------

    addAttribute(attributeId: number): void {
        if (this.lines.some(x => x.attributeId === attributeId))
            return;
        const line = this.createLine(attributeId);
        this.setLines([...this.lines, line]);
        this.form.markAsDirty();
    }

    removeAttribute(line: AttributeLine): void {
        this.setLines(this.lines.filter(x => x !== line));
        this.form.markAsDirty();
    }

    private updateCategoryAttributes(): void {
        const category = this.categories.find(x => x.itemCategoryId === this.form.controls['category'].value);
        this.categoryAttributes = category && category.attributes && category.attributes.length
            ? new Map(category.attributes.map(a => [a.attributeId, a.attributeValueIds || []] as [number, Array<number>]))
            : null;
    }

    /**
     * After the user picks a category with attributes: rows of attributes it doesn't have are dropped, a list
     * value it doesn't allow is cleared, and a row is added for each of its attributes not shown yet.
     */
    private applyCategoryAttributes(): void {
        const allowed = this.categoryAttributes;
        if (!allowed)
            return;
        const kept = this.lines.filter(x => allowed.has(x.attributeId));
        kept.forEach(line => {
            const values = allowed.get(line.attributeId);
            const valueIds: Array<number> = line.form.controls['valueIds'].value || [];
            if (line.isList && values.length && valueIds.some(id => !values.includes(id)))
                line.form.controls['valueIds'].setValue(valueIds.filter(id => values.includes(id)));
        });
        const shown = new Set(kept.map(x => x.attributeId));
        const added = Array.from(allowed.keys()).filter(id => !shown.has(id)).map(id => this.createLine(id));
        this.setLines([...kept, ...added]);
    }

    /** The row of an attribute, described from the attribute list (the stored names are the fallback). */
    private createLine(attributeId: number, code: string = null, name: string = null, dataType: string = null): AttributeLine {
        const attribute = this.allAttributes.find(x => x.attributeId === attributeId);
        const line = new AttributeLine();
        line.attributeId = attributeId;
        line.attributeCode = attribute ? attribute.attributeCode : code;
        line.attributeName = attribute ? attribute.attributeName : name || '#' + attributeId;
        line.dataType = attribute ? attribute.dataType : dataType;
        line.unitName = attribute ? attribute.unitName : null;
        line.form = this._formBuilder.group({
            valueIds: [[]],
            valueNum: [null],
            valueText: [null, Validators.maxLength(4000)],
        });
        line.form.controls['valueIds'].valueChanges.pipe(takeUntil(this._unsubscribeAll)).subscribe(() => this.rebuildSkuRows());
        return line;
    }

    private setLines(lines: Array<AttributeLine>): void {
        this.lines = lines;
        const array = this.form.controls['attributes'] as FormArray;
        array.clear();
        lines.forEach(line => array.push(line.form));
        this.loadListValues(lines);
        this.rebuildSkuRows();
        this.cdr.detectChanges();
    }

    /** Loads the values of every LIST attribute shown (and of the stored variant attributes), once each. */
    private loadListValues(lines: Array<AttributeLine>): void {
        const done = () => {
            lines.forEach(line => line.values = this.valuesByAttribute.get(line.attributeId) || []);
            // The values' names and short codes are known now - the rows' texts and suggestions too.
            this.rebuildSkuRows();
            this.cdr.detectChanges();
        };
        const ids = new Set<number>(lines.filter(x => x.isList).map(x => x.attributeId));
        ((this.item && this.item.attributeIds) || []).forEach(id => ids.add(id));
        const missing = Array.from(ids).filter(id => !this.valuesByAttribute.has(id));
        if (!missing.length) {
            done();
            return;
        }
        forkJoin(missing.map(id => this._productService.getAttributeValues(id).pipe(
            catchError(() => of([])), map(values => [id, values] as [number, Array<AttributeValue>]))))
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe(pairs => {
                pairs.forEach(([id, values]) => this.valuesByAttribute.set(id, values));
                done();
            });
    }

    /**
     * The values entered, in the column each data type uses: one entry per selected value of a LIST attribute
     * (the backend stores a row for each and makes the variants from them), one entry for a NUMBER or TEXT one;
     * rows left empty are not sent.
     */
    private attributeValues(): Array<ItemAttributeValueInput> {
        const entries: Array<ItemAttributeValueInput> = [];
        this.lines.forEach(line => {
            const value = line.form.getRawValue();
            if (line.isList)
                (value.valueIds || []).forEach((valueId: number) => entries.push({ attributeId: line.attributeId, valueId: valueId }));
            else if (line.isNumber && value.valueNum !== '' && value.valueNum != null)
                entries.push({ attributeId: line.attributeId, valueNum: Number(value.valueNum) });
            else if (!line.isList && !line.isNumber && (value.valueText || '').trim())
                entries.push({ attributeId: line.attributeId, valueText: value.valueText.trim() });
        });
        return entries;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Units
    // -----------------------------------------------------------------------------------------------------

    onUnitsChange(units: Array<UnitRow>): void {
        this.unitList = units;
        this.form.markAsDirty();
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Save
    // -----------------------------------------------------------------------------------------------------

    save(): void {
        this.errorMessage = null;
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            this.errorMessage = 'There is at least one unfilled element! Please fill all the required elements.';
            return;
        }
        if (this.tooManyCombinations || this.hasSkuErrors)
            return;
        // A last check of every SKU right before saving - the server checks again anyway.
        const rows = this.skuRows;
        if (rows.length) {
            this.isSaving = true;
            this.checkSkus(rows, () => {
                this.isSaving = false;
                if (!this.hasSkuErrors)
                    this.saveNow();
                else
                    this.cdr.detectChanges();
            });
            return;
        }
        this.saveNow();
    }

    private saveNow(): void {
        const controls = this.form.controls;
        const item = new Item();
        item.itemId = this.item ? this.item.itemId : null;
        item.itemCode = (controls['code'].value || '').trim();
        item.itemName = (controls['name'].value || '').trim();
        item.categoryId = controls['category'].value;
        item.technicalNumber = (controls['technicalNumber'].value || '').trim() || null;
        // The backend keeps the primary unit as the item's unit; sending it too keeps the two in step
        item.unitList = this.unitList;
        item.unitId = this.unitList.find(u => u.isPrimary)?.unitId ?? null;
        item.accountId = controls['account'].value || null;
        item.status = controls['status'].value;
        // No variant attributes: the server takes them from the list attributes that have values.
        item.attributeValues = <any>this.attributeValues();
        item.variantSkus = this.skuRows.map(row => ({ attributeValueIds: row.valueIds, sku: (row.sku || '').trim() }));

        const isNew = !item.itemId;
        this.isSaving = true;
        (isNew ? this.service.createItem(item) : this.service.editItem(item))
            .pipe(takeUntil(this._unsubscribeAll), finalize(() => {
                this.isSaving = false;
                this.cdr.detectChanges();
            }))
            .subscribe(saved => {
                this._snackBar.open(isNew ? 'Item registered successfully.' : 'Item updated successfully.', null, { duration: 3000 });
                if (isNew) {
                    // Show the variants the save generated.
                    this.router.navigate(['../details', saved.itemId], {
                        relativeTo: this.route, queryParams: { tab: 'variants' }, replaceUrl: true
                    });
                    return;
                }
                this.item = saved;
                this.fillForm(saved);
                this.reloadVariants();
            }, error => this.errorMessage = this.service.errorMessage(error));
    }

    // -----------------------------------------------------------------------------------------------------
    // @ SKUs
    // -----------------------------------------------------------------------------------------------------

    /**
     * One row per combination of the selected list values (a single plain row when there are none). A row keeps
     * a SKU the user typed; otherwise it shows its variant's SKU, or - for a new combination - the suggestion.
     */
    rebuildSkuRows(): void {
        if (!this.form || this.tooManyCombinations || (!this.lines.length && !this.form.controls['category'].value)) {
            this.skuRows = [];
            return;
        }
        const listLines = this.lines.filter(line => line.isList && (line.form.controls['valueIds'].value || []).length);
        const lists = listLines.map(line => (line.form.controls['valueIds'].value as Array<number>).map(id =>
            line.values.find(v => v.attributeValueId === id) || <AttributeValue>{ attributeValueId: id, attributeValue: '#' + id }));
        let combinations: Array<Array<AttributeValue>> = [[]];
        lists.forEach(list => {
            const next: Array<Array<AttributeValue>> = [];
            combinations.forEach(prefix => list.forEach(value => next.push([...prefix, value])));
            combinations = next;
        });

        const previous = new Map(this.skuRows.map(row => [row.key, row] as [string, SkuRow]));
        const variantByKey = new Map<string, ItemVariant>();
        this.variants.forEach(v => {
            const kept = variantByKey.get(v.combinationKey);
            if (!kept || (kept.status !== ITEM_STATUS_ACTIVE && v.status === ITEM_STATUS_ACTIVE))
                variantByKey.set(v.combinationKey, v);
        });
        this.skuRows = combinations.map(values => {
            const row = new SkuRow();
            row.valueIds = values.map(v => v.attributeValueId);
            row.key = combinationKey(values.map((v, i) => ({ attributeId: listLines[i].attributeId, valueId: v.attributeValueId })));
            row.text = values.map((v, i) => listLines[i].attributeName + ': ' + v.attributeValue).join(' · ');
            row.variant = variantByKey.get(row.key) || null;
            const before = previous.get(row.key);
            row.edited = !!before && before.edited;
            row.sku = row.edited ? before.sku : row.variant ? row.variant.sku : this.suggestionFor(values);
            row.conflict = before && before.sku === row.sku ? before.conflict : null;
            return row;
        });
        this.skuCheck$.next();
    }

    trackSkuRow(index: number, row: SkuRow): string {
        return row.key;
    }

    /** Leaving a SKU box: keep what was typed and check it. */
    onSkuBlur(row: SkuRow): void {
        row.sku = (row.sku || '').trim();
        row.edited = row.sku !== this.defaultSku(row);
        row.conflict = null;
        this.checkSkus([row]);
    }

    /** Back to the variant's SKU, or the suggestion for a new combination. */
    resetSku(row: SkuRow): void {
        row.edited = false;
        row.sku = this.defaultSku(row);
        row.conflict = null;
        this.checkSkus([row]);
    }

    /** Several rows with the same SKU (compared in upper case, like the database). */
    isDuplicateSku(row: SkuRow): boolean {
        const sku = (row.sku || '').trim().toUpperCase();
        return !!sku && this.skuRows.filter(r => (r.sku || '').trim().toUpperCase() === sku).length > 1;
    }

    get hasSkuErrors(): boolean {
        return this.skuRows.some(row => !(row.sku || '').trim() || (row.sku || '').trim().length > 50 || this.isDuplicateSku(row) || !!row.conflict);
    }

    /** Active variants the save will deactivate: their combination isn't among the rows any more. */
    get variantsToDeactivate(): number {
        const keys = new Set(this.skuRows.map(row => row.key));
        return this.variants.filter(v => v.status === ITEM_STATUS_ACTIVE && !keys.has(v.combinationKey)).length;
    }

    get newSkuRowCount(): number {
        return this.skuRows.filter(row => !row.variant).length;
    }

    /**
     * Asks the backend which variants already use these rows' SKUs. A SKU is taken when another item uses it,
     * or another combination of this item does - unless that combination gets another SKU in this save.
     */
    private checkSkus(rows: Array<SkuRow>, done: () => void = null): void {
        const toCheck = rows.filter(row => (row.sku || '').trim());
        if (!toCheck.length) {
            if (done)
                done();
            return;
        }
        toCheck.forEach(row => row.checking = true);
        const itemId = this.item ? this.item.itemId : null;
        this.service.checkSkus(Array.from(new Set(toCheck.map(row => row.sku.trim()))))
            .pipe(takeUntil(this._unsubscribeAll), finalize(() => {
                toCheck.forEach(row => row.checking = false);
                this.cdr.detectChanges();
                if (done)
                    done();
            }))
            .subscribe(usages => {
                toCheck.forEach(row => {
                    const sku = row.sku.trim().toUpperCase();
                    const taken = usages.find(u => (u.sku || '').trim().toUpperCase() === sku && !this.isOwnOrFreed(u, row, itemId));
                    row.conflict = taken ? this.describeUsage(taken, itemId) : null;
                });
            }, () => {
                // The check couldn't run - the server checks on save anyway.
            });
    }

    private isOwnOrFreed(usage: ItemVariantSkuUsage, row: SkuRow, itemId: number): boolean {
        if (!itemId || usage.itemId !== itemId)
            return false;
        if (usage.combinationKey === row.key)
            return true;
        const other = this.skuRows.find(r => r.key === usage.combinationKey);
        return !!other && (other.sku || '').trim().toUpperCase() !== (usage.sku || '').trim().toUpperCase();
    }

    private describeUsage(usage: ItemVariantSkuUsage, itemId: number): string {
        if (itemId && usage.itemId === itemId)
            return this._translocoService.translate('inventory.skuUsedByOtherCombination');
        const item = (usage.itemCode ? usage.itemCode + ' - ' : '') + (usage.itemName || '#' + usage.itemId);
        return this._translocoService.translate('inventory.skuUsedBy') + ' ' + item;
    }

    private defaultSku(row: SkuRow): string {
        if (row.variant)
            return row.variant.sku;
        const values = row.valueIds.map(id => {
            for (const list of Array.from(this.valuesByAttribute.values())) {
                const value = list.find(v => v.attributeValueId === id);
                if (value)
                    return value;
            }
            return <AttributeValue>{ attributeValueId: id, attributeValue: '#' + id };
        });
        return this.suggestionFor(values);
    }

    private suggestionFor(values: Array<AttributeValue>): string {
        return suggestedItemSku({
            itemId: this.item ? this.item.itemId : null,
            itemCode: this.form.controls['code'].value,
            itemName: this.form.controls['name'].value
        }, values);
    }

    /** "Red, Blue" for the selected values of a LIST attribute row. */
    selectedValueNames(line: AttributeLine): string {
        const ids: Array<number> = line.form.controls['valueIds'].value || [];
        return ids.map(id => (line.values.find(v => v.attributeValueId === id) || <AttributeValue>{ attributeValue: '#' + id }).attributeValue)
            .join(', ');
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Variants
    // -----------------------------------------------------------------------------------------------------

    /** "Colour: Red · Size: L" for a variant, from its value ids - also for an old variant of other attributes. */
    combinationText(variant: ItemVariant): string {
        const parts = [];
        for (const valueId of variant.attributeValueIds || []) {
            for (const [attributeId, values] of Array.from(this.valuesByAttribute.entries())) {
                const value = values.find(v => v.attributeValueId === valueId);
                if (value) {
                    const attribute = this.allAttributes.find(x => x.attributeId === attributeId);
                    parts.push((attribute ? attribute.attributeName : value.attributeName) + ': ' + value.attributeValue);
                    break;
                }
            }
        }
        return parts.join(' · ');
    }

    /** Changes a generated variant's SKU, barcode or status - its values come from the item's selections. */
    openVariant(variant: ItemVariant): void {
        const data: ItemVariantDialogData = {
            item: this.item,
            variantAttributes: this.savedVariantAttributes,
            variants: this.variants,
            variant: variant,
            statuses: this.statuses
        };
        this._matDialog.open(ItemVariantDialogComponent, {
            data: data, width: '640px', maxWidth: '95vw', panelClass: 'item-variant-dialog', disableClose: true, autoFocus: true
        }).afterClosed().subscribe(saved => {
            if (saved)
                this.reloadVariants();
        });
    }

    private reloadVariants(): void {
        this.service.getVariants(this.item.itemId)
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe(variants => {
                this.variants = variants;
                this.rebuildSkuRows();
                this.cdr.detectChanges();
            }, error => this.errorMessage = this.service.errorMessage(error));
    }

    onTabChange(index: number): void {
        this.selectedTab = index;
    }

    cancel(): void {
        this.errorMessage = null;
        this.fillForm(this.item);
    }

    private stopLoading(): void {
        this.isLoading = false;
        this.cdr.detectChanges();
    }
}
