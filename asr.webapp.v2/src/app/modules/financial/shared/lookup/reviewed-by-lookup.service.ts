import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { RoleService } from 'app/modules/configuration/identity/role/role.service';

export interface ReviewerOption {
    userId: number;
    name: string;
}

@Injectable({
    providedIn: 'root'
})
export class ReviewedByLookupService {

    constructor(private _roleService: RoleService) {
    }

    /**
     * Reuses RoleService.getUsers() (configuration/identity/user/drp/list - the active users, the same list the
     * Role screen's member picker uses). It returns a plain array now (no {succeed, data} envelope).
     */
    getReviewers(): Observable<ReviewerOption[]> {
        return this._roleService.getUsers().pipe(
            map((users: any[]) => (Array.isArray(users) ? users : []).map((u: any) => ({
                userId: u.userId,
                name: [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username
            }))),
            catchError(() => of([] as ReviewerOption[]))
        );
    }
}
