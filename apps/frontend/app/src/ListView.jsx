Run npm test
  npm test
  shell: /usr/bin/bash -e {0}

> todo-warmup-frontend@1.0.0 test
> vitest run --project unit && npm run test:node


 RUN  v5.1.2 /home/runner/work/todo_warmup_backend/todo_warmup_backend/apps/frontend/app

 ✓  unit  src/api.test.js (8 tests) 49ms
 ❯  unit  src/ListView.test.jsx (2 tests | 1 failed) 809ms
   ❯ ListView remove date (2)
     ✓ add form: button appears only with a date and clears it 551ms
     × edit form: removing the date saves due_date as null 251ms
 ✓  unit  src/Auth.test.jsx (4 tests) 917ms
   ✓ Auth (4)
     ✓ validates signup password length and confirmation 341ms
 ✓  unit  src/order.test.js (5 tests) 9ms
 ✓  unit  src/ui.test.jsx (2 tests) 154ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL   unit  src/ListView.test.jsx > ListView remove date > edit form: removing the date saves due_date as null
TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Edit"

Here are the accessible roles:


 Test Files  1 failed | 4 passed (5)
  banner:

  Name "":
      Tests  1 failed | 20 passed (21)
  <header
    class="top"
  />

  --------------------------------------------------
  link:

  Name "todo.":
  <a
    class="logo sm"
    data-discover="true"
    href="/"
  />

  Name "← All lists":
  <a
    class="back"
    data-discover="true"
    href="/"
  />

  --------------------------------------------------
  combobox:

  Name "Theme":
   Start at  15:44:23
  <select
    aria-label="Theme"
  />

  --------------------------------------------------
  option:

  Name "System":
  <option
    value="system"
  />

  Name "Light":
  <option
   Duration  3.99s (environment 54%, tests 21%, setup 11%, import 7%, transform 6%, worker 1%)
    value="light"
  />

  Name "Dark":
  <option
    value="dark"
  />

  --------------------------------------------------
  button:

  Name "Log out":
  <button
    class="btn ghost sm light"
  />

  Name "Add":
  <button
    class="btn primary"
  />

  Name "Drag to reorder":
  <button
    aria-describedby="DndDescribedBy-1"
    aria-disabled="false"
    aria-label="Drag to reorder"
    aria-roledescription="sortable"
    class="drag"
    role="button"
    tabindex="0"
    type="button"
  />

  Name "Edit "Pay rent"":
  <button
    aria-label="Edit \"Pay rent\""
    class="btn ghost sm"
  />

  Name "Delete "Pay rent"":
  <button
    aria-label="Delete \"Pay rent\""
    class="btn ghost sm danger"
  />

  --------------------------------------------------
  main:

  Name "":
  <main
    class="page"
  />

  --------------------------------------------------
  heading:

  Name "L":
  <h1
    class="title"
  />

  --------------------------------------------------
  paragraph:

  Name "":
  <p

    aria-atomic="true"
    aria-live="polite"
    class="count"
  />

  --------------------------------------------------
  textbox:

  Name "New item":
  <input
    aria-label="New item"
    placeholder="Add an item…"
    value=""
  />

  --------------------------------------------------
  tablist:

  Name "":
  <div
    class="tabs"
    role="tablist"
  />

  --------------------------------------------------
  tab:

  Name "All":
  <button
    aria-selected="true"
    class="tab on"
    role="tab"
  />

  Name "Open":
  <button
    aria-selected="false"
    class="tab"
    role="tab"
  />

  Name "Done":
  <button
    aria-selected="false"
    class="tab"
    role="tab"
  />

  --------------------------------------------------
  list:

  Name "":
  <ul
    class="rows"
  />

  --------------------------------------------------
  listitem:

  Name "":
  <li
    class="row item overdue"
    style="opacity: 1;"
  />

  --------------------------------------------------
  checkbox:

  Name "Mark "Pay rent" as done":
  <input
    aria-label="Mark \"Pay rent\" as done"
    type="checkbox"
  />

  --------------------------------------------------
  status:

  Name "":
  <div
    aria-atomic="true"
    aria-live="assertive"
    id="DndLiveRegion-1"
    role="status"

    style="position: fixed; top: 0px; left: 0px; width: 1px; height: 1px; margin: -1px; border: 0px; padding: 0px; overflow: hidden; clip: rect(0px); clip-path: inset(100%); white-space: nowrap;"
  />

  --------------------------------------------------

