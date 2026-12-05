import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { filter, map, switchMap, take, tap } from 'rxjs/operators';
import { Role, RoleList } from 'app/modules/configuration/identity/role/role.types';
import { ApiHelperService } from 'environments/api-helper.service';
import { each } from 'lodash';
import { Paging } from 'app/core/type/paging/paging.type';

@Injectable({
    providedIn: 'root'
})
export class RoleService {
    // Private
    private _role: BehaviorSubject<Role | null> = new BehaviorSubject(null);
    private _roles: BehaviorSubject<Role[] | null> = new BehaviorSubject(null);
    private url: string = 'configuration/identity/role/';
    private _pagination: BehaviorSubject<Paging | null> = new BehaviorSubject(null);

    /**
     * Constructor
     */
    constructor(private _httpClient: HttpClient) {
    }

    // -----------------------------------------------------------------------------------------------------
    // @ Accessors
    // -----------------------------------------------------------------------------------------------------

    /**
     * Getter for Role
     */
    get role$(): Observable<Role> {
        return this._role.asObservable();
    }

    /**
     * Getter for roles
     */
    get roles$(): Observable<Role[]> {
        return this._roles.asObservable();
    }
    get pagination$(): Observable<Paging> {
        return this._pagination.asObservable();
    }
    /**
     * Getter for countries
     */

    // -----------------------------------------------------------------------------------------------------
    // @ Public methods
    // -----------------------------------------------------------------------------------------------------

    /**
     * Get roles
     */
    getRoles(roleInfo: any): Observable<RoleList> {
        return this._httpClient.post<RoleList>(ApiHelperService.BASE_URL + this.url + 'findByObj', roleInfo).pipe(
            tap((list) => {
                this._pagination.next(list.page);
                this._roles.next(list.roles);
            })
        );
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }

    /**
     * Search roles with given query
     *
     * @param query
     */
    searchRoles(query: string): Observable<Role[]> {
        return this._httpClient.get<Role[]>('api/apps/roles/search', {
            params: { query }
        }).pipe(
            tap((roles) => {
                this._roles.next(roles);
            })
        );
    }

    /**
     * Get role by id
     */
    /** The role with its active user, menu and access ids; 404 is a real HTTP error. */
    getRole(id: number): Observable<Role> {
        return this._httpClient.get<Role>(ApiHelperService.BASE_URL + this.url + id);
    }

    addToRoleList(role: Role) {
        const currentValue = this._roles.value;
        const updatedValue = [...currentValue, role];
        this._roles.next(updatedValue);

    }
    editRoleListItem(role: Role) {
        this._roles.next(
            this._roles.value.map((current: Role) =>        // <-- `Array#map` function
                current.roleId === role.roleId ? role : current
            )
        );
    }

    /** 201 with the stored role; a failure (duplicate code/name, access without its menu, ...) is an HTTP error with a `detail`. */
    create(role: Role): Observable<Role> {
        return this._httpClient.post<Role>(ApiHelperService.BASE_URL + this.url + 'create', role);
    }

    edit(role: Role): Observable<Role> {
        return this._httpClient.post<Role>(ApiHelperService.BASE_URL + this.url + 'edit', role);
    }

    /** The active users, for the role's member list (userId, username, firstName, lastName). */
    getUsers(): Observable<any[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'configuration/identity/user/drp/list');
    }

    /** The active menus, in display order (id, code, title, link). */
    getMenus(): Observable<any[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'configuration/identity/menu/drp/list');
    }

    /** The active accesses, each with its menu (accessId, accessName, menuId). */
    getAccess(): Observable<any[]> {
        return this._httpClient.get<any[]>(ApiHelperService.BASE_URL + 'configuration/identity/access/drp/list');
    }

    /** Same as getRole - kept for callers of the old name. */
    getRoleInfo(id: number): Observable<Role> {
        return this.getRole(id);
    }


}
