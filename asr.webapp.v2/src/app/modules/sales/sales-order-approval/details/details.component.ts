import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { SalesOrderAction, SalesOrderService } from 'app/modules/sales/sales-order/sales-order.service';
import {
    SalesOrder, SalesOrderStatusChange, SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION, SALES_ORDER_STATUS_ON_HOLD,
    SALES_ORDER_STATUS_PENDING_APPROVAL, SALES_ORDER_STATUS_RELEASED
} from 'app/modules/sales/sales-order/sales-order.types';

interface Decision {
    action: SalesOrderAction;
    label: string;
    color?: string;
    needsReason?: boolean;
    confirm?: string;
    done: string;
}

/**
 * The sales manager's decision page: the order read-only, the approval notes, a reason, and the decisions its status allows:
 * waiting for approval - approve / reject / hold / cancel; released - confirm for production / hold / back to draft / cancel;
 * on hold - remove hold / cancel; confirmed for production - hold / cancel. Every decision lands in the history.
 */
@Component({
    selector: 'sales-order-approval-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class SalesOrderApprovalDetailsComponent implements OnInit, OnDestroy {
    id: number;
    order: SalesOrder = new SalesOrder();
    isLoading: boolean = false;
    actionDisable: boolean = false;
    reason: FormControl = new FormControl(null, [Validators.maxLength(500)]);
    _result: OpResult = new OpResult();

    private static readonly APPROVE: Decision = { action: 'approve', label: 'Approve', color: 'primary', done: 'The order was approved' };
    private static readonly REJECT: Decision = {
        action: 'reject', label: 'Reject (back to the agent)', color: 'warn', needsReason: true, done: 'The order went back to the agent'
    };
    private static readonly HOLD: Decision = { action: 'hold', label: 'Put on Hold', needsReason: true, done: 'The order is on hold' };
    private static readonly REMOVE_HOLD: Decision = { action: 'removeHold', label: 'Remove Hold', color: 'primary', done: 'The hold was removed' };
    private static readonly CONFIRM: Decision = {
        action: 'confirmForProduction', label: 'Confirm for Production', color: 'primary', done: 'The order was confirmed for production'
    };
    private static readonly REOPEN: Decision = { action: 'reopen', label: 'Back to Draft', done: 'The order is a draft again' };
    private static readonly CANCEL: Decision = {
        action: 'cancel', label: 'Cancel Order', color: 'warn', confirm: 'Cancel this sales order?', done: 'The order was cancelled'
    };

    private _unsubscribeAll: Subject<any> = new Subject<any>();

    constructor(private service: SalesOrderService,
                private cdr: ChangeDetectorRef,
                private route: ActivatedRoute,
                private _fuseAlertService: FuseAlertService) {
    }

    /** What the order's status allows. */
    get decisions(): Decision[] {
        const d = SalesOrderApprovalDetailsComponent;
        switch (this.order.status) {
            case SALES_ORDER_STATUS_PENDING_APPROVAL:
                return [d.APPROVE, d.REJECT, d.HOLD, d.CANCEL];
            case SALES_ORDER_STATUS_RELEASED:
                return [d.CONFIRM, d.HOLD, d.REOPEN, d.CANCEL];
            case SALES_ORDER_STATUS_ON_HOLD:
                return [d.REMOVE_HOLD, d.CANCEL];
            case SALES_ORDER_STATUS_CONFIRMED_FOR_PRODUCTION:
                return [d.HOLD, d.CANCEL];
            default:
                return [];
        }
    }

    /** The newest change first. */
    get history(): SalesOrderStatusChange[] {
        return (this.order.statusHistory || []).slice().reverse();
    }

    ngOnInit(): void {
        this.id = Number(this.route.snapshot.paramMap.get('id'));
        this.isLoading = true;
        this.service.getSalesOrder(this.id).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (order) => {
                this.order = order;
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: (err) => this.showResult(false, SalesOrderService.errorDetail(err) || 'Could not load the sales order')
        });
    }

    ngOnDestroy(): void {
        this._unsubscribeAll.next(null);
        this._unsubscribeAll.complete();
    }

    decide(decision: Decision): void {
        const reason = (this.reason.value || '').trim();
        if (decision.needsReason && !reason) {
            this.reason.markAsTouched();
            this.showResult(false, 'Please give a reason for "' + decision.label + '"');
            return;
        }
        if (decision.confirm && !window.confirm(decision.confirm))
            return;
        this._fuseAlertService.dismiss('successMessage');
        this._fuseAlertService.dismiss('errorMessage');
        this.isLoading = true;
        this.actionDisable = true;
        this.service.changeStatus(this.id, decision.action, reason || null).pipe(takeUntil(this._unsubscribeAll)).subscribe({
            next: (order) => {
                this.order = order;
                this.reason.reset();
                this.showResult(true, decision.done);
            },
            error: (err) => this.showResult(false, SalesOrderService.errorDetail(err) || 'Could not change the sales order')
        });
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