Ignored nodes: comments, script, style
<body>
  <div>
    <header
      class="top"
    >
Error: TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Edit"

Here are the accessible roles:

  banner:

  Name "":
  <header
    class="top"
  />

  --------------------------------------------------
  link:

  Name "todo.":
  <a
    class="logo sm"
    data-discover="true"
    href="/"
  />

  Name "← All lists":
  <a
    class="back"
    data-discover="true"
    href="/"
  />

  --------------------------------------------------
  combobox:

  Name "Theme":
  <select
    aria-label="Theme"
  />

  --------------------------------------------------
  option:

  Name "System":
  <option
    value="system"
  />

  Name "Light":
  <option
    value="light"
  />

  Name "Dark":
  <option
    value="dark"
  />

  --------------------------------------------------
  button:

  Name "Log out":
  <button
    class="btn ghost sm light"
  />

  Name "Add":
  <button
    class="btn primary"
  />

  Name "Drag to reorder":
  <button
    aria-describedby="DndDescribedBy-1"
    aria-disabled="false"
    aria-label="Drag to reorder"
    aria-roledescription="sortable"
    class="drag"
    role="button"
    tabindex="0"
    type="button"
  />

  Name "Edit "Pay rent"":
  <button
    aria-label="Edit \"Pay rent\""
    class="btn ghost sm"
  />

  Name "Delete "Pay rent"":
  <button
    aria-label="Delete \"Pay rent\""
    class="btn ghost sm danger"
  />

  --------------------------------------------------
  main:

  Name "":
  <main
    class="page"
  />

  --------------------------------------------------
  heading:

  Name "L":
  <h1
    class="title"
  />

  --------------------------------------------------
  paragraph:

  Name "":
  <p
    aria-atomic="true"
    aria-live="polite"
    class="count"
  />

  --------------------------------------------------
  textbox:

  Name "New item":
  <input
    aria-label="New item"
    placeholder="Add an item…"
    value=""
  />

  --------------------------------------------------
  tablist:

  Name "":
  <div
    class="tabs"
    role="tablist"
  />

  --------------------------------------------------
  tab:

  Name "All":
  <button
    aria-selected="true"
    class="tab on"
    role="tab"
  />

  Name "Open":
  <button
    aria-selected="false"
    class="tab"
    role="tab"
  />

  Name "Done":
  <button
    aria-selected="false"
    class="tab"
    role="tab"
  />

  --------------------------------------------------
  list:

  Name "":
  <ul
    class="rows"
  />

  --------------------------------------------------
  listitem:

  Name "":
  <li
    class="row item overdue"
    style="opacity: 1;"
  />

  --------------------------------------------------
  checkbox:

  Name "Mark "Pay rent" as done":
  <input
    aria-label="Mark \"Pay rent\" as done"
    type="checkbox"
  />

  --------------------------------------------------
  status:

  Name "":
  <div
    aria-atomic="true"
    aria-live="assertive"
    id="DndLiveRegion-1"
    role="status"
    style="position: fixed; top: 0px; left: 0px; width: 1px; height: 1px; margin: -1px; border: 0px; padding: 0px; overflow: hidden; clip: rect(0px); clip-path: inset(100%); white-space: nowrap;"
  />

  --------------------------------------------------

