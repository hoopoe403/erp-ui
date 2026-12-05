import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, ViewEncapsulation } from '@angular/core';
import { Router } from '@angular/router';
import { SalesOrderService } from 'app/modules/sales/sales-order/sales-order.service';
import { SalesAgent } from 'app/modules/sales/sales-order/sales-order.types';

/** Every sales agent with their maximum discount; a row opens it for editing. */
@Component({
    selector: 'sales-agent-list',
    templateUrl: './list.component.html',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesAgentListComponent implements OnInit {
    agents: SalesAgent[] = [];
    isLoading = true;
    loadError: string;

    constructor(private service: SalesOrderService, private router: Router, private cdr: ChangeDetectorRef) {
    }

    ngOnInit(): void {
        this.service.getSalesAgents().subscribe({
            next: (agents) => {
                this.agents = agents || [];
                this.isLoading = false;
                this.cdr.markForCheck();
            },
            error: (err) => {
                this.loadError = SalesOrderService.errorDetail(err) || 'Could not load the sales agents';
                this.isLoading = false;
                this.cdr.markForCheck();
            }
        });
    }

    edit(agent: SalesAgent): void {
        this.router.navigate(['/sales/sales-agent/details', agent.salesAgentId]);
    }
}
