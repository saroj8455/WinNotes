import { TestBed } from '@angular/core/testing';
import type { Category } from '@shared/contracts';
import { CategoriesStore } from './categories.store';
import { NotesStore } from './notes.store';

const cat = (id: number, name: string, noteCount = 0): Category => ({ id, name, color: 'clay', noteCount });

describe('CategoriesStore', () => {
  let store: CategoriesStore;

  beforeEach(() => {
    localStorage.removeItem('winnotes.listView');
    TestBed.configureTestingModule({});
    store = TestBed.inject(CategoriesStore);
    store.overview.set({
      categories: [cat(1, 'Docker', 3), cat(2, 'DevOps', 2), cat(3, 'Spring Boot', 3), cat(4, 'Java', 2)],
      total: 12,
      uncategorized: 2,
    });
  });

  it('filters case-insensitively by "contains"', () => {
    expect(store.filter('d').map((c) => c.name)).toEqual(['Docker', 'DevOps']);
    expect(store.filter('  BOOT ').map((c) => c.name)).toEqual(['Spring Boot']);
    expect(store.filter('').length).toBe(4);
    expect(store.filter('kubernetes')).toEqual([]);
  });

  it('finds exact names ignoring case and outer spaces', () => {
    expect(store.findExact(' java ')?.id).toBe(4);
    expect(store.findExact('Jav')).toBeUndefined();
  });

  it('looks categories up by id', () => {
    expect(store.get(3)?.name).toBe('Spring Boot');
    expect(store.get(null)).toBeUndefined();
    expect(store.get(99)).toBeUndefined();
  });

  it('switches the notes list to compact automatically above 100 notes', () => {
    const notes = TestBed.inject(NotesStore);
    expect(notes.compact()).toBeFalse();
    store.overview.set({ ...store.overview(), total: NotesStore.AUTO_COMPACT_ABOVE + 1 });
    expect(notes.compact()).toBeTrue();
    notes.setView('cards');
    expect(notes.compact()).toBeFalse();
    notes.setView('compact');
    store.overview.set({ ...store.overview(), total: 3 });
    expect(notes.compact()).toBeTrue();
    localStorage.removeItem('winnotes.listView');
  });
});
