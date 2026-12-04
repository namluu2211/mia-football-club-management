import { TestBed } from '@angular/core/testing';
import { ToastContainerComponent } from '../toast-container.component';
import { ToastService } from '../../core/services/toast.service';

describe('ToastContainerComponent', () => {
  it('renders a toast that is added after the first render (OnPush view must refresh)', () => {
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const toast = TestBed.inject(ToastService);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.toast')).toBeNull();

    toast.error('Không lưu được thay đổi', 0);
    fixture.detectChanges();

    const el: HTMLElement | null = fixture.nativeElement.querySelector('.toast.error');
    expect(el).not.toBeNull();
    expect(el?.textContent).toContain('Không lưu được thay đổi');
  });

  it('removes a toast when it is dismissed', () => {
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const toast = TestBed.inject(ToastService);
    fixture.detectChanges();

    const id = toast.success('Đã cập nhật', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.toast').length).toBe(1);

    toast.dismiss(id);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.toast').length).toBe(0);
  });

  it('gives every toast type a Font Awesome icon with the base "fas" class (without it the glyph is an empty box)', () => {
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const toast = TestBed.inject(ToastService);
    fixture.detectChanges();

    toast.success('a', 0);
    toast.error('b', 0);
    toast.info('c', 0);
    toast.warning('d', 0);
    fixture.detectChanges();

    const icons: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.toast .icon i'));
    expect(icons.length).toBe(4);
    for (const icon of icons) {
      expect(icon.classList.contains('fas')).toBe(true);
      expect(Array.from(icon.classList).some(c => c.startsWith('fa-'))).toBe(true);
    }
  });
});
