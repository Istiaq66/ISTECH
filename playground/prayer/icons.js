// Small line icons drawn for the Prayer Room (24×24, currentColor).
// Decorative: callers give the button its accessible name.
const P = {
  play: '<path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
  prev: '<path d="M18 6.2v11.6a.7.7 0 0 1-1.1.6L9 12.6a.7.7 0 0 1 0-1.2l7.9-5.8a.7.7 0 0 1 1.1.6z" fill="currentColor" stroke="none"/><path d="M6.5 6v12"/>',
  next: '<path d="M6 6.2v11.6a.7.7 0 0 0 1.1.6l7.9-5.8a.7.7 0 0 0 0-1.2L7.1 5.6A.7.7 0 0 0 6 6.2z" fill="currentColor" stroke="none"/><path d="M17.5 6v12"/>',
  repeat: '<path d="M17 3l3 3-3 3"/><path d="M4 11.5V10a4 4 0 0 1 4-4h12"/><path d="M7 21l-3-3 3-3"/><path d="M20 12.5V14a4 4 0 0 1-4 4H4"/>',
  pin: '<path d="M12 21.5s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10.5" r="2.3"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  book: '<path d="M12 7c-2.4-1.6-5.4-2-8.5-1.2v12.4c3.1-.8 6.1-.4 8.5 1.2 2.4-1.6 5.4-2 8.5-1.2V5.8C17.4 5 14.4 5.4 12 7z"/><path d="M12 7v12.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.8l-1.9 4.5-4.5 1.9 1.9-4.5z" fill="currentColor"/>',
  beads: '<circle cx="12" cy="4.6" r="1.5"/><circle cx="16.8" cy="6.4" r="1.5"/><circle cx="18.6" cy="11" r="1.5"/><circle cx="16.8" cy="15.6" r="1.5"/><circle cx="7.2" cy="6.4" r="1.5"/><circle cx="5.4" cy="11" r="1.5"/><circle cx="7.2" cy="15.6" r="1.5"/><path d="M12 17v4.5M10.5 21.5h3"/>',
};

export function icon(name) {
  return `<svg class="ico" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name]}</svg>`;
}
