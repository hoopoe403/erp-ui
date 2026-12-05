import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoService } from '@ngneat/transloco';
import { animate, AnimationEvent, state, style, transition, trigger } from '@angular/animations';
import { fuseAnimations } from '@fuse/animations';
import { FuseAnimationCurves, FuseAnimationDurations } from '@fuse/animations/defaults';
import { MatSnackBar } from '@angular/material/snack-bar';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap, takeUntil } from 'rxjs/operators';
import { RoutingOperationService } from '../routing-operation.service';
import {
    RoutingLink,
    RoutingNode,
    RoutingNodeType,
    RoutingOperation,
    RoutingPaletteItem,
    RoutingUnit,
    ROUTING_OPERATION_STATUS_ACTIVE
} from '../routing-operation.types';

/**
 * Layout sizes in pixels. A dropped item / product is a small card; its routing is a big card to its right - a header and one
 * row per step and part - and a part's own routing is another big card to the right of that one, level by level.
 */
const CARD_WIDTH = 264;
const CARD_HEIGHT = 76;
const AMOUNT_WIDTH = 64;
const ROUTING_WIDTH = 440;
const ROUTING_HEADER = 68;
const ROUTING_ROW = 52;
const ROUTING_PAD = 10;
const COLUMN_GAP = 96;
const ROW_GAP = 16;
const ROOT_GAP = 40;
const MARGIN = 40;

/** Items and products are searched on the server from this many characters; a shorter term shows the first 10. */
const SERVER_SEARCH_MIN_LENGTH = 3;
const SEARCH_DEBOUNCE_MS = 300;

/** How each kind of thing looks in the palette and on its card. */
const NODE_TYPES: Array<{ type: RoutingNodeType; labelKey: string; icon: string; classes: string; badge: string; chip: string; accent: string }> = [
    { type: 'ITEM', labelKey: 'inventory.items', icon: 'layers', classes: 'border-amber-400 bg-amber-50 text-amber-800',
        badge: 'bg-amber-100 text-amber-700', chip: 'bg-amber-100 text-amber-800', accent: 'bg-amber-400' },
    { type: 'PRODUCT', labelKey: 'inventory.products', icon: 'widgets', classes: 'border-blue-400 bg-blue-50 text-blue-800',
        badge: 'bg-blue-100 text-blue-700', chip: 'bg-blue-100 text-blue-800', accent: 'bg-blue-500' },
    { type: 'OPERATION', labelKey: 'production.operations', icon: 'build', classes: 'border-green-400 bg-green-50 text-green-800',
        badge: 'bg-green-100 text-green-700', chip: 'bg-green-100 text-green-800', accent: 'bg-green-500' },
];

/** Amount panel colours: one per unit name, picked from this list so the same unit always gets the same colour. */
const UNIT_COLORS = [
    'bg-sky-50 border-sky-300 text-sky-800', 'bg-violet-50 border-violet-300 text-violet-800', 'bg-rose-50 border-rose-300 text-rose-800',
    'bg-teal-50 border-teal-300 text-teal-800', 'bg-orange-50 border-orange-300 text-orange-800', 'bg-lime-50 border-lime-300 text-lime-800',
];

const slidePanel = trigger('slidePanel', [
    state('closed', style({ width: 0 })),
    state('open', style({ width: '*' })),
    transition('open <=> closed', animate(`${FuseAnimationDurations.entering} ${FuseAnimationCurves.deceleration}`))
]);

/** A material (item) going into one of the routing's steps. */
export interface PartLine {
    nodeKey: string;
    routingNodeId?: number;
    itemType: RoutingNodeType;
    itemId: number;
    itemCode: string;
    itemName: string;
    quantity: number;
    unitId: number;
    unitName: string;
    scrapPercent: number;
    /** The step it goes into; null = the first one. */
    operationKey: string;
    hasRouting: boolean;
    /** Given by size: pieces x length x width (x height) - the quantity is then the area / volume, calculated on save. */
    bySize: boolean;
    pieces: number;
    length: number;
    width: number;
    height: number;
    dimensionUnitId: number;
    dimensionUnitName: string;
}

/** One step of the routing, in order. */
export interface StepLine {
    nodeKey: string;
    routingNodeId?: number;
    operationId: number;
    operationCode: string;
    operationName: string;
    setupTimeMinutes: number;
    runTimeMinutes: number;
}

/** The routing of one item or product as the explorer edits it: parts go into steps, the last step makes the item. */
export interface RoutingDraft {
    routingId: number;
    routingCode: string;
    routingName: string;
    description: string;
    status: number;
    isDefault: boolean;
    outputNodeKey: string;
    outputNodeId?: number;
    outputQuantity: number;
    outputUnitId: number;
    outputUnitName: string;
    steps: StepLine[];
    parts: PartLine[];
    dirty: boolean;
    saving: boolean;
    error: string;
}

/** An unfolded routing drawn as one big card: its owner (whose routing it is), where it is, how tall. */
export interface RoutingBox {
    owner: ExplorerCard;
    x: number;
    y: number;
    height: number;
}

/**
 * One card on the explorer: an item or product (a root, or a part of its parent's routing) or an operation (a step of its
 * parent's routing). An item or product card unfolds its own routing to the right.
 */
