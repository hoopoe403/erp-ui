import { ChangeDetectorRef, Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { OpResult } from '../../../../../core/type/result/result.types';
import { fuseAnimations } from "../../../../../../@fuse/animations";
import { Organization } from "../organization.types";
import { FormBuilder, FormControl, FormGroup } from "@angular/forms";
import { animate, state, style, transition, trigger } from "@angular/animations";
import { OrganizationService } from "../organization.service";
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { FuseAlertService } from '@fuse/components/alert';
import { AppLogoService } from 'app/core/app-logo/app-logo.service';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

/** What the backend accepts (OrganizationLogoRule) - checked here only to answer sooner. */
const LOGO_MAX_BYTES = 500 * 1024;
const LOGO_TYPES = ['image/png', 'image/jpeg'];


@Component({
    selector: 'organization-details',
    templateUrl: './details.component.html',
    animations: [fuseAnimations, trigger('detailExpand', [
        state('collapsed', style({ height: '0px', minHeight: '0' })),
        state('expanded', style({ height: '*' })),
        transition('expanded <=> collapsed', animate('225ms cubic-bezier(0.4, 0.0, 0.2, 1)')),
    ]),
    ],
    encapsulation: ViewEncapsulation.None
})
export class OrganizationDetailsComponent implements OnInit, OnDestroy {
    organization: Organization;
    pageType: string;
    frmOrgInfo: FormGroup;
    frmFileUploader: FormGroup;
    newItemName = '';
    selectedFile: File | null = null;
    logoPreviewUrl: SafeUrl | null = null;
    logoMessage: string | null = null;
    logoMessageIsError = false;
    isUploadingLogo = false;
    private _logoObjectUrl: string | null = null;
    _result: OpResult = new OpResult();

    name = 'Angular';
    image: File;
    resData: any;

    files: any = [];


    placeHolderImages = [
        '/assets/images/organization-placeholders/building2.png',
        '/assets/images/organization-placeholders/building3.png',
        '/assets/images/organization-placeholders/building4.png',
        '/assets/images/organization-placeholders/building5.png',
        '/assets/images/organization-placeholders/building6.png',
        '/assets/images/organization-placeholders/building7.png'
    ];

    public showSaveWarning: boolean = false;
    Id: number;
    private _unsubscribeAll: Subject<any>;
    isLoading: boolean;

    constructor(
        private organizationService: OrganizationService,
        private _formBuilder: FormBuilder,
        private http: HttpClient,
        private route: ActivatedRoute,
        private _changeDetectorRef: ChangeDetectorRef,
        private _fuseAlertService: FuseAlertService,
        private _appLogoService: AppLogoService,
        private _sanitizer: DomSanitizer
    ) {

        // Set the default
        this.organization = new Organization();
        this._unsubscribeAll = new Subject();
    }


    /**
     * On init
     */
    ngOnInit(): void {
        this.isLoading = true;
        this.GetById();
        this.frmOrgInfo = this.createOrganizationForm();
        this.frmFileUploader = new FormGroup({
            uploader: new FormControl()
        });
    }

    /**
     * On destroy
     */
    ngOnDestroy(): void {
        this._unsubscribeAll.next();
        this._unsubscribeAll.complete();
        this.setLogoPreview(null);
    }
    private showAlert(name: string): void {
        this._fuseAlertService.show(name);
    }

    private dismissAlert(name: string): void {
        this._fuseAlertService.dismiss(name);
    }

    private setControlsValues() {
        this.frmOrgInfo.controls["organizationName"].setValue(this.organization.organizationName);
        this.frmOrgInfo.controls["organizationCode"].setValue(this.organization.organizationCode);
        this.frmOrgInfo.controls["organizationDescription"].setValue(this.organization.organizationDescription);
        // STATUS is 1 (active) / 0 (inactive); the form shows it as the "Active" checkbox.
        this.frmOrgInfo.controls["status"].setValue(this.organization.status === 1);
        this.frmOrgInfo.controls["isBeneficiary"].setValue(!!this.organization.isBeneficiary);
        this.organization.organizationId = this.Id;
    }

    private getControlsValues() {
        this.organization.organizationName = this.frmOrgInfo.controls["organizationName"].value;
        this.organization.organizationCode = this.frmOrgInfo.controls["organizationCode"].value;
        this.organization.organizationDescription = this.frmOrgInfo.controls["organizationDescription"].value;
        this.organization.status = this.frmOrgInfo.controls["status"].value ? 1 : 0;
        this.organization.isBeneficiary = !!this.frmOrgInfo.controls["isBeneficiary"].value;

    }
    private GetById() {

        this.Id = Number(this.route.snapshot.paramMap.get('id'));

        if (this.Id > 0) {
            this.pageType = 'edit';
            this.organizationService.getOrganizationById(this.Id).subscribe({
                next: (organization) => {
                    this.organization = organization;
                    this.isLoading = false;
                    this.setControlsValues();
                    this.loadCurrentLogo();
                },
                error: (err) => this.showResult(false, OrganizationService.errorDetail(err) || 'Could not load the organization')
            });

        } else {
            this.pageType = 'new';
        }



    }


    /**
     * Create product form
     *
     * @returns {FormGroup}
     */
    createOrganizationForm(): FormGroup {
        return this._formBuilder.group({
            organizationName: [this.organization.organizationName],
            organizationCode: [this.organization.organizationCode],
            organizationDescription: [this.organization.organizationDescription],  //checkpouya
            status: [this.organization.status],
            isBeneficiary: [this.organization.isBeneficiary],
            //logo: [this.organization.logo],
        });
    }

    /**
     * Save product
     */
    saveProduct(): void {

    }


    Save() {
        this.dismissAlert('successMessage');
        this.dismissAlert('errorMessage');

        this.getControlsValues();
        if (!this.frmOrgInfo.valid) {
            this.frmOrgInfo.markAllAsTouched();
            this._result.succeed = false;
            this._result.message = "Please save the organization to continue.";
            this.showAlert('errorMessage');
            return;
        }
        this.isLoading = true;

        if (this.pageType == 'edit') {
            this.Edit();
            return;
        }

        this.organizationService.create(this.organization)
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({
                next: (created) => {
                    // Now an existing organization: a second save must edit it, not create a duplicate.
                    this.organization = created;
                    this.Id = created.organizationId;
                    this.pageType = 'edit';
                    this.setControlsValues();
                    this.showResult(true, 'Organization saved');
                },
                error: (err) => this.showResult(false, OrganizationService.errorDetail(err) || 'Could not save the organization')
            });

    }


    Edit() {

        this.isLoading = true;
        this.organizationService.edit(this.organization)
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({
                next: (updated) => {
                    this.organization = updated;
                    this.setControlsValues();
                    this.showResult(true, 'Organization saved');
                },
                error: (err) => this.showResult(false, OrganizationService.errorDetail(err) || 'Could not save the organization')
            });

    }

    /** A save/load result in the form's alert: the backend's own text (RFC 7807 detail) for an error. */
    private showResult(succeed: boolean, message: string): void {
        this._result.succeed = succeed;
        this._result.message = message;
        this.showAlert(succeed ? 'successMessage' : 'errorMessage');
        this.isLoading = false;
        this._changeDetectorRef.markForCheck();
    }

    gotoupload() {
        this._result.message = "";
        if (!this.frmOrgInfo.valid) {
            this.frmOrgInfo.markAllAsTouched();
            this._result.succeed = false;
            this._result.message = "Please save the organization to continue.";
            return;
        }


        this.isLoading = false;

    }




    /** A file picked in the Logo tab: previewed at once, uploaded on "Upload". */
    onLogoSelected(files: FileList | null): void {
        const file = files && files[0];
        if (!file) {
            return;
        }
        if (LOGO_TYPES.indexOf(file.type) < 0) {
            this.showLogoMessage('The logo must be a PNG or JPEG image', true);
            return;
        }
        if (file.size > LOGO_MAX_BYTES) {
            this.showLogoMessage('The logo must be at most 500 KB', true);
            return;
        }
        this.selectedFile = file;
        this.showLogoMessage(null, false);
        this.setLogoPreview(URL.createObjectURL(file));
    }

    uploadLogo(): void {
        if (!this.selectedFile || !(this.Id > 0)) {
            return;
        }
        this.isUploadingLogo = true;
        this.organizationService.uploadLogo(this.Id, this.selectedFile)
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({
                next: (updated) => {
                    this.organization = updated;
                    this.selectedFile = null;
                    this.isUploadingLogo = false;
                    this.showLogoMessage('Logo uploaded', false);
                    this._appLogoService.refresh();
                },
                error: (err) => {
                    this.isUploadingLogo = false;
                    this.showLogoMessage(OrganizationService.errorDetail(err) || 'Could not upload the logo', true);
                }
            });
    }

    /** The stored logo, if any - a 404 just means there is none yet. */
    private loadCurrentLogo(): void {
        if (!this.organization.logo) {
            this.setLogoPreview(null);
            return;
        }
        this.organizationService.getLogo(this.Id)
            .pipe(takeUntil(this._unsubscribeAll))
            .subscribe({
                next: (image) => this.setLogoPreview(URL.createObjectURL(image)),
                error: () => this.setLogoPreview(null)
            });
    }

    private setLogoPreview(objectUrl: string | null): void {
        if (this._logoObjectUrl) {
            URL.revokeObjectURL(this._logoObjectUrl);
        }
        this._logoObjectUrl = objectUrl;
        // Our own blob: URL - Angular 13's sanitizer would otherwise mark it unsafe.
        this.logoPreviewUrl = objectUrl ? this._sanitizer.bypassSecurityTrustUrl(objectUrl) : null;
        this._changeDetectorRef.markForCheck();
    }

    private showLogoMessage(message: string | null, isError: boolean): void {
        this.logoMessage = message;
        this.logoMessageIsError = isError;
        this._changeDetectorRef.markForCheck();
    }

    deleteAttachment(index) {
        this.files.splice(index, 1)
    }



}


