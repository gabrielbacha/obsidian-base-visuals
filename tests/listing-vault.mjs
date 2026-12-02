// A made-up personal vault for the Community listing screenshots (tests/listing-screenshots.mjs):
// a reading-list Base over fourteen book notes. The reading history, ratings and notes are invented.

const book = ({ author, status, genre, format, rating, finished }, text) => [
	'---',
	`author: ${author}`,
	`status: [${status}]`,
	`genre: [${genre.join(', ')}]`,
	`format: [${format}]`,
	...(rating ? [`rating: ${rating}`] : []),
	...(finished ? [`finished: ${finished}`] : []),
	'---',
	text,
	'',
].join('\n');

const BOOKS = {
	'Deep Work': [{ author: 'Cal Newport', status: 'Finished', genre: ['Productivity', 'Work'], format: 'Paperback', rating: 5, finished: '2026-02-14' }, 'Block mornings for focused work. Shut down at 17:30.'],
	'Atomic Habits': [{ author: 'James Clear', status: 'Finished', genre: ['Habits', 'Psychology'], format: 'Kindle', rating: 4, finished: '2026-03-02' }, 'Habit stacking: after coffee, write one page.'],
	'The Design of Everyday Things': [{ author: 'Don Norman', status: 'Reading', genre: ['Design'], format: 'Paperback' }, 'Chapter 3: knowledge in the head and in the world.'],
	'Thinking, Fast and Slow': [{ author: 'Daniel Kahneman', status: 'Paused', genre: ['Psychology', 'Economics'], format: 'Audiobook' }, 'Stopped at part 3. Pick up again after the holidays.'],
	'Project Hail Mary': [{ author: 'Andy Weir', status: 'Finished', genre: ['Fiction', 'Sci-fi'], format: 'Audiobook', rating: 5, finished: '2026-05-21' }, 'Best audiobook of the year.'],
	'Four Thousand Weeks': [{ author: 'Oliver Burkeman', status: 'Finished', genre: ['Productivity', 'Philosophy'], format: 'Kindle', rating: 4, finished: '2026-06-30' }, 'Choose what to neglect on purpose.'],
	'The Psychology of Money': [{ author: 'Morgan Housel', status: 'Finished', genre: ['Finance'], format: 'Paperback', rating: 3, finished: '2026-08-11' }, 'Saving needs no reason.'],
	'Slow Productivity': [{ author: 'Cal Newport', status: 'Reading', genre: ['Productivity', 'Work'], format: 'Kindle' }, 'Do fewer things. Work at a natural pace.'],
	'Klara and the Sun': [{ author: 'Kazuo Ishiguro', status: 'Want to read', genre: ['Fiction'], format: 'Paperback' }, 'Recommended by the book club.'],
	'Sapiens': [{ author: 'Yuval Noah Harari', status: 'Abandoned', genre: ['History'], format: 'Audiobook', rating: 2 }, 'Too long for the commute.'],
	'Range': [{ author: 'David Epstein', status: 'Want to read', genre: ['Psychology', 'Work'], format: 'Kindle' }, 'Generalists in a specialised world.'],
	'The Creative Act': [{ author: 'Rick Rubin', status: 'Finished', genre: ['Creativity', 'Philosophy'], format: 'Paperback', rating: 4, finished: '2026-10-05' }, 'Read one short chapter each morning.'],
	'Dune': [{ author: 'Frank Herbert', status: 'Want to read', genre: ['Fiction', 'Sci-fi'], format: 'Paperback' }, 'Before the second film.'],
	'Make Time': [{ author: 'Jake Knapp', status: 'Abandoned', genre: ['Productivity'], format: 'Kindle', rating: 2 }, 'Too close to Deep Work.'],
};

// Obsidian's own keys, plus a `basesStudio` block (the shape of @gabrielbacha/bases-contract):
// status colours chosen by hand, genre and format coloured automatically, and three Base rules.
// Status pills stay soft: a row rule's text colour also applies to the pills in that row.
const BASE = `basesStudio:
  version: 1
  properties:
    note.status:
      options:
        - value: Reading
          color: peter-river
        - value: Finished
          color: green-sea
        - value: Want to read
          color: wisteria
        - value: Paused
          color: sun-flower
        - value: Abandoned
          color: pomegranate
  rules:
    - id: listing-reading
      name: Reading now
      enabled: true
      propertyId: note.status
      operator: equals
      operand: Reading
      target: row
      color:
        kind: preset
        name: peter-river
      backgroundOpacity: 16
    - id: listing-abandoned
      name: Abandoned
      enabled: true
      propertyId: note.status
      operator: equals
      operand: Abandoned
      target: row
      fontColor:
        kind: custom
        hex: "#9A9A9A"
      strikethrough: true
    - id: listing-favourite
      name: Five stars
      enabled: true
      propertyId: note.rating
      operator: greater-or-equal
      operand: "5"
      target: cell
      color:
        kind: preset
        name: sun-flower
      backgroundOpacity: 30
      bold: true
formulas:
  shelf: 'if(status.contains("Reading"), 1, if(status.contains("Paused"), 2, if(status.contains("Want to read"), 3, if(status.contains("Finished"), 4, 5))))'
properties:
  file.name:
    displayName: Title
  note.author:
    displayName: Author
  note.status:
    displayName: Status
  note.genre:
    displayName: Genre
  note.format:
    displayName: Format
  note.rating:
    displayName: Rating
filters:
  and:
    - file.inFolder("Books")
views:
  - type: table
    name: All books
    order:
      - file.name
      - author
      - status
      - genre
      - format
      - rating
    sort:
      - property: formula.shelf
        direction: ASC
      - property: file.name
        direction: ASC
    columnSize:
      file.name: 220
      note.author: 150
      note.status: 130
      note.genre: 200
      note.format: 120
      note.rating: 80
  - type: table
    name: On my phone
    order:
      - file.name
      - status
      - genre
    sort:
      - property: formula.shelf
        direction: ASC
      - property: file.name
        direction: ASC
    columnSize:
      file.name: 200
      note.status: 120
      note.genre: 200
`;

export const LISTING_VAULT = {
	'Reading list.base': BASE,
	'Reading notes.md': 'Books I am reading, finished or want to read. The table is in Reading list.base.\n',
	'.obsidian/types.json': JSON.stringify({ types: { author: 'text', status: 'multitext', genre: 'multitext', format: 'multitext', rating: 'number', finished: 'date' } }),
	...Object.fromEntries(Object.entries(BOOKS).map(([name, [fields, text]]) => [`Books/${name}.md`, book(fields, text)])),
};