export class ExplorerCard {
    key: string;
    itemType: RoutingNodeType;
    itemId: number;
    itemCode: string;
    itemName: string;
    parent: ExplorerCard = null;
    part: PartLine = null;
    step: StepLine = null;
    /** null while not known yet (a dropped root until its routing is looked up). */
    hasRouting: boolean = null;
    expanded = false;
    loading = false;
    draft: RoutingDraft = null;
    children: ExplorerCard[] = [];
    x = 0;
    y = 0;
}

/**
 * The routing explorer: drop an item or product, unfold its routing with the round button on its right edge - its steps,
 * in order, and its parts with how much of each goes in - and unfold any part the same way, level by level. A card without
 * a routing shows + to create one (code and name from the item); drop items and operations on a card to add them to its
 * routing, click a part, a step or the routing bar to edit it, and save each routing from its bar.
 */
@Component({
    selector: 'routing-operation-details',
    templateUrl: './details.component.html',
    styles: [
        /* language=SCSS */
        `
            .explorer-canvas {
                background-color: #fafafa;
                background-image: radial-gradient(#d4d4d8 1px, transparent 1px);
                background-size: 20px 20px;
            }
            .explorer-canvas.drag-over {
                outline: 2px dashed var(--fuse-primary, #4f46e5);
                outline-offset: -2px;
            }
            .explorer-card {
                transition: left 200ms ease, top 200ms ease, box-shadow 150ms ease;
                box-shadow: 0 1px 3px rgba(0, 0, 0, .08);
            }
            .explorer-card:hover {
                box-shadow: 0 4px 12px rgba(0, 0, 0, .12);
            }
            .explorer-card.drop-target {
                box-shadow: 0 0 0 3px var(--fuse-primary, #4f46e5);
            }
            .explorer-card.selected {
                box-shadow: 0 0 0 2px var(--fuse-primary, #4f46e5);
            }
            .explorer-toggle {
                position: absolute;
                top: 50%;
                right: -15px;
                width: 30px;
                height: 30px;
                margin-top: -15px;
                z-index: 5;
            }
            .explorer-link {
                fill: none;
                stroke: #94a3b8;
                stroke-width: 2;
            }
            .explorer-link-head {
                fill: #94a3b8;
            }
            .explorer-link.bar {
                stroke: #64748b;
            }
            .explorer-link.draft {
                stroke: #f59e0b;
                stroke-dasharray: 6 5;
            }
            .explorer-link-head.draft {
                fill: #f59e0b;
            }
            .explorer-bar-draft {
                background-image: repeating-linear-gradient(135deg, rgba(245, 158, 11, .08) 0 10px, transparent 10px 20px);
            }
        `,
    ],
    animations: [...fuseAnimations, slidePanel],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class RoutingOperationDetailsComponent implements OnInit, OnDestroy {
    readonly cardWidth = CARD_WIDTH;
    readonly cardHeight = CARD_HEIGHT;
    readonly amountWidth = AMOUNT_WIDTH;
    readonly routingWidth = ROUTING_WIDTH;
    readonly routingHeader = ROUTING_HEADER;
    readonly routingRow = ROUTING_ROW;
    readonly nodeTypes = NODE_TYPES;
    readonly serverSearchMinLength = SERVER_SEARCH_MIN_LENGTH;
    readonly statusActive = ROUTING_OPERATION_STATUS_ACTIVE;

    paletteSearch: FormControl = new FormControl();
    statuses: Array<any> = [];
    palette: Record<RoutingNodeType, Array<RoutingPaletteItem>> = { ITEM: [], PRODUCT: [], OPERATION: [] };
    filteredPalette: Record<RoutingNodeType, Array<RoutingPaletteItem>> = { ITEM: [], PRODUCT: [], OPERATION: [] };
    openType: RoutingNodeType = null;
    shownType: RoutingNodeType = null;
    panelCollapsed = true;

    roots: ExplorerCard[] = [];
    /** The dropped item / product cards, and every unfolded routing as a big card ({@link RoutingBox}) with its rows. */
    cards: ExplorerCard[] = [];
    routingBoxes: RoutingBox[] = [];
    /** `draft`: the routing it belongs to has never been saved - drawn dashed amber. */
    arrows: Array<{ key: string; line: string; head: string; bar?: boolean; draft?: boolean }> = [];
    canvasWidth = 1600;
    canvasHeight = 900;

    selected: ExplorerCard = null;
    /** The card whose routing settings are shown. */
    selectedBar: ExplorerCard = null;
    dropTarget: ExplorerCard = null;
    isDragOver = false;
    isLoading = false;
    errorMessage: string;
    unitsByThing: Record<string, RoutingUnit[]> = {};
    /** The length units a size can be given in. */
    lengthUnits: RoutingUnit[] = [];

    private _draggedItem: RoutingPaletteItem;
    private _keySeq = 0;
    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(
        private service: RoutingOperationService,
        private _snackBar: MatSnackBar,
        private _translocoService: TranslocoService,
        private route: ActivatedRoute,
        private cdr: ChangeDetectorRef
    ) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Lifecycle hooks
    // -----------------------------------------------------------------------------------------------------

    ngOnInit(): void {
        this.paletteSearch.valueChanges.pipe(
            map(value => (value || '').trim()),
            debounceTime(SEARCH_DEBOUNCE_MS),
            distinctUntilChanged(),
            switchMap(term => this.searchPalette(term)),
            takeUntil(this._unsubscribeAll)
        ).subscribe(filtered => this.showPalette(filtered));
        this.service.getStatuses().pipe(takeUntil(this._unsubscribeAll)).subscribe(statuses => this.statuses = statuses || []);
        this.loadPalette();
        this.service.getLengthUnits().pipe(catchError(() => of([])), takeUntil(this._unsubscribeAll))
            .subscribe(units => this.lengthUnits = units);
        this.route.paramMap.pipe(takeUntil(this._unsubscribeAll)).subscribe(params => {
            const id = Number(params.get('id'));
            if (id > 0)
                this.openRouting(id);
        });
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next();
        this._unsubscribeAll.complete();
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Palette
    // -----------------------------------------------------------------------------------------------------

    private loadPalette(): void {
        forkJoin([
            this.searchServer('ITEM'),
            this.searchServer('PRODUCT'),
            this.service.getOperations().pipe(
                map(list => (list || []).filter(x => x.status === ROUTING_OPERATION_STATUS_ACTIVE)
                    .map(x => this.paletteItem('OPERATION', x.operationId, x.operationCode, x.operationName))),
                catchError(() => of([]))),
        ]).pipe(takeUntil(this._unsubscribeAll)).subscribe(([items, products, operations]) => {
            this.palette = { ITEM: items, PRODUCT: products, OPERATION: operations };
            this.showPalette(this.paletteFor((this.paletteSearch.value || '').trim()));
        });
    }

    private searchServer(type: 'ITEM' | 'PRODUCT', search?: string): Observable<RoutingPaletteItem[]> {
        const list$: Observable<RoutingPaletteItem[]> = type === 'ITEM'
            ? this.service.getItems(search).pipe(map(list => (list || []).map(x => this.paletteItem('ITEM', x.itemId, x.itemCode, x.itemName))))
            : this.service.getProducts(search).pipe(map(list => (list || []).map(x => this.paletteItem('PRODUCT', x.productId, x.productCode, x.productName))));
        return list$.pipe(catchError(() => of([])));
    }

    private paletteItem(itemType: RoutingNodeType, itemId: number, itemCode: string, itemName: string): RoutingPaletteItem {
        return { itemType, itemId, itemCode, itemName };
    }

    private searchPalette(term: string): Observable<Record<RoutingNodeType, Array<RoutingPaletteItem>>> {
        const local = this.paletteFor(term);
        const type = this.shownType;
        if (term.length < SERVER_SEARCH_MIN_LENGTH || (type !== 'ITEM' && type !== 'PRODUCT'))
            return of(local);
        return this.searchServer(type, term).pipe(map(list => ({ ...local, [type]: list })));
    }

    private paletteFor(term: string): Record<RoutingNodeType, Array<RoutingPaletteItem>> {
        const lower = term.toLowerCase();
        const matches = (x: RoutingPaletteItem) => !lower ||
            (x.itemCode || '').toLowerCase().includes(lower) || (x.itemName || '').toLowerCase().includes(lower);
        return { ITEM: this.palette.ITEM, PRODUCT: this.palette.PRODUCT, OPERATION: this.palette.OPERATION.filter(matches) };
    }

    private showPalette(filtered: Record<RoutingNodeType, Array<RoutingPaletteItem>>): void {
        this.filteredPalette = filtered;
        this.cdr.markForCheck();
    }

    get shownNodeType() {
        return this.shownType ? this.nodeType(this.shownType) : null;
    }

    togglePanel(type: RoutingNodeType): void {
        this.openType = this.openType === type ? null : type;
        if (this.openType) {
            this.shownType = this.openType;
            this.paletteSearch.setValue(null);
        }
    }

    onPanelAnimationStart(event: AnimationEvent): void {
        if (event.toState === 'open')
            this.panelCollapsed = false;
    }

    onPanelAnimationDone(): void {
        this.panelCollapsed = !this.openType;
    }

    isOnCanvas(item: RoutingPaletteItem): boolean {
        return item.itemType !== 'OPERATION' && this.roots.some(r => r.itemType === item.itemType && r.itemId === item.itemId);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Drag and drop: onto the canvas = a new card; onto a card = into its routing
    // -----------------------------------------------------------------------------------------------------

    onPaletteDragStart(event: DragEvent, item: RoutingPaletteItem): void {
        this._draggedItem = item;
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData('text/plain', item.itemCode || item.itemName || '');
    }

    onPaletteDragEnd(): void {
        this._draggedItem = null;
        this.isDragOver = false;
        this.dropTarget = null;
    }

    onCanvasDragOver(event: DragEvent): void {
        if (!this._draggedItem)
            return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        this.isDragOver = true;
    }

    onCanvasDragLeave(): void {
        this.isDragOver = false;
    }

    onCanvasDrop(event: DragEvent): void {
        event.preventDefault();
        this.isDragOver = false;
        const item = this._draggedItem;
        this._draggedItem = null;
        if (item)
            this.addRoot(item);
    }

    onCardDragOver(event: DragEvent, card: ExplorerCard): void {
        if (!this._draggedItem || card.itemType === 'OPERATION')
            return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
        if (this.dropTarget !== card) {
            this.dropTarget = card;
            this.cdr.markForCheck();
        }
    }

    onCardDragLeave(card: ExplorerCard): void {
        if (this.dropTarget === card) {
            this.dropTarget = null;
            this.cdr.markForCheck();
        }
    }

    onCardDrop(event: DragEvent, card: ExplorerCard): void {
        if (card.itemType === 'OPERATION')
            return;
        event.preventDefault();
        event.stopPropagation();
        this.dropTarget = null;
        this.isDragOver = false;
        const item = this._draggedItem;
        this._draggedItem = null;
        if (item)
            this.addToRouting(card, item);
    }

    /** Double-click / + in the palette: into the selected item or product card's routing, else a new card. */
    addFromPalette(item: RoutingPaletteItem): void {
        const target = this.selected && this.selected.itemType !== 'OPERATION' ? this.selected : null;
        if (target)
            this.addToRouting(target, item);
        else
            this.addRoot(item);
    }

    private addRoot(item: RoutingPaletteItem): void {
        if (item.itemType === 'OPERATION') {
            this.notify('production.operationNeedsCard');
            return;
        }
        if (this.isOnCanvas(item)) {
            this.notify('production.alreadyOnCanvas');
            return;
        }
        const card = this.newCard(item.itemType, item.itemId, item.itemCode, item.itemName);
        this.roots = [...this.roots, card];
        this.relayout();
        this.lookUpRouting(card, false);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Unfolding
    // -----------------------------------------------------------------------------------------------------

    /** The round button: unfold (loading or creating the routing) or fold. */
    toggle(card: ExplorerCard, event?: MouseEvent): void {
        if (event)
            event.stopPropagation();
        if (card.itemType === 'OPERATION' || card.loading)
            return;
        if (card.expanded) {
            card.expanded = false;
            this.relayout();
            return;
        }
        if (card.draft) {
            card.expanded = true;
            this.relayout();
            return;
        }
        if (card.hasRouting === false) {
            this.startRouting(card);
            return;
        }
        this.lookUpRouting(card, true);
    }

    toggleTooltip(card: ExplorerCard): string {
        if (card.expanded)
            return this.tr('production.hideRouting');
        if (card.hasRouting === false && !card.draft)
            return this.tr('production.createRouting');
        return this.tr('production.showRouting');
    }

    /** How many steps and parts the routing has, once known (shown on the folded button). */
    countOf(card: ExplorerCard): number {
        return card.draft ? card.draft.parts.length + card.draft.steps.length : 0;
    }

    /** Asks the server for the card's routing; 404 = it has none yet. */
    private lookUpRouting(card: ExplorerCard, unfold: boolean): void {
        card.loading = true;
        this.cdr.markForCheck();
        this.service.getRoutingByOutput(card.itemType, card.itemId).pipe(takeUntil(this._unsubscribeAll)).subscribe(routing => {
            card.loading = false;
            card.hasRouting = true;
            this.setDraft(card, this.fromRouting(routing, card));
            card.expanded = unfold || card.expanded;
            this.relayout();
        }, error => {
            card.loading = false;
            if (error instanceof HttpErrorResponse && error.status === 404) {
                card.hasRouting = false;
                if (unfold)
                    this.startRouting(card);
            } else {
                this.errorMessage = this.service.errorMessage(error);
            }
            this.relayout();
        });
    }

    /** A new, empty routing for the card: code and name from the item; it makes 1 of the item's primary unit. */
    private startRouting(card: ExplorerCard): void {
        const draft: RoutingDraft = {
            routingId: null,
            routingCode: ('RT-' + (card.itemCode || card.itemId)).substring(0, 50),
            routingName: (card.itemName || '').substring(0, 100),
            description: null,
            status: ROUTING_OPERATION_STATUS_ACTIVE,
            isDefault: true,
            outputNodeKey: this.newKey(),
            outputQuantity: 1,
            outputUnitId: null,
            outputUnitName: null,
            steps: [],
            parts: [],
            dirty: true,
            saving: false,
            error: null,
        };
        this.loadUnits(card.itemType, card.itemId, units => {
            if (!draft.outputUnitId && units.length) {
                draft.outputUnitId = units[0].unitId;
                draft.outputUnitName = units[0].unitName;
            }
        });
        this.setDraft(card, draft);
        card.expanded = true;
        this.selected = null;
        this.selectedBar = card;
        this.relayout();
    }

    /** Opens a routing from the list: its item or product unfolded with this very routing. */
    private openRouting(id: number): void {
        this.isLoading = true;
        this.service.getRouting(id).pipe(takeUntil(this._unsubscribeAll)).subscribe(routing => {
            this.isLoading = false;
            if (!routing.outputItemType || !routing.outputItemId) {
                this.errorMessage = this.tr('production.noOwner');
                this.cdr.markForCheck();
                return;
            }
            const card = this.newCard(routing.outputItemType, routing.outputItemId, routing.outputItemCode, routing.outputItemName);
            card.hasRouting = true;
            this.setDraft(card, this.fromRouting(routing, card));
            card.expanded = true;
            this.roots = [card];
            this.relayout();
        }, error => {
            this.isLoading = false;
            this.errorMessage = this.service.errorMessage(error);
            this.cdr.markForCheck();
        });
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Editing a routing
    // -----------------------------------------------------------------------------------------------------

    /** An item becomes a part (going into the first step), an operation the last step. A product can't be a part. */
    private addToRouting(card: ExplorerCard, item: RoutingPaletteItem): void {
        if (item.itemType === 'PRODUCT') {
            this.notify('production.productCannotBePart');
            return;
        }
        const add = () => {
            const draft = card.draft;
            if (item.itemType === 'OPERATION') {
                draft.steps.push({
                    nodeKey: this.newKey(), operationId: item.itemId, operationCode: item.itemCode, operationName: item.itemName,
                    setupTimeMinutes: null, runTimeMinutes: null
                });
            } else {
                const part: PartLine = {
                    nodeKey: this.newKey(), itemType: item.itemType, itemId: item.itemId, itemCode: item.itemCode, itemName: item.itemName,
                    quantity: 1, unitId: null, unitName: null, scrapPercent: null, operationKey: null, hasRouting: null,
                    bySize: false, pieces: null, length: null, width: null, height: null, dimensionUnitId: null, dimensionUnitName: null
                };
                draft.parts.push(part);
                this.loadUnits(item.itemType, item.itemId, units => {
                    if (!part.unitId && units.length) {
                        part.unitId = units[0].unitId;
                        part.unitName = units[0].unitName;
                        this.cdr.markForCheck();
                    }
                });
            }
            draft.dirty = true;
            card.expanded = true;
            this.setDraft(card, draft);
            this.relayout();
        };
        if (card.draft) {
            add();
        } else if (card.hasRouting === false) {
            this.startRouting(card);
            add();
        } else {
            // load the stored routing first, so the new part lands in it
            card.loading = true;
            this.cdr.markForCheck();
            this.service.getRoutingByOutput(card.itemType, card.itemId).pipe(takeUntil(this._unsubscribeAll)).subscribe(routing => {
                card.loading = false;
                card.hasRouting = true;
                this.setDraft(card, this.fromRouting(routing, card));
                add();
            }, () => {
                card.loading = false;
                card.hasRouting = false;
                this.startRouting(card);
                add();
            });
        }
    }

    removeChild(child: ExplorerCard, event?: MouseEvent): void {
        if (event)
            event.stopPropagation();
        const draft = child.parent?.draft;
        if (!draft)
            return;
        if (child.step) {
            draft.steps = draft.steps.filter(s => s !== child.step);
            draft.parts.filter(p => p.operationKey === child.step.nodeKey).forEach(p => p.operationKey = null);
        } else {
            draft.parts = draft.parts.filter(p => p !== child.part);
        }
        draft.dirty = true;
        if (this.selected === child)
            this.selected = null;
        this.setDraft(child.parent, draft);
        this.relayout();
    }

    moveStep(child: ExplorerCard, delta: number): void {
        const draft = child.parent.draft;
        const i = draft.steps.indexOf(child.step);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= draft.steps.length)
            return;
        [draft.steps[i], draft.steps[j]] = [draft.steps[j], draft.steps[i]];
        draft.dirty = true;
        this.setDraft(child.parent, draft);
        this.relayout();
    }

    removeRoot(card: ExplorerCard, event: MouseEvent): void {
        event.stopPropagation();
        this.roots = this.roots.filter(r => r !== card);
        if (this.selected && this.rootOf(this.selected) === card)
            this.selected = null;
        if (this.selectedBar && this.rootOf(this.selectedBar) === card)
            this.selectedBar = null;
        this.relayout();
    }

    clearCanvas(): void {
        this.roots = [];
        this.selected = null;
        this.selectedBar = null;
        this.relayout();
    }

    markDirty(card: ExplorerCard): void {
        if (card?.draft)
            card.draft.dirty = true;
        this.cdr.markForCheck();
    }

    partChanged(child: ExplorerCard): void {
        const unit = this.unitsOfCard(child).find(u => u.unitId === child.part.unitId);
        child.part.unitName = unit ? unit.unitName : null;
        this.markDirty(child.parent);
    }

    /** Switches a part between a plain quantity and a size (pieces x length x width, x height). */
    sizeToggled(child: ExplorerCard): void {
        const part = child.part;
        if (part.bySize) {
            part.pieces = part.pieces || 1;
            if (!part.dimensionUnitId && this.lengthUnits.length) {
                const mm = this.lengthUnits.find(u => (u.unitName || '').toLowerCase().startsWith('milli'));
                part.dimensionUnitId = (mm || this.lengthUnits[0]).unitId;
            }
        } else {
            part.pieces = part.length = part.width = part.height = part.dimensionUnitId = null;
        }
        this.dimensionUnitChanged(child);
    }

    dimensionUnitChanged(child: ExplorerCard): void {
        const unit = this.lengthUnits.find(u => u.unitId === child.part.dimensionUnitId);
        child.part.dimensionUnitName = unit ? unit.unitName : null;
        this.markDirty(child.parent);
    }

    /** "4 × 1200 × 600 mm" for a sized part. */
    sizeText(part: PartLine): string {
        if (!part.bySize || part.length == null || part.width == null)
            return '';
        const sides = [part.length, part.width].concat(part.height != null ? [part.height] : []).join(' × ');
        return (part.pieces && part.pieces !== 1 ? part.pieces + ' × ' : '') + sides + ' ' + (part.dimensionUnitName || '');
    }

    outputUnitChanged(card: ExplorerCard): void {
        const unit = this.unitsOfCard(card).find(u => u.unitId === card.draft.outputUnitId);
        card.draft.outputUnitName = unit ? unit.unitName : null;
        this.markDirty(card);
    }

    /** Saves one routing, as the backend expects it: parts into their step, step into the next, the last step makes the item. */
    save(card: ExplorerCard, event?: MouseEvent): void {
        if (event)
            event.stopPropagation();
        const draft = card.draft;
        draft.saving = true;
        draft.error = null;
        this.cdr.markForCheck();
        const body = this.toRouting(draft, card);
        (draft.routingId ? this.service.editRouting(body) : this.service.createRouting(body))
            .pipe(takeUntil(this._unsubscribeAll)).subscribe(saved => {
                this.setDraft(card, this.fromRouting(saved, card));
                card.hasRouting = true;
                this.everyCard().filter(c => c !== card && c.itemType === card.itemType && c.itemId === card.itemId).forEach(c => {
                    c.hasRouting = true;
                    if (c.part)
                        c.part.hasRouting = true;
                    if (!c.expanded)
                        c.draft = null;
                });
                this._snackBar.open(this.tr('production.routingSaved'), null, { duration: 2500 });
                this.relayout();
            }, error => {
                draft.saving = false;
                draft.error = this.service.errorMessage(error);
                this.cdr.markForCheck();
            });
    }

    /** Back to the stored routing (a new one is folded away). */
    discard(card: ExplorerCard, event?: MouseEvent): void {
        if (event)
            event.stopPropagation();
        card.draft = null;
        card.children = [];
        card.expanded = false;
        if (this.selectedBar === card)
            this.selectedBar = null;
        if (this.selected && this.selected.parent === card)
            this.selected = null;
        this.relayout();
        if (card.hasRouting)
            this.lookUpRouting(card, true);
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Selection (the properties panel)
    // -----------------------------------------------------------------------------------------------------

    select(card: ExplorerCard, event: MouseEvent): void {
        event.stopPropagation();
        this.selectedBar = null;
        this.selected = this.selected === card ? null : card;
        if (this.selected?.part)
            this.loadUnits(card.itemType, card.itemId);
        this.cdr.markForCheck();
    }

    selectBar(card: ExplorerCard, event: MouseEvent): void {
        event.stopPropagation();
        this.selected = null;
        this.selectedBar = this.selectedBar === card ? null : card;
        this.loadUnits(card.itemType, card.itemId);
        this.cdr.markForCheck();
    }

    closeProperties(): void {
        this.selected = null;
        this.selectedBar = null;
        this.cdr.markForCheck();
    }

    onCanvasClick(): void {
        this.closeProperties();
    }

    unitsOfCard(card: ExplorerCard): RoutingUnit[] {
        return this.unitsByThing[card.itemType + ':' + card.itemId] || [];
    }

    stepNumber(child: ExplorerCard): number {
        return (child.parent.draft.steps.indexOf(child.step) + 1) * 10;
    }

    /** The step a part goes into: its own, else the first. */
    stepOf(part: PartLine, draft: RoutingDraft): StepLine {
        return draft.steps.find(s => s.nodeKey === part.operationKey) || draft.steps[0] || null;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Card helpers for the template
    // -----------------------------------------------------------------------------------------------------

    nodeType(type: RoutingNodeType) {
        return NODE_TYPES.find(x => x.type === type);
    }

    unitColor(unitName: string): string {
        if (!unitName)
            return 'bg-gray-50 border-gray-300 text-gray-700';
        let hash = 0;
        for (const ch of unitName)
            hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
        return UNIT_COLORS[hash % UNIT_COLORS.length];
    }

    trackByKey(index: number, card: ExplorerCard): string {
        return card.key;
    }

    trackByBox(index: number, box: RoutingBox): string {
        return box.owner.key;
    }

    trackByItem(index: number, item: RoutingPaletteItem): any {
        return item.itemType + ':' + item.itemId;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Conversions
    // -----------------------------------------------------------------------------------------------------

    /** A stored routing as the explorer edits it. Materials made inside it (from the old free canvas) show as parts. */
    private fromRouting(r: RoutingOperation, owner: ExplorerCard): RoutingDraft {
        const nodes = r.nodes || [];
        const links = r.links || [];
        const isOwner = (n: RoutingNode) => n.itemType === owner.itemType && n.itemId === owner.itemId;
        const output = nodes.find(n => isOwner(n) && !links.some(l => l.fromNodeKey === n.nodeKey)) || nodes.find(isOwner);
        const steps: StepLine[] = nodes.filter(n => n.itemType === 'OPERATION')
            .sort((a, b) => (a.stepNo ?? 9999) - (b.stepNo ?? 9999) || a.positionX - b.positionX)
            .map(n => ({
                nodeKey: n.nodeKey, routingNodeId: n.routingNodeId, operationId: n.itemId, operationCode: n.itemCode,
                operationName: n.itemName, setupTimeMinutes: n.setupTimeMinutes ?? null, runTimeMinutes: n.runTimeMinutes ?? null
            }));
        const stepKeys = new Set(steps.map(s => s.nodeKey));
        const parts: PartLine[] = nodes.filter(n => n.itemType !== 'OPERATION' && n !== output).map(n => {
            const link: RoutingLink = links.find(l => l.fromNodeKey === n.nodeKey && stepKeys.has(l.toNodeKey));
            return {
                nodeKey: n.nodeKey, routingNodeId: n.routingNodeId, itemType: n.itemType, itemId: n.itemId, itemCode: n.itemCode,
                itemName: n.itemName, quantity: link?.quantity ?? null, unitId: link?.unitId ?? null, unitName: link?.unitName ?? null,
                scrapPercent: link?.scrapPercent ?? null, operationKey: link?.toNodeKey ?? null, hasRouting: n.hasRouting ?? null,
                bySize: link?.length != null, pieces: link?.pieces ?? null, length: link?.length ?? null, width: link?.width ?? null,
                height: link?.height ?? null, dimensionUnitId: link?.dimensionUnitId ?? null, dimensionUnitName: link?.dimensionUnitName ?? null
            };
        });
        const outputLink = output ? links.find(l => l.toNodeKey === output.nodeKey && stepKeys.has(l.fromNodeKey)) : null;
        return {
            routingId: r.routingId, routingCode: r.routingCode, routingName: r.routingName, description: r.description,
            status: r.status, isDefault: !!r.isDefault,
            outputNodeKey: output ? output.nodeKey : this.newKey(), outputNodeId: output?.routingNodeId,
            outputQuantity: outputLink?.quantity ?? 1, outputUnitId: outputLink?.unitId ?? null, outputUnitName: outputLink?.unitName ?? null,
            steps, parts, dirty: false, saving: false, error: null,
        };
    }

    /** The routing to save: parts into their step, the steps chained in order, the last step making the item. */
    private toRouting(draft: RoutingDraft, owner: ExplorerCard): RoutingOperation {
        const routing = new RoutingOperation();
        routing.routingId = draft.routingId;
        routing.routingCode = (draft.routingCode || '').trim();
        routing.routingName = (draft.routingName || '').trim();
        routing.description = (draft.description || '').trim() || null;
        routing.status = draft.status;
        routing.isDefault = draft.isDefault;
        routing.outputItemType = owner.itemType;
        routing.outputItemId = owner.itemId;
        const node = (key: string, id: number, type: RoutingNodeType, itemId: number, x: number, y: number, extra: Partial<RoutingNode> = {}): RoutingNode =>
            Object.assign(new RoutingNode(), { nodeKey: key, routingNodeId: id ?? null, itemType: type, itemId, positionX: x, positionY: y }, extra);
        const nodes: RoutingNode[] = [];
        draft.parts.forEach((p, i) => nodes.push(node(p.nodeKey, p.routingNodeId, p.itemType, p.itemId, 0, i * 80)));
        draft.steps.forEach((s, i) => nodes.push(node(s.nodeKey, s.routingNodeId, 'OPERATION', s.operationId, 300 + i * 220, 0,
            { setupTimeMinutes: s.setupTimeMinutes, runTimeMinutes: s.runTimeMinutes })));
        nodes.push(node(draft.outputNodeKey, draft.outputNodeId, owner.itemType, owner.itemId, 300 + (draft.steps.length + 1) * 220, 0));
        const links: RoutingLink[] = [];
        const link = (from: string, to: string, extra: Partial<RoutingLink> = {}) =>
            links.push(Object.assign(new RoutingLink(), { fromNodeKey: from, toNodeKey: to }, extra));
        if (draft.steps.length) {
            draft.parts.forEach(p => link(p.nodeKey, this.stepOf(p, draft).nodeKey, p.bySize
                ? { unitId: p.unitId, scrapPercent: p.scrapPercent, pieces: p.pieces, length: p.length, width: p.width, height: p.height,
                    dimensionUnitId: p.dimensionUnitId }
                : { quantity: p.quantity, unitId: p.unitId, scrapPercent: p.scrapPercent }));
            for (let i = 0; i + 1 < draft.steps.length; i++)
                link(draft.steps[i].nodeKey, draft.steps[i + 1].nodeKey);
            link(draft.steps[draft.steps.length - 1].nodeKey, draft.outputNodeKey, { quantity: draft.outputQuantity, unitId: draft.outputUnitId });
        }
        routing.nodes = nodes;
        routing.links = links;
        return routing;
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Layout: an unfolded routing is a column to the right of its card - its bar, its steps, its parts
    // -----------------------------------------------------------------------------------------------------

    /**
     * Sets the card's routing and rebuilds its rows, keeping the unfolded state of the parts that stay: each step followed by the
     * materials it works on, so it is clear which operation is done on which material. Parts of a routing without steps yet
     * come last.
     */
    private setDraft(card: ExplorerCard, draft: RoutingDraft): void {
        const old = new Map(card.children.map(c => [c.key, c]));
        card.draft = draft;
        const partRow = (part: PartLine): ExplorerCard => {
            const key = card.key + '/' + part.nodeKey;
            const c = old.get(key) || this.newCard(part.itemType, part.itemId, part.itemCode, part.itemName, key);
            c.parent = card;
            c.part = part;
            c.step = null;
            if (c.hasRouting === null)
                c.hasRouting = part.hasRouting;
            return c;
        };
        const children: ExplorerCard[] = [];
        draft.steps.forEach(step => {
            const key = card.key + '/' + step.nodeKey;
            const c = old.get(key) || this.newCard('OPERATION', step.operationId, step.operationCode, step.operationName, key);
            c.parent = card;
            c.step = step;
            c.part = null;
            children.push(c);
            draft.parts.filter(p => this.stepOf(p, draft) === step).forEach(p => children.push(partRow(p)));
        });
        if (!draft.steps.length)
            draft.parts.forEach(p => children.push(partRow(p)));
        card.children = children;
    }

    /** How many materials go into a step. */
    partsInStep(step: StepLine, draft: RoutingDraft): number {
        return draft.parts.filter(p => this.stepOf(p, draft) === step).length;
    }

    /** A part moved to another step: re-group the rows under their steps. */
    partStepChanged(child: ExplorerCard): void {
        this.markDirty(child.parent);
        this.setDraft(child.parent, child.parent.draft);
        this.relayout();
    }

    private relayout(): void {
        this.cards = [];
        this.routingBoxes = [];
        this.arrows = [];
        let y = MARGIN;
        let maxX = 0;
        for (const root of this.roots) {
            root.x = MARGIN;
            root.y = y;
            this.cards.push(root);
            let height = CARD_HEIGHT;
            if (root.expanded && root.draft) {
                const boxX = MARGIN + CARD_WIDTH + COLUMN_GAP;
                height = Math.max(height, this.placeRouting(root, boxX, y));
                this.arrows.push({ key: root.key + '#box', bar: true, draft: this.isDraft(root),
                    ...this.curve(root.x + CARD_WIDTH + 15, root.y + CARD_HEIGHT / 2, boxX, y + ROUTING_HEADER / 2) });
            }
            y += height + ROOT_GAP;
        }
        for (const box of this.routingBoxes)
            maxX = Math.max(maxX, box.x + ROUTING_WIDTH);
        this.canvasWidth = Math.max(1600, maxX + MARGIN * 3);
        this.canvasHeight = Math.max(900, y + MARGIN);
        this.cdr.markForCheck();
    }

    /**
     * Places the owner's routing as a big card at (x, y), its rows inside it, and to its right the routing of every part that is
     * unfolded - each next to its row when there is room, else below the one above. Answers the height it all takes.
     */
    private placeRouting(owner: ExplorerCard, x: number, y: number): number {
        const height = ROUTING_HEADER + Math.max(owner.children.length, 1) * ROUTING_ROW + ROUTING_PAD;
        this.routingBoxes.push({ owner, x, y, height });
        owner.children.forEach((child, i) => {
            child.x = x;
            child.y = y + ROUTING_HEADER + i * ROUTING_ROW;
        });
        let bottom = y + height;
        let nextTop = y;
        const childX = x + ROUTING_WIDTH + COLUMN_GAP;
        for (const child of owner.children) {
            if (!child.expanded || !child.draft)
                continue;
            const top = Math.max(child.y - ROUTING_HEADER / 2 + ROUTING_ROW / 2, nextTop);
            const h = this.placeRouting(child, childX, top);
            this.arrows.push({ key: child.key + '#box', draft: this.isDraft(child),
                ...this.curve(x + ROUTING_WIDTH + 13, child.y + ROUTING_ROW / 2, childX, top + ROUTING_HEADER / 2) });
            nextTop = top + h + ROW_GAP;
            bottom = Math.max(bottom, top + h);
        }
        return bottom - y;
    }

    /** A routing that has never been saved - only in this browser so far. */
    isDraft(card: ExplorerCard): boolean {
        return !!card.draft && !card.draft.routingId;
    }

    /** A curve from (sx, sy) to (ex, ey), with a head at the end. */
    private curve(sx: number, sy: number, ex: number, ey: number): { line: string; head: string } {
        const mx = (sx + ex) / 2;
        return {
            line: `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex - 8} ${ey}`,
            head: `M ${ex} ${ey} L ${ex - 9} ${ey - 5} L ${ex - 9} ${ey + 5} Z`,
        };
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Helpers
    // -----------------------------------------------------------------------------------------------------

    private newCard(type: RoutingNodeType, id: number, code: string, name: string, key?: string): ExplorerCard {
        const card = new ExplorerCard();
        card.key = key || 'root-' + type + '-' + id + '-' + (++this._keySeq);
        card.itemType = type;
        card.itemId = id;
        card.itemCode = code;
        card.itemName = name;
        return card;
    }

    private newKey(): string {
        return 'n' + Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
    }

    private everyCard(): ExplorerCard[] {
        const all: ExplorerCard[] = [];
        const walk = (c: ExplorerCard) => {
            all.push(c);
            c.children.forEach(walk);
        };
        this.roots.forEach(walk);
        return all;
    }

    private rootOf(card: ExplorerCard): ExplorerCard {
        let c = card;
        while (c.parent)
            c = c.parent;
        return c;
    }

    /** The units of an item or product, read once; `then` runs once they are there. */
    private loadUnits(type: RoutingNodeType, id: number, then?: (units: RoutingUnit[]) => void): void {
        if (type === 'OPERATION')
            return;
        const key = type + ':' + id;
        if (this.unitsByThing[key]) {
            if (then)
                then(this.unitsByThing[key]);
            return;
        }
        this.service.getUnits(type, id).pipe(catchError(() => of([])), takeUntil(this._unsubscribeAll)).subscribe(units => {
            this.unitsByThing[key] = units || [];
            if (then)
                then(this.unitsByThing[key]);
            this.cdr.markForCheck();
        });
    }

    private tr(key: string): string {
        return this._translocoService.translate(key);
    }

    private notify(key: string): void {
        this._snackBar.open(this.tr(key), null, { duration: 3000 });
    }
}
