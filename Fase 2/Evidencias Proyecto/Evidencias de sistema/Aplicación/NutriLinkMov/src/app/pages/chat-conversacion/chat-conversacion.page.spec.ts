import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatConversacionPage } from './chat-conversacion.page';

describe('ChatConversacionPage', () => {
  let component: ChatConversacionPage;
  let fixture: ComponentFixture<ChatConversacionPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(ChatConversacionPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
