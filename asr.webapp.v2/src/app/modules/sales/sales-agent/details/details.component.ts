import { ChangeDetectorRef, Component, OnInit, ViewEncapsulation } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { FuseAlertService } from '@fuse/components/alert';
import { OpResult } from 'app/core/type/result/result.types';
import { SalesOrderService } from 'app/modules/sales/sales-order/sales-order.service';
import { SalesAgent, UserOption } from 'app/modules/sales/sales-order/sales-order.types';

/** One sales agent's maximum discount. The user is chosen once; afterwards only the limit changes. */
@Component({
    selector: 'sales-agent-details',
    templateUrl: './details.component.html',
    encapsulation: ViewEncapsulation.None
})
export class SalesAgentDetailsComponent implements OnInit {
    id = 0;
    users: UserOption[] = [];
    isLoading = true;
    actionDisable = false;
    _result: OpResult = new OpResult();
    form: FormGroup;

    constructor(private service: SalesOrderService, private fb: FormBuilder, private route: ActivatedRoute, private router: Router,
                private cdr: ChangeDetectorRef, private _fuseAlertService: FuseAlertService) {
    }

    ngOnInit(): void {
        this.form = this.fb.group({
            agentUserId: [null, [Validators.required]],
            maxDiscountPercent: [null, [Validators.required, Validators.min(0), Validators.max(100)]],
        });
        this.id = Number(this.route.snapshot.paramMap.get('id')) || 0;
        forkJoin([
            this.service.getUsers().pipe(catchError(() => of([]))),
            this.id > 0 ? this.service.getSalesAgent(this.id).pipe(catchError(() => of(null))) : of(null),
        ]).subscribe(([users, agent]) => {
            this.users = users || [];
            if (agent)
                this.setValues(agent);
            this.isLoading = false;
            this.cdr.detectChanges();
        });
    }

    userLabel(u: UserOption): string {
        const name = [u.firstName, u.lastName].filter(n => !!n).join(' ');
        return name ? name + ' (' + u.username + ')' : u.username;
    }

    save(): void {
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return;
        }
        this._fuseAlertService.dismiss('successMessage');
        this._fuseAlertService.dismiss('errorMessage');
        this.actionDisable = true;
        const v = this.form.getRawValue();
        const body: SalesAgent = {
            salesAgentId: this.id > 0 ? this.id : null,
            agentUserId: v.agentUserId,
            maxDiscountPercent: Number(v.maxDiscountPercent),
        };
        this.service.saveSalesAgent(body).subscribe({
            next: (saved) => {
                this.id = saved.salesAgentId;
                this.setValues(saved);
                this.showResult(true, 'The sales agent was saved');
            },
            error: (err) => this.showResult(false, SalesOrderService.errorDetail(err) || 'Could not save the sales agent')
        });
    }

    private setValues(agent: SalesAgent): void {
        this.form.patchValue({ agentUserId: agent.agentUserId, maxDiscountPercent: agent.maxDiscountPercent });
        this.form.get('agentUserId').disable();
    }

    private showResult(succeed: boolean, message: string): void {
        this.actionDisable = false;
        this._result.succeed = succeed;
        this._result.message = message;
        this.cdr.detectChanges();
        this._fuseAlertService.show(succeed ? 'successMessage' : 'errorMessage');
    }
}
