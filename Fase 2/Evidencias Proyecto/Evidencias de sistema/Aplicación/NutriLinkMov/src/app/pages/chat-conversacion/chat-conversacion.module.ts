import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { ChatConversacionPageRoutingModule } from './chat-conversacion-routing.module';

import { ChatConversacionPage } from './chat-conversacion.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    ChatConversacionPageRoutingModule
  ],
  declarations: [ChatConversacionPage]
})
export class ChatConversacionPageModule {}
