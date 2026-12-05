import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { filter, map, switchMap, take, tap } from 'rxjs/operators';
import { User, UserList } from 'app/modules/configuration/identity/user/user.types';
import { Access, Menu } from 'app/modules/configuration/identity/identity.types';
import { Role } from 'app/modules/configuration/identity/role/role.types';
import { ApiHelperService } from 'environments/api-helper.service';
import { each } from 'lodash';
import { Paging } from 'app/core/type/paging/paging.type';
import { UserColumn } from 'app/core/type/column/user-column.type';

@Injectable({
    providedIn: 'root'
})
export class UserService {
    // Private
    private _user: BehaviorSubject<User | null> = new BehaviorSubject(null);
    private _users: BehaviorSubject<User[] | null> = new BehaviorSubject(null);
    private url: string = 'configuration/identity/user/';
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
     * Getter for User
     */
    get user$(): Observable<User> {
        return this._user.asObservable();
    }

    /**
     * Getter for users
     */
    get users$(): Observable<User[]> {
        return this._users.asObservable();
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
     * Get users
     */
    getUsers(userInfo: any): Observable<UserList> {
        return this._httpClient.post<UserList>(ApiHelperService.BASE_URL + this.url + 'findByObj', userInfo).pipe(
            tap((list) => {
                this._pagination.next(list.page);
                this._users.next(list.users);
            })
        );
    }

    /** The readable text of a failed call - the RFC 7807 `detail`, or null when there is none. */
    static errorDetail(error: any): string | null {
        const detail = error && error.error && error.error.detail;
        return typeof detail === 'string' && detail ? detail : null;
    }

    /**
     * Search users with given query
     *
     * @param query
     */
    searchUsers(query: string): Observable<User[]> {
        return this._httpClient.get<User[]>('api/apps/users/search', {
            params: { query }
        }).pipe(
            tap((users) => {
                this._users.next(users);
            })
        );
    }

    /**
     * Get user by id
     */
    /** The user with its active role, menu and access ids; 404 is a real HTTP error. */
    getUser(id: number): Observable<User> {
        return this._httpClient.get<User>(ApiHelperService.BASE_URL + this.url + id);
    }

    addToUserList(user: User) {
        const currentValue = this._users.value;
        const updatedValue = [...currentValue, user];
        this._users.next(updatedValue);

    }
    editUserListItem(user: User) {
        this._users.next(
            this._users.value.map((current: User) =>        // <-- `Array#map` function
                current.userId === user.userId ? user : current
            )
        );
    }

    /** 201 with the stored user (its generated code, statuses, ...); a failure is an HTTP error with a `detail`. */
    create(user: User): Observable<User> {
        return this._httpClient.post<User>(ApiHelperService.BASE_URL + this.url + 'create', user);
    }

    edit(user: User): Observable<User> {
        return this._httpClient.post<User>(ApiHelperService.BASE_URL + this.url + 'edit', user);
    }

    /** The active roles, for the role list (roleId, roleCode, roleName). */
    getRoles(): Observable<Role[]> {
        return this._httpClient.get<Role[]>(ApiHelperService.BASE_URL + 'configuration/identity/role/drp/list');
    }

    /** The active menus, in display order (id, code, title, link). */
    getMenus(): Observable<Menu[]> {
        return this._httpClient.get<Menu[]>(ApiHelperService.BASE_URL + 'configuration/identity/menu/drp/list');
    }

    /** The active accesses, each with its menu (accessId, accessName, menuId). */
    getAccess(): Observable<Access[]> {
        return this._httpClient.get<Access[]>(ApiHelperService.BASE_URL + 'configuration/identity/access/drp/list');
    }

    /** A role with its active menu, access and user ids - what choosing a role in the form adds. */
    getRoleInfo(id: number): Observable<Role> {
        return this._httpClient.get<Role>(ApiHelperService.BASE_URL + 'configuration/identity/role/' + id);
    }

    getViewColumns(column: UserColumn): any {
        return this._httpClient.post(ApiHelperService.BASE_URL + this.url + 'viewColumn', column).pipe(
            tap((response: any) => {
                return response;
            })
        );
    }
    userColumnManagement(userColumn: UserColumn): any {
        return this._httpClient.post(ApiHelperService.BASE_URL + this.url + 'userColumnManagement', userColumn).pipe(
            tap((response: any) => {
                return response;
            })
        );
    }
}
