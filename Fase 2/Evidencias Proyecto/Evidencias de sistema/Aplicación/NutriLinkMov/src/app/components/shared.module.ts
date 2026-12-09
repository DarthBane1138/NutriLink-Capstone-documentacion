import { NgModule } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { IonicModule } from "@ionic/angular";
import { NavBarComponent } from "./nav-bar/nav-bar.component";
import { AgendarCitaModalComponent } from "./agendar-cita-modal/agendar-cita-modal.component";

@NgModule({
    declarations: [NavBarComponent, AgendarCitaModalComponent],
    imports: [CommonModule, FormsModule, IonicModule],
    exports: [NavBarComponent, AgendarCitaModalComponent],
})

export class SharedModule {}

