const paths = {
  color: 'M5 3v18M12 3v18M19 3v18M2 8h6M9 15h6M16 10h6',
  smart: 'M4 20L16 8l-3-3L1 17zM10 8l3 3M19 2v5M16.5 4.5h5M18 12v8M14 16h8M5 2v5M2.5 4.5h5',
  marker: 'M5 3v18 M5 4h14l-4 5 4 5H5',
  media: 'M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6 M15 8h1v1h-1z',
  text: 'M4 7V4h16v3 M12 4v16 M8 20h8',
  audio:
    'M9 17V5l11-2v12 M9 9l11-2 M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0 M20 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  transition: 'M3 5l9 7-9 7z M21 5l-9 7 9 7z',
  effect: 'M10 3Q10 12 2 12Q10 12 10 21Q10 12 18 12Q10 12 10 3 M19 2v6m-3-3h6',
  template: 'M3 4h8v7H3z M15 4h6v7h-6z M3 15h6v5H3z M13 15h8v5h-8z',
  file: 'M3 6h7l2 2h9v12H3z M3 11h18',
  save: 'M4 3h13l4 4v14H4z M8 3v6h8V3 M8 21v-8h9v8',
  export: 'M12 16V3 M7 8l5-5 5 5 M4 14v6h16v-6',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14 M16 5v14',
  prev: 'M18 5v14L7 12z M5 5v14',
  next: 'M6 5v14l11-7z M19 5v14',
  full: 'M4 9V4h5 M15 4h5v5 M4 15v5h5 M15 20h5v-5',
  undo: 'M9 5l-6 6 6 6 M3 11h11q6 0 6 6v2',
  redo: 'M15 5l6 6-6 6 M21 11H10q-6 0-6 6v2',
  split: 'M4 4h5v16H4z M15 4h5v16h-5z M12 2v20',
  delete: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7m4-7v7',
  copy: 'M8 8h12v13H8z M4 16V3h11',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  main: 'M3 5h13v14H3z M16 10l5-3v10l-5-3z',
  overlay: 'M4 4h16v15H4z M10 10h8v7h-8z',
  voice: 'M9 5a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M8 22h8',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3',
  unlock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0',
  eye: 'M2 12Q12 -2 22 12Q12 26 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'M3 3l18 18 M3 12q9-13 18 0 M3 12q8 12 18 0',
  key: 'M12 3l9 9-9 9-9-9z M12 9v6 M9 12h6',
  down: 'M6 9l6 6 6-6',
  more: 'M5 12h1 M12 12h1 M19 12h1',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 1-1 2 M12 17h.1',
  fit: 'M4 6v12 M20 6v12 M7 12h10 M10 9l-3 3 3 3 M14 9l3 3-3 3',
  link: 'M10 7l2-2a5 5 0 1 1 7 7l-2 2 M14 17l-2 2a5 5 0 1 1-7-7l2-2 M8 16l8-8',
  tune: 'M3 7h5m4 0h9 M3 17h10m4 0h4 M8 4v6h4V4z M13 14v6h4v-6z',
}
export const icon = (id) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[id] + '"/></svg>'
export const btn = (id, title, action = id, label = '') =>
  '<button data-act="' +
  action +
  '" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  icon(id) +
  label +
  '</button>'
