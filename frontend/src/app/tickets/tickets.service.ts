import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, expand, firstValueFrom, map, reduce, EMPTY } from 'rxjs';
import { API } from '../core/models';
import {
  CategoryView, CommentView, HistoryView, Page, Priority, TechnicianView, TicketFilters, TicketView,
} from './ticket.models';

// Klient API zgłoszeń: rejestracja, odczyt, operacje procesu, komentarze i historia.
@Injectable({ providedIn: 'root' })
export class TicketsService {
  private readonly http = inject(HttpClient);

  list(filters: TicketFilters, page: number): Promise<Page<TicketView>> {
    let params = new HttpParams().set('page', page);
    for (const [key, value] of Object.entries(filters)) {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, value);
      }
    }
    return firstValueFrom(this.http.get<Page<TicketView>>(`${API}/tickets`, { params }));
  }

  get(id: number): Promise<TicketView> {
    return firstValueFrom(this.http.get<TicketView>(`${API}/tickets/${id}`));
  }

  create(input: { title: string; description: string; categoryId: number }): Promise<TicketView> {
    return firstValueFrom(this.http.post<TicketView>(`${API}/tickets`, input));
  }

  // Listy słownikowe mają strony po 20, więc doczytujemy wszystkie strony.
  categories(): Promise<CategoryView[]> {
    return this.allPages<CategoryView>(`${API}/categories`);
  }

  technicians(): Promise<TechnicianView[]> {
    return this.allPages<TechnicianView>(`${API}/technicians`);
  }

  accept(t: TicketView): Promise<TicketView> {
    return this.process(t, 'accept', {});
  }

  start(t: TicketView): Promise<TicketView> {
    return this.process(t, 'start', {});
  }

  resolve(t: TicketView, resolution: string): Promise<TicketView> {
    return this.process(t, 'resolve', { resolution });
  }

  cancel(t: TicketView, reason: string): Promise<TicketView> {
    return this.process(t, 'cancel', reason ? { reason } : {});
  }

  reject(t: TicketView, reason: string): Promise<TicketView> {
    return this.process(t, 'reject', { reason });
  }

  assign(t: TicketView, assigneeId: number): Promise<TicketView> {
    return this.process(t, 'assign', { assigneeId });
  }

  changePriority(t: TicketView, priority: Priority): Promise<TicketView> {
    return firstValueFrom(this.http.patch<TicketView>(`${API}/tickets/${t.id}/priority`, { priority, version: t.version }));
  }

  comments(id: number, page: number): Promise<Page<CommentView>> {
    return firstValueFrom(this.http.get<Page<CommentView>>(`${API}/tickets/${id}/comments`, { params: { page } }));
  }

  addComment(id: number, content: string): Promise<CommentView> {
    return firstValueFrom(this.http.post<CommentView>(`${API}/tickets/${id}/comments`, { content }));
  }

  history(id: number, page: number): Promise<Page<HistoryView>> {
    return firstValueFrom(this.http.get<Page<HistoryView>>(`${API}/tickets/${id}/history`, { params: { page } }));
  }

  // Każda operacja procesu wysyła wersję zgłoszenia z ostatniej odpowiedzi serwera.
  private process(t: TicketView, operation: string, body: object): Promise<TicketView> {
    return firstValueFrom(this.http.post<TicketView>(`${API}/tickets/${t.id}/${operation}`, { ...body, version: t.version }));
  }

  private allPages<T>(url: string): Promise<T[]> {
    const load = (page: number): Observable<Page<T>> => this.http.get<Page<T>>(url, { params: { page } });
    return firstValueFrom(load(0).pipe(
      expand((p) => (p.page + 1 < p.totalPages ? load(p.page + 1) : EMPTY)),
      map((p) => p.items),
      reduce((all, items) => all.concat(items), [] as T[]),
    ));
  }
}
