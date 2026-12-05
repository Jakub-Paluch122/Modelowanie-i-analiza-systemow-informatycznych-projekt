import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { describeError } from '../core/api-error';
import { textLength } from '../shared/text-length';
import { CategoryView } from './ticket.models';
import { TicketsService } from './tickets.service';

// Długość liczona po usunięciu spacji z początku i końca, jak w backendzie (kontrakt API).
function trimmedLength(min: number, max: number) {
  return (control: AbstractControl<string>): ValidationErrors | null => {
    const length = textLength(control.value);
    return length < min || length > max ? { length: { min, max } } : null;
  };
}

const MESSAGES: Record<string, string> = {
  title: 'Tytuł musi mieć od 5 do 150 znaków.',
  description: 'Opis musi mieć od 1 do 5000 znaków.',
  categoryId: 'Wybierz kategorię.',
};

@Component({
  selector: 'app-new-ticket-page',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="page-head">
      <h1><span class="crumb">Moje zgłoszenia /</span> Nowe zgłoszenie</h1>
    </div>
    <div class="page-body">
    <p class="intro">Opisz problem. Zgłoszenie trafi do kolejki serwisu ze statusem „Nowe”.</p>
    <form class="card form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      @if (error()) {
        <p class="banner error" role="alert">{{ error() }}</p>
      }
      <label class="field-label" for="title">Tytuł</label>
      <input id="title" formControlName="title" maxlength="150" placeholder="np. Drukarka nie drukuje" [class.invalid]="!!fieldError('title')" />
      @if (fieldError('title')) { <p class="field-error">{{ fieldError('title') }}</p> }

      <label class="field-label" for="categoryId">Kategoria</label>
      <select id="categoryId" formControlName="categoryId" [class.invalid]="!!fieldError('categoryId')">
        <option [ngValue]="null" disabled>Wybierz kategorię</option>
        @for (c of categories(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
      </select>
      @if (fieldError('categoryId')) { <p class="field-error">{{ fieldError('categoryId') }}</p> }

      <label class="field-label" for="description">Opis problemu</label>
      <textarea id="description" formControlName="description" rows="8" maxlength="5000" placeholder="Co się dzieje, gdzie i od kiedy?" [class.invalid]="!!fieldError('description')"></textarea>
      <div class="counter">{{ textLength(form.controls.description.value) }} / 5000</div>
      @if (fieldError('description')) { <p class="field-error">{{ fieldError('description') }}</p> }

      <p class="hint">Priorytet ustala serwis. Nowe zgłoszenie ma priorytet normalny.</p>
      <div class="buttons">
        <a class="button" routerLink="/moje-zgloszenia">Anuluj</a>
        <button type="submit" class="primary" [disabled]="busy()">{{ busy() ? 'Wysyłanie…' : 'Wyślij zgłoszenie' }}</button>
      </div>
    </form>
    </div>
  `,
  styles: `
    .crumb { color: var(--muted); font-weight: 400; }
    .intro { max-width: 720px; margin: 0 0 14px; color: var(--muted); }
    .form { max-width: 720px; padding: 22px 24px; }
    label { display: block; margin: 16px 0 6px; }
    label:first-of-type { margin-top: 0; }
    .hint { margin: 12px 0 0; }
    .buttons { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border); }
  `,
})
export class NewTicketPage implements OnInit {
  private readonly tickets = inject(TicketsService);
  private readonly router = inject(Router);

  protected readonly textLength = textLength;
  protected readonly categories = signal<CategoryView[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly serverFields = signal<Record<string, string>>({});

  protected readonly form = inject(NonNullableFormBuilder).group({
    title: ['', trimmedLength(5, 150)],
    categoryId: [null as number | null, Validators.required],
    description: ['', trimmedLength(1, 5000)],
  });

  async ngOnInit(): Promise<void> {
    await this.loadCategories();
  }

  protected fieldError(field: 'title' | 'categoryId' | 'description'): string | null {
    const control = this.form.controls[field];
    return this.serverFields()[field] ?? (control.invalid && control.touched ? MESSAGES[field] : null);
  }

  protected async submit(): Promise<void> {
    this.form.markAllAsTouched();
    this.error.set(null);
    this.serverFields.set({});
    if (this.form.invalid || this.busy()) {
      return;
    }
    const value = this.form.getRawValue();
    this.busy.set(true); // Blokada przycisku chroni przed utworzeniem dwóch zgłoszeń.
    try {
      const ticket = await this.tickets.create({ title: value.title.trim(), description: value.description, categoryId: value.categoryId! });
      await this.router.navigate(['/zgloszenie', ticket.id]);
    } catch (e) {
      const ui = describeError(e);
      this.error.set(ui.message);
      this.serverFields.set(ui.fields);
      if (ui.fields['categoryId']) {
        await this.loadCategories(); // Kategoria mogła zostać w międzyczasie wyłączona.
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async loadCategories(): Promise<void> {
    try {
      this.categories.set(await this.tickets.categories());
    } catch (e) {
      this.error.set(describeError(e).message);
    }
  }
}