Ignored nodes: comments, script, style
<body>
  <div>
    <header
      class="top"
    >
      <a
        class="logo sm"
        data-discover="true"
        href="/"
      >
        to
        <span>
          do.
        </span>
      </a>
      <div
        class="top-actions"
      >
        <label
          class="theme-control"
        >
          Theme
          <select
            aria-label="Theme"
          >
            <option
              value="system"
            >
              System
            </option>
            <option
              value="light"
            >
              Light
            </option>
            <option
              value="dark"
            >
              Dark
            </option>
          </select>
        </label>
        <button
          class="btn ghost sm light"
        >
          Log out
      <a
        class="logo sm"
        data-discover="true"
        href="/"
      >
        to
        <span>
          do.
        </span>
      </a>
      <div
        class="top-actions"
      >
        <label
          class="theme-control"
        >
          Theme
          <select
            aria-label="Theme"
          >
            <option
              value="system"
            >
              System
            </option>
            <option
              value="light"
            >
              Light
            </option>
            <option
              value="dark"
            >
              Dark
            </option>
          </select>
        </label>
        <button
          class="btn ghost sm light"
        >
          Log out
        </button>
      </div>
    </header>
    <main
      class="page"
    >
      <a
        class="back"
        data-discover="true"
        href="/"
      >
        ← All lists
      </a>
      <h1
        class="title"
      >
        L
      </h1>
      <p
        aria-atomic="true"
        aria-live="polite"
        class="count"
      >
        <span>
          1
        </span>
         open · 
        0
         done
      </p>
      <form
        class="add add-item"
      >
        <input
          aria-label="New item"
          placeholder="Add an item…"
          value=""
        />
        <label
          class="date-field"
        >
          Due date (optional)
          <input
            type="date"
            value=""
          />
        </label>
        <button
          class="btn primary"
        >
          Add
        </button>
      </form>
      <div
        class="bar"
      >
        <div
          class="tabs"
          role="tablist"
        >
          <button
            aria-selected="true"
            class="tab on"
            role="tab"
          >
            All
          </button>
          <button
            aria-selected="false"
            class="tab"
            role="tab"
          >
            Open
          </button>
          <button
            aria-selected="false"
            class="tab"
            role="tab"
          >
            Done
          </button>
        </div>
      </div>
      <ul
        class="rows"
      >
        <li
          class="row item overdue"
          style="opacity: 1;"
        >
          <button
            aria-describedby="DndDescribedBy-1"
            aria-disabled="false"
            aria-label="Drag to reorder"
            aria-roledescription="sortable"
            class="drag"
            role="button"
            tabindex="0"
            type="button"
          >
            ⠿
          </button>
          <label
            class="check"
          >
            <input
              aria-label="Mark \"Pay rent\" as done"
              type="checkbox"
            />
            <span
              class="item-title"
            >
              Pay rent
            </span>
          </label>
          <span
            class="due overdue-text"
          >
            Mar 5, 2026
          </span>
          <button
            aria-label="Edit \"Pay rent\""
            class="btn ghost sm"
          >
            Edit
          </button>
          <button
            aria-label="Delete \"Pay rent\""
            class="btn ghost sm danger"
          >
            Delete
          </button>
        </li>
      </ul>
      <div
        id="DndDescribedBy-1"
        style="display: none;"
      >
        
    To pick up a draggable item, press the space bar.
    While dragging, use the arrow keys to move the item.
    Press space again to drop the item in its new position, or press escape to cancel.
  
      </div>
      <div
        aria-atomic="true"
        aria-live="assertive"
        id="DndLiveRegion-1"
        role="status"
        style="position: fixed; top: 0px; left: 0px; width: 1px; height: 1px; margin: -1px; border: 0px; padding: 0px; overflow: hidden; clip: rect(0px); clip-path: inset(100%); white-space: nowrap;"
      />
    </main>
  </div>
</body>
 ❯ Object.getElementError node_modules/@testing-library/dom/dist/config.js:37:19
 ❯ node_modules/@testing-library/dom/dist/query-helpers.js:76:38
 ❯ node_modules/@testing-library/dom/dist/query-helpers.js:52:17
 ❯ node_modules/@testing-library/dom/dist/query-helpers.js:95:19
 ❯ src/ListView.test.jsx:45:34
     43|     renderView()
     44|     await screen.findByText('Pay rent')
     45|     await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
       |                                  ^
     46|     await userEvent.click(screen.getByRole('button', { name: 'Remove d…
     47|     await userEvent.click(screen.getByRole('button', { name: 'Save' }))

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯

Error: Process completed with exit code 1.
